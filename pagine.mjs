// Brigo.ch — genera le pagine che Google può leggere.
// Lo fa da solo GitHub (vedi .github/workflows/pagine.yml) a ogni modifica e ogni ora:
//   /lavoretti/                    tutte le zone e le categorie
//   /lavoretti/<zona>/             es. /lavoretti/bellinzonese/
//   /lavoretti/<zona>/<categoria>/ es. /lavoretti/bellinzonese/giardino/
//   /servizi/<categoria>/          es. /servizi/giardino/ (tutto il Ticino)
//   /annuncio/<id>/                una pagina per ogni annuncio aperto
//   /sitemap.xml                   l'elenco per Google
// Gli annunci di esempio non vengono pubblicati, i nomi delle persone nemmeno.
// Prova sul computer: node pagine.mjs  (con DATI=file.json usa annunci finti)

import fs from "node:fs";
import path from "node:path";
import { CATS, ZONES } from "./cerca.js";

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(ROOT, "_site");
const SITO = "https://brigo.ch";
const AVS_URL = "https://www.ahv-iv.ch/p/2.06.i";

// ---------- Dati di zone e categorie ----------
const ZONA = {
  bellinzonese: { nel: "nel Bellinzonese", citta: "Bellinzona", luoghi: "Bellinzona, Giubiasco, Sementina, Monte Carasso, Gudo, Camorino, Arbedo-Castione, Lumino, Sant'Antonino, Cadenazzo" },
  locarnese: { nel: "nel Locarnese e nelle valli", citta: "Locarno", luoghi: "Locarno, Muralto, Minusio, Orselina, Ascona, Losone, Tenero-Contra, Gordola, Brissago, Gambarogno, Vallemaggia, Verzasca, Centovalli, Onsernone" },
  luganese: { nel: "nel Luganese", citta: "Lugano", luoghi: "Lugano, Massagno, Paradiso, Savosa, Porza, Canobbio, Capriasca, Agno, Bioggio, Manno, Caslano, Collina d'Oro, Melide, Malcantone" },
  mendrisiotto: { nel: "nel Mendrisiotto", citta: "Mendrisio e Chiasso", luoghi: "Mendrisio, Chiasso, Balerna, Stabio, Novazzano, Coldrerio, Morbio Inferiore, Vacallo, Riva San Vitale, Castel San Pietro, Breggia" },
  trevalli: { nel: "nelle Tre Valli", citta: "Biasca", luoghi: "Biasca, Riviera, Bodio, Giornico, Faido, Airolo, Quinto, Blenio, Acquarossa, Serravalle" }
};
const CAT = {
  casa: { h: "Tuttofare e riparazioni in casa", corto: "lavori in casa",
    testo: "Montare un armadio, appendere mensole e quadri, cambiare un rubinetto o una tapparella, sistemare una porta che non chiude: sono i lavoretti per cui basta una persona capace e un paio d'ore." },
  giardino: { h: "Giardiniere, lavori in giardino e cura delle piante", corto: "lavori in giardino",
    testo: "Tagliare il prato o la siepe, potare alberi e piante, pulire le aiuole, raccogliere le foglie in autunno, spalare la neve d'inverno o annaffiare le piante mentre sei in vacanza: trova qualcuno della tua zona che lo fa al posto tuo." },
  edilizia: { h: "Muratore e piccoli lavori edili", corto: "piccoli lavori edili",
    testo: "Riparare un muretto, posare qualche piastrella, rifare un intonaco, tinteggiare una stanza o montare una parete in cartongesso. Per cantieri grandi rivolgiti a un'impresa; per i piccoli lavori basta spesso una persona con esperienza." },
  informatica: { h: "Aiuto con computer e informatica", corto: "aiuto informatico",
    testo: "Computer lento, stampante che non stampa, wifi che non arriva in camera, telefono nuovo da configurare o un televisore da collegare: qualcuno vicino a te può risolverlo in poco tempo." },
  pulizie: { h: "Pulizie di casa e appartamenti", corto: "pulizie",
    testo: "Pulizie settimanali, pulizia dei vetri, stiro, pulizia di fondo prima della riconsegna dell'appartamento: pubblica cosa ti serve e quanto offri, e scegli tu tra chi si propone." },
  traslochi: { h: "Traslochi, sgomberi e trasporto di oggetti", corto: "traslochi e trasporti",
    testo: "Un piccolo trasloco, un mobile da portare da un paese all'altro, la cantina, il garage o il solaio da svuotare, qualcosa da portare in discarica: trova chi ha un furgone o due braccia in più." },
  auto: { h: "Auto, moto e bici", corto: "lavori su auto, moto e bici",
    testo: "Cambio delle gomme, lavaggio e pulizia interna, una bici da sistemare prima della primavera o un passaggio al collaudo: piccoli aiuti per i tuoi mezzi." },
  lezioni: { h: "Ripetizioni e lezioni private", corto: "ripetizioni e lezioni",
    testo: "Ripetizioni di matematica, tedesco, francese o inglese, aiuto con i compiti, preparazione agli esami, lezioni di chitarra o pianoforte: trova chi insegna vicino a te." },
  animali: { h: "Dog sitter, pet sitter e aiuto con gli animali", corto: "aiuto con gli animali",
    testo: "Qualcuno che porti fuori il cane mentre sei al lavoro, che passi a dare da mangiare al gatto quando sei in vacanza o che si occupi dei tuoi animali per un weekend: trova una persona della tua zona di cui fidarti." },
  bambini: { h: "Babysitter e aiuto con i bambini", corto: "babysitter",
    testo: "Una babysitter per una serata fuori, qualcuno che vada a prendere i bambini a scuola o che stia con loro qualche ora il pomeriggio. Prima di affidare i tuoi figli, conosci la persona e chiedi referenze." },
  anziani: { h: "Compagnia e aiuto per anziani", corto: "aiuto per anziani",
    testo: "Compagnia per qualche ora, una passeggiata, una lettura o un aiuto nelle piccole cose di tutti i giorni per un genitore o un vicino anziano. Per le cure sanitarie rivolgiti al servizio di assistenza e cura a domicilio della tua zona." },
  commissioni: { h: "Commissioni, consegne e passaggi", corto: "commissioni e passaggi",
    testo: "Fare la spesa, ritirare un pacco o un medicamento in farmacia, portare qualcosa da un paese all'altro o dare un passaggio fino alla stazione: piccoli favori che fanno risparmiare tempo. Chi trasporta persone a pagamento in modo regolare deve avere le autorizzazioni previste." },
  eventi: { h: "Fotografi, DJ e aiuto per feste ed eventi", corto: "aiuto per feste ed eventi",
    testo: "Un fotografo per un compleanno o un battesimo, un DJ per la festa, un animatore per i bambini, qualcuno che serva ai tavoli o aiuti ad allestire la sala: trova chi rende speciale il tuo evento." },
  benessere: { h: "Personal trainer, sport e benessere", corto: "sport e benessere",
    testo: "Un personal trainer o una scheda di allenamento su misura, lezioni di yoga o di tennis, una parrucchiera o un'estetista che vengono a casa: trova chi ti aiuta a stare bene vicino a te." },
  ufficio: { h: "Aiuto d'ufficio, grafica e traduzioni", corto: "aiuto d'ufficio e grafica",
    testo: "Compilare la dichiarazione d'imposta, mettere in ordine le fatture, scrivere un curriculum, tradurre una lettera in tedesco o creare un logo e un volantino: trova chi ti dà una mano con le carte e il computer." },
  altro: { h: "Altri lavoretti e aiuti", corto: "aiuti di ogni tipo",
    testo: "Tutto quello che non sta nelle altre categorie: descrivi bene cosa ti serve e chi lo sa fare si farà avanti." }
};
const catLabel = c => (CATS.find(([k]) => k === c) || [c, "Altro"])[1];
const zonaLabel = z => (ZONES.find(([k]) => k === z) || [z, ""])[1];

