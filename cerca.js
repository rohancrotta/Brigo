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

export const CATS = [["casa","Casa e riparazioni"],["giardino","Giardino e piante"],["pulizie","Pulizie e stiro"],["traslochi","Traslochi e sgomberi"],["edilizia","Edilizia e ristrutturazioni"],["animali","Animali"],["bambini","Bambini e babysitter"],["anziani","Anziani e compagnia"],["lezioni","Lezioni e ripetizioni"],["informatica","Informatica e siti web"],["auto","Auto, moto e bici"],["commissioni","Commissioni e passaggi"],["eventi","Eventi, foto e musica"],["benessere","Sport e benessere"],["ufficio","Ufficio, grafica e traduzioni"],["altro","Altro"]];
export const ZONES = [["bellinzonese","Bellinzonese"],["locarnese","Locarnese e valli"],["luganese","Luganese"],["mendrisiotto","Mendrisiotto"],["trevalli","Tre Valli"]];

// Parole che fanno pensare a una categoria. Basta scriverle una volta:
// singolare/plurale e verbi vengono gestiti dalla radice.
export const SINONIMI = {
  casa: "casa riparazione riparare aggiustare tuttofare manutenzione montaggio montare smontare mobile ikea armadio mensola quadro lampada lampadario rubinetto idraulico scarico lavandino wc elettricista presa interruttore tapparella persiana porta finestra serratura maniglia zanzariera tenda bastone imbiancare imbianchino tinteggiare pittura silicone elettrodomestico lavatrice",
  giardino: "giardino giardiniere giardinaggio prato erba erbaccia tosaerba tagliaerba rasaerba siepe potatura potare albero pianta fiore orto foglia decespugliatore irrigazione aiuola ramaglia legna sfalcio neve spalare terrazzo balcone vaso annaffiare innaffiare scarpata",
  edilizia: "edilizia edile muratore muro muretto muratura piastrella piastrellista intonaco cemento calcestruzzo pavimento parquet ristrutturazione ristrutturare scavo cartongesso tetto grondaia carpentiere falegname facciata posa impresa",
  informatica: "informatica informatico computer pc portatile laptop mac macbook stampante wifi internet rete router modem telefono smartphone cellulare iphone android tablet ipad sito web software programma app virus backup tv televisore configurare installare email",
  pulizie: "pulizie pulizia pulire governante colf domestica stiro stirare vetro lavare riordino riordinare igienizzare polvere fine locazione appartamento bucato",
  traslochi: "trasloco traslocare trasporto trasportare furgone sgombero sgomberare svuotare cantina solaio garage smaltimento discarica spostare scatoloni facchino",
  auto: "auto automobile macchina moto motorino scooter gomme pneumatici lavaggio meccanico officina bici bicicletta collaudo carrozzeria batteria freccia frecce",
  lezioni: "lezione ripetizione ripetizioni insegnante docente maestro matematica inglese tedesco francese italiano latino fisica chimica scuola compiti esame musica chitarra pianoforte canto corso tutor",
  animali: "animale cane cani gatto gatti cucciolo dogsitter petsitter pet sitter passeggiata passeggiare toelettatura addestramento addestratore cavallo coniglio criceto pesci acquario veterinario lettiera pensione",
  bambini: "bambino bambini bimbo bimbi babysitter babysitting baby sitter neonato tata ragazzo ragazzi asilo nido scuolabus",
  anziani: "anziano anziani nonno nonna compagnia assistenza badante accompagnare accompagnamento lettura solitudine",
  commissioni: "commissione commissioni spesa supermercato farmacia pacco pacchi consegna consegnare ritiro ritirare passaggio passaggi autista accompagno aeroporto stazione coda",
  eventi: "evento eventi festa feste compleanno matrimonio battesimo fotografo fotografia foto video videomaker dj musica musicista band animatore animazione catering cameriere barista cuoco torta addobbi allestimento",
  benessere: "sport benessere palestra allenamento allenare personal trainer scheda fitness yoga pilates nuoto tennis calcio dieta parrucchiere parrucchiera capelli barbiere estetista unghie manicure trucco massaggio",
  ufficio: "ufficio segretaria segreteria amministrazione contabilità fattura dichiarazione imposte tasse excel word documento curriculum cv traduzione tradurre traduttore grafica grafico logo volantino biglietti social instagram marketing correzione",
  altro: "altro varie"
};

const PAROLE_VUOTE = new Set("a ad al alla alle allo ai agli c che chi ci con da dal dalla dalle dei del della delle di e ed gli i il in la le lo mi mio mia ne nel nella o per qualcuno qualcosa qualcuna se si su sul sulla ti tra fra un una uno cerco cerca cercasi serve servono offro offre bisogno ho urgente aiuto lavoro lavori lavoretto lavoretti persona fare portare porto portarlo portarla".split(" "));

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
