// Brigo.ch — categorie, zone e ricerca "intelligente".
// Usato dall'app (app.js) e dal generatore delle pagine per Google (pagine.mjs).
//
// Come funziona la ricerca:
// 1. il testo viene diviso in parole; le parole inutili (di, per, cerco…) si saltano
// 2. ogni parola viene ridotta alla radice: siepi → siep, traslochi → trasloc, tagliare → tagli
// 3. se la parola è un sinonimo di una categoria (prato → Giardino), valgono anche
//    tutti gli annunci di quella categoria
// 4. un annuncio esce se OGNI parola si trova nel titolo, nella descrizione, nel luogo
//    oppure corrisponde alla sua categoria.

export const CATS = [["casa","Casa e riparazioni"],["giardino","Giardino"],["edilizia","Edilizia"],["informatica","Informatica"],["pulizie","Pulizie"],["traslochi","Traslochi e trasporti"],["auto","Auto e moto"],["lezioni","Lezioni"],["altro","Altro"]];
export const ZONES = [["bellinzonese","Bellinzonese"],["locarnese","Locarnese e valli"],["luganese","Luganese"],["mendrisiotto","Mendrisiotto"],["trevalli","Tre Valli"]];

// Parole che fanno pensare a una categoria. Basta scriverle una volta:
// singolare/plurale e verbi vengono gestiti dalla radice.
export const SINONIMI = {
  casa: "casa riparazione riparare aggiustare tuttofare manutenzione montaggio montare smontare mobile ikea mensola quadro lampada lampadario rubinetto idraulico scarico lavandino wc elettricista presa interruttore tapparella persiana porta finestra serratura maniglia zanzariera tenda bastone imbiancare imbianchino tinteggiare pittura silicone",
  giardino: "giardino giardiniere giardinaggio prato erba tosaerba tagliaerba rasaerba siepe potatura potare albero pianta fiore orto foglia decespugliatore irrigazione aiuola ramaglia legna sfalcio neve spalare terrazzo vaso",
  edilizia: "edilizia muratore muro muratura piastrella piastrellista intonaco cemento calcestruzzo pavimento parquet ristrutturazione ristrutturare scavo cartongesso tetto grondaia carpentiere falegname pittura imbiancare tinteggiare facciata posa",
  informatica: "informatica computer pc portatile laptop mac macbook stampante wifi internet rete router modem telefono smartphone cellulare iphone android tablet ipad sito software programma virus backup tv televisore configurare installare email",
  pulizie: "pulizie pulizia pulire governante colf domestica stiro stirare vetro lavare riordino riordinare igienizzare polvere fine locazione appartamento bucato",
  traslochi: "trasloco traslocare trasporto trasportare furgone sgombero sgomberare svuotare cantina solaio smaltimento discarica consegna ritiro spostare scatoloni facchino",
  auto: "auto automobile macchina moto motorino scooter gomme pneumatici lavaggio meccanico officina bici bicicletta collaudo carrozzeria batteria",
  lezioni: "lezione ripetizione ripetizioni insegnante docente maestro matematica inglese tedesco francese italiano latino fisica chimica scuola compiti esame musica chitarra pianoforte batteria canto corso tutor",
  altro: "babysitter babysitting bambino bambini animale cane gatto dogsitter spesa commissione anziano compagnia fotografo fotografia video dj evento festa"
};

const PAROLE_VUOTE = new Set("a ad al alla alle allo ai agli c che chi ci con da dal dalla dalle dei del della delle di e ed gli i il in la le lo mi mio mia ne nel nella o per qualcuno qualcosa qualcuna se si su sul sulla ti tra fra un una uno cerco cerca cercasi serve servono offro offre bisogno ho urgente aiuto lavoro lavori lavoretto lavoretti persona fare".split(" "));

const senzaAccenti = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

// Radice di una parola: tolgo la desinenza, così singolare e plurale si trovano a vicenda
export function radice(w) {
  w = w.toLowerCase();
  if (w.length >= 7 && /(are|ere|ire)$/.test(w)) w = w.slice(0, -3);        // tagliare → tagli
  else if (w.length >= 5 && /[aeiouàèéìíòóù]$/.test(w)) w = w.slice(0, -1); // siepi → siep, perché → perch
  if (w.length >= 5 && /[cg]h$/.test(w)) w = w.slice(0, -1);                  // traslochi → trasloc
  return w;
}

const INDICE = Object.entries(SINONIMI).flatMap(([cat, testo]) =>
  testo.split(" ").map(p => [senzaAccenti(radice(p)), cat]));

// Categorie a cui fa pensare una parola (già ridotta a radice)
function categorieDi(r) {
  const n = senzaAccenti(r), out = new Set();
  for (const [s, cat] of INDICE) {
    // uguale, oppure la parola scritta è più lunga (giardinaggio → giardin), oppure è l'inizio di una parola lunga (giardi…)
    if (s === n || (s.length >= 4 && n.startsWith(s)) || (n.length >= 6 && s.startsWith(n))) out.add(cat);
  }
  return [...out];
}

// Pulisce il testo cercato da caratteri che romperebbero la ricerca
export const pulisci = q => String(q || "").trim().replace(/[,()%*\\.:;"'_!?<>[\]{}|/+=&#@$^~`]/g, " ").replace(/\s+/g, " ").trim();

// Trasforma il testo cercato in una lista di "termini": { p: radice da cercare, c: categorie collegate }
export function termini(q) {
  const parole = pulisci(q).toLowerCase().split(" ").filter(w => w && !PAROLE_VUOTE.has(senzaAccenti(w)));
  const visti = new Set(), out = [];
  for (const w of parole) {
    const p = radice(w).slice(0, 30);
    if (!p || visti.has(p)) continue;
    visti.add(p);
    out.push({ p, c: categorieDi(p) });
    if (out.length >= 6) break;
  }
  return out;
}

// Filtro per Supabase (PostgREST): ogni parola deve trovarsi da qualche parte
export function filtroRicerca(terms) {
  if (!terms.length) return null;
  const uno = t => {
    const parti = ["title", "description", "place"].map(col => `${col}.ilike.%${t.p}%`);
    if (t.c.length) parti.push(`cat.in.(${t.c.join(",")})`);
    return parti.join(",");
  };
  if (terms.length === 1) return uno(terms[0]);
  return `and(${terms.map(t => `or(${uno(t)})`).join(",")})`;
}

// Controllo dello stesso tipo, fatto qui (serve per gli avvisi e per i test)
export function corrisponde(terms, job) {
  const testo = [job.title, job.description, job.place].join(" ").toLowerCase();
  return terms.every(t => testo.includes(t.p) || t.c.includes(job.cat));
}

// Categoria suggerita mentre si scrive il titolo dell'annuncio
export function suggerisciCategoria(testo) {
  const punti = {};
  for (const t of termini(testo)) for (const c of t.c) punti[c] = (punti[c] || 0) + (t.c.length === 1 ? 2 : 1);
  const best = Object.entries(punti).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : "";
}