// ---------- Utilità ----------
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const chf = n => "CHF " + Math.round(Number(n || 0)).toLocaleString("de-CH");
const prezzo = j => chf(j.budget) + (j.price_unit === "ora" ? "/ora" : "");
const data = d => new Date(d).toLocaleDateString("it-CH", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Zurich" });
const taglia = (s, n) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…"; };
const config = fs.readFileSync(path.join(ROOT, "config.js"), "utf8");
const SUPABASE_URL = config.match(/SUPABASE_URL\s*=\s*"([^"]+)"/)[1];
const SUPABASE_KEY = config.match(/SUPABASE_ANON_KEY\s*=\s*"([^"]+)"/)[1];
const foto = p => /^demo\//.test(p) ? `${SITO}/${p}` : `${SUPABASE_URL}/storage/v1/object/public/foto/${p.split("/").map(encodeURIComponent).join("/")}`;
const miniatura = p => foto(/_m\.jpg$/.test(p) ? p.replace(/_m\.jpg$/, "_t.jpg") : p);
const CSS_V = (fs.readFileSync(path.join(ROOT, "index.html"), "utf8").match(/styles\.css\?v=(\d+)/) || [, "1"])[1];

// ---------- Annunci aperti ----------
async function caricaAnnunci() {
  if (process.env.DATI) return JSON.parse(fs.readFileSync(process.env.DATI, "utf8"));
  const cols = "id,kind,title,cat,zone,place,description,budget,price_unit,photos,urgent,due_date,created_at,updated_at,expires_at,offer_count,demo";
  const url = `${SUPABASE_URL}/rest/v1/jobs?select=${cols}&status=eq.aperto&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&order=created_at.desc&limit=2000`;
  const r = await fetch(url, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
  if (!r.ok) throw new Error(`Supabase ha risposto ${r.status}: ${await r.text()}`);
  return r.json();
}

// ---------- Pezzi di pagina ----------
const LOGO = `<a class="logo" href="/" aria-label="Brigo.ch, vai agli annunci">Brig<svg class="nut" viewBox="0 0 24 24" aria-hidden="true"><path d="M23 12 17.5 21.5h-11L1 12l5.5-9.5h11Z" fill="var(--acc)"/><circle cx="12" cy="12" r="4.6" fill="var(--bg)"/></svg><span class="dom">.ch</span></a>`;
const STILE = `<style>
.sp h1{font-size:clamp(28px,4.6vw,42px);margin:22px 0 10px}
.sp h2{font-size:24px;margin:30px 0 12px}
.sp .lead{max-width:62ch;color:var(--mut);margin:0 0 16px}
.sp .cta{display:flex;flex-wrap:wrap;gap:10px;margin:16px 0 8px}
.crumbs{font-size:14px;color:var(--mut);margin-top:16px;display:flex;flex-wrap:wrap;gap:6px}
.crumbs a{color:inherit}
.links{display:flex;flex-wrap:wrap;gap:8px}
.links a{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:8px 14px;border:1.5px solid var(--line);border-radius:999px;text-decoration:none}
.links a:hover{border-color:var(--acc)}
.links a span{color:var(--mut);font-size:14px}
.steps{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));padding:0;list-style:none;counter-reset:s;margin:0}
.steps li{border:1.5px solid var(--line);border-radius:14px;padding:16px 18px;counter-increment:s}
.steps li::before{content:counter(s);display:inline-grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--acc);color:#fff;font-weight:800;margin-bottom:8px}
.faq details{border-bottom:1px solid var(--line);padding:12px 0}
.faq summary{font-weight:600;cursor:pointer}
.faq p{margin:8px 0 0;color:var(--mut);max-width:70ch}
.ad h1{margin-top:12px}
.ad .desc{white-space:pre-line;max-width:70ch}
.ad .gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px;margin:12px 0}
.ad .gal img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:10px;background:var(--line)}
.ad .big{font-size:30px;font-weight:800;margin:8px 0}
.stat{font-size:15px}
</style>`;

function pagina({ url, titolo, descr, corpo, indicizza = true, img = `${SITO}/og-image.jpg`, briciole = [] }) {
  const ld = briciole.length ? `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: briciole.map(([n, u], i) => ({ "@type": "ListItem", position: i + 1, name: n, item: SITO + u }))
  }).replace(/</g, "\\u003c")}</script>` : "";
  return `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titolo)}</title>
<meta name="description" content="${esc(descr)}">
${indicizza ? "" : '<meta name="robots" content="noindex,follow">\n'}<link rel="canonical" href="${SITO}${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Brigo.ch">
<meta property="og:url" content="${SITO}${url}">
<meta property="og:title" content="${esc(titolo)}">
<meta property="og:description" content="${esc(descr)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:locale" content="it_CH">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<meta name="color-scheme" content="light only">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon-192.png">
<link rel="stylesheet" href="/styles.css?v=${CSS_V}">
${STILE}
${ld}
</head>
<body>
<header class="top"><div class="wrap">${LOGO}
  <nav class="nav"><a class="btn ghost" href="/#/annunci">Tutti gli annunci</a><a class="btn p" href="/#/nuovo"><span class="lg">Pubblica annuncio</span><span class="sm">+ Pubblica</span></a></nav>
</div></header>
<main class="wrap sp">
${briciole.length > 1 ? `<nav class="crumbs" aria-label="Sei qui">${briciole.map(([n, u], i) => i < briciole.length - 1 ? `<a href="${u}">${esc(n)}</a> ›` : `<span>${esc(n)}</span>`).join(" ")}</nav>` : ""}
${corpo}
</main>
${piede()}
</body>
</html>`;
}

const piede = () => `<footer class="foot wrap">
  <p class="small"><b>Lavoretti per zona:</b> ${ZONES.map(([z, n]) => `<a href="/lavoretti/${z}/">${esc(n)}</a>`).join(" · ")}</p>
  <p class="small"><b>Per categoria:</b> ${CATS.map(([c, n]) => `<a href="/servizi/${c}/">${esc(n)}</a>`).join(" · ")}</p>
  <p class="small mut">Brigo.ch è la bacheca dei lavoretti in Ticino: mette in contatto chi cerca e chi offre un lavoro. Il pagamento si concorda direttamente tra le persone: Brigo non incassa e non trattiene nulla.</p>
  <p class="small foot-links"><a href="/#/termini">Termini e condizioni</a> · <a href="/#/privacy">Privacy</a> · <a href="mailto:info@brigo.ch">info@brigo.ch</a></p>
</footer>`;

function scheda(j) {
  const ph = (j.photos || [])[0];
  const tags = [];
  if (j.kind === "offro") tags.push(`<span class="tag offro">Offro</span>`);
  if (j.urgent) tags.push(`<span class="tag urgent">Urgente</span>`);
  const n = j.offer_count || 0, nl = j.kind === "offro" ? (n === 1 ? "richiesta" : "richieste") : (n === 1 ? "offerta" : "offerte");
  return `<article class="job ${ph ? "im" : ""}">
    <a class="jlink" href="/annuncio/${esc(j.id)}/">${ph ? `<img class="th" src="${esc(miniatura(ph))}" alt="" loading="lazy" width="84" height="84">` : ""}
      <div class="jbody"><h3>${esc(j.title)}</h3>
        <div class="meta">${tags.join("")}<span>${esc(zonaLabel(j.zone))} · ${esc(j.place)}</span><span>${esc(catLabel(j.cat))}</span><span>${n} ${nl}</span><span>${esc(data(j.created_at))}</span></div></div>
      <div class="price" style="padding-bottom:0">${esc(prezzo(j))}</div></a>
  </article>`;
}

function elenco(lista, vuoto, pubblica) {
  if (!lista.length) return `<div class="empty">${vuoto}<br><br><a class="btn p" href="${pubblica}">Pubblica il primo annuncio</a></div>`;
  return `<div class="list">${lista.slice(0, 30).map(scheda).join("")}</div>` +
    (lista.length > 30 ? `<p><a class="btn ghost" href="/#/annunci">Vedi tutti gli annunci su Brigo</a></p>` : "");
}

// Prezzi veri degli annunci (solo se ce ne sono abbastanza per dire qualcosa)
function statistica(lista, dove) {
  const righe = [];
  for (const [unit, txt] of [["totale", "per tutto il lavoro"], ["ora", "all'ora"]]) {
    const v = lista.filter(j => j.kind === "cerco" && (j.price_unit || "totale") === unit).map(j => Number(j.budget)).filter(n => n > 0).sort((a, b) => a - b);
    if (v.length < 3) continue;
    const med = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
    righe.push(`<li>${txt}: da <b>${chf(v[0])}</b> a <b>${chf(v[v.length - 1])}</b>, a metà strada <b>${chf(med)}</b> (${v.length} annunci)</li>`);
  }
  if (!righe.length) return "";
  return `<h2>Quanto offrono le persone ${esc(dove)}</h2><p class="stat mut" style="margin:0 0 6px">Prezzi degli annunci aperti adesso su Brigo, aggiornati ogni ora:</p><ul class="stat">${righe.join("")}</ul>`;
}

const COME = `<h2>Come funziona</h2><ol class="steps">
  <li><b>Pubblichi cosa ti serve</b><br><span class="mut">Scrivi il lavoro, la località e quanto offri. È gratis.</span></li>
  <li><b>Ricevi le offerte</b><br><span class="mut">Chi lo sa fare ti propone il suo prezzo. Guardi profili e recensioni.</span></li>
  <li><b>Scegli e vi accordate</b><br><span class="mut">Vi scrivete in chat e vi mettete d'accordo. Paghi direttamente la persona, con TWINT o in contanti.</span></li>
</ol>`;

const FAQ = cosa => `<h2>Domande frequenti</h2><div class="faq">
  <details><summary>Quanto costa usare Brigo?</summary><p>Niente. Pubblicare un annuncio, fare un'offerta e scrivere in chat è gratis, e Brigo non trattiene nessuna percentuale sul prezzo.</p></details>
  <details><summary>Come si paga?</summary><p>Il pagamento si concorda direttamente tra voi, di solito con TWINT o in contanti a lavoro finito. Il denaro non passa da Brigo.</p></details>
  <details><summary>Chi fa ${esc(cosa)}?</summary><p>Persone della tua zona: studenti, pensionati, gente pratica che arrotonda, ma anche professionisti e piccole ditte. Prima di scegliere puoi guardare il profilo e le recensioni lasciate da chi ha già lavorato con loro.</p></details>
  <details><summary>Se pago qualcuno per un lavoro in casa devo pensare all'AVS?</summary><p>Per i lavori domestici (pulizie, babysitter, aiuto con i compiti e simili) chi paga è di regola datore di lavoro e deve annunciare il salario alla cassa AVS, anche se è piccolo. Fanno eccezione i giovani fino a 25 anni che ricevono al massimo 750 franchi l'anno dalla stessa famiglia. Chi lavora come indipendente si occupa dei propri contributi. Trovi tutto nell'<a href="${AVS_URL}" rel="noopener">opuscolo ufficiale sul lavoro domestico</a>.</p></details>
</div>`;

// ---------- Pagine ----------
function hub(aperti) {
  const corpo = `<h1>Lavoretti in Ticino</h1>
  <p class="lead">Brigo.ch è la bacheca dei lavoretti del Ticino: chi ha bisogno pubblica il lavoro e quanto offre, chi lo sa fare propone il suo prezzo. Nel Bellinzonese, nel Locarnese, nel Luganese, nel Mendrisiotto e nelle Tre Valli.</p>
  <div class="cta"><a class="btn p" href="/#/nuovo">Pubblica un lavoretto</a><a class="btn ghost" href="/#/annunci">Guarda gli annunci</a></div>
  <h2>Scegli la tua zona</h2><div class="links">${ZONES.map(([z, n]) => `<a href="/lavoretti/${z}/">${esc(n)} <span>${aperti.filter(j => j.zone === z).length}</span></a>`).join("")}</div>
  <h2>Scegli cosa ti serve</h2><div class="links">${CATS.map(([c, n]) => `<a href="/servizi/${c}/">${esc(n)} <span>${aperti.filter(j => j.cat === c).length}</span></a>`).join("")}</div>
  <h2>Ultimi annunci</h2>${elenco(aperti, "Al momento non ci sono annunci aperti.", "/#/nuovo")}
  ${COME}${FAQ("i lavoretti su Brigo")}`;
  return pagina({ url: "/lavoretti/", titolo: "Lavoretti in Ticino: giardino, pulizie, traslochi, riparazioni | Brigo.ch",
    descr: "Lavoretti in tutto il Ticino: pubblica gratis cosa ti serve, ricevi offerte da persone della tua zona e scegli tu. Giardino, pulizie, traslochi, riparazioni e altro.",
    corpo, briciole: [["Brigo.ch", "/"], ["Lavoretti in Ticino", "/lavoretti/"]] });
}

function zona(z, aperti) {
  const Z = ZONA[z], lista = aperti.filter(j => j.zone === z), nome = zonaLabel(z);
  const corpo = `<h1>Lavoretti a ${esc(Z.citta)} e ${esc(Z.nel)}</h1>
  <p class="lead">Cerchi qualcuno per un lavoretto ${esc(Z.nel)}? Pubblica gratis cosa ti serve e quanto offri: le persone della zona ti mandano la loro offerta e scegli tu. Vale per ${esc(Z.luoghi)} e dintorni.</p>
  <div class="cta"><a class="btn p" href="/#/nuovo?zona=${z}">Pubblica un lavoretto ${esc(Z.nel)}</a></div>
  <h2>Cosa ti serve?</h2><div class="links">${CATS.map(([c, n]) => `<a href="/lavoretti/${z}/${c}/">${esc(n)} <span>${lista.filter(j => j.cat === c).length}</span></a>`).join("")}</div>
  <h2>Annunci aperti ${esc(Z.nel)}</h2>${elenco(lista, `Al momento non ci sono annunci aperti ${esc(Z.nel)}.`, `/#/nuovo?zona=${z}`)}
  ${statistica(lista, Z.nel)}${COME}${FAQ("i lavoretti " + Z.nel)}`;
  return pagina({ url: `/lavoretti/${z}/`, titolo: `Lavoretti a ${Z.citta} e ${Z.nel} | Brigo.ch`,
    descr: `Lavoretti ${Z.nel} (${taglia(Z.luoghi, 70)}): giardino, pulizie, traslochi, riparazioni. Pubblica gratis e ricevi offerte da persone della zona.`,
    corpo, briciole: [["Brigo.ch", "/"], ["Lavoretti in Ticino", "/lavoretti/"], [nome, `/lavoretti/${z}/`]] });
}

function zonaCat(z, c, aperti) {
  const Z = ZONA[z], C = CAT[c], lista = aperti.filter(j => j.zone === z && j.cat === c);
  const corpo = `<h1>${esc(C.h)} ${esc(Z.nel)}</h1>
  <p class="lead">${esc(C.testo)} Su Brigo pubblichi gratis la richiesta per ${esc(Z.citta)} e dintorni (${esc(Z.luoghi)}) e ricevi le offerte di chi abita vicino.</p>
  <div class="cta"><a class="btn p" href="/#/nuovo?cat=${c}&amp;zona=${z}">Pubblica una richiesta</a><a class="btn ghost" href="/#/nuovo?cat=${c}&amp;zona=${z}&amp;tipo=offro">Offri i tuoi servizi</a></div>
  <h2>Annunci aperti</h2>${elenco(lista, `Al momento non ci sono annunci per ${esc(C.corto)} ${esc(Z.nel)}.`, `/#/nuovo?cat=${c}&amp;zona=${z}`)}
  ${statistica(lista, Z.nel)}
  <h2>Nelle altre zone</h2><div class="links">${ZONES.filter(([k]) => k !== z).map(([k, n]) => `<a href="/lavoretti/${k}/${c}/">${esc(n)}</a>`).join("")}</div>
  ${COME}${FAQ(C.corto + " " + Z.nel)}`;
  return pagina({ url: `/lavoretti/${z}/${c}/`, titolo: `${C.h} a ${Z.citta} e ${Z.nel} | Brigo.ch`,
    descr: taglia(`${C.h} ${Z.nel}: pubblica gratis la richiesta e ricevi offerte da persone della zona. ${C.testo}`, 160),
    corpo, indicizza: lista.length > 0, briciole: [["Brigo.ch", "/"], ["Lavoretti in Ticino", "/lavoretti/"], [zonaLabel(z), `/lavoretti/${z}/`], [catLabel(c), `/lavoretti/${z}/${c}/`]] });
}

function servizio(c, aperti) {
  const C = CAT[c], lista = aperti.filter(j => j.cat === c);
  const corpo = `<h1>${esc(C.h)} in Ticino</h1>
  <p class="lead">${esc(C.testo)} Su Brigo pubblichi gratis la richiesta e ricevi le offerte di persone della tua zona, in tutto il Ticino.</p>
  <div class="cta"><a class="btn p" href="/#/nuovo?cat=${c}">Pubblica una richiesta</a></div>
  <h2>Scegli la zona</h2><div class="links">${ZONES.map(([z, n]) => `<a href="/lavoretti/${z}/${c}/">${esc(n)} <span>${lista.filter(j => j.zone === z).length}</span></a>`).join("")}</div>
  <h2>Annunci aperti in Ticino</h2>${elenco(lista, `Al momento non ci sono annunci per ${esc(C.corto)}.`, `/#/nuovo?cat=${c}`)}
  ${statistica(lista, "in Ticino")}${COME}${FAQ(C.corto)}`;
  return pagina({ url: `/servizi/${c}/`, titolo: `${C.h} in Ticino | Brigo.ch`,
    descr: taglia(`${C.h} in Ticino: pubblica gratis la richiesta e ricevi offerte da persone della tua zona. ${C.testo}`, 160),
    corpo, briciole: [["Brigo.ch", "/"], ["Lavoretti in Ticino", "/lavoretti/"], [catLabel(c), `/servizi/${c}/`]] });
}

function annuncio(j, aperti) {
  const Z = ZONA[j.zone] || { nel: "in Ticino" }, offro = j.kind === "offro";
  const simili = aperti.filter(x => x.id !== j.id && x.cat === j.cat && x.zone === j.zone).slice(0, 4);
  const tags = [`<span class="tag">${esc(catLabel(j.cat))}</span>`];
  if (offro) tags.unshift(`<span class="tag offro">Offro</span>`);
  if (j.urgent) tags.push(`<span class="tag urgent">Urgente</span>`);
  const corpo = `<article class="ad">
  <div class="tags" style="margin-top:16px">${tags.join("")}</div>
  <h1>${esc(j.title)}</h1>
  <p class="mut" style="margin:0">${esc(j.place)} · ${esc(zonaLabel(j.zone))} · pubblicato il ${esc(data(j.created_at))}${!offro && j.due_date ? ` · da fare entro il ${esc(data(j.due_date))}` : ""}</p>
  <p class="big">${esc(prezzo(j))}${j.price_unit === "ora" ? "" : ` <span class="small mut" style="font-weight:600">${offro ? "" : "offerti per tutto il lavoro"}</span>`}</p>
  ${(j.photos || []).length ? `<div class="gal">${j.photos.map((p, i) => `<img src="${esc(foto(p))}" alt="Foto ${i + 1} dell'annuncio" loading="lazy">`).join("")}</div>` : ""}
  <p class="desc">${esc(j.description)}</p>
  <div class="cta"><a class="btn p" href="/#/a/${esc(j.id)}">${offro ? "Contatta e chiedi un preventivo" : "Fai la tua offerta"}</a></div>
  <p class="small mut">${offro ? "Per scrivere a questa persona" : "Per fare un'offerta"} accedi o crea un account gratuito su Brigo.ch. Il pagamento si concorda direttamente tra voi.</p>
  </article>
  ${simili.length ? `<h2>Altri annunci simili ${esc(Z.nel)}</h2><div class="list">${simili.map(scheda).join("")}</div>` : ""}
  <p><a href="/lavoretti/${esc(j.zone)}/${esc(j.cat)}/">${esc(CAT[j.cat]?.h || catLabel(j.cat))} ${esc(Z.nel)} →</a></p>`;
  return pagina({ url: `/annuncio/${j.id}/`, titolo: `${j.title} – ${j.place} | Brigo.ch`,
    descr: taglia(`${prezzo(j)} · ${j.place}. ${j.description}`, 160),
    img: (j.photos || [])[0] ? foto(j.photos[0]) : `${SITO}/og-image.jpg`, corpo,
    briciole: [["Brigo.ch", "/"], [zonaLabel(j.zone), `/lavoretti/${j.zone}/`], [catLabel(j.cat), `/lavoretti/${j.zone}/${j.cat}/`], [taglia(j.title, 40), `/annuncio/${j.id}/`]] });
}

// ---------- Costruzione ----------
const ESCLUSI = new Set([".git", ".github", "_site", "node_modules", "supabase", "README.md", "pagine.mjs"]);
function copia(da, a) {
  fs.mkdirSync(a, { recursive: true });
  for (const e of fs.readdirSync(da, { withFileTypes: true })) {
    if (ESCLUSI.has(e.name) || e.name.startsWith(".")) continue;
    const s = path.join(da, e.name), d = path.join(a, e.name);
    e.isDirectory() ? copia(s, d) : fs.copyFileSync(s, d);
  }
}
function scrivi(url, html) {
  const dir = path.join(OUT, url);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), html);
}

const tutti = await caricaAnnunci();
const ora = Date.now();
const aperti = tutti.filter(j => !j.demo && j.status !== "chiuso" && new Date(j.expires_at).getTime() > ora && /^[0-9a-f-]{36}$/.test(j.id));
fs.rmSync(OUT, { recursive: true, force: true });
copia(ROOT, OUT);
fs.writeFileSync(path.join(OUT, ".nojekyll"), "");

const mappa = []; // [url, ultima modifica]
const oggi = new Date().toISOString().slice(0, 10);
const ultima = lista => lista.length ? lista.map(j => j.updated_at || j.created_at).sort().at(-1).slice(0, 10) : oggi;

scrivi("/lavoretti/", hub(aperti)); mappa.push(["/lavoretti/", ultima(aperti)]);
for (const [c] of CATS) { const l = aperti.filter(j => j.cat === c); scrivi(`/servizi/${c}/`, servizio(c, aperti)); mappa.push([`/servizi/${c}/`, ultima(l)]); }
for (const [z] of ZONES) {
  const lz = aperti.filter(j => j.zone === z);
  scrivi(`/lavoretti/${z}/`, zona(z, aperti)); mappa.push([`/lavoretti/${z}/`, ultima(lz)]);
  for (const [c] of CATS) {
    const l = lz.filter(j => j.cat === c);
    scrivi(`/lavoretti/${z}/${c}/`, zonaCat(z, c, aperti));
    if (l.length) mappa.push([`/lavoretti/${z}/${c}/`, ultima(l)]); // le pagine vuote non vanno a Google
  }
}
for (const j of aperti) { scrivi(`/annuncio/${j.id}/`, annuncio(j, aperti)); mappa.push([`/annuncio/${j.id}/`, (j.updated_at || j.created_at).slice(0, 10)]); }

// Pagina per gli indirizzi che non esistono più (es. annunci scaduti)
fs.writeFileSync(path.join(OUT, "404.html"), pagina({ url: "/404.html", titolo: "Pagina non trovata | Brigo.ch", descr: "Questa pagina non esiste più.", indicizza: false,
  corpo: `<h1>Questa pagina non c'è più</h1><p class="lead">Forse l'annuncio è scaduto o è già stato assegnato. Dai un'occhiata agli annunci aperti.</p><div class="cta"><a class="btn p" href="/#/annunci">Guarda gli annunci</a><a class="btn ghost" href="/lavoretti/">Lavoretti per zona</a></div>` }));

fs.writeFileSync(path.join(OUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITO}/</loc><lastmod>${ultima(aperti)}</lastmod></url>
${mappa.map(([u, d]) => `  <url><loc>${SITO}${u}</loc><lastmod>${d}</lastmod></url>`).join("\n")}
</urlset>
`);
console.log(`Fatto: ${aperti.length} annunci aperti, ${mappa.length + 1} pagine nella sitemap.`);
