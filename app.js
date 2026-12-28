// Brigo.ch — app principale
// Sito statico (GitHub Pages) con Supabase come database, login e foto.
import { createClient } from "./supabase-js.js?v=2494";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
import { CATS, ZONES, pulisci, termini, filtroRicerca, suggerisciCategoria } from "./cerca.js?v=27";

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ---------- Costanti ----------
const SORTS = [["recenti","Più recenti"],["urgenti","Urgenti prima"],["prezzo_alto","Prezzo più alto"],["prezzo_basso","Prezzo più basso"]];
const KINDS = [["","Tutti"],["cerco","Cercano aiuto"],["offro","Offrono servizi"]];
const REASONS = [["truffa","Truffa o tentativo di truffa"],["offensivo","Contenuto offensivo"],["spam","Spam o pubblicità"],["altro","Altro"]];
const NICON = { verifica: "Verifica identità", lavoro: "Lavoro", offerta: "Nuova offerta", accettata: "Offerta accettata", messaggio: "Nuovo messaggio", recensione: "Nuova recensione", controfferta: "Controproposta", ricerca: "Nuovo annuncio per te", richiesta: "Nuova richiesta" };
const JOB_COLS = "id,owner,kind,title,cat,zone,place,budget,price_unit,status,photos,offer_count,urgent,due_date,expires_at,created_at,accepted_offer,demo";

const label = (list, k, d = "") => (list.find(x => x[0] === k) || [0, d])[1];
const catName = c => label(CATS, c, "Altro");
const zoneName = z => label(ZONES, z, "");
const $ = s => document.querySelector(s);
const view = $("#view");
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Mette lo spazio dopo virgola/punto e virgola se manca ("a,b" -> "a, b"), ma non nei numeri ("1,5")
const tidy = v => String(v ?? "").replace(/([,;])(?=[^\s\d,;])/g, "$1 ");
const chf = n => "CHF " + Number(n || 0).toLocaleString("de-CH");
const price = j => chf(j.budget) + (j.price_unit === "ora" ? "<small>/ora</small>" : "");
// stato di ogni cliente negli annunci "Offro un servizio"
const STAGE = { contatto: "In contatto", proposto: "Da confermare", confermato: "Confermato", completato: "Completato" };
const stageTag = st => `<span class="tag st-${esc(st)}">${esc(STAGE[st] || st)}</span>`;
const dealWhat = (o, j) => chf(o.price) + (j?.price_unit === "ora" ? "/ora" : "") + (o.work_date ? " · " + dayLabel(o.work_date) : "");
const ago = iso => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "adesso"; if (m < 60) return m + " min fa";
  const h = Math.round(m / 60); if (h < 24) return h + " h fa";
  const d = Math.round(h / 24); return d === 1 ? "ieri" : d + " giorni fa";
};
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dayLabel = s => { if (!s) return ""; const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("it-CH", { weekday: "short", day: "numeric", month: "short" }); };
const dateLabel = iso => new Date(iso).toLocaleDateString("it-CH", { day: "numeric", month: "long", year: "numeric" });
const expired = j => j.status === "aperto" && new Date(j.expires_at).getTime() < Date.now();
const daysLeft = j => Math.ceil((new Date(j.expires_at).getTime() - Date.now()) / 86400000);
// Le immagini degli annunci di esempio stanno nella cartella demo/ del sito
// Foto nuove: "<id>_m.jpg" (grande) + "<id>_t.jpg" (miniatura leggera per liste e anteprime)
const thumbPath = path => /_m\.jpg$/.test(path) ? path.replace(/_m\.jpg$/, "_t.jpg") : path;
const withThumbs = paths => paths.flatMap(p => /_m\.jpg$/.test(p) ? [p, thumbPath(p)] : [p]);
const thumbUrl = path => photoUrl(thumbPath(path));
const photoUrl = path => /^demo\/[\w-]+\.jpg$/.test(path) ? path : sb.storage.from("foto").getPublicUrl(path).data.publicUrl;
const DEMO_TAG = `<span class="tag demo">Esempio</span>`;
// segno ✓ "Identità verificata" accanto al nome
const vMark = p => p?.id_verified_at ? `<span class="vmark" title="Identità verificata" aria-label="Identità verificata"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 12 17 20.66H7L2 12 7 3.34h10Z" fill="currentColor" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M7.6 12.3l3 3 5.8-6" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>` : "";
const stars = r => r ? `<span class="stars" aria-label="${r.avg_stars} stelle su 5">${"★".repeat(Math.round(r.avg_stars))}${"☆".repeat(5 - Math.round(r.avg_stars))}</span> <span class="small mut">(${r.n})</span>` : "";
const opts = (list, sel, first) => (first ? `<option value="">${first}</option>` : "") + list.map(([k, n]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${n}</option>`).join("");
const avatar = (p, size = 40) => p?.avatar
  ? `<img class="av" src="${esc(photoUrl(p.avatar))}" alt="" style="width:${size}px;height:${size}px">`
  : `<span class="av av-txt" aria-hidden="true" style="width:${size}px;height:${size}px;font-size:${Math.round(size * .42)}px">${esc((p?.name || "?").trim().charAt(0).toUpperCase())}</span>`;
const heart = on => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="${on ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.2 0 3.7 1.2 5.2 3 1.5-1.8 3-3 5.2-3 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21Z"/></svg>`;
function toast(t) { const p = document.createElement("div"); p.className = "toast"; p.setAttribute("role", "status"); p.textContent = t; document.body.append(p); setTimeout(() => p.remove(), 4000); }
const IT_ERR = /\b(puoi|offerta|annuncio|lavoro|foto|ricerche|prezzo|riaprire|chiudere|assegnare|controproposta|segnalazioni)\b/i;
function fail(e) { console.error(e); toast(e?.message && IT_ERR.test(e.message) ? e.message : "Qualcosa non ha funzionato. Riprova tra poco."); }

// ---------- Stato ----------
let savedFilters = {};
try { savedFilters = JSON.parse(localStorage.getItem("fixo-filtri") || "{}"); } catch {}
const S = {
  user: null, profile: null, ready: false, after: null, thread: null, photos: [], pendingName: null,
  f: { kind: savedFilters.kind || "", cat: savedFilters.cat || "", zone: savedFilters.zone || "", sort: savedFilters.sort || "recenti", q: "" },
  favs: new Set(), mineTab: "annunci"
};
const saveFilters = () => { try { localStorage.setItem("fixo-filtri", JSON.stringify({ kind: S.f.kind, cat: S.f.cat, zone: S.f.zone, sort: S.f.sort })); } catch {} };

async function loadProfile() {
  if (!S.user) return null;
  const { data } = await sb.from("profiles").select("id,name,bio,avatar,zone,email_notify,id_verified_at").eq("id", S.user.id).maybeSingle();
  return data;
}
async function loadFavs() {
  S.favs = new Set();
  if (!S.user) return;
  const { data } = await sb.from("favorites").select("job_id");
  for (const r of data || []) S.favs.add(r.job_id);
}
async function ratingsFor(ids) {
  const u = [...new Set(ids.filter(Boolean))];
  if (!u.length) return {};
  const { data } = await sb.from("user_ratings").select("*").in("user_id", u);
  return Object.fromEntries((data || []).map(r => [r.user_id, r]));
}

function needAuth() {
  if (!S.user) { S.after = location.hash; location.hash = "#/accedi"; return false; }
  if (!S.profile) { S.after = location.hash; location.hash = "#/profilo"; return false; }
  return true;
}

// ---------- Router ----------
// Contatore visite: solo totali, nessun cookie e nessun dato personale
function track(h) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    let visit = false, visitor = false, job = null;
    try { if (!sessionStorage.getItem("brigo-v")) { sessionStorage.setItem("brigo-v", "1"); visit = true; } } catch {}
    try { if (localStorage.getItem("brigo-day") !== today) { localStorage.setItem("brigo-day", today); visitor = true; } } catch {}
    const m = h.match(/^#\/a\/([0-9a-f-]{36})/);
    if (m) { try { const k = "brigo-a-" + m[1]; if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, "1"); job = m[1]; } } catch { job = m[1]; } }
    sb.rpc("track", { p_visit: visit, p_visitor: visitor, p_job: job }).then(() => {}, () => {});
  } catch {}
}

const isListHash = h => h === "#/" || h === "#" || h.startsWith("#/annunci");
async function route() {
  if (!S.ready) return;
  const h = location.hash || "#/";
  track(h);
  S.thread = null;
  if (!isListHash(h) && !h.startsWith("#/a/")) S.listBack = null;
  view.onclick = null; view.onsubmit = null; view.onchange = null;
  window.scrollTo(0, 0);
  view.dataset.page = (h.split("/")[1] || (isMobile() ? "annunci" : "home")).split("?")[0] || "home";
  setBnav(h);
  refreshBadge();
  let m;
  try {
    if (h === "#/" || h === "#") return isMobile() ? showList() : showHome();
    if (h === "#/annunci") return showList();
    // dalla home: #/annunci?zona=luganese&cat=giardino&tipo=offro&q=siepe imposta i filtri (poi l'indirizzo torna corto)
    if (h.startsWith("#/annunci?")) { filtersFromUrl(h.slice(10)); history.replaceState(null, "", location.pathname + location.search + "#/annunci"); return showList(); }
    if (h === "#/nuovo") return needAuth() && showForm(null);
    // dalle pagine per zona: #/nuovo?cat=giardino&zona=bellinzonese precompila categoria e zona
    if (h.startsWith("#/nuovo?")) { const p = new URLSearchParams(h.slice(8)); return needAuth() && showForm(null, { cat: p.get("cat"), zone: p.get("zona"), kind: p.get("tipo") }); }
    if ((m = h.match(/^#\/modifica\/([0-9a-f-]{36})$/))) return needAuth() && showForm(m[1]);
    if (h === "#/miei") return needAuth() && showMine();
    if (h === "#/preferiti") { S.mineTab = "preferiti"; return needAuth() && showMine(); }
    if (h === "#/impostazioni") return needAuth() && showMine();
    if (h === "#/notifiche") return needAuth() && showNotifs();
    if (h === "#/password") return showForgot();
    if (h === "#/codice") { const p = pendingCode(); return p ? showCode(p) : (location.hash = "#/accedi"); }
    if (h === "#/messaggi") return needAuth() && showChats();
    if ((m = h.match(/^#\/chat\/([0-9a-f-]{36})$/))) return needAuth() && showChat(m[1]);
    if (h === "#/accedi") return showLogin();
    if (h === "#/privacy") return showLegal("privacy");
    if (h === "#/termini") return showLegal("regole");
    if (h === "#/regole") { location.replace("#/termini"); return; } // vecchio indirizzo
    if (h === "#/profilo") return S.user ? showProfileEdit() : (location.hash = "#/accedi");
    if (h === "#/verifica") return needAuth() && showVerify();
    if (h === "#/admin") return needAuth() && showAdmin();
    if ((m = h.match(/^#\/a\/([0-9a-f-]{36})$/))) return showDetail(m[1]);
    if ((m = h.match(/^#\/u\/([0-9a-f-]{36})$/))) return showUser(m[1]);
    location.hash = "#/";
  } catch (e) {
    console.error(e);
    view.innerHTML = `<a class="back" href="#/annunci">← Annunci</a><div class="empty">Non è stato possibile caricare questa pagina.<br><br><button class="btn p" id="retry">Riprova</button></div>`;
    $("#retry").onclick = route;
  }
}
window.addEventListener("hashchange", route);

// Se è uscita una versione nuova del sito, ricarica (una volta sola per versione)
const APP_V = 46;
async function checkVersion() {
  try {
    const t = await (await fetch("index.html", { cache: "no-store" })).text();
    const v = +((t.match(/app\.js\?v=(\d+)/) || [])[1] || 0);
    if (v > APP_V && sessionStorage.getItem("brigo-reload") !== String(v)) { sessionStorage.setItem("brigo-reload", String(v)); location.reload(); }
  } catch {}
}
checkVersion();
try { if (sessionStorage.getItem("brigo-uscito")) { sessionStorage.removeItem("brigo-uscito"); setTimeout(() => toast("Sei uscito"), 300); } } catch {}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkVersion(); });

// ---------- Barra in basso (solo mobile) ----------
function setBnav(h) {
  const on = isListHash(h) || h.startsWith("#/a/") ? "annunci"
    : h === "#/preferiti" ? "preferiti"
    : h === "#/messaggi" || h.startsWith("#/chat/") ? "messaggi"
    : /^#\/(miei|impostazioni|profilo|accedi|codice|password|verifica|admin)/.test(h) ? "profilo"
    : h.startsWith("#/nuovo") ? "pubblica" : "";
  for (const a of document.querySelectorAll(".bnav [data-bn]")) {
    if (a.dataset.bn === on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  document.body.classList.toggle("in-chat", h.startsWith("#/chat/"));
}

// ---------- Schede annuncio ----------
function jobCard(j, extra = "") {
  const ph = (j.photos || [])[0];
  const tags = [];
  if (expired(j)) tags.push(`<span class="tag">Scaduto</span>`);
  else if (j.status === "chiuso") tags.push(`<span class="tag">Chiuso</span>`);
  else if (j.status === "pausa") tags.push(`<span class="tag">In pausa</span>`);
  else if (j.status === "assegnato") tags.push(`<span class="tag">Assegnato</span>`);
  else if (j.status === "completato") tags.push(`<span class="tag ok">Completato</span>`);
  if (j.kind === "offro") tags.push(`<span class="tag offro">Offro</span>`);
  if (j.urgent && j.status === "aperto") tags.push(`<span class="tag urgent">Urgente</span>`);
  if (j.demo) tags.unshift(DEMO_TAG);
  const n = j.offer_count, nl = j.kind === "offro" ? (n === 1 ? "richiesta" : "richieste") : (n === 1 ? "offerta" : "offerte");
  const fav = S.favs.has(j.id);
  return `<article class="job ${ph ? "im" : ""}">
    <a class="jlink" href="#/a/${esc(j.id)}">${ph ? `<img class="th" src="${esc(thumbUrl(ph))}" alt="" loading="lazy">` : ""}
      <div class="jbody"><h3>${esc(tidy(j.title))}</h3>
        <div class="meta">${extra}${tags.join("")}<span>${esc(zoneName(j.zone))} · ${esc(j.place)}</span><span>${esc(catName(j.cat))}</span>${j.due_date && j.kind === "cerco" ? `<span>Entro ${esc(dayLabel(j.due_date))}</span>` : ""}<span>${n} ${nl}</span><span>${ago(j.created_at)}</span></div></div>
      <div class="price">${price(j)}</div></a>
    <button class="fav ${fav ? "on" : ""}" data-fav="${esc(j.id)}" aria-pressed="${fav}" aria-label="${fav ? "Togli dai preferiti" : "Aggiungi ai preferiti"}">${heart(fav)}</button>
  </article>`;
}

async function toggleFav(btn) {
  if (!S.user) { S.after = location.hash; location.hash = "#/accedi"; return; }
  const id = btn.dataset.fav, on = S.favs.has(id);
  btn.disabled = true;
  const { error } = on ? await sb.from("favorites").delete().eq("job_id", id) : await sb.from("favorites").insert({ job_id: id });
  btn.disabled = false;
  if (error) return fail(error);
  on ? S.favs.delete(id) : S.favs.add(id);
  for (const b of document.querySelectorAll(`[data-fav="${CSS.escape(id)}"]`)) {
    b.classList.toggle("on", !on); b.setAttribute("aria-pressed", String(!on));
    b.setAttribute("aria-label", !on ? "Togli dai preferiti" : "Aggiungi ai preferiti");
    b.innerHTML = heart(!on) + (b.dataset.text ? `<span>${!on ? "Salvato" : "Salva"}</span>` : "");
  }
  toast(on ? "Tolto dai preferiti" : "Aggiunto ai preferiti");
}
document.addEventListener("click", e => { const b = e.target.closest("[data-fav]"); if (b) { e.preventDefault(); toggleFav(b); } });

// ---------- Lista annunci ----------
// Sotto i 768px la lista ha una grafica sua (righe compatte + pannello Filtri); il desktop resta com'era
const mobileMq = window.matchMedia("(max-width: 767px)");
const isMobile = () => mobileMq.matches;
mobileMq.addEventListener?.("change", () => { const h = location.hash || "#/"; if (S.ready && (isListHash(h) || h.startsWith("#/a/"))) { closeFilters(); route(); } });

const ICO = {
  casa: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
  edilizia: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 10h18M3 15h18M9 4v6M15 10v5M9 15v5"/>',
  giardino: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z"/><path d="M2 21c0-3 1.9-5.4 5.2-6.1"/>',
  informatica: '<rect x="4" y="5" width="16" height="11" rx="1"/><path d="M2 19h20"/>',
  pulizie: '<path d="M14 3l-3 9"/><path d="M6 12h10l2 9H4z"/><path d="M9 16v5M13 16v5"/>',
  traslochi: '<path d="M2 6h12v10H2z"/><path d="M14 9h4l3 3v4h-7"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  auto: '<path d="M5 17h14v-5l-2-5H7l-2 5z"/><path d="M3 12h18"/><circle cx="7.5" cy="17" r="1.8"/><circle cx="16.5" cy="17" r="1.8"/>',
  lezioni: '<path d="M4 19V5a2 2 0 0 1 2-2h14v14H6a2 2 0 0 0-2 2zM4 19a2 2 0 0 0 2 2h14"/>',
  animali: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
  bambini: '<path d="M9 12h.01M15 12h.01"/><path d="M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5"/><path d="M19 6.3a9 9 0 0 1 1.8 3.9 2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1"/>',
  anziani: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>',
  commissioni: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  eventi: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
  benessere: '<path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"/>',
  ufficio: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
  altro: '<path d="M3 9h18v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M8 9V6a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3"/><path d="M3 13h18M10 13v2h4v-2"/>'
};
const CAT_COL = { casa: ["#FCE9E1", "#A8380E"], edilizia: ["#FCE9E1", "#A8380E"], giardino: ["#E4F3E8", "#1C6E37"], informatica: ["#EEE9FB", "#4F35A8"], pulizie: ["#E1F4F4", "#0E6464"], traslochi: ["#E6EEFB", "#2552A8"], lezioni: ["#FFF3D6", "#7A4F00"], auto: ["#E6EEFB", "#2552A8"], animali: ["#FDEBDD", "#8A4510"], bambini: ["#FBE7EF", "#9C2457"], anziani: ["#FBE7EF", "#9C2457"], commissioni: ["#E6EEFB", "#2552A8"], eventi: ["#EEE9FB", "#4F35A8"], benessere: ["#E1F4F4", "#0E6464"], ufficio: ["#ECEFF3", "#3B4A5E"], altro: ["#F3ECE2", "#7A5A2E"] };
const svgI = (inner, w = 24) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const shortAgo = iso => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "adesso"; if (m < 60) return m + " min fa";
  const h = Math.round(m / 60); if (h < 24) return h + " h fa";
  const d = Math.round(h / 24); return d === 1 ? "ieri" : d + " g fa";
};
const shortDay = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("it-CH", { day: "numeric", month: "short" }).replace(".", ""); };

// riga compatta: quadrato 56px (foto o icona della categoria), titolo, dettagli, prezzo
function jobRow(j) {
  const ph = (j.photos || [])[0];
  const [bg, fg] = CAT_COL[j.cat] || CAT_COL.altro;
  const sq = `<span class="sqw">${ph ? `<img class="sq" src="${esc(thumbUrl(ph))}" alt="" loading="lazy">`
    : `<span class="sq" style="background:${bg};color:${fg}">${svgI(ICO[j.cat] || ICO.altro)}</span>`}${j.demo ? `<span class="sq-demo">Esempio</span>` : ""}</span>`;
  const tags = [j.kind === "offro" ? `<span class="rtag offre">Offre</span>` : `<span class="rtag cerca">Cerca</span>`];
  const urg = j.urgent && j.status === "aperto" ? `<span class="rurg">Urgente</span>` : "";
  const bits = [esc(j.place || zoneName(j.zone))];
  bits.push(j.due_date && j.kind === "cerco" ? "entro " + esc(shortDay(j.due_date)) : shortAgo(j.created_at));
  const n = j.offer_count || 0;
  if (n > 0) bits.push(n + " " + (j.kind === "offro" ? (n === 1 ? "richiesta" : "richieste") : (n === 1 ? "offerta" : "offerte")));
  return `<article class="job row"><a class="jlink rlink" href="#/a/${esc(j.id)}">${sq}
    <span class="rb"><span class="rt">${esc(tidy(j.title))}</span><span class="rm">${tags.join("")}<span class="rx">${bits.join(" · ")}</span></span></span>
    <span class="rp">${chf(j.budget)}${j.price_unit === "ora" ? "<small>/h</small>" : ""}${urg}</span></a></article>`;
}
const card = j => jobRow(j);

const MKINDS = [["", "Tutti"], ["cerco", "Cercano"], ["offro", "Offrono"]];
const icoSearch = () => svgI('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', 18);
const icoSliders = () => svgI('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>', 18);
const nFilters = () => (S.f.zone ? 1 : 0) + (S.f.cat ? 1 : 0) + (S.f.sort !== "recenti" ? 1 : 0);
function mobileBar() {
  const z = $("#m-zone"), so = $("#m-sort"), c = $("#m-fcount"), fb = $("#f-open");
  if (z) z.textContent = (S.f.zone ? zoneName(S.f.zone) : "Tutto il Ticino") + (S.f.cat ? " · " + catName(S.f.cat) : "");
  if (z) { $("#m-zlabel").textContent = z.textContent; $("#m-zbtn").setAttribute("aria-label", `Zona: ${z.textContent}. Apri la mappa`); $("#m-zbtn").classList.toggle("on", !!S.f.zone); }
  if (so) so.textContent = label(SORTS, S.f.sort, "Più recenti");
  const dt = $("#d-title"); if (dt) dt.textContent = "Lavoretti " + (NEL_ZONA[S.f.zone] || "in Ticino");
  const n = nFilters();
  if (c) { c.textContent = n; c.hidden = !n; }
  if (fb) fb.setAttribute("aria-label", n ? `Filtri, ${n} attivi` : "Filtri");
  for (const x of view.querySelectorAll(".m-chips [data-kind]")) x.setAttribute("aria-pressed", x.dataset.kind === S.f.kind);
  for (const x of view.querySelectorAll(".d-side [data-k]")) x.setAttribute("aria-pressed", S.f[x.dataset.k] === x.dataset.v);
}

function showMobileList() {
  const dchips = (key, list, first) => (first ? [["", first], ...list] : list).map(([k, n]) => `<button type="button" class="fchip" data-k="${key}" data-v="${k}" aria-pressed="${S.f[key] === k}">${n}</button>`).join("");
  view.innerHTML = `<section class="m-list">
    <div class="d-intro"><h1 id="d-title">Lavoretti in Ticino</h1><p>Pubblica cosa ti serve e quanto offri, ricevi proposte e scegli tu. Oppure offri un servizio.</p></div>
    <div class="m-grid">
    <aside class="d-side" aria-label="Filtri">
      <section><h3>Tipo di annuncio</h3><div class="f-seg" role="group" aria-label="Tipo di annuncio">${MKINDS.map(([k, n]) => `<button type="button" data-k="kind" data-v="${k}" aria-pressed="${S.f.kind === k}">${n}</button>`).join("")}</div></section>
      <section><h3>Zona</h3><div class="hexmap" role="group" aria-label="Zona">${hexes(z => `<button type="button" data-k="zone" data-v="${z}" aria-pressed="${S.f.zone === z}"`, "button")}</div><div class="f-chips"><button type="button" class="fchip" data-k="zone" data-v="" aria-pressed="${!S.f.zone}">Tutto il Ticino</button></div></section>
      <section><h3>Categoria</h3><div class="f-chips">${dchips("cat", CATS, "Tutte")}</div></section>
      <section><h3>Ordina per</h3><div class="f-chips">${dchips("sort", SORTS)}</div></section>
      <button type="button" class="btn ghost f-alert" id="d-alert">${bellPlus()}Avvisami per nuovi annunci con questi filtri</button>
    </aside>
    <div class="m-main">
    <div class="m-sticky"><label class="m-q">${icoSearch()}<input id="q" type="search" placeholder="Cerca: siepe, trasloco, PC…" aria-label="Cerca annunci" value="${esc(S.f.q)}" enterkeyhint="search"></label>
      <button class="m-fbtn" id="f-open" type="button">${icoSliders()}Filtri<span class="m-fcount" id="m-fcount" hidden>0</span></button></div>
    <div class="m-chips" role="group" aria-label="Tipo di annuncio">${KINDS.map(([k, n]) => `<button type="button" data-kind="${k}" aria-pressed="${k === S.f.kind}">${n}</button>`).join("")}</div>
    <div class="m-bar"><h1 id="m-zone"></h1><button type="button" class="m-zbtn" id="m-zbtn" aria-haspopup="dialog">${svgI('<path d="M12 2.5l4 2.3v4.6l-4 2.3-4-2.3V4.8zM7.500 12l4 2.300v4.600l-4 2.300-4-2.300v-4.600zM16.500 12l4 2.300v4.600l-4 2.300-4-2.300v-4.600z"/>', 20)}<span id="m-zlabel"></span>${svgI('<path d="M6 9l6 6 6-6"/>', 16)}</button><button type="button" id="m-sort"></button></div>
    <p class="small mut m-status" id="status">Caricamento annunci…</p>
    <div class="list m-rows" id="list"></div>
    <div class="more-wrap"><button class="btn ghost" id="more" hidden>Mostra altri annunci</button></div></div></div></section>`;
  mobileBar();
  view.querySelector(".d-side").onclick = e => {
    const b = e.target.closest("[data-k]");
    if (b) { S.f[b.dataset.k] = b.dataset.v; saveFilters(); mobileBar(); loadList(); return; }
    if (e.target.closest("#d-alert")) saveSearch();
  };
  let t;
  $("#q").addEventListener("input", e => { S.f.q = e.target.value; clearTimeout(t); t = setTimeout(loadList, 300); });
  $("#q").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });
  view.querySelector(".m-chips").onclick = e => {
    const b = e.target.closest("[data-kind]"); if (!b) return;
    S.f.kind = b.dataset.kind; saveFilters(); mobileBar(); loadList();
  };
  $("#f-open").onclick = openFilters;
  $("#m-sort").onclick = openFilters;
  $("#m-zbtn").onclick = openMap;
  $("#more").onclick = () => loadList(true);
  loadList();
  loadZoneCounts().catch(console.error);
}

// Pannello Filtri (dal basso). Le scelte valgono solo quando tocchi "Mostra annunci".
function closeFilters() { const d = $("#fsheet"); if (!d) return; d.remove(); document.body.classList.remove("noscroll"); }
function openFilters() {
  closeFilters();
  const draft = { kind: S.f.kind, zone: S.f.zone, cat: S.f.cat, sort: S.f.sort };
  const chipsOf = (key, list, first) => (first ? [["", first], ...list] : list).map(([k, n]) => `<button type="button" class="fchip" data-k="${key}" data-v="${k}" aria-pressed="${draft[key] === k}">${n}</button>`).join("");
  const d = document.createElement("div"); d.id = "fsheet"; d.className = "fsheet-bg";
  d.innerHTML = `<div class="fsheet" role="dialog" aria-modal="true" aria-labelledby="f-title">
    <div class="f-handle" aria-hidden="true"></div>
    <div class="f-head"><h2 id="f-title">Filtri</h2><button type="button" class="f-x" data-f="close" aria-label="Chiudi">${svgI('<path d="M6 6l12 12M18 6L6 18"/>', 22)}</button></div>
    <div class="f-body">
      <section><h3>Tipo di annuncio</h3><div class="f-seg" role="group" aria-label="Tipo di annuncio">${MKINDS.map(([k, n]) => `<button type="button" data-k="kind" data-v="${k}" aria-pressed="${draft.kind === k}">${n}</button>`).join("")}</div></section>
      <section><h3>Zona</h3><div class="f-chips">${chipsOf("zone", ZONES, "Tutto il Ticino")}</div></section>
      <section><h3>Categoria</h3><div class="f-chips">${chipsOf("cat", CATS, "Tutte")}</div></section>
      <section><h3>Ordina per</h3><div class="f-chips">${chipsOf("sort", SORTS)}</div></section>
      <button type="button" class="btn ghost f-alert" data-f="alert">${bellPlus()}Avvisami per nuovi annunci con questi filtri</button>
    </div>
    <div class="f-foot"><button type="button" class="f-reset" data-f="reset">Azzera</button><button type="button" class="f-go" data-f="go">Mostra annunci</button></div>
  </div>`;
  const sync = () => { for (const b of d.querySelectorAll("[data-k]")) b.setAttribute("aria-pressed", draft[b.dataset.k] === b.dataset.v); };
  const apply = () => { Object.assign(S.f, draft); saveFilters(); mobileBar(); loadList(); };
  d.addEventListener("click", e => {
    if (e.target === d) return closeFilters();
    const b = e.target.closest("[data-k],[data-f]"); if (!b) return;
    if (b.dataset.k) { draft[b.dataset.k] = b.dataset.v; return sync(); }
    const f = b.dataset.f;
    if (f === "close") closeFilters();
    else if (f === "reset") { Object.assign(draft, { kind: "", zone: "", cat: "", sort: "recenti" }); sync(); }
    else if (f === "go") { apply(); closeFilters(); window.scrollTo(0, 0); }
    else if (f === "alert") { apply(); closeFilters(); saveSearch(); }
  });
  d.addEventListener("keydown", e => { if (e.key === "Escape") closeFilters(); });
  document.body.append(d); document.body.classList.add("noscroll");
  d.querySelector(".f-go").focus({ preventScroll: true });
}

// Telefono: mappa delle zone, si apre dal tasto "Tutto il Ticino". Tocchi una zona e la lista si filtra.
function openMap() {
  closeFilters();
  const d = document.createElement("div"); d.id = "fsheet"; d.className = "fsheet-bg";
  d.innerHTML = `<div class="fsheet" role="dialog" aria-modal="true" aria-labelledby="map-title">
    <div class="f-handle" aria-hidden="true"></div>
    <div class="f-head"><h2 id="map-title">Scegli la zona</h2><button type="button" class="f-x" data-f="close" aria-label="Chiudi">${svgI('<path d="M6 6l12 12M18 6L6 18"/>', 22)}</button></div>
    <div class="map-body"><div class="hexmap">${hexes(z => `<button type="button" data-z="${z}" aria-pressed="${S.f.zone === z}"`, "button")}</div>
      <button type="button" class="map-all" data-z="" aria-pressed="${!S.f.zone}">Tutto il Ticino</button></div>
  </div>`;
  const chiudi = () => { closeFilters(); $("#m-zbtn")?.focus({ preventScroll: true }); };
  d.addEventListener("click", e => {
    const b = e.target.closest("[data-z]");
    if (b) { S.f.zone = b.dataset.z; saveFilters(); mobileBar(); loadList(); chiudi(); window.scrollTo(0, 0); }
    else if (e.target === d || e.target.closest("[data-f]")) chiudi();
  });
  d.addEventListener("keydown", e => { if (e.key === "Escape") chiudi(); });
  document.body.append(d); document.body.classList.add("noscroll");
  d.querySelector(".f-x").focus({ preventScroll: true });
  loadZoneCounts().catch(console.error);
}

function showList() {
  return showMobileList();
  view.innerHTML = `<section>
    <div class="intro"><h1>Hai un lavoretto da fare? Chi lo sa fare ti fa un'offerta.</h1>
    <p>Pubblichi cosa ti serve e quanto offri, ricevi proposte, scegli tu. Oppure offri tu un servizio.</p></div>
    <div class="seg" role="group" aria-label="Tipo di annuncio">${KINDS.map(([k, n]) => `<button data-kind="${k}" aria-pressed="${k === S.f.kind}">${n}</button>`).join("")}</div>
    <div class="search"><input id="q" type="search" placeholder="Cerca: finestra, siepe, computer…" aria-label="Cerca annunci" value="${esc(S.f.q)}"></div>
    <div class="filters">
      <label>Zona<select id="f-zone">${opts(ZONES, S.f.zone, "Tutto il Ticino")}</select></label>
      <label>Ordina<select id="f-sort">${opts(SORTS, S.f.sort)}</select></label>
    </div>
    <div class="chips" role="group" aria-label="Categorie">${[["", "Tutte"], ...CATS].map(([k, n]) => `<button class="chip" data-cat="${k}" aria-pressed="${k === S.f.cat}">${n}</button>`).join("")}</div>
    <div class="listbar"><p class="small mut" id="status">Caricamento annunci…</p><button class="btn ghost" id="alert-btn">${bellPlus()}Avvisami</button></div>
    <div class="list" id="list"></div>
    <div class="more-wrap"><button class="btn ghost" id="more" hidden>Mostra altri annunci</button></div></section>`;
  let t;
  $("#q").addEventListener("input", e => { S.f.q = e.target.value; clearTimeout(t); t = setTimeout(loadList, 300); });
  $("#f-zone").onchange = e => { S.f.zone = e.target.value; saveFilters(); loadList(); };
  $("#f-sort").onchange = e => { S.f.sort = e.target.value; saveFilters(); loadList(); };
  view.querySelector(".seg").onclick = e => {
    const b = e.target.closest("[data-kind]"); if (!b) return;
    S.f.kind = b.dataset.kind; saveFilters();
    for (const x of view.querySelectorAll("[data-kind]")) x.setAttribute("aria-pressed", x.dataset.kind === S.f.kind);
    loadList();
  };
  view.querySelector(".chips").onclick = e => {
    const b = e.target.closest(".chip"); if (!b) return;
    S.f.cat = b.dataset.cat; saveFilters();
    for (const c of view.querySelectorAll(".chip")) c.setAttribute("aria-pressed", c.dataset.cat === S.f.cat);
    loadList();
  };
  $("#alert-btn").onclick = saveSearch;
  $("#more").onclick = () => loadList(true);
  loadList();
}
const bellPlus = () => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`;
const cleanQ = pulisci;

let listReq = 0;
const PAGE = 20;
const listKey = () => JSON.stringify([S.f.kind, S.f.cat, S.f.zone, S.f.sort, cleanQ(S.f.q)]);
// carica gli annunci a gruppi di 20; "more" = aggiungi il gruppo successivo
async function loadList(more = false) {
  const my = ++listReq, list = $("#list"), btn = $("#more");
  if (!list) return;
  let from = more ? list.querySelectorAll(".job").length : 0, count = PAGE;
  const back = !more && S.listBack && S.listBack.key === listKey() ? S.listBack : null;
  S.listBack = null;
  if (back) count = Math.max(PAGE, back.n);
  let q = sb.from("jobs").select(JOB_COLS).eq("status", "aperto").gt("expires_at", new Date().toISOString());
  if (S.f.kind) q = q.eq("kind", S.f.kind);
  if (S.f.cat) q = q.eq("cat", S.f.cat);
  if (S.f.zone) q = q.eq("zone", S.f.zone);
  const term = cleanQ(S.f.q);
  const filtro = filtroRicerca(termini(term)); // parole separate, plurali e sinonimi (vedi cerca.js)
  if (filtro) q = q.or(filtro);
  if (S.f.sort === "prezzo_alto") q = q.order("budget", { ascending: false });
  else if (S.f.sort === "prezzo_basso") q = q.order("budget", { ascending: true });
  else if (S.f.sort === "urgenti") q = q.order("urgent", { ascending: false }).order("due_date", { ascending: true, nullsFirst: false });
  q = q.order("created_at", { ascending: false }).order("id", { ascending: true }).range(from, from + count); // uno in più per sapere se ce ne sono altri
  if (btn && more) { btn.disabled = true; btn.textContent = "Carico…"; }
  const { data, error } = await q;
  if (my !== listReq || !$("#list")) return;
  if (btn) { btn.disabled = false; btn.textContent = "Mostra altri annunci"; }
  if (error) {
    console.error(error);
    if (more) toast("Non riesco a caricare altri annunci. Riprova.");
    else { $("#status").textContent = "Non riesco a caricare gli annunci. Riprova più tardi."; list.innerHTML = ""; if (btn) btn.hidden = true; }
    return;
  }
  const hasMore = data.length > count, rows = data.slice(0, count);
  $("#status").textContent = "";
  if (more) list.insertAdjacentHTML("beforeend", rows.map(card).join(""));
  else list.innerHTML = rows.length ? rows.map(card).join("")
    : S.f.zone && !S.f.kind && !S.f.cat && !filtro ? `<div class="empty"><b>${esc(NEL_ZONA[S.f.zone].replace(/^n/, "N"))} non ci sono ancora annunci: il primo può essere il tuo.</b><br>Pubblicare è gratis.<br><br><a class="btn p" href="#/nuovo?zona=${esc(S.f.zone)}">Pubblica un annuncio</a></div>`
    : `<div class="empty">Nessun annuncio con questi filtri.<br>${isMobile() ? "In <b>Filtri</b> puoi chiedere di essere avvisato" : "Con <b>Avvisami</b>, a sinistra, ti avvisiamo"} quando ne arriva uno.<br><br><a class="btn p" href="#/nuovo">Pubblica un annuncio</a></div>`;
  if (btn) btn.hidden = !hasMore;
  list.onclick = e => { if (e.target.closest("a.jlink")) S.listBack = { key: listKey(), n: list.querySelectorAll(".job").length, y: window.scrollY }; };
  if (back) requestAnimationFrame(() => window.scrollTo(0, back.y));
}

async function saveSearch() {
  if (!needAuth()) return;
  const term = cleanQ(S.f.q).slice(0, 60);
  if (!S.f.kind && !S.f.cat && !S.f.zone && !term) { toast("Scegli prima una zona, una categoria o scrivi cosa cerchi"); return; }
  const terms = termini(term);
  const { error } = await sb.from("saved_searches").insert({ kind: S.f.kind || null, cat: S.f.cat || null, zone: S.f.zone || null, q: term || null, terms: terms.length ? terms : null });
  if (error) return fail(error);
  toast("Fatto! Ti avvisiamo sulla campanella quando arriva un annuncio così");
}
const searchLabel = s => [s.kind ? label(KINDS, s.kind) : "", s.cat ? catName(s.cat) : "", s.zone ? zoneName(s.zone) : "", s.q ? `«${s.q}»` : ""].filter(Boolean).join(" · ");

// ---------- Home del computer: ricerca, mappa delle zone, ultimi annunci ----------
// Sul telefono la home resta la lista degli annunci.
const NEL_ZONA = { bellinzonese: "nel Bellinzonese", locarnese: "nel Locarnese e nelle valli", luganese: "nel Luganese", mendrisiotto: "nel Mendrisiotto", trevalli: "nelle Tre Valli" };
const HEX = [["trevalli", "Tre Valli"], ["locarnese", "Locarnese"], ["bellinzonese", "Bellinzonese"], ["luganese", "Luganese"], ["mendrisiotto", "Mendrisiotto"]]; // da nord a sud
const zoneN = z => S.zoneN && S.zoneN[z] != null ? S.zoneN[z] : "";
// gli esagoni: "apri" scrive l'inizio del tag (link nella home, pulsante nei filtri)
const hexes = (apri, tag) => HEX.map(([z, n]) => `${apri(z)} class="hex hx-${z}${zoneN(z) === 0 ? " zero" : ""}" data-hex="${z}"><b>${zoneN(z)}</b><span>${n}</span></${tag}>`).join("");
const openJobs = cols => sb.from("jobs").select(...cols).eq("status", "aperto").gt("expires_at", new Date().toISOString());
async function loadZoneCounts() {
  const res = await Promise.all(HEX.map(([z]) => openJobs(["id", { count: "exact", head: true }]).eq("zone", z)));
  if (res.some(r => r.error || r.count == null)) { console.error("conteggio zone", res.find(r => r.error)?.error); return; }
  S.zoneN = Object.fromEntries(HEX.map(([z], i) => [z, res[i].count]));
  for (const el of document.querySelectorAll("[data-hex]")) {
    const n = S.zoneN[el.dataset.hex];
    el.querySelector("b").textContent = n; el.classList.toggle("zero", n === 0);
    el.setAttribute("aria-label", `${zoneName(el.dataset.hex)}, ${n} ${n === 1 ? "annuncio" : "annunci"}`);
  }
}
function filtersFromUrl(qs) {
  const p = new URLSearchParams(qs), ok = (list, v) => list.some(x => x[0] === v) ? v : "";
  Object.assign(S.f, { kind: ok(KINDS, p.get("tipo")), cat: ok(CATS, p.get("cat")), zone: ok(ZONES, p.get("zona")), sort: "recenti", q: (p.get("q") || "").slice(0, 80) });
  S.listBack = null; saveFilters();
}
const HOME_CATS = ["casa", "giardino", "pulizie", "traslochi", "edilizia", "animali", "auto"];
function homeWant(j) {
  const n = j.offer_count || 0;
  return `<a class="hw" href="#/a/${esc(j.id)}"><span class="hw-p">${price(j)}</span><h3>${esc(tidy(j.title))}</h3><span class="hw-m">${esc(j.place)}, ${esc(zoneName(j.zone))}</span>
    <span class="hw-o">${j.urgent ? "Urgente · " : ""}${n ? n + (n === 1 ? " offerta ricevuta" : " offerte ricevute") : "Ancora nessuna offerta"}</span></a>`;
}
function homeOffer(j) {
  const ph = (j.photos || [])[0], [bg, fg] = CAT_COL[j.cat] || CAT_COL.altro;
  return `<a class="ho" href="#/a/${esc(j.id)}">${ph ? `<img class="ho-i" src="${esc(thumbUrl(ph))}" alt="" loading="lazy">` : `<span class="ho-i" style="background:${bg};color:${fg}">${svgI(ICO[j.cat] || ICO.altro, 44)}</span>`}
    <span class="ho-b"><h3>${esc(tidy(j.title))}</h3><span class="ho-m">${esc(j.place)}</span><span class="ho-p">${price(j)}</span></span></a>`;
}
async function showHome() {
  const testi = { offro: ["Montare un mobile, tagliare la siepe…", "Trova chi lo fa"], cerco: ["Giardino, traslochi, animali…", "Trova lavoretti"] };
  let tipo = "offro"; // chi ha bisogno di aiuto guarda chi offre un servizio, e viceversa
  view.innerHTML = `<div class="hm">
    <section class="hm-hero"><div class="hm-in">
      <div class="hm-l"><h1>Hai un lavoretto da fare?</h1>
        <p>Chi lo sa fare ti fa un'offerta. In tutto il Ticino, gratis e senza commissioni.</p>
        <div class="hm-tabs" role="group" aria-label="Cosa vuoi fare"><button type="button" data-t="offro" aria-pressed="true">Mi serve aiuto</button><button type="button" data-t="cerco" aria-pressed="false">Cerco lavoretti</button></div>
        <form class="hm-f" id="hm-f"><label><b>Cosa?</b><input id="hm-q" type="search" maxlength="80" autocomplete="off" placeholder="${testi.offro[0]}"></label><button type="submit">${testi.offro[1]}</button></form></div>
      <nav class="hm-map" aria-label="Annunci per zona"><div class="hexmap">${hexes(z => `<a href="#/annunci?zona=${z}"`, "a")}<p>Tocca la tua zona e vedi gli annunci</p></div></nav>
    </div></section>
    <section class="hm-sec hm-cats" aria-label="Categorie">${HOME_CATS.map(c => `<a href="#/annunci?cat=${c}">${svgI(ICO[c], 30)}<span>${esc(catName(c))}</span></a>`).join("")}<a href="#/annunci?">${svgI('<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>', 30)}<span>Tutte le categorie</span></a></section>
    <div id="hm-lists"><p class="hm-sec mut">Caricamento annunci…</p></div>
    <section class="hm-how"><div><div><h3>Pubblichi cosa ti serve</h3><p>Scrivi il lavoro, la località e quanto offri. È gratis.</p></div>
      <div><h3>Ricevi le offerte</h3><p>Chi lo sa fare ti propone il suo prezzo. Guardi profili e recensioni.</p></div>
      <div><h3>Scegli e vi accordate</h3><p>Vi scrivete in chat e paghi direttamente la persona. Brigo non trattiene nulla.</p></div></div></section>
  </div>`;
  view.querySelector(".hm-tabs").onclick = e => {
    const b = e.target.closest("[data-t]"); if (!b) return;
    tipo = b.dataset.t;
    for (const x of view.querySelectorAll(".hm-tabs button")) x.setAttribute("aria-pressed", String(x === b));
    $("#hm-q").placeholder = testi[tipo][0]; view.querySelector(".hm-f button").textContent = testi[tipo][1];
  };
  $("#hm-f").onsubmit = e => { e.preventDefault(); location.hash = "#/annunci?" + new URLSearchParams({ tipo, q: $("#hm-q").value.trim() }); };
  loadZoneCounts().catch(console.error);
  const box = $("#hm-lists"), ultimi = (kind, n) => openJobs([JOB_COLS]).eq("kind", kind).order("created_at", { ascending: false }).limit(n);
  const [w, o] = await Promise.all([ultimi("cerco", 3), ultimi("offro", 8)]);
  if (!box.isConnected) return;
  if (w.error || o.error) { console.error(w.error || o.error); box.innerHTML = `<p class="hm-sec mut">Non riesco a caricare gli annunci. Riprova più tardi.</p>`; return; }
  const blocco = (titolo, link, testo, cls, righe) => righe.length ? `<section class="hm-sec"><div class="hm-h"><h2>${titolo}</h2><a href="${link}">${testo}</a></div><div class="${cls}">${righe.join("")}</div></section>` : "";
  box.innerHTML = blocco("Cercano una mano", "#/annunci?tipo=cerco", "Vedi tutte le richieste", "hm-w", w.data.map(homeWant))
    + blocco("Offrono un servizio", "#/annunci?tipo=offro", "Vedi tutti i servizi", "hm-o", o.data.map(homeOffer));
}

// ---------- Dettaglio annuncio ----------
async function showDetail(id) {
  view.innerHTML = `<a class="back" href="#/annunci">← Annunci</a><p class="mut">Caricamento…</p>`;
  const { data: j, error } = await sb.from("jobs").select("*, profiles!jobs_owner_fkey(id,name,avatar,id_verified_at)").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!j) { view.innerHTML = `<a class="back" href="#/annunci">← Annunci</a><div class="empty">Questo annuncio non c'è più.</div>`; return; }

  const me = S.user?.id, mine = me && j.owner === me, offro = j.kind === "offro", exp = expired(j);
  let offers = [];
  if (me) {
    const r = await sb.from("offers").select("*, profiles!offers_by_user_fkey(id,name,avatar,id_verified_at)").eq("job_id", id).order("price");
    if (r.error) throw r.error;
    offers = r.data;
  }
  const { data: revData } = await sb.from("reviews").select("id,offer_id,stars,body,created_at,profiles!reviews_from_user_fkey(id,name,avatar)").eq("job_id", id).order("created_at", { ascending: false });
  const revs = revData || [];
  const rev = !offro && revs.length > 0;
  const revAvg = revs.length ? revs.reduce((t, r) => t + r.stars, 0) / revs.length : 0;
  const R = await ratingsFor([j.owner, ...offers.map(o => o.by_user)]);
  const acc = offers.find(o => o.id === j.accepted_offer);
  const myOffer = offers.find(o => o.by_user === me);
  const owner = j.profiles || { name: "Utente" };
  const fav = S.favs.has(j.id);

  const tags = [];
  if (exp) tags.push(`<span class="tag">Scaduto</span>`);
  else tags.push({ aperto: `<span class="tag open">Aperto</span>`, assegnato: `<span class="tag">Assegnato</span>`, completato: `<span class="tag ok">Completato</span>`, chiuso: `<span class="tag">Chiuso</span>`, pausa: `<span class="tag">In pausa</span>` }[j.status] || "");
  if (offro) tags.push(`<span class="tag offro">Offro un servizio</span>`);
  if (j.urgent && j.status === "aperto") tags.push(`<span class="tag urgent">Urgente</span>`);
  if (j.demo) tags.unshift(DEMO_TAG);

  const headH = `<div class="d-head"><div><div class="tags">${tags.join("")}</div><h2>${esc(tidy(j.title))}</h2></div>
    <div class="d-price"><div class="small mut">${offro ? "tariffa" : "offre"}</div><div class="price">${price(j)}</div></div></div>`;
  const galH = (j.photos || []).length ? `<div class="gal">${j.photos.map((p, i) => `<button data-zoom="${esc(photoUrl(p))}" aria-label="Ingrandisci foto ${i + 1}"><img src="${esc(photoUrl(p))}" alt="Foto ${i + 1} dell'annuncio" loading="${i ? "lazy" : "eager"}"></button>`).join("")}</div>` : "";
  const bodyH = `<p class="d-body">${esc(tidy(j.description))}</p>
  <div class="facts">
    <span><b>Dove:</b> ${esc(j.place)}, ${esc(zoneName(j.zone))}</span>
    <span><b>Categoria:</b> ${esc(catName(j.cat))}</span>
    ${j.due_date && !offro ? `<span><b>Entro:</b> ${esc(dayLabel(j.due_date))}</span>` : ""}
    ${offro && revs.length ? `<span><b>Recensioni:</b> ${stars({ avg_stars: revAvg, n: revs.length })} ${revAvg.toFixed(1)}</span>` : ""}
  </div>`;
  const revH = offro ? `<h3 class="sec">Recensioni${revs.length ? ` <span class="rev-sum">${stars({ avg_stars: revAvg, n: revs.length })} <b>${revAvg.toFixed(1)}</b></span>` : ""}</h3>`
    + (revs.length ? `<div class="reviews">${revs.map(r => `<div class="review"><div><span class="stars">${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)}</span> <span class="small mut">${esc(r.profiles?.name || "Utente")} · ${ago(r.created_at)}</span></div>${r.body ? `<p>${esc(r.body)}</p>` : ""}</div>`).join("")}</div>`
      : `<p class="mut">Ancora nessuna recensione per questo servizio. Le lasciano i clienti dopo un lavoro confermato e completato.</p>`) : "";
  const personH = `<a class="person" href="#/u/${esc(j.owner)}">${avatar(owner, 44)}<span><b>${esc(owner.name)}</b>${vMark(owner)} ${stars(R[j.owner])}<br><span class="small mut">Pubblicato ${ago(j.created_at)}${j.updated_at ? " · modificato " + ago(j.updated_at) : ""}</span></span></a>`;
  const actionsH = `<div class="d-actions"><button class="btn ghost fav-btn ${fav ? "on" : ""}" data-fav="${esc(j.id)}" data-text="1" aria-pressed="${fav}" aria-label="${fav ? "Togli dai preferiti" : "Aggiungi ai preferiti"}">${heart(fav)}<span>${fav ? "Salvato" : "Salva"}</span></button>
    <button class="btn ghost" data-act="share">Condividi</button></div>`;
  let h = "";

  if (mine) {
    const left = daysLeft(j);
    h += `<div class="box owner-box"><h3>Il tuo annuncio</h3>
      <p class="small mut" style="margin:0 0 10px">${j.status === "aperto" ? (exp ? "È scaduto e non compare più tra gli annunci." : `Visibile ancora ${left} ${left === 1 ? "giorno" : "giorni"}.`)
        : j.status === "chiuso" ? "L'hai chiuso: non compare tra gli annunci." + (offro ? " Le chat con i clienti restano attive." : "")
        : j.status === "pausa" ? "È in pausa: non compare tra gli annunci e nessuno nuovo può scriverti. Le chat con i clienti restano attive." : ""}
        ${offro && j.status === "aperto" && !exp ? " Accettare un cliente non chiude l'annuncio: resta visibile per i prossimi." : ""}</p>
      <div class="row-btns">
        ${j.status === "aperto" ? `<a class="btn" href="#/modifica/${esc(j.id)}">Modifica</a>` : ""}
        ${j.status === "aperto" && (exp || left <= 7) ? `<button class="btn p" data-act="renew">Rinnova 30 giorni</button>` : ""}
        ${j.status === "pausa" ? `<button class="btn p" data-act="resume">Riattiva</button>` : ""}
        ${offro && j.status === "aperto" ? `<button class="btn" data-act="pause">Metti in pausa</button>` : ""}
        ${j.status === "aperto" || j.status === "pausa" ? `<button class="btn" data-act="close">Chiudi annuncio</button>` : ""}
        ${j.status === "chiuso" ? `<button class="btn p" data-act="reopen">Riapri</button>` : ""}
        <button class="btn" data-act="delete">Elimina</button>
      </div></div>`;
    if (acc) {
      h += `<div class="box hl"><h3>Hai scelto ${esc(acc.profiles?.name)} per ${chf(acc.price)}</h3>
        <p style="margin:0 0 12px">Accordatevi in chat su giorno, ora e come pagare.</p>
        ${j.status === "assegnato" ? `<button class="btn p" data-act="done">Lavoro completato</button>` : ""}</div>`;
      if (j.status === "completato" && !rev) h += reviewForm(acc.profiles?.name, acc.id);
      h += chatBox(acc, acc.profiles?.name);
    }
    h += `<div class="box"><h3>${offro ? "I tuoi clienti" : "Offerte ricevute"} (${offers.length})</h3>${offro && offers.length ? `<p class="small mut" style="margin:0 0 6px">Prezzo e giorno li confermate in chat con «Conferma lavoro». Dopo il lavoro il cliente può lasciarti una recensione.</p>` : ""}${offers.length ? offers.map(o => offerRow(o, j, R)).join("")
      : `<p class="mut" style="margin:0">${offro ? "Ancora nessuno ti ha scritto." : "Ancora nessuna offerta."}</p>`}</div>`;
  } else if (myOffer) {
    const won = j.accepted_offer === myOffer.id;
    h += `<div class="box ${won || (offro && myOffer.stage !== "contatto") ? "hl" : ""}">`;
    if (offro) {
      const reviewed = revs.some(r => r.offer_id === myOffer.id), st = myOffer.stage;
      h += st === "contatto" ? `<h3>Sei in contatto con ${esc(owner.name)}</h3><p style="margin:0">Chiedete tutto in chat. Quando siete d'accordo, uno di voi tocca <b>Conferma lavoro</b> nella chat, con prezzo e giorno.</p>`
        : st === "proposto" ? `<h3>Lavoro da confermare: ${esc(dealWhat(myOffer, j))}</h3><p style="margin:0">${myOffer.proposed_by === me ? `In attesa che ${esc(owner.name)} confermi.` : `${esc(owner.name)} ti propone questo lavoro: confermalo nella chat.`}</p>`
        : st === "confermato" ? `<h3>Lavoro confermato: ${esc(dealWhat(myOffer, j))}</h3><p style="margin:0">Quando è fatto, segnatelo come completato nella chat: poi potrai lasciare una recensione.</p>`
        : `<h3>Lavoro completato</h3><p style="margin:0">${reviewed ? "Grazie per la recensione!" : `Com'è andata con ${esc(owner.name)}? Lascia una recensione qui sotto.`}</p>`;
      h += `</div>`;
      if (st === "completato" && !reviewed) h += reviewForm(owner.name, myOffer.id);
      h += chatBox(myOffer, owner.name);
    } else if (myOffer.price == null) {
      h += `<h3>Hai scritto a ${esc(owner.name)}</h3><p style="margin:0 0 12px">Quando hai le informazioni che ti servono, fai la tua offerta.</p>`
        + (j.status === "aperto" && !exp ? `<form class="f inline" data-form="reprice" data-offer="${esc(myOffer.id)}"><label>Il tuo prezzo (CHF)<input name="price" type="number" inputmode="numeric" min="1" max="100000" required value="${Number(j.budget) || ""}"></label><button class="btn p" type="submit">Invia offerta</button></form>` : "");
    } else {
      h += `<h3>${won ? `${esc(owner.name)} ha scelto la tua offerta!` : "La tua offerta"}: ${chf(myOffer.price)}</h3>
      <p style="margin:0">${won ? `Accordatevi in chat su quando venire e su come pagare: lo decidete tra voi.`
        : j.status === "aperto" ? `In attesa di risposta. Puoi scrivere a ${esc(owner.name)} qui sotto.` : "Il cliente ha scelto un'altra offerta o ha chiuso l'annuncio."}</p>`;
      if (myOffer.counter_price && j.status === "aperto") h += `<div class="counter"><p><b>${esc(owner.name)} ti propone ${chf(myOffer.counter_price)}</b> invece di ${chf(myOffer.price)}.</p>
        <div class="row-btns"><button class="btn p" data-act="counter-yes" data-offer="${esc(myOffer.id)}" data-price="${myOffer.counter_price}">Accetta ${chf(myOffer.counter_price)}</button><button class="btn" data-act="counter-no" data-offer="${esc(myOffer.id)}">Rifiuta</button></div></div>`;
      if (j.status === "aperto" && !exp) h += `<details class="more"><summary>Cambia o ritira la tua offerta</summary>
        <form class="f inline" data-form="reprice" data-offer="${esc(myOffer.id)}"><label>Nuovo prezzo (CHF)<input name="price" type="number" inputmode="numeric" min="1" max="100000" required value="${myOffer.price}"></label><button class="btn" type="submit">Aggiorna</button></form>
        <p style="margin:12px 0 0"><button class="btn" data-act="withdraw" data-offer="${esc(myOffer.id)}">Ritira offerta</button></p></details>`;
    }
    if (!offro) h += `</div>` + chatBox(myOffer, owner.name);
  } else if (j.demo && !mine) {
    h += `<div class="box demo-box"><h3>Annuncio di esempio</h3><p style="margin:0">Questo annuncio serve a mostrare come funziona Brigo, quindi non si possono fare offerte. Pubblica il tuo o cerca tra gli altri annunci.</p><p style="margin:12px 0 0"><a class="btn p" href="#/nuovo">Pubblica un annuncio</a></p></div>`;
  } else if (j.status === "aperto" && !exp) {
    if (!me) h += `<div class="box hl"><h3>${offro ? "Ti serve questo servizio?" : "Lo sai fare?"}</h3><p style="margin:0 0 12px">${offro ? `Accedi per scrivere a ${esc(owner.name)}: chiedi disponibilità e prezzi, senza impegno.` : `Accedi per fare un'offerta o una domanda a ${esc(owner.name)}.`}</p><a class="btn p" href="#/accedi" data-after="#/a/${esc(j.id)}">Accedi o crea un account</a></div>`;
    else if (offro) h += `<div class="box hl"><h3>Scrivi a ${esc(owner.name)}</h3>
        <p class="small mut" style="margin:0 0 10px">Senza impegno: chiedi disponibilità, prezzi o dettagli. Il lavoro lo confermate poi in chat.</p>
        <form class="f" data-form="ask"><label>Messaggio<textarea name="message" required maxlength="600" placeholder="${j.cat === "animali" ? "Es. Ti occupi anche di gatti? Saresti libero il 3 gennaio?" : "Es. Fai anche questo lavoro? Quando saresti libero?"}"></textarea></label>
        <div><button class="btn p" type="submit">${chatIcon()}Invia messaggio</button></div></form></div>`;
    else h += `<div class="box hl"><h3>Lo sai fare? Fai un'offerta</h3><form class="f" data-form="offer">
        <label>Il tuo prezzo (CHF)<input name="price" type="number" inputmode="numeric" min="1" max="100000" required value="${Number(j.budget) || ""}"></label>
        <label>Messaggio<textarea name="message" maxlength="600" placeholder="Esperienza, quando puoi venire, se porti tu il materiale…"></textarea></label>
        <div><button class="btn p" type="submit">Invia offerta</button></div></form>
        <details class="more"><summary>Prima vuoi fare una domanda a ${esc(owner.name)}?</summary><form class="f" data-form="ask" style="margin-top:10px">
        <label>Domanda<textarea name="message" required maxlength="600" placeholder="Es. Di che marca è? Al che piano?"></textarea></label>
        <div><button class="btn" type="submit">${chatIcon()}Invia domanda</button></div></form></details></div>`;
  } else h += `<div class="box"><p style="margin:0" class="mut">${exp ? "Questo annuncio è scaduto." : j.status === "chiuso" ? "Questo annuncio è stato chiuso." : j.status === "pausa" ? "Questo servizio è in pausa: al momento non accetta nuove richieste." : "Questo lavoro è già stato assegnato."}</p></div>`;

  const reportH = me && !mine && !j.demo ? reportBox({ job_id: j.id }, "Segnala questo annuncio") : "";
  const backH = `<a class="back" href="#/annunci">← Annunci</a>`;
  if (isMobile()) view.innerHTML = backH + headH + galH + bodyH + personH + actionsH + h + revH + reportH;
  else {
    // computer: foto e descrizione a sinistra, prezzo, autore e offerte a destra (come i grandi marketplace)
    const [bg, fg] = CAT_COL[j.cat] || CAT_COL.altro;
    const noPhoto = `<div class="dp-nophoto" style="background:${bg};color:${fg}">${svgI(ICO[j.cat] || ICO.altro, 56)}</div>`;
    view.innerHTML = `${backH}<div class="dp">
      <div class="dp-main">${galH || noPhoto}<h3 class="dp-sub">Descrizione</h3>${bodyH}${revH}${reportH}</div>
      <aside class="dp-side"><div class="dp-card">${headH}${personH}${actionsH}</div>${h}</aside></div>`;
  }
  if (me) markRead(id);
  bindDetail(j, offers, acc);
}

function offerRow(o, j, R) {
  const offro = j.kind === "offro", open = j.status === "aperto" && !expired(j), asked = o.price == null;
  const priceH = offro ? (o.stage !== "contatto" && !asked ? chf(o.price) + (j.price_unit === "ora" ? "<small>/ora</small>" : "") : "")
    : asked ? `<span class="small mut" style="font-weight:600">Domanda</span>` : chf(o.price);
  return `<div class="offer"><a class="person sm" href="#/u/${esc(o.by_user)}">${avatar(o.profiles, 36)}<span><b>${esc(o.profiles?.name)}</b>${vMark(o.profiles)} ${stars(R[o.by_user])}<br><span class="small mut">${ago(o.created_at)}</span></span></a>
    <div class="price">${priceH}</div>
    ${o.message ? `<div class="omsg">${esc(o.message)}</div>` : ""}
    ${offro ? `<div class="omsg small">${stageTag(o.stage)}${o.stage === "proposto" ? ` <span class="mut">${o.proposed_by === S.user?.id ? "in attesa del cliente" : "aspetta la tua conferma"}</span>` : ""}${o.work_date && o.stage !== "contatto" ? ` <span class="mut">· ${esc(dayLabel(o.work_date))}</span>` : ""}</div>` : ""}
    ${o.counter_price && open ? `<div class="omsg small"><b>Hai proposto ${chf(o.counter_price)}</b>, in attesa di risposta.</div>` : ""}
    <div class="acts">${o.id === j.accepted_offer ? `<span class="tag ok">Scelta</span>` : ""}<a class="btn ${offro && o.stage === "proposto" && o.proposed_by !== S.user?.id ? "p" : ""}" href="#/chat/${esc(o.id)}">${chatIcon()}${offro ? "Apri la chat" : "Messaggi"}</a>
      ${!offro && open && !asked ? `<button class="btn p" data-act="accept" data-offer="${esc(o.id)}">Accetta</button>
      <button class="btn" data-act="counter" data-offer="${esc(o.id)}">Proponi un prezzo</button>` : ""}</div>
    <form class="f inline counter-form" data-form="counter" data-offer="${esc(o.id)}" hidden><label>Il tuo prezzo (CHF)<input name="price" type="number" inputmode="numeric" min="1" max="100000" required value="${o.counter_price || ""}"></label><button class="btn p" type="submit">Invia</button></form>
  </div>`;
}

function chatBox(o, otherName) {
  return `<div class="box chat-cta"><div><h3 style="margin:0">Messaggi con ${esc(otherName || "")}</h3>
    <p class="small mut" style="margin:4px 0 0">${lockIcon()}Chat privata: la vedete solo tu e ${esc(otherName || "l'altra persona")}.</p></div>
    <a class="btn p" href="#/chat/${esc(o.id)}">${chatIcon()}Apri la chat</a></div>`;
}
function reviewForm(name, offerId) {
  return `<div class="box"><h3>Com'è andata con ${esc(name || "")}?</h3><form class="f" data-form="review" data-offer="${esc(offerId)}">
    <div class="radios">${[5, 4, 3, 2, 1].map(n => `<label><input type="radio" name="stars" value="${n}" ${n === 5 ? "checked" : ""}> ${"★".repeat(n)}</label>`).join("")}</div>
    <label>Commento<textarea name="body" maxlength="400" placeholder="Puntuale, preciso, lavoro fatto bene…"></textarea></label>
    <div><button class="btn p" type="submit">Lascia recensione</button></div></form></div>`;
}
function reportBox(target, text) {
  return `<details class="report"><summary>${esc(text)}</summary><form class="f" data-form="report" data-target='${esc(JSON.stringify(target))}'>
    <label>Motivo<select name="reason" required>${opts(REASONS, "", "Scegli…")}</select></label>
    <label>Dettagli (facoltativo)<textarea name="note" maxlength="500" placeholder="Cosa non va?"></textarea></label>
    <div><button class="btn" type="submit">Invia segnalazione</button></div></form></details>`;
}

async function setJob(j, patch, msg) {
  const { error } = await sb.from("jobs").update(patch).eq("id", j.id);
  if (error) throw error;
  if (msg) toast(msg);
  showDetail(j.id);
}


// ---------- Condividi annuncio ----------
const jobUrl = j => `https://brigo.ch/#/a/${j.id}`;
const plainPrice = j => chf(j.budget) + (j.price_unit === "ora" ? "/ora" : "");
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch { const ta = document.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch {} ta.remove(); return ok; }
}
function closeSheet() { $("#sheet")?.remove(); document.body.classList.remove("noscroll"); }
function sheet(html) {
  closeSheet();
  const d = document.createElement("div"); d.id = "sheet"; d.className = "sheet-bg";
  d.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}<button class="btn ghost sheet-x" data-sh="close">Chiudi</button></div>`;
  d.addEventListener("click", e => { if (e.target === d || e.target.closest('[data-sh="close"]')) closeSheet(); });
  document.body.append(d); document.body.classList.add("noscroll");
  return d;
}
function openShare(j) {
  const url = jobUrl(j);
  const msg = `${j.kind === "offro" ? "Offro" : "Cerco"}: ${j.title} – ${plainPrice(j)}, ${j.place}. Guarda l'annuncio su Brigo.ch: ${url}`;
  const d = sheet(`<h3>Condividi l'annuncio</h3>
    <div class="share-grid">
      <a class="share-opt" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener" data-sh="wa">
        <span class="share-ic wa"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.6 2.5 4 3.5 1.5.6 2 .7 2.8.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg></span>WhatsApp</a>
      <button class="share-opt" data-sh="story"><span class="share-ic ig"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg></span>Storia Instagram</button>
      <button class="share-opt" data-sh="copy"><span class="share-ic"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg></span>Copia link</button>
      ${navigator.share ? `<button class="share-opt" data-sh="more"><span class="share-ic"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg></span>Altro…</button>` : ""}
    </div>`);
  d.addEventListener("click", async e => {
    const b = e.target.closest("[data-sh]"); if (!b) return;
    const k = b.dataset.sh;
    if (k === "wa") setTimeout(closeSheet, 300);
    else if (k === "copy") { toast(await copyText(url) ? "Link copiato" : "Copia il link: " + url); closeSheet(); }
    else if (k === "more") { try { await navigator.share({ title: j.title, text: msg.replace(" " + url, ""), url }); closeSheet(); } catch (err) { if (err?.name !== "AbortError") toast("Non è stato possibile condividere"); } }
    else if (k === "story") openStory(j);
  });
}

// Immagine 1080×1920 per le storie di Instagram
function loadImg(src) {
  return new Promise(res => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function wrap(c, text, maxW, maxLines) {
  const words = String(text).split(/\s+/), lines = []; let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; let l = lines[maxLines - 1]; while (c.measureText(l + "…").width > maxW && l.length) l = l.slice(0, -1); lines[maxLines - 1] = l.trimEnd() + "…"; }
  return lines;
}
function drawNut(c, x, y, size, fill, hole) {
  const k = size / 24; c.save(); c.translate(x, y); c.scale(k, k);
  c.fillStyle = fill; c.beginPath(); c.moveTo(23, 12); c.lineTo(17.5, 21.5); c.lineTo(6.5, 21.5); c.lineTo(1, 12); c.lineTo(6.5, 2.5); c.lineTo(17.5, 2.5); c.closePath(); c.fill();
  c.fillStyle = hole; c.beginPath(); c.arc(12, 12, 4.6, 0, Math.PI * 2); c.fill(); c.restore();
}
function drawLogo(c, x, y, size, ink = "#16181d", nut = "#e84a12", hole = "#ffffff", dom = "#646b76") {
  c.font = `800 ${size}px Archivo, Arial, sans-serif`; c.fillStyle = ink; c.textBaseline = "alphabetic";
  c.fillText("Brig", x, y); const w = c.measureText("Brig").width;
  drawNut(c, x + w + size * 0.04, y - size * 0.66, size * 0.74, nut, hole);
  c.font = `600 ${size * 0.6}px Archivo, Arial, sans-serif`; c.fillStyle = dom; c.fillText(".ch", x + w + size * 0.84, y);
}
async function storyBlob(j) {
  try { await Promise.all([document.fonts.load("800 80px Archivo"), document.fonts.load("600 40px Archivo"), document.fonts.load("400 40px Archivo")]); } catch {}
  const W = 1080, H = 1920, O = "#e84a12", INK = "#16181d", MUT = "#646b76";
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d");
  // sfondo arancione Brigo: lo sticker Link si vede ovunque
  const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#f05a1e"); g.addColorStop(1, "#c93a0b");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  drawLogo(c, 72, 262, 88, "#ffffff", "#ffffff", "#e84a12", "rgba(255,255,255,.85)");
  // scheda bianca con foto e testi (impaginata dal basso)
  const cx = 60, cy = 320, cw = 960, cb = 1560, tx = 108;
  c.font = "800 76px Archivo, Arial, sans-serif";
  const lines = wrap(c, j.title, cw - 96, 3);
  const priceY = cb - 60, labelY = priceY - 104, placeY = labelY - 80, titleLast = placeY - 76;
  const titleFirst = titleLast - (lines.length - 1) * 88, pillY = titleFirst - 108;
  const ph = pillY - 70 - cy;
  c.save(); c.shadowColor = "rgba(0,0,0,.18)"; c.shadowBlur = 40; c.shadowOffsetY = 12;
  rr(c, cx, cy, cw, cb - cy, 48); c.fillStyle = "#ffffff"; c.fill(); c.restore();
  const img = (j.photos || []).length ? await loadImg(photoUrl(j.photos[0])) : null;
  c.save(); rr(c, cx, cy, cw, cb - cy, 48); c.clip(); c.beginPath(); c.rect(cx, cy, cw, ph); c.clip();
  if (img) {
    const s = Math.max(cw / img.width, ph / img.height), iw = img.width * s, ih = img.height * s;
    c.drawImage(img, cx + (cw - iw) / 2, cy + (ph - ih) / 2, iw, ih);
  } else {
    c.fillStyle = "#fff1ec"; c.fillRect(cx, cy, cw, ph);
    const n = Math.min(300, ph * 0.5);
    drawNut(c, cx + cw / 2 - n / 2, cy + ph / 2 - n * 0.65, n, O, "#fff1ec");
    c.font = "600 46px Archivo, Arial, sans-serif"; c.fillStyle = O; c.textAlign = "center"; c.fillText(catName(j.cat), cx + cw / 2, cy + ph / 2 + n * 0.62); c.textAlign = "left";
  }
  c.restore();
  let x = tx;
  const pill = (t, bg, fg) => { c.font = "800 36px Archivo, Arial, sans-serif"; const w = c.measureText(t).width + 52; rr(c, x, pillY - 46, w, 64, 32); c.fillStyle = bg; c.fill(); c.fillStyle = fg; c.fillText(t, x + 26, pillY); x += w + 14; };
  pill(j.kind === "offro" ? "Offro un servizio" : "Cerco aiuto", j.kind === "offro" ? "#e8f0ff" : "#fff1ec", j.kind === "offro" ? "#1d4fd7" : O);
  if (j.urgent && j.kind !== "offro") pill("Urgente", O, "#ffffff");
  c.font = "800 76px Archivo, Arial, sans-serif"; c.fillStyle = INK;
  lines.forEach((l, i) => c.fillText(l, tx, titleFirst + i * 88));
  c.font = "400 40px Archivo, Arial, sans-serif"; c.fillStyle = MUT;
  c.fillText(`${j.place} · ${zoneName(j.zone)}`, tx, placeY);
  c.font = "600 36px Archivo, Arial, sans-serif"; c.fillText(j.kind === "offro" ? "Tariffa" : "Offre", tx, labelY);
  c.font = "800 100px Archivo, Arial, sans-serif"; c.fillStyle = O; c.fillText(plainPrice(j), tx, priceY);
  // firma semplice sotto la scheda
  c.font = "600 38px Archivo, Arial, sans-serif"; c.fillStyle = "rgba(255,255,255,.92)"; c.textAlign = "center";
  c.fillText("Lavoretti in Ticino · brigo.ch", W / 2, 1650); c.textAlign = "left";
  return await new Promise(r => cv.toBlob(r, "image/png"));
}
async function openStory(j) {
  const d = sheet(`<h3>Storia per Instagram</h3><p class="mut" style="margin:0">Preparo l'immagine…</p>`);
  const blob = await storyBlob(j);
  if (!document.body.contains(d)) return;
  if (!blob) { toast("Non è stato possibile creare l'immagine"); closeSheet(); return; }
  const url = jobUrl(j), file = new File([blob], `brigo-${j.id.slice(0, 8)}.png`, { type: "image/png" });
  const src = URL.createObjectURL(blob);
  const canFile = !!(navigator.canShare && navigator.canShare({ files: [file] }));
  d.querySelector(".sheet").innerHTML = `<h3>Storia per Instagram</h3>
    <img class="story-prev" src="${src}" alt="Anteprima della storia">
    <ol class="story-steps"><li>${canFile ? "Tocca <b>Condividi immagine</b> e scegli Instagram → Storia." : "Tocca <b>Scarica immagine</b> e caricala come storia su Instagram."}</li>
      <li>Aggiungi lo sticker <b>Link</b> e incolla il link: te lo copio io.</li></ol>
    <div class="row-btns">${canFile ? `<button class="btn p" data-st="share">Condividi immagine</button>` : ""}
      <a class="btn ${canFile ? "ghost" : "p"}" href="${src}" download="${file.name}" data-st="dl">Scarica immagine</a>
      <button class="btn ghost" data-st="copy">Copia link</button></div>
    <button class="btn ghost sheet-x" data-sh="close">Chiudi</button>`;
  d.querySelector(".sheet").addEventListener("click", async e => {
    const b = e.target.closest("[data-st]"); if (!b) return;
    if (b.dataset.st === "copy") { toast(await copyText(url) ? "Link copiato" : url); return; }
    if (b.dataset.st === "dl") { copyText(url).then(ok => ok && toast("Link copiato: incollalo nello sticker Link")); return; }
    copyText(url);
    try { await navigator.share({ files: [file] }); toast("Ricorda lo sticker Link: il link è già copiato"); }
    catch (err) { if (err?.name !== "AbortError") toast("Non è stato possibile condividere: usa Scarica immagine"); }
  });
}

// Visore foto a tutto schermo: scorri col dito (o frecce/tastiera), tocca la X o lo sfondo per chiudere
function openViewer(urls, start = 0) {
  $("#viewer")?.remove();
  const many = urls.length > 1;
  const d = document.createElement("div"); d.id = "viewer"; d.className = "lb"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", "Foto dell'annuncio");
  d.innerHTML = `<div class="lb-track">${urls.map((u, i) => `<div class="lb-slide"><img src="${esc(u)}" alt="Foto ${i + 1} di ${urls.length}" ${Math.abs(i - start) > 1 ? 'loading="lazy"' : ""}></div>`).join("")}</div>
    <button type="button" class="lb-x" aria-label="Chiudi foto">${svgI('<path d="M6 6l12 12M18 6L6 18"/>', 24)}</button>
    ${many ? `<button type="button" class="lb-nav lb-prev" aria-label="Foto precedente">${svgI('<path d="M15 18l-6-6 6-6"/>', 26)}</button>
    <button type="button" class="lb-nav lb-next" aria-label="Foto successiva">${svgI('<path d="M9 18l6-6-6-6"/>', 26)}</button>
    <div class="lb-count" aria-live="polite"></div>` : ""}`;
  const track = d.querySelector(".lb-track"), count = d.querySelector(".lb-count");
  const cur = () => Math.round(track.scrollLeft / track.clientWidth);
  const go = i => track.scrollTo({ left: Math.max(0, Math.min(urls.length - 1, i)) * track.clientWidth, behavior: "smooth" });
  const upd = () => { if (!count) return; const i = cur(); count.textContent = `${i + 1} / ${urls.length}`; d.querySelector(".lb-prev").hidden = i === 0; d.querySelector(".lb-next").hidden = i === urls.length - 1; };
  const close = () => { d.remove(); document.body.classList.remove("noscroll"); document.removeEventListener("keydown", key); };
  const key = e => { if (e.key === "Escape") close(); else if (e.key === "ArrowRight") go(cur() + 1); else if (e.key === "ArrowLeft") go(cur() - 1); };
  d.addEventListener("click", e => {
    if (e.target.closest(".lb-x")) return close();
    if (e.target.closest(".lb-prev")) return go(cur() - 1);
    if (e.target.closest(".lb-next")) return go(cur() + 1);
    if (!e.target.closest("img")) close();
  });
  track.addEventListener("scroll", upd, { passive: true });
  document.addEventListener("keydown", key);
  document.body.append(d); document.body.classList.add("noscroll");
  track.scrollLeft = start * track.clientWidth; upd();
  d.querySelector(".lb-x").focus({ preventScroll: true });
}

function bindDetail(j, offers, acc) {
  view.onclick = async e => {
    const z = e.target.closest("[data-zoom]");
    if (z) {
      const urls = [...view.querySelectorAll(".gal [data-zoom]")].map(b => b.dataset.zoom);
      openViewer(urls.length ? urls : [z.dataset.zoom], Math.max(0, urls.indexOf(z.dataset.zoom))); return;
    }
    const af = e.target.closest("[data-after]"); if (af) { S.after = af.dataset.after; return; }
    const b = e.target.closest("[data-act]"); if (!b) return;
    const a = b.dataset.act;
    try {
      if (a === "counter") {
        const f = b.closest(".offer").querySelector(".counter-form"); f.hidden = !f.hidden; if (!f.hidden) f.querySelector("input").focus();
      } else if (a === "share") {
        openShare(j);
      } else if (a === "accept") { b.disabled = true; await setJob(j, { status: "assegnato", accepted_offer: b.dataset.offer }, "Offerta accettata"); }
      else if (a === "done") { b.disabled = true; await setJob(j, { status: "completato" }, "Ottimo! Ora lascia una recensione"); }
      else if (a === "close") { if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Tocca di nuovo per chiudere"; return; } b.disabled = true; await setJob(j, { status: "chiuso" }, "Annuncio chiuso"); }
      else if (a === "reopen") { b.disabled = true; await setJob(j, { status: "aperto" }, "Annuncio riaperto per 30 giorni"); }
      else if (a === "pause") { b.disabled = true; await setJob(j, { status: "pausa" }, "Annuncio in pausa"); }
      else if (a === "resume") { b.disabled = true; await setJob(j, { status: "aperto" }, "Annuncio di nuovo visibile per 30 giorni"); }
      else if (a === "renew") { b.disabled = true; await setJob(j, { expires_at: new Date(Date.now() + 30 * 86400000).toISOString() }, "Annuncio rinnovato per 30 giorni"); }
      else if (a === "counter-yes" || a === "counter-no") {
        b.disabled = true;
        const patch = a === "counter-yes" ? { price: Number(b.dataset.price), counter_price: null } : { counter_price: null };
        const { error } = await sb.from("offers").update(patch).eq("id", b.dataset.offer);
        if (error) throw error;
        toast(a === "counter-yes" ? "Prezzo accettato" : "Controproposta rifiutata"); showDetail(j.id);
      } else if (a === "withdraw") {
        if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Tocca di nuovo per ritirarla"; return; }
        const { error } = await sb.from("offers").delete().eq("id", b.dataset.offer);
        if (error) throw error; toast("Offerta ritirata"); showDetail(j.id);
      } else if (a === "delete") {
        if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Tocca di nuovo per eliminare"; return; }
        b.disabled = true;
        const { error } = await sb.from("jobs").delete().eq("id", j.id);
        if (error) throw error;
        if ((j.photos || []).length) await sb.storage.from("foto").remove(withThumbs(j.photos));
        toast("Annuncio eliminato"); location.hash = "#/miei";
      }
    } catch (err) { b.disabled = false; fail(err); }
  };

  view.onsubmit = async e => {
    e.preventDefault();
    const form = e.target, f = new FormData(form), btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const kind = form.dataset.form;
      if (kind === "ask") {
        const { data, error } = await sb.from("offers").insert({ job_id: j.id, message: String(f.get("message") || "").trim() }).select("id").single();
        if (error) throw error; toast("Messaggio inviato"); location.hash = "#/chat/" + data.id; return;
      }
      if (kind === "offer") {
        const { error } = await sb.from("offers").insert({ job_id: j.id, price: Number(f.get("price")), message: String(f.get("message") || "").trim() || null });
        if (error) throw error; toast(j.kind === "offro" ? "Richiesta inviata" : "Offerta inviata"); showDetail(j.id); return;
      }
      if (kind === "counter") {
        const { error } = await sb.from("offers").update({ counter_price: Number(f.get("price")) }).eq("id", form.dataset.offer);
        if (error) throw error; toast("Proposta inviata"); showDetail(j.id); return;
      }
      if (kind === "reprice") {
        const was = offers.find(o => o.id === form.dataset.offer);
        const { error } = await sb.from("offers").update({ price: Number(f.get("price")), counter_price: null }).eq("id", form.dataset.offer);
        if (error) throw error; toast(was && was.price == null ? "Offerta inviata" : "Offerta aggiornata"); showDetail(j.id); return;
      }
      if (kind === "review") {
        const o = offers.find(x => x.id === form.dataset.offer);
        const { error } = await sb.from("reviews").insert({ job_id: j.id, offer_id: form.dataset.offer, to_user: j.kind === "offro" ? j.owner : o.by_user, stars: Number(f.get("stars")), body: String(f.get("body") || "").trim() || null });
        if (error) throw error; toast("Grazie per la recensione"); showDetail(j.id); return;
      }
      if (kind === "report") { await sendReport(form, f); return; }
    } catch (err) { fail(err); }
    btn.disabled = false;
  };
}

async function sendReport(form, f) {
  const target = JSON.parse(form.dataset.target);
  const { error } = await sb.from("reports").insert({ ...target, reason: f.get("reason"), note: String(f.get("note") || "").trim() || null });
  if (error) throw error;
  form.closest("details").outerHTML = `<p class="small mut">Grazie, segnalazione inviata. La controlliamo al più presto.</p>`;
}

// ---------- Notifiche ----------
let notifChannel = null;
document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshBadge(); });

async function refreshBadge() {
  const b = $("#badge"); if (!b) return;
  if (!S.user) { b.hidden = true; return; }
  const { count, error } = await sb.from("notifications").select("id", { count: "exact", head: true }).eq("read", false);
  if (error) { b.hidden = true; return; }
  b.textContent = count > 99 ? "99+" : String(count);
  b.hidden = !count;
  $("#bell").setAttribute("aria-label", count ? `Notifiche, ${count} nuove` : "Notifiche");
  refreshChatBadge();
}
async function refreshChatBadge() {
  const b = $("#badge-chat"); if (!b) return;
  if (!S.user) { b.hidden = true; const dot = $("#bn-dot"); if (dot) dot.hidden = true; return; }
  const { data, error } = await sb.rpc("chat_unread_count");
  const n = error ? 0 : Number(data) || 0;
  b.textContent = n > 99 ? "99+" : String(n); b.hidden = !n;
  const dot = $("#bn-dot"); if (dot) dot.hidden = !n;
  $("#nav-chat").setAttribute("aria-label", n ? `Messaggi, ${n} conversazioni con messaggi nuovi` : "Messaggi");
}

function watchNotifs() {
  if (notifChannel) { sb.removeChannel(notifChannel); notifChannel = null; }
  if (!S.user) { refreshBadge(); return; }
  notifChannel = sb.channel("notifiche-" + S.user.id)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${S.user.id}` }, p => {
      refreshBadge();
      if (p.new?.body) toast(p.new.body);
      if (location.hash === "#/notifiche") showNotifs();
    })
    .subscribe();
  refreshBadge();
}

async function markRead(jobId) {
  const { error } = await sb.from("notifications").update({ read: true }).eq("job_id", jobId).eq("read", false);
  if (!error) refreshBadge();
}

async function showNotifs() {
  view.innerHTML = `<a class="back" href="#/annunci">← Annunci</a><h2 class="page-title">Notifiche</h2><p class="mut">Caricamento…</p>`;
  const { data, error } = await sb.from("notifications").select("id,kind,job_id,body,read,created_at").order("created_at", { ascending: false }).limit(50);
  if (error) throw error;
  const unread = data.filter(n => !n.read).length;
  view.innerHTML = `<a class="back" href="#/annunci">← Annunci</a><h2 class="page-title">Notifiche</h2>
    ${unread ? `<p style="margin:0 0 12px"><button class="btn" id="read-all">Segna tutte come lette</button></p>` : ""}
    <div class="notifs">${data.length ? data.map(n => `<a class="notif ${n.read ? "" : "new"}" href="${n.job_id ? "#/a/" + esc(n.job_id) : n.kind === "verifica" ? "#/verifica" : "#/notifiche"}">
      <span class="dot" aria-hidden="true"></span>
      <div><div class="small mut">${esc(NICON[n.kind] || "Avviso")}${n.read ? "" : " · nuova"}</div><div class="nb">${esc(n.body)}</div><div class="when">${ago(n.created_at)}</div></div></a>`).join("")
      : `<div class="empty">Ancora nessuna notifica. Qui vedrai offerte, recensioni e i nuovi annunci delle ricerche che salvi. I messaggi li trovi in <a href="#/messaggi">Messaggi</a>.</div>`}</div>`;
  const ra = $("#read-all");
  if (ra) ra.onclick = async () => {
    ra.disabled = true;
    const { error } = await sb.from("notifications").update({ read: true }).eq("read", false);
    if (error) { ra.disabled = false; fail(error); return; }
    refreshBadge(); showNotifs();
  };
}

// ---------- Messaggi ----------
const chatIcon = () => `<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:6px;vertical-align:-3px"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`;
const lockIcon = () => `<svg viewBox="0 0 24 24" aria-hidden="true" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:5px;vertical-align:-2px"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
const thumb = c => c.job_photo ? `<img class="cthumb" src="${esc(thumbUrl(c.job_photo))}" alt="" loading="lazy">` : `<span class="cthumb ph" aria-hidden="true">${chatIcon()}</span>`;
function closedReason(c) {
  if (c.can_write) return "";
  if (c.job_status === "chiuso") return "L'annuncio è stato chiuso: la chat è chiusa e non si possono più inviare messaggi.";
  return c.i_am_owner ? "Hai scelto un'altra persona per questo lavoro: la chat è chiusa." : "L'annuncio è stato assegnato a un'altra persona: la chat è chiusa.";
}

async function showChats() {
  S.thread = null;
  view.innerHTML = `<a class="back" href="#/annunci">← Annunci</a><h2 class="page-title">Messaggi</h2><p class="mut">Caricamento…</p>`;
  const { data, error } = await sb.rpc("my_chats");
  if (error) throw error;
  if (location.hash !== "#/messaggi") return;
  view.innerHTML = `<a class="back" href="#/annunci">← Annunci</a><h2 class="page-title">Messaggi</h2>
    <p class="small mut" style="margin:-6px 0 14px">${lockIcon()}Le chat sono private: ognuna la vedete solo tu e l'altra persona.</p>
    ${data.length ? `<div class="chats">${data.map(c => `<a class="chat-row ${c.unread ? "new" : ""}" href="#/chat/${esc(c.offer_id)}">
      ${thumb(c)}
      <span class="cmain"><span class="ctop"><b>${esc(c.other_name || "Utente")}</b><span class="when">${ago(c.last_at)}</span></span>
        <span class="ctitle">${esc(c.job_title)}${c.accepted ? ` · <span class="ok-txt">${c.job_kind === "offro" ? "confermato" : "scelto"}</span>` : ""}${c.can_write ? "" : ` · <span class="mut">chiusa</span>`}</span>
        <span class="cprev">${c.last_from_me ? "Tu: " : ""}${esc(c.last_body)}</span></span>
      ${c.unread ? `<span class="cbadge" aria-label="${c.unread} nuovi">${c.unread > 9 ? "9+" : c.unread}</span>` : ""}</a>`).join("")}</div>`
      : `<div class="empty">Ancora nessuna conversazione.<br>Quando fai un'offerta o qualcuno risponde al tuo annuncio, la chat compare qui.</div>`}`;
}

async function showChat(id) {
  view.innerHTML = `<a class="back" href="#/messaggi">← Messaggi</a><p class="mut">Caricamento…</p>`;
  const { data, error } = await sb.rpc("my_chats");
  if (error) throw error;
  const c = data.find(x => x.offer_id === id);
  if (location.hash !== "#/chat/" + id) return;
  if (!c) { view.innerHTML = `<a class="back" href="#/messaggi">← Messaggi</a><div class="empty">Questa chat non esiste più.<br>Forse l'offerta è stata ritirata o l'annuncio eliminato.</div>`; return; }
  S.thread = id;
  const [{ data: off }, { data: myRev }] = await Promise.all([
    sb.from("offers").select("id,message,by_user,created_at,price,stage,proposed_by,work_date,jobs!offers_job_id_fkey(id,owner,kind,budget,price_unit,status)").eq("id", id).maybeSingle(),
    sb.from("reviews").select("id").eq("offer_id", id).maybeSingle()
  ]);
  if (location.hash !== "#/chat/" + id) return;
  if (off) off.reviewed = !!myRev;
  S.chatIntro = off && (off.message || (c.job_kind !== "offro" && off.price != null)) ? `<div class="intro-msg"><span class="small mut">${off.by_user === S.user.id ? "Hai scritto" : "Primo messaggio"}${c.job_kind !== "offro" && off.price != null && !off.message ? " un'offerta" : ""} · ${ago(off.created_at)}</span>${off.message ? `<div>${esc(off.message)}</div>` : ""}</div>` : "";
  const reason = closedReason(c);
  view.innerHTML = `<a class="back" href="#/messaggi">← Messaggi</a>
    <div class="chat-page">
      <div class="chat-head">
        <a class="person sm" href="#/u/${esc(c.other_id)}">${avatar({ name: c.other_name, avatar: c.other_avatar }, 40)}<span><b>${esc(c.other_name || "Utente")}</b><br><span class="small mut">${c.i_am_owner ? (c.job_kind === "offro" ? "Ti ha contattato" : "Ha fatto un'offerta") : "Annuncio di " + esc(c.other_name || "")}</span></span></a>
      </div>
      <a class="chat-job" href="#/a/${esc(c.job_id)}">${thumb(c)}<span><b>${esc(c.job_title)}</b><br><span class="small mut">${c.job_kind === "offro" ? esc(STAGE[off?.stage] || "") : c.price != null ? "Offerta: " + chf(c.price) + (c.accepted ? " · scelto" : "") : "Nessuna offerta ancora"}</span></span><span class="small" style="margin-left:auto;white-space:nowrap">Vedi annuncio →</span></a>
      <div id="deal">${c.can_write || off?.stage === "completato" ? dealCard(off, c) : ""}</div>
      <p class="private small mut">${lockIcon()}Chat privata: la vedete solo tu e ${esc(c.other_name || "l'altra persona")}.</p>
      <div class="thread big" id="thread" aria-live="polite"><p class="small mut" style="margin:0">Caricamento…</p></div>
      ${reason ? `<p class="chat-closed">${esc(reason)}</p>`
        : `<form class="f send" id="send"><input name="body" required maxlength="800" placeholder="Scrivi un messaggio…" aria-label="Messaggio" autocomplete="off"><button class="btn p" type="submit">Invia</button></form><p class="err" id="send-err" hidden></p>`}
    </div>`;
  bindDeal(off, c, id);
  await loadMessages(id);
  const form = $("#send");
  if (form) form.addEventListener("submit", async e => {
    e.preventDefault();
    const inp = form.querySelector("input"), btn = form.querySelector("button"), err = $("#send-err");
    const body = inp.value.trim(); if (!body) return;
    btn.disabled = true; err.hidden = true;
    const { error } = await sb.from("messages").insert({ offer_id: id, body });
    btn.disabled = false;
    if (error) {
      console.error(error);
      err.hidden = false;
      err.textContent = /row-level|policy|42501/i.test(error.message + error.code) ? "La chat è stata chiusa: non puoi più inviare messaggi." : "Messaggio non inviato. Riprova.";
      if (/row-level|policy|42501/i.test(error.message + error.code)) setTimeout(() => showChat(id), 1500);
      return;
    }
    inp.value = ""; inp.focus(); loadMessages(id);
  });
}

// Riquadro in cima alla chat: proposta, conferma e completamento del lavoro (servizi)
// e, per gli annunci "cerco", l'offerta di chi ha solo fatto una domanda.
function dealCard(o, c) {
  if (!o?.jobs) return "";
  const j = o.jobs, me = S.user.id, other = esc(c.other_name || "l'altra persona");
  if (j.kind !== "offro") {
    if (o.price != null) return "";
    if (o.by_user === me) return j.status === "aperto" ? `<div class="deal"><p style="margin:0 0 10px"><b>Non hai ancora fatto un'offerta.</b> Quando sai quanto chiedere, mandala da qui.</p>
      <form class="f inline" data-form="offer-price"><label>Il tuo prezzo (CHF)<input name="price" type="number" inputmode="numeric" min="1" max="100000" required value="${Number(j.budget) || ""}"></label><button class="btn p" type="submit">Invia offerta</button></form></div>` : "";
    return `<div class="deal"><p class="small mut" style="margin:0">${other} ti ha fatto una domanda ma non ha ancora fatto un'offerta.</p></div>`;
  }
  const unit = j.price_unit === "ora" ? " all'ora" : "";
  const what = esc(dealWhat(o, j));
  const form = btn => `<form class="f deal-form" data-form="propose" hidden><div class="row">
      <label>Prezzo (CHF${unit})<input name="price" type="number" inputmode="numeric" min="1" max="100000" required value="${o.price ?? (Number(j.budget) || "")}"></label>
      <label>Giorno (facoltativo)<input name="date" type="date" min="${todayStr()}" value="${o.stage === "completato" ? "" : esc(o.work_date || "")}"></label></div>
      <div class="row-btns"><button class="btn p" type="submit">${btn}</button><button class="btn" type="button" data-deal="close-form">Annulla</button></div></form>`;
  if (o.stage === "contatto") return `<div class="deal"><p style="margin:0 0 10px"><b>Siete d'accordo?</b> Conferma il lavoro con prezzo e giorno: ${other} lo accetta con un tocco.</p>
    <button class="btn p" data-deal="open-form">Conferma lavoro</button>${form("Invia a " + other)}</div>`;
  if (o.stage === "proposto") return o.proposed_by === me
    ? `<div class="deal wait"><p style="margin:0 0 10px"><b>Hai proposto: ${what}</b><br><span class="small mut">In attesa che ${other} confermi.</span></p>
      <div class="row-btns"><button class="btn" data-deal="open-form">Modifica</button><button class="btn" data-deal="withdraw">Ritira proposta</button></div>${form("Aggiorna proposta")}</div>`
    : `<div class="deal hl"><p style="margin:0 0 10px"><b>${other} propone: ${what}</b></p>
      <div class="row-btns"><button class="btn p" data-deal="confirm">Conferma</button><button class="btn" data-deal="open-form">Proponi altro</button><button class="btn" data-deal="refuse">Rifiuta</button></div>${form("Invia proposta")}</div>`;
  if (o.stage === "confermato") return `<div class="deal ok"><p style="margin:0 0 10px"><b>✓ Lavoro confermato: ${what}</b><br><span class="small mut">Quando è fatto, segnatelo come completato${o.by_user === me ? ": poi potrai lasciare una recensione" : ""}.</span></p>
    <div class="row-btns"><button class="btn p" data-deal="done">Lavoro completato</button><button class="btn" data-deal="cancel">Annulla lavoro</button></div></div>`;
  const client = o.by_user === me;
  return `<div class="deal ok"><p style="margin:0 0 10px"><b>✓ Lavoro completato</b> · ${what}</p>
    ${client && !o.reviewed ? `<form class="f" data-form="review"><p style="margin:0"><b>Com'è andata con ${other}?</b></p>
      <div class="radios">${[5, 4, 3, 2, 1].map(n => `<label><input type="radio" name="stars" value="${n}" ${n === 5 ? "checked" : ""}> ${"★".repeat(n)}</label>`).join("")}</div>
      <label>Commento<textarea name="body" maxlength="400" placeholder="Puntuale, preciso, lavoro fatto bene…"></textarea></label>
      <div><button class="btn p" type="submit">Lascia recensione</button></div></form>` : client ? `<p class="small mut" style="margin:0 0 10px">Grazie per la recensione!</p>` : ""}
    ${c.can_write ? `<button class="btn" data-deal="open-form">Nuovo lavoro con ${other}</button>${form("Invia proposta")}` : ""}</div>`;
}

function bindDeal(o, c, id) {
  const box = $("#deal"); if (!box || !o) return;
  const MSG = { confirm: "Lavoro confermato", refuse: "Proposta rifiutata", withdraw: "Proposta ritirata", done: "Lavoro completato", cancel: "Lavoro annullato" };
  const NEXT = { confirm: "confermato", refuse: "contatto", withdraw: "contatto", done: "completato", cancel: "contatto" };
  box.onclick = async e => {
    const b = e.target.closest("[data-deal]"); if (!b) return;
    const a = b.dataset.deal, fm = box.querySelector(".deal-form");
    if (a === "open-form") { if (fm) { fm.hidden = false; fm.querySelector("input").focus(); } return; }
    if (a === "close-form") { if (fm) fm.hidden = true; return; }
    if (a === "cancel" && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Tocca di nuovo per annullare"; return; }
    if (!NEXT[a]) return;
    b.disabled = true;
    const { error } = await sb.from("offers").update({ stage: NEXT[a] }).eq("id", id);
    if (error) { b.disabled = false; fail(error); return; }
    toast(MSG[a]); showChat(id);
  };
  box.onsubmit = async e => {
    e.preventDefault();
    const form = e.target, f = new FormData(form), btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const kind = form.dataset.form;
      if (kind === "review") {
        const { error } = await sb.from("reviews").insert({ job_id: o.jobs.id, offer_id: id, to_user: o.jobs.owner, stars: Number(f.get("stars")), body: String(f.get("body") || "").trim() || null });
        if (error) throw error; toast("Grazie per la recensione"); showChat(id); return;
      }
      if (kind === "offer-price") {
        const { error } = await sb.from("offers").update({ price: Number(f.get("price")) }).eq("id", id);
        if (error) throw error; toast("Offerta inviata"); showChat(id); return;
      }
      if (kind === "propose") {
        const { error } = await sb.from("offers").update({ stage: "proposto", price: Number(f.get("price")), work_date: f.get("date") || null }).eq("id", id);
        if (error) throw error; toast("Proposta inviata"); showChat(id); return;
      }
    } catch (err) { fail(err); }
    btn.disabled = false;
  };
}

async function loadMessages(offerId) {
  const el = $("#thread"); if (!el || S.thread !== offerId) return;
  const { data, error } = await sb.from("messages").select("id,sender,body,created_at").eq("offer_id", offerId).order("created_at");
  if (S.thread !== offerId || !$("#thread")) return;
  if (error) { el.innerHTML = `<p class="err">Non riesco a caricare i messaggi.</p>`; return; }
  el.innerHTML = (S.chatIntro || "") + (data.length ? data.map(m => `<div class="msg ${m.sender === S.user?.id ? "me" : ""}">${esc(m.body)}<small>${ago(m.created_at)}</small></div>`).join("")
    : `<p class="small mut" style="margin:0">Nessun messaggio. Scrivi per chiedere dettagli o accordarvi.</p>`);
  el.scrollTop = el.scrollHeight;
  await sb.rpc("mark_chat_read", { o: offerId });
  refreshChatBadge();
}

// ---------- Nuovo / modifica annuncio ----------
async function showForm(id, pre = {}) {
  const preCat = CATS.some(([k]) => k === pre.cat) ? pre.cat : "", preZone = ZONES.some(([k]) => k === pre.zone) ? pre.zone : "";
  let j = null;
  if (id) {
    view.innerHTML = `<a class="back" href="#/a/${esc(id)}">← Annuncio</a><p class="mut">Caricamento…</p>`;
    const r = await sb.from("jobs").select("*").eq("id", id).maybeSingle();
    if (r.error) throw r.error;
    j = r.data;
    if (!j || j.owner !== S.user.id) { view.innerHTML = `<a class="back" href="#/annunci">← Annunci</a><div class="empty">Puoi modificare solo i tuoi annunci.</div>`; return; }
  }
  const kind = j?.kind || ((pre.kind || S.f.kind) === "offro" ? "offro" : "cerco");
  S.photos = (j?.photos || []).map(p => ({ path: p, url: thumbUrl(p) }));
  const removed = [];
  view.innerHTML = `<a class="back" href="${j ? "#/a/" + esc(j.id) : "#/annunci"}">← ${j ? "Annuncio" : "Annunci"}</a>
  <h2 class="page-title">${j ? "Modifica annuncio" : "Pubblica un annuncio"}</h2>
  <form class="f" id="f-job" style="padding-bottom:40px">
    ${j ? "" : `<fieldset class="kindpick"><legend>Cosa vuoi fare?</legend>
      <label><input type="radio" name="kind" value="cerco" ${kind === "cerco" ? "checked" : ""}><span><b>Cerco qualcuno</b><br><span class="small mut">Ho un lavoro da far fare</span></span></label>
      <label><input type="radio" name="kind" value="offro" ${kind === "offro" ? "checked" : ""}><span><b>Offro un servizio</b><br><span class="small mut">So fare qualcosa e mi propongo</span></span></label></fieldset>`}
    <label><span id="l-title">${kind === "offro" ? "Che servizio offri" : "Cosa ti serve"}</span><input name="title" required minlength="3" maxlength="80" value="${esc(j?.title || "")}" placeholder="${kind === "offro" ? "Es. Taglio siepi e prati" : "Es. Riparare finestra rotta in cucina"}"></label>
    <div class="row">
      <label>Categoria<select name="cat" required>${opts(CATS, j?.cat || preCat, "Scegli…")}</select><span class="small mut" id="cat-hint" hidden>Scelta in base a quello che hai scritto: puoi cambiarla.</span></label>
      <label>Zona<select name="zone" required>${opts(ZONES, j?.zone || preZone || S.profile?.zone || "", "Scegli…")}</select></label>
    </div>
    <label>Località<input name="place" required minlength="2" maxlength="40" value="${esc(j?.place || "")}" placeholder="Es. Sementina"></label>
    <label>Descrizione<textarea name="description" required minlength="5" maxlength="1200" placeholder="${kind === "offro" ? "La tua esperienza, quando sei disponibile, se porti tu l'attrezzatura…" : "Spiega il lavoro, le misure, i tempi, se il materiale c'è già…"}">${esc(j?.description || "")}</textarea></label>
    <div style="display:grid;gap:8px"><span class="flabel">Foto (fino a 4, facoltative)</span>
      <div class="prev" id="ph-prev"></div>
      <label class="drop" id="ph-drop"><input type="file" id="ph-in" accept="image/*" multiple>+ Aggiungi foto</label></div>
    <div class="row">
      <label><span id="l-budget">${kind === "offro" ? "La tua tariffa (CHF)" : "Quanto offri (CHF)"}</span><input name="budget" type="number" inputmode="numeric" min="1" max="100000" required value="${j?.budget || ""}" placeholder="100"></label>
      <label>Il prezzo è<select name="price_unit">${opts([["totale", "per tutto il lavoro"], ["ora", "all'ora"]], j?.price_unit || (kind === "offro" ? "ora" : "totale"))}</select></label>
    </div>
    <div class="row only-cerco" ${kind === "offro" ? "hidden" : ""}>
      <label>Entro quando (facoltativo)<input name="due_date" type="date" min="${todayStr()}" value="${esc(j?.due_date || "")}"></label>
      <label class="check"><input type="checkbox" name="urgent" ${j?.urgent ? "checked" : ""}> È urgente</label>
    </div>
    <p class="small mut" style="margin:0">Il pagamento lo concordate tra voi. L'annuncio resta visibile 30 giorni e puoi rinnovarlo.</p>
    <p class="err" id="job-err" hidden></p>
    <div><button class="btn p" type="submit">${j ? "Salva modifiche" : "Pubblica"}</button></div>
  </form>`;

  const form = $("#f-job");
  form.addEventListener("change", e => {
    if (e.target.name !== "kind") return;
    const offro = e.target.value === "offro";
    $("#l-title").textContent = offro ? "Che servizio offri" : "Cosa ti serve";
    $("#l-budget").textContent = offro ? "La tua tariffa (CHF)" : "Quanto offri (CHF)";
    form.querySelector(".only-cerco").hidden = offro;
    form.price_unit.value = offro ? "ora" : "totale";
  });
  // Categoria suggerita mentre si scrive il titolo (solo finché la persona non la sceglie da sé)
  let catScelta = !!(j || preCat);
  form.cat.addEventListener("change", () => { catScelta = true; $("#cat-hint").hidden = true; });
  form.title.addEventListener("input", () => {
    if (catScelta) return;
    const c = suggerisciCategoria(form.title.value);
    if (c) { form.cat.value = c; $("#cat-hint").hidden = false; }
  });
  const drawPrev = () => {
    $("#ph-prev").innerHTML = S.photos.map((p, i) => `<div><img src="${esc(p.url)}" alt="Foto ${i + 1}"><button type="button" data-unph="${i}" aria-label="Togli foto ${i + 1}">×</button></div>`).join("");
    $("#ph-drop").hidden = S.photos.length >= 4;
  };
  drawPrev();
  $("#ph-in").addEventListener("change", async e => {
    const files = [...e.target.files].filter(f => f.type.startsWith("image/")).slice(0, 4 - S.photos.length);
    e.target.value = "";
    for (const f of files) { const blob = await shrink(f, 1600); const small = await shrink(blob, 360); S.photos.push({ blob, small, url: URL.createObjectURL(small) }); }
    drawPrev();
  });
  $("#ph-prev").addEventListener("click", e => {
    const b = e.target.closest("[data-unph]"); if (!b) return;
    const [p] = S.photos.splice(Number(b.dataset.unph), 1);
    if (p?.path) removed.push(p.path);
    drawPrev();
  });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const f = new FormData(form), btn = form.querySelector("button[type=submit]"), err = $("#job-err");
    const k = j?.kind || f.get("kind") || "cerco";
    btn.disabled = true; err.hidden = true;
    try {
      const paths = [];
      for (let i = 0; i < S.photos.length; i++) {
        const p = S.photos[i];
        if (p.path) { paths.push(p.path); continue; }
        btn.textContent = `Carico foto ${i + 1} di ${S.photos.length}…`;
        const id = `${S.user.id}/${crypto.randomUUID()}`, path = `${id}_m.jpg`;
        const opt = { contentType: "image/jpeg", cacheControl: "31536000" };
        const { error } = await sb.storage.from("foto").upload(path, p.blob, opt);
        if (error) throw error;
        const t = await sb.storage.from("foto").upload(`${id}_t.jpg`, p.small || p.blob, opt);
        if (t.error) { await sb.storage.from("foto").remove([path]); throw t.error; }
        paths.push(path);
      }
      btn.textContent = j ? "Salvo…" : "Pubblico…";
      const rec = {
        title: String(f.get("title")).trim(), cat: f.get("cat"), zone: f.get("zone"), place: String(f.get("place")).trim(),
        description: String(f.get("description")).trim(), budget: Number(f.get("budget")), price_unit: f.get("price_unit"),
        photos: paths,
        due_date: k === "cerco" ? (f.get("due_date") || null) : null, urgent: k === "cerco" ? f.get("urgent") === "on" : false
      };
      let jobId = j?.id;
      if (j) {
        const { error } = await sb.from("jobs").update(rec).eq("id", j.id);
        if (error) throw error;
        if (removed.length) await sb.storage.from("foto").remove(withThumbs(removed));
        toast("Modifiche salvate");
      } else {
        const { data, error } = await sb.from("jobs").insert({ ...rec, kind: k }).select("id").single();
        if (error) throw error;
        jobId = data.id; toast("Annuncio pubblicato");
      }
      location.hash = "#/a/" + jobId;
    } catch (x) {
      console.error(x); btn.disabled = false; btn.textContent = j ? "Salva modifiche" : "Pubblica";
      err.hidden = false; err.textContent = "Non è stato possibile salvare. Controlla i campi e la connessione, poi riprova.";
    }
  });
}

// Rimpicciolisce le foto prima di caricarle
async function shrink(file, max, square = false) {
  try {
    const bmp = await createImageBitmap(file);
    let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height;
    if (square) { const s = Math.min(sw, sh); sx = (sw - s) / 2; sy = (sh - s) / 2; sw = sh = s; }
    const s = Math.min(1, max / Math.max(sw, sh));
    const c = document.createElement("canvas");
    c.width = Math.round(sw * s); c.height = Math.round(sh * s);
    c.getContext("2d").drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return (await new Promise(r => c.toBlob(r, "image/jpeg", 0.82))) || file;
  } catch { return file; }
}

// ---------- I miei ----------
async function showMine() {
  const inSettings = location.hash === "#/impostazioni";
  view.innerHTML = inSettings ? `<a class="back" href="#/miei">← Il mio account</a><h2 class="page-title">Impostazioni</h2><p class="mut">Caricamento…</p>`
    : `<a class="back" href="#/annunci">← Annunci</a><h2 class="page-title">Il mio account</h2><p class="mut">Caricamento…</p>`;
  const tabs = [["annunci", "Annunci"], ["offerte", "Offerte"], ["preferiti", "Preferiti"], ["avvisi", "Avvisi"]];
  let body = "";
  const t = inSettings ? "impostazioni" : S.mineTab;
  if (t === "annunci") {
    const { data, error } = await sb.from("jobs").select(JOB_COLS).eq("owner", S.user.id).order("created_at", { ascending: false });
    if (error) throw error;
    body = data.length ? data.map(j => jobCard(j)).join("") : `<div class="empty">Nessun annuncio pubblicato.<br><br><a class="btn p" href="#/nuovo">Pubblica il primo</a></div>`;
  } else if (t === "offerte") {
    const { data, error } = await sb.from("offers").select(`id,price,counter_price,stage,jobs!offers_job_id_fkey(${JOB_COLS})`).eq("by_user", S.user.id).order("created_at", { ascending: false });
    if (error) throw error;
    const rows = data.filter(o => o.jobs);
    body = rows.length ? rows.map(o => jobCard(o.jobs, `<span><b>${o.jobs.kind === "offro" ? "Servizio: " + (STAGE[o.stage] || "in contatto").toLowerCase() : o.price == null ? "Hai fatto una domanda" : "La mia offerta: " + chf(o.price)}</b>${o.jobs.accepted_offer === o.id ? " · scelta!" : ""}${o.counter_price && o.jobs.status === "aperto" ? " · controproposta " + chf(o.counter_price) : ""}</span>`)).join("")
      : `<div class="empty">Non hai ancora fatto offerte né scritto a nessuno.</div>`;
  } else if (t === "preferiti") {
    const { data, error } = await sb.from("favorites").select(`created_at,jobs!favorites_job_id_fkey(${JOB_COLS})`).order("created_at", { ascending: false });
    if (error) throw error;
    const rows = data.filter(r => r.jobs);
    body = rows.length ? rows.map(r => jobCard(r.jobs)).join("") : `<div class="empty">Nessun preferito. Tocca il cuore su un annuncio per salvarlo qui.</div>`;
  } else if (t === "avvisi") {
    const { data, error } = await sb.from("saved_searches").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    body = `<p class="mut" style="margin:0 0 12px">Quando arriva un annuncio che corrisponde, lo vedi sulla campanella. Per crearne uno nuovo scegli i filtri nella pagina degli annunci e tocca <b>Avvisami</b>.</p>`
      + (data.length ? `<div class="searches">${data.map(s => `<div class="srow"><span>${esc(searchLabel(s))}</span><button class="btn ghost" data-del-search="${esc(s.id)}">Elimina</button></div>`).join("")}</div>`
        : `<div class="empty">Nessun avviso salvato.</div>`);
  } else {
    const anon = S.user.is_anonymous;
    body = `<div class="settings">
      ${anon ? "" : `<div class="box"><h3>Email</h3><p class="small mut" style="margin:0 0 10px">Ora: <b>${esc(S.user.email || "")}</b></p>
        <form class="f inline" data-form="email"><label>Nuova email<input name="email" type="email" required autocomplete="email" autocapitalize="off"></label><button class="btn" type="submit">Cambia email</button></form></div>
      <div class="box"><h3>Password</h3>
        <form class="f" data-form="password"><div class="row"><label>Nuova password<input name="p1" type="password" required minlength="6" autocomplete="new-password" placeholder="Almeno 6 caratteri"></label>
        <label>Ripeti la password<input name="p2" type="password" required minlength="6" autocomplete="new-password"></label></div><div><button class="btn" type="submit">Cambia password</button></div></form></div>`}
      ${anon ? "" : `<div class="box"><h3>Notifiche via email</h3><p class="small mut" style="margin:0 0 10px">Ti scriviamo quando qualcuno fa un'offerta sul tuo annuncio o ti manda un messaggio (al massimo una email ogni 30 minuti per annuncio o chat).</p>
        <form class="f"><label class="check" style="align-self:start"><input type="checkbox" id="email-notify" ${S.profile?.email_notify === false ? "" : "checked"}> Ricevi le email</label></form></div>`}
      <div class="box"><h3>Esci</h3><p class="small mut" style="margin:0 0 10px">Esci da Brigo su questo dispositivo.</p><button class="btn" id="logout">Esci</button></div>
      <div class="box danger"><h3>Elimina account</h3><p style="margin:0 0 10px">Cancella per sempre il tuo profilo, i tuoi annunci con le foto, le offerte, i messaggi, i preferiti e gli avvisi. Non si può annullare.</p>
        <form class="f" data-form="delete"><label>Per confermare scrivi <b>ELIMINA</b><input name="ok" autocomplete="off" autocapitalize="characters"></label><div><button class="btn danger-btn" type="submit">Elimina il mio account</button></div></form></div>
    </div>`;
  }
  const p = S.profile;
  view.innerHTML = inSettings ? `<a class="back" href="#/miei">← Il mio account</a>
    <h2 class="page-title">Impostazioni</h2>
    ${upgradeBox()}
    <div class="list" style="padding-top:4px">${body}</div>
    <p><a class="btn ghost" href="#/miei">← Torna al mio account</a></p>`
  : `<a class="back" href="#/annunci">← Annunci</a>
    <h2 class="page-title">Il mio account</h2>
    <div class="me-head">${avatar(p, 64)}<div class="me-info"><b style="font-size:20px">${esc(p.name)}</b><br><span class="small mut">${S.user.email ? esc(S.user.email) : "Account senza email"}${p.zone ? " · " + esc(zoneName(p.zone)) : ""}</span><br><a class="small" href="#/u/${esc(S.user.id)}">Come ti vedono gli altri</a></div></div>
    <div class="row-btns" style="margin-bottom:14px"><a class="btn" href="#/profilo">Modifica profilo</a><a class="btn ghost" href="#/impostazioni">${gear()}Impostazioni</a>${S.isAdmin ? `<a class="btn p" href="#/admin">Admin</a>` : ""}</div>
    ${p.id_verified_at ? `<p class="tip-line ok-line">${vMark(p)} La tua identità è verificata.</p>` : `<p class="tip-line">Fai verificare la tua identità: accanto al tuo nome compare il segno ✓ e chi ti contatta si fida di più. <a href="#/verifica">Verifica ora</a></p>`}
    ${p.avatar ? "" : `<p class="tip-line">Aggiungi una foto e una breve descrizione: chi ti contatta si fida di più. <a href="#/profilo">Completa il profilo</a></p>`}
    ${upgradeBox()}
    <div class="tabs" role="tablist">${tabs.map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${k === t}">${n}</button>`).join("")}</div>
    <div class="list" style="padding-top:12px">${body}</div>`;
  view.onclick = async e => {
    const tb = e.target.closest("[data-tab]");
    if (tb) {
      S.mineTab = tb.dataset.tab;
      const nh = S.mineTab === "preferiti" ? "#/preferiti" : "#/miei";
      if (location.hash !== nh) { history.replaceState(null, "", nh); setBnav(nh); }
      showMine(); return;
    }
    const d = e.target.closest("[data-del-search]");
    if (d) {
      d.disabled = true;
      const { error } = await sb.from("saved_searches").delete().eq("id", d.dataset.delSearch);
      if (error) { d.disabled = false; return fail(error); }
      toast("Avviso eliminato"); showMine();
    }
    if (e.target.id === "logout") {
      const b = e.target;
      if (S.user?.is_anonymous && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Senza email e password perdi questo account: tocca di nuovo per uscire"; return; }
      b.disabled = true;
      await logout();
    }
  };
  view.onsubmit = async e => {
    e.preventDefault();
    const form = e.target, f = new FormData(form), btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      if (form.dataset.form === "email") {
        const email = String(f.get("email")).trim().toLowerCase();
        const { data, error } = await sb.auth.updateUser({ email });
        if (error) { toast(authMsg(error)); btn.disabled = false; return; }
        if (data?.user?.email === email) { S.user = data.user; toast("Email cambiata"); showMine(); }
        else showCode({ email, type: "email_change", back: "#/impostazioni" });
        return;
      }
      if (form.dataset.form === "password") {
        if (f.get("p1") !== f.get("p2")) { toast("Le due password non coincidono"); btn.disabled = false; return; }
        const { error } = await sb.auth.updateUser({ password: String(f.get("p1")) });
        if (error) { toast(authMsg(error)); btn.disabled = false; return; }
        form.reset(); toast("Password cambiata"); btn.disabled = false; return;
      }
      if (form.dataset.form === "delete") {
        if (String(f.get("ok")).trim().toUpperCase() !== "ELIMINA") { toast("Scrivi ELIMINA per confermare"); btn.disabled = false; return; }
        btn.textContent = "Elimino…";
        const uid = S.user.id;
        const { data: files } = await sb.storage.from("foto").list(uid, { limit: 1000 });
        if (files?.length) await sb.storage.from("foto").remove(files.map(x => `${uid}/${x.name}`));
        const { error } = await sb.rpc("delete_my_account");
        if (error) throw error;
        await sb.auth.signOut({ scope: "local" }).catch(() => {});
        toast("Il tuo account è stato eliminato"); location.hash = "#/";
        return;
      }
    } catch (err) { console.error(err); toast("Non è stato possibile completare l'operazione. Riprova."); btn.disabled = false; }
  };
  view.onchange = async e => {
    if (e.target.id !== "email-notify") return;
    const box = e.target, on = box.checked;
    box.disabled = true;
    const { error } = await sb.from("profiles").update({ email_notify: on }).eq("id", S.user.id);
    box.disabled = false;
    if (error) { box.checked = !on; return fail(error); }
    if (S.profile) S.profile.email_notify = on;
    toast(on ? "Email attivate" : "Email disattivate");
  };
  bindUpgrade();
}

const gear = () => `<svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:6px"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`;

// Pulsante account in alto: foto o iniziale se sei entrato, "Accedi" se no
// Esci (anche se il server di Supabase non risponde)
async function logout() {
  const { error } = await sb.auth.signOut();
  if (error) {
    // il server non ha risposto: cancello l'accesso salvato su questo dispositivo e riparto da zero
    console.error(error);
    try { for (const k of Object.keys(localStorage)) if (/^sb-.*-auth-token/.test(k)) localStorage.removeItem(k); } catch {}
    try { sessionStorage.setItem("brigo-uscito", "1"); } catch {}
    location.replace(location.pathname + "#/"); location.reload(); return;
  }
  toast("Sei uscito"); location.hash = "#/";
}

// Menu a tendina dell'account (computer): si apre passando col mouse sul nome
const MENU_IC = {
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>'
};
function acctMenu() {
  const it = (href, ic, txt, tab) => `<a role="menuitem" href="${href}"${tab ? ` data-mtab="${tab}"` : ""}>${svgI(MENU_IC[ic], 18)}<span>${txt}</span></a>`;
  return `<div class="acct-menu" role="menu" aria-label="Menu account">
    <div class="am-head">${avatar(S.profile, 40)}<span><b>${esc(S.profile.name)}</b><span class="small mut">${esc(S.user.email || "")}</span></span></div>
    ${it("#/u/" + esc(S.user.id), "user", "Il mio profilo pubblico")}
    <div class="am-sep"></div>
    ${it("#/miei", "list", "I miei annunci", "annunci")}
    ${it("#/miei", "tag", "Le mie offerte", "offerte")}
    ${it("#/preferiti", "heart", "Preferiti")}
    ${it("#/miei", "bell", "Avvisi di ricerca", "avvisi")}
    ${it("#/messaggi", "chat", "Messaggi")}
    <div class="am-sep"></div>
    ${it("#/impostazioni", "gear", "Impostazioni")}
    <button type="button" role="menuitem" class="am-out">${svgI(MENU_IC.out, 18)}<span>Esci</span></button>
  </div>`;
}

function updateHeader() {
  const p = $("#bn-prof");
  if (p) { p.href = S.user ? "#/miei" : "#/accedi"; p.lastChild.textContent = S.user ? "Profilo" : "Accedi"; }
  const a = $("#nav-acct"); if (!a) return;
  let w = a.parentElement;
  if (!w.classList.contains("acct-wrap")) {
    w = document.createElement("div"); w.className = "acct-wrap"; a.before(w); w.append(a);
    w.addEventListener("click", async e => {
      const m = e.target.closest(".acct-menu a, .am-out"); if (!m) return;
      w.classList.add("closed"); setTimeout(() => w.classList.remove("closed"), 400);
      if (m.classList.contains("am-out")) { e.preventDefault(); return logout(); }
      if (m.dataset.mtab) { S.mineTab = m.dataset.mtab; if (location.hash === "#/miei") { e.preventDefault(); showMine(); } }
    });
    w.addEventListener("keydown", e => { if (e.key === "Escape") { w.classList.add("closed"); a.focus(); setTimeout(() => w.classList.remove("closed"), 400); } });
  }
  w.querySelector(".acct-menu")?.remove();
  if (S.user && S.profile) {
    a.innerHTML = avatar(S.profile, 34) + `<span class="acct-name">${esc(S.profile.name.split(" ")[0])}</span>${svgI('<path d="M6 9l6 6 6-6"/>', 16)}`;
    a.href = "#/miei"; a.classList.add("on"); a.setAttribute("aria-label", "Il mio account"); a.setAttribute("aria-haspopup", "menu");
    w.insertAdjacentHTML("beforeend", acctMenu());
  } else {
    a.innerHTML = `<span>Accedi</span>`; a.href = "#/accedi"; a.classList.remove("on"); a.setAttribute("aria-label", "Accedi"); a.removeAttribute("aria-haspopup");
  }
}

// ---------- Profilo pubblico ----------
async function showUser(id) {
  view.innerHTML = `<a class="back" href="#/annunci">← Annunci</a><p class="mut">Caricamento…</p>`;
  const [pr, st, jr, rv] = await Promise.all([
    sb.from("profiles").select("id,name,bio,avatar,zone,created_at,demo,id_verified_at").eq("id", id).maybeSingle(),
    sb.rpc("profile_stats", { u: id }),
    sb.from("jobs").select(JOB_COLS).eq("owner", id).eq("status", "aperto").gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }),
    sb.from("reviews").select("stars,body,created_at,job_id,job_title,profiles!reviews_from_user_fkey(id,name,avatar)").eq("to_user", id).order("created_at", { ascending: false })
  ]);
  const p = pr.data;
  if (!p) { view.innerHTML = `<a class="back" href="#/annunci">← Annunci</a><div class="empty">Questo profilo non esiste.</div>`; return; }
  const stats = (st.data || [])[0] || { completed: 0, published: 0 };
  const revs = rv.data || [];
  const avg = revs.length ? revs.reduce((s, r) => s + r.stars, 0) / revs.length : 0;
  const isMe = S.user?.id === id;
  view.innerHTML = `<a class="back" href="#/annunci">← Annunci</a>
    <div class="profile-head">${avatar(p, 88)}<div><h2 class="page-title" style="margin:0">${esc(p.name)}${vMark(p)}</h2>${p.id_verified_at ? `<p class="small v-txt">Identità verificata da Brigo.ch</p>` : ""}${p.demo ? `<p style="margin:6px 0 0">${DEMO_TAG} <span class="small mut">Profilo di prova</span></p>` : ""}
      <p class="mut" style="margin:4px 0 0">${p.zone ? esc(zoneName(p.zone)) + " · " : ""}Su Brigo da ${esc(new Date(p.created_at).toLocaleDateString("it-CH", { month: "long", year: "numeric" }))}</p>
      ${revs.length ? `<p style="margin:6px 0 0">${stars({ avg_stars: avg, n: revs.length })} <b>${avg.toFixed(1)}</b></p>` : ""}</div></div>
    ${p.bio ? `<p class="d-body">${esc(p.bio)}</p>` : isMe ? `<p class="mut">Aggiungi una descrizione: chi sei, cosa sai fare, da quanti anni.</p>` : ""}
    <div class="stats"><div><b>${stats.completed}</b><span>${stats.completed === 1 ? "lavoro completato" : "lavori completati"}</span></div><div><b>${revs.length}</b><span>${revs.length === 1 ? "recensione" : "recensioni"}</span></div><div><b>${stats.published}</b><span>${stats.published === 1 ? "annuncio pubblicato" : "annunci pubblicati"}</span></div></div>
    ${isMe ? `<p><a class="btn" href="#/profilo">Modifica profilo</a></p>` : ""}
    <h3 class="sec">Annunci attivi</h3><div class="list" style="padding:0">${(jr.data || []).length ? jr.data.map(j => jobCard(j)).join("") : `<p class="mut">Nessun annuncio attivo.</p>`}</div>
    <h3 class="sec">Recensioni</h3>${revs.length ? `<div class="reviews">${revs.map(r => `<div class="review"><div><span class="stars">${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)}</span> <span class="small mut">${esc(r.profiles?.name || "Utente")} · ${ago(r.created_at)}</span></div>${r.job_title ? `<div class="rev-job">Lavoro: ${r.job_id ? `<a href="#/a/${esc(r.job_id)}">${esc(r.job_title)}</a>` : esc(r.job_title)}</div>` : ""}${r.body ? `<p>${esc(r.body)}</p>` : ""}</div>`).join("")}</div>` : `<p class="mut">Ancora nessuna recensione.</p>`}
    ${S.user && !isMe && !p.demo ? reportBox({ reported_user: id }, "Segnala questo utente") : ""}`;
  view.onsubmit = async e => {
    e.preventDefault();
    const form = e.target, btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try { await sendReport(form, new FormData(form)); } catch (err) { btn.disabled = false; fail(err); }
  };
}

// ---------- Verifica dell'identità ----------
const fmtDay = iso => new Date(iso).toLocaleDateString("it-CH", { day: "numeric", month: "long", year: "numeric" });
async function showVerify() {
  const back = `<a class="back" href="#/miei">← Il mio account</a>`;
  view.innerHTML = back + `<p class="mut">Caricamento…</p>`;
  const { data: last } = await sb.from("id_verifications").select("id,status,reason,created_at,decided_at").eq("user_id", S.user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (location.hash !== "#/verifica") return;
  const head = `<div class="narrow">${back}<h2>Verifica la tua identità</h2>`;
  if (S.profile?.id_verified_at) {
    view.innerHTML = head + `<div class="box ok-box"><h3>${vMark(S.profile)} Identità verificata</h3><p style="margin:0">Dal ${esc(fmtDay(S.profile.id_verified_at))} accanto al tuo nome c'è il segno ✓. Le foto del documento sono già state cancellate.</p></div></div>`;
    return;
  }
  if (last?.status === "in_attesa") {
    view.innerHTML = head + `<div class="box"><h3>Richiesta inviata</h3><p style="margin:0">L'hai inviata il ${esc(fmtDay(last.created_at))}. Di solito la controlliamo entro un giorno: riceverai una notifica. Le foto vengono cancellate subito dopo il controllo.</p></div></div>`;
    return;
  }
  const prev = last?.status === "rifiutata" ? `<div class="box warn-box"><p style="margin:0"><b>L'ultima verifica non è riuscita</b>${last.reason ? `: ${esc(last.reason)}` : ""}. Puoi riprovare qui sotto.</p></div>`
    : last?.status === "scaduta" ? `<div class="box warn-box"><p style="margin:0">L'ultima richiesta non è stata controllata in tempo e le foto sono state cancellate. Ci scusiamo: puoi inviarla di nuovo.</p></div>` : "";
  view.innerHTML = head + prev + `
    <p>Con la verifica, accanto al tuo nome compare il segno ${vMark({ id_verified_at: 1 })} <b>Identità verificata</b>: chi ti contatta sa che sei una persona reale.</p>
    <ul class="small" style="padding-left:18px;margin:0 0 16px;line-height:1.6">
      <li>Carica una foto del <b>fronte</b> e una del <b>retro</b> del tuo documento d'identità (carta d'identità, passaporto o permesso di soggiorno).</li>
      <li>Il nome sul documento deve corrispondere a quello del tuo profilo.</li>
      <li>Foto nitide, con tutto il documento visibile e senza riflessi.</li>
      <li>Le foto le vede solo il gestore di Brigo.ch e vengono <b>cancellate subito dopo il controllo</b> (al più tardi dopo 7 giorni).</li>
    </ul>
    <form class="f" id="f-verify">
      <label>Fronte del documento<input type="file" name="front" accept="image/*" required></label>
      <label>Retro del documento<input type="file" name="back" accept="image/*" required></label>
      <label class="check terms"><input type="checkbox" required><span>Accetto che Brigo.ch controlli queste foto per verificare la mia identità e le cancelli dopo il controllo, come spiegato nella <a href="#/privacy" target="_blank" rel="noopener">Privacy</a>.</span></label>
      <p class="err" id="v-err" hidden></p>
      <div><button class="btn p" type="submit">Invia per la verifica</button></div>
    </form></div>`;
  $("#f-verify").addEventListener("submit", async e => {
    e.preventDefault();
    const f = new FormData(e.target), btn = e.target.querySelector("button[type=submit]"), err = $("#v-err");
    btn.disabled = true; btn.textContent = "Invio in corso…"; err.hidden = true;
    const paths = [];
    try {
      for (const k of ["front", "back"]) {
        const img = await shrink(f.get(k), 2000);
        const path = `${S.user.id}/${crypto.randomUUID()}-${k === "front" ? "fronte" : "retro"}.jpg`;
        const { error } = await sb.storage.from("verifiche").upload(path, img, { contentType: "image/jpeg" });
        if (error) throw error;
        paths.push(path);
      }
      const { error } = await sb.from("id_verifications").insert({ front: paths[0], back: paths[1] });
      if (error) throw error;
      toast("Richiesta inviata"); showVerify();
    } catch (x) {
      console.error(x);
      if (paths.length) sb.storage.from("verifiche").remove(paths);
      btn.disabled = false; btn.textContent = "Invia per la verifica";
      err.hidden = false; err.textContent = "Invio non riuscito. Controlla che i file siano foto (JPG o PNG) e riprova.";
    }
  });
}

// ---------- Admin (solo per il gestore) ----------
const REJECT = ["Foto non leggibili o sfocate", "Il nome non corrisponde al profilo", "Documento scaduto", "Manca il fronte o il retro", "Non è un documento d'identità"];
async function showAdmin() {
  const back = `<a class="back" href="#/miei">← Il mio account</a>`;
  if (!S.isAdmin) { view.innerHTML = back + `<div class="empty">Questa pagina è solo per il gestore di Brigo.ch.</div>`; return; }
  view.innerHTML = back + `<h2 class="page-title">Admin</h2><p class="mut">Caricamento…</p>`;
  const [pend, done, ver] = await Promise.all([
    sb.from("id_verifications").select("id,user_id,front,back,created_at,profiles!id_verifications_user_id_fkey(id,name,avatar,created_at)").eq("status", "in_attesa").order("created_at"),
    sb.from("id_verifications").select("id,status,reason,decided_at,profiles!id_verifications_user_id_fkey(id,name)").neq("status", "in_attesa").order("decided_at", { ascending: false }).limit(15),
    sb.from("profiles").select("id,name,avatar,id_verified_at").not("id_verified_at", "is", null).order("id_verified_at", { ascending: false })
  ]);
  if (location.hash !== "#/admin") return;
  const rows = pend.data || [];
  const urls = {};
  const all = rows.flatMap(r => [r.front, r.back]).filter(Boolean);
  if (all.length) {
    const { data } = await sb.storage.from("verifiche").createSignedUrls(all, 900);
    for (const u of data || []) if (u.signedUrl) urls[u.path] = u.signedUrl;
  }
  const pic = (path, label) => urls[path] ? `<figure><button type="button" data-zoom="${esc(urls[path])}" aria-label="Ingrandisci ${label}"><img src="${esc(urls[path])}" alt="${label}"></button><figcaption class="small mut">${label}</figcaption></figure>` : `<p class="small err">${label}: foto non trovata</p>`;
  const ST = { approvata: "✓ Approvata", rifiutata: "Rifiutata", scaduta: "Scaduta (non controllata)" };
  view.innerHTML = back + `<h2 class="page-title">Admin</h2>
    <h3 class="sec">Richieste di verifica (${rows.length})</h3>
    ${rows.length ? rows.map(r => `<div class="box adm-v" data-v="${esc(r.id)}">
      <a class="person sm" href="#/u/${esc(r.user_id)}">${avatar(r.profiles, 40)}<span><b>${esc(r.profiles?.name || "Utente")}</b><br><span class="small mut">Richiesta ${ago(r.created_at)} · su Brigo dal ${esc(fmtDay(r.profiles?.created_at || r.created_at))}</span></span></a>
      <p class="small mut" style="margin:10px 0">Controlla che il nome sul documento corrisponda a «${esc(r.profiles?.name || "")}» e che il documento sia valido.</p>
      <div class="adm-pics">${pic(r.front, "Fronte")}${pic(r.back, "Retro")}</div>
      <div class="row-btns" style="margin-top:12px"><button class="btn p" data-adm="ok">Approva</button><button class="btn" data-adm="no">Rifiuta</button></div>
      <form class="f adm-no" hidden><label>Motivo (lo vede l'utente)<select name="why">${REJECT.map(x => `<option>${esc(x)}</option>`).join("")}<option value="">Altro…</option></select></label>
        <label>Dettagli (facoltativo)<input name="more" maxlength="120"></label><div><button class="btn" type="submit">Conferma rifiuto</button></div></form>
    </div>`).join("") : `<p class="mut">Nessuna richiesta in attesa.</p>`}
    <p class="small mut">Le foto si cancellano appena approvi o rifiuti; quelle non controllate si cancellano da sole dopo 7 giorni.</p>
    <h3 class="sec">Utenti verificati (${(ver.data || []).length})</h3>
    ${(ver.data || []).length ? `<div class="adm-list">${ver.data.map(p => `<div class="adm-row"><a class="person sm" href="#/u/${esc(p.id)}">${avatar(p, 32)}<span><b>${esc(p.name)}</b>${vMark(p)}<br><span class="small mut">dal ${esc(fmtDay(p.id_verified_at))}</span></span></a><button class="btn ghost" data-revoke="${esc(p.id)}">Togli verifica</button></div>`).join("")}</div>` : `<p class="mut">Ancora nessuno.</p>`}
    <h3 class="sec">Ultime decisioni</h3>
    ${(done.data || []).length ? `<div class="adm-list">${done.data.map(d => `<div class="adm-row small"><span><b>${esc(d.profiles?.name || "Utente eliminato")}</b> · ${ST[d.status] || esc(d.status)}${d.reason ? " · " + esc(d.reason) : ""}</span><span class="mut">${d.decided_at ? ago(d.decided_at) : ""}</span></div>`).join("")}</div>` : `<p class="mut">Nessuna.</p>`}`;
  const decide = async (box, ok, why) => {
    for (const b of box.querySelectorAll("button")) b.disabled = true;
    const { data: files, error } = await sb.rpc("decide_verification", { vid: box.dataset.v, approve: ok, why: why || null });
    if (error) { for (const b of box.querySelectorAll("button")) b.disabled = false; fail(error); return; }
    if (files?.length) await sb.storage.from("verifiche").remove(files);
    toast(ok ? "Identità verificata" : "Richiesta rifiutata"); showAdmin();
  };
  view.onclick = async e => {
    const z = e.target.closest("[data-zoom]"); if (z) { openViewer([z.dataset.zoom], 0); return; }
    const a = e.target.closest("[data-adm]");
    if (a) { const box = a.closest("[data-v]"); if (a.dataset.adm === "ok") decide(box, true); else { const fm = box.querySelector(".adm-no"); fm.hidden = !fm.hidden; } return; }
    const r = e.target.closest("[data-revoke]");
    if (r) {
      if (!r.dataset.sure) { r.dataset.sure = "1"; r.textContent = "Tocca di nuovo per confermare"; return; }
      r.disabled = true;
      const { error } = await sb.rpc("revoke_verification", { uid: r.dataset.revoke });
      if (error) { r.disabled = false; fail(error); return; }
      toast("Verifica tolta"); showAdmin();
    }
  };
  view.onsubmit = e => {
    e.preventDefault();
    const box = e.target.closest("[data-v]"), f = new FormData(e.target);
    const why = [f.get("why"), String(f.get("more") || "").trim()].filter(Boolean).join(": ");
    decide(box, false, why);
  };
}

// ---------- Modifica profilo ----------
// "Rohan Crotta" (da Google) → "Rohan C."
function suggestedName() {
  const full = String(S.user?.user_metadata?.full_name || S.user?.user_metadata?.name || "").trim();
  if (!full || full.includes("@")) return "";
  const w = full.split(/\s+/);
  return (w.length > 1 ? `${w[0]} ${w[w.length - 1][0].toUpperCase()}.` : w[0]).slice(0, 40);
}

function showProfileEdit() {
  const p = S.profile;
  let newAvatar = null, dropAvatar = false;
  view.innerHTML = `${p ? `<a class="back" href="#/miei">← Il mio account</a>` : ""}<div class="narrow"><h2>${p ? "Il tuo profilo" : "Come ti chiami?"}</h2>
    <p class="mut">È quello che vedono gli altri negli annunci, nelle offerte e sul tuo profilo.</p>
    <form class="f" id="f-prof">
      ${p ? `<div class="av-edit"><span id="av-prev">${avatar(p, 72)}</span><div class="row-btns"><label class="btn ghost" style="cursor:pointer">Cambia foto<input type="file" id="av-in" accept="image/*" hidden></label>${p.avatar ? `<button type="button" class="btn ghost" id="av-del">Togli</button>` : ""}</div></div>` : ""}
      <label>Nome<input name="name" required maxlength="40" value="${esc(p?.name || suggestedName())}" placeholder="Es. Marco R."></label>
      ${p ? `<label>Zona<select name="zone">${opts(ZONES, p.zone || "", "Non indicata")}</select></label>
      <label>Chi sei e cosa sai fare<textarea name="bio" maxlength="400" placeholder="Es. Giardiniere da 10 anni, lavoro anche il sabato.">${esc(p.bio || "")}</textarea></label>` : ""}
      ${p ? "" : termsCheck()}
      <p class="err" id="prof-err" hidden></p>
      <div class="row-btns"><button class="btn p" type="submit">Salva</button>${p ? `<a class="btn ghost" href="#/miei">Annulla</a>` : ""}</div></form></div>`;
  const ai = $("#av-in");
  if (ai) ai.onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    newAvatar = await shrink(f, 512, true); dropAvatar = false;
    $("#av-prev").innerHTML = `<img class="av" src="${URL.createObjectURL(newAvatar)}" alt="" style="width:72px;height:72px">`;
  };
  const ad = $("#av-del");
  if (ad) ad.onclick = () => { dropAvatar = true; newAvatar = null; $("#av-prev").innerHTML = avatar({ name: p.name }, 72); ad.remove(); };
  $("#f-prof").addEventListener("submit", async e => {
    e.preventDefault();
    const f = new FormData(e.target), btn = e.target.querySelector("button[type=submit]"), err = $("#prof-err");
    const name = String(f.get("name")).trim();
    btn.disabled = true; err.hidden = true;
    try {
      if (!p) {
        const { error } = await sb.from("profiles").insert({ id: S.user.id, name });
        if (error) throw error;
        await sb.rpc("accept_terms", { v: TERMS_V });
      } else {
        const patch = { name, zone: f.get("zone") || null, bio: String(f.get("bio") || "").trim() || null };
        const old = p.avatar;
        if (newAvatar) {
          const path = `${S.user.id}/avatar-${crypto.randomUUID()}.jpg`;
          const { error } = await sb.storage.from("foto").upload(path, newAvatar, { contentType: "image/jpeg" });
          if (error) throw error;
          patch.avatar = path;
        } else if (dropAvatar) patch.avatar = null;
        const { error } = await sb.from("profiles").update(patch).eq("id", S.user.id);
        if (error) throw error;
        if (old && (newAvatar || dropAvatar)) sb.storage.from("foto").remove([old]);
      }
      S.profile = await loadProfile();
      updateHeader();
      toast("Profilo salvato");
      const next = S.after || (p ? "#/miei" : "#/"); S.after = null;
      location.hash = next === "#/profilo" ? "#/" : next;
    } catch (x) { console.error(x); btn.disabled = false; err.hidden = false; err.textContent = "Non è stato possibile salvare. Riprova."; }
  });
}


// ---------- Pagine Privacy e Termini e condizioni ----------
const GESTORE = "Rohan Crotta, 6500 Bellinzona (Ticino, Svizzera)";
const CONTATTO = "info@brigo.ch";
const AGGIORNATO = "20 dicembre 2026";
// Versione di Termini e condizioni e Privacy da accettare: se cambi qualcosa di importante, aggiorna questa data
// e a tutti verrà chiesto di accettarli di nuovo al prossimo accesso (la verifica d'identità del 20.12 è facoltativa
// e chiede il suo consenso a parte, per questo la versione non è cambiata).
const TERMS_V = "2026-12-17";
// newTab: nel modulo di registrazione i link si aprono a parte, così i dati inseriti non si perdono
const termsLabel = (newTab = true) => { const t = newTab ? ` target="_blank" rel="noopener"` : ""; return `Ho letto e accetto i <a href="#/termini"${t}>Termini e condizioni</a> e la <a href="#/privacy"${t}>Privacy</a> di Brigo.ch`; };
const termsCheck = (newTab = true) => `<label class="check terms"><input type="checkbox" name="terms" required><span>${termsLabel(newTab)}</span></label>`;
const onLegalPage = () => /^#\/(termini|regole|privacy)$/.test(location.hash);
let termsOk = false, termsBusy = false;
function hideTerms() { const d = $("#terms-bg"); if (d) { d.remove(); document.body.classList.remove("noscroll"); } }
// Mentre si leggono Termini o Privacy la finestra non copre la pagina: torna quando si esce da lì
window.addEventListener("hashchange", () => { if (onLegalPage()) hideTerms(); else checkTerms(); });
async function checkTerms() {
  if (termsOk || termsBusy || !S.user || !S.profile || S.user.is_anonymous || $("#terms-bg") || onLegalPage()) return;
  termsBusy = true;
  const { data, error } = await sb.from("terms_acceptances").select("version").eq("version", TERMS_V).maybeSingle();
  termsBusy = false;
  if (error) return;
  if (data) { termsOk = true; return; }
  // chi ha appena creato l'account con email ha già spuntato la casella
  if (S.user.user_metadata?.terms_v === TERMS_V) { const r = await sb.rpc("accept_terms", { v: TERMS_V }); if (!r.error) termsOk = true; return; }
  if (onLegalPage() || $("#terms-bg")) return;
  const d = document.createElement("div"); d.id = "terms-bg"; d.className = "sheet-bg";
  d.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="terms-h"><h3 id="terms-h" style="margin-top:0">Termini e condizioni e Privacy</h3>
    <p>Per continuare a usare il tuo account, leggi e accetta i Termini e condizioni e l'informativa sulla Privacy di Brigo.ch. Ci vuole un minuto.</p>
    <form class="f" id="f-terms">${termsCheck(false)}<p class="err" id="terms-err" hidden></p>
    <div class="row-btns"><button class="btn p" type="submit">Accetto</button><button class="btn ghost" type="button" id="terms-out">Esci dall'account</button></div></form></div>`;
  document.body.append(d); document.body.classList.add("noscroll");
  $("#terms-out").onclick = () => { d.remove(); document.body.classList.remove("noscroll"); logout(); };
  $("#f-terms").onsubmit = async e => {
    e.preventDefault();
    const btn = e.target.querySelector("button[type=submit]"); btn.disabled = true;
    const { error } = await sb.rpc("accept_terms", { v: TERMS_V });
    if (error) { btn.disabled = false; const m = $("#terms-err"); m.hidden = false; m.textContent = "Non è stato possibile salvare. Riprova."; return; }
    termsOk = true; hideTerms(); toast("Grazie!");
  };
}
function showLegal(kind) {
  const mail = `<a href="mailto:${CONTATTO}">${CONTATTO}</a>`;
  const P = {
    privacy: `<h2>Privacy</h2>
      <p class="mut">Come Brigo.ch tratta i tuoi dati. Ultimo aggiornamento: ${AGGIORNATO}.</p>
      <h3>Chi è responsabile</h3>
      <p>Brigo.ch è gestito da ${GESTORE}. Per qualsiasi domanda sui tuoi dati scrivi a ${mail}.</p>
      <h3>Quali dati raccogliamo</h3>
      <ul>
        <li><b>Account:</b> email e password. La password è salvata solo in forma cifrata: nemmeno noi possiamo leggerla. Se entri con Google riceviamo da Google solo il tuo nome e la tua email, mai la password del tuo account Google.</li>
        <li><b>Profilo:</b> il nome che scegli, la foto profilo e la presentazione, se le aggiungi.</li>
        <li><b>Quello che pubblichi:</b> annunci con foto, luogo e prezzo, offerte, messaggi in chat e recensioni.</li>
        <li><b>Uso del sito:</b> preferiti, ricerche salvate, notifiche e segnalazioni che fai.</li>
      </ul>
      <p>Non chiediamo indirizzo, telefono né dati di pagamento: il pagamento si accorda direttamente tra le persone.</p>
      <h3>Verifica dell'identità (facoltativa)</h3>
      <p>Se chiedi la verifica, carichi una foto del fronte e del retro del tuo documento d'identità. Le foto stanno in un'area privata: le vede solo il gestore di Brigo.ch, solo per controllare che nome e foto corrispondano al tuo profilo. Vengono <b>cancellate subito dopo il controllo</b>, e comunque al più tardi dopo 7 giorni. Conserviamo solo l'esito e la data della verifica, che compaiono sul tuo profilo con il segno ✓.</p>
      <h3>Chi vede cosa</h3>
      <ul>
        <li>Annunci, nome, foto profilo, presentazione e recensioni sono <b>pubblici</b>: chiunque visiti il sito li vede.</li>
        <li>Offerte e chat le vedono <b>solo le due persone coinvolte</b>.</li>
        <li>La tua email non viene mostrata a nessun altro utente.</li>
      </ul>
      <h3>Perché li usiamo</h3>
      <p>Solo per far funzionare Brigo.ch: farti entrare nel tuo account, mostrare i tuoi annunci, consegnare offerte e messaggi, mandarti i codici di conferma e di recupero password, e controllare le segnalazioni. Non vendiamo i tuoi dati e non mostriamo pubblicità.</p>
      <h3>Statistiche delle visite</h3>
      <p>Contiamo in modo anonimo quante persone visitano il sito ogni giorno, quante pagine vengono aperte e quante volte viene visto ogni annuncio. Salviamo solo questi totali: niente indirizzo IP, niente cookie e niente dati che permettano di riconoscerti. Per non contarti due volte nello stesso giorno, il browser tiene in memoria solo la data della tua ultima visita. Non usiamo servizi esterni di statistica o pubblicità.</p>
      <h3>Dove sono salvati</h3>
      <p>Per funzionare Brigo.ch usa alcuni fornitori esterni:</p>
      <ul>
        <li><b>Supabase</b>: database, account e foto, su server in Irlanda (UE).</li>
        <li><b>Resend</b>: invio delle email con i codici, da server in Irlanda (UE).</li>
        <li><b>GitHub Pages</b>: pubblica le pagine del sito (non riceve i tuoi dati di account).</li>
        <li><b>Google</b>: solo se scegli "Continua con Google". Nella pagina di accesso il pulsante viene caricato da Google; accedi con Google, che ci conferma il tuo nome e la tua email.</li>
        <li><b>jsDelivr</b>: fornisce un componente tecnico del sito; come ogni sito, riceve l'indirizzo IP del tuo dispositivo.</li>
      </ul>
      <p>Alcuni di questi fornitori sono società con sede negli Stati Uniti.</p>
      <h3>Cookie e memoria del browser</h3>
      <p>Brigo.ch non usa cookie pubblicitari né di statistica. Il browser tiene solo ciò che serve: la sessione per restare connesso, i filtri di ricerca che hai scelto e la data dell'ultima visita per le statistiche anonime.</p>
      <h3>Per quanto tempo</h3>
      <p>I tuoi dati restano finché hai l'account. Puoi cancellare in ogni momento i singoli annunci, oppure tutto l'account da <a href="#/impostazioni">Impostazioni</a>: profilo, annunci con le foto, offerte, messaggi, preferiti e ricerche vengono eliminati. Le recensioni che hai lasciato o ricevuto vengono cancellate insieme all'account.</p>
      <h3>I tuoi diritti</h3>
      <p>Secondo la legge svizzera sulla protezione dei dati puoi chiedere quali dati abbiamo su di te, farli correggere o cancellare. Scrivi a ${mail}: ti rispondiamo entro 30 giorni.</p>`,
    regole: `<h2>Termini e condizioni di Brigo.ch</h2>
      <p class="mut">Usando Brigo.ch accetti questi termini e condizioni. Ultimo aggiornamento: ${AGGIORNATO}.</p>
      <h3>Cos'è Brigo.ch</h3>
      <p>Brigo.ch è una bacheca che mette in contatto chi cerca aiuto per un lavoretto e chi lo offre, in Ticino. Brigo.ch non è parte degli accordi tra gli utenti, non svolge i lavori e non garantisce chi li svolge.</p>
      <h3>Pagamenti</h3>
      <p>Prezzo, modo di pagamento (TWINT, contanti, bonifico…) e tempi li decidete voi due. Brigo.ch non incassa, non trattiene e non rimborsa nulla. Consiglio: pagate a lavoro fatto e non mandate mai soldi in anticipo a sconosciuti.</p>
      <h3>Il tuo account</h3>
      <ul>
        <li>Usa il tuo nome vero o un nome riconoscibile e un'email tua.</li>
        <li>Un account a persona. Tieni per te la password.</li>
        <li>Sei responsabile di quello che pubblichi e di come ti comporti con gli altri.</li>
      </ul>
      <h3>Cosa non è permesso</h3>
      <ul>
        <li>Lavori illegali, pericolosi o che richiedono permessi che non hai.</li>
        <li>Truffe, richieste di soldi in anticipo, link sospetti.</li>
        <li>Offese, minacce, discriminazioni, contenuti sessuali.</li>
        <li>Pubblicità, spam e annunci copiati più volte.</li>
        <li>Foto che non sono tue o che mostrano altre persone senza il loro permesso.</li>
        <li>Dati personali di altri (indirizzi, numeri, documenti) negli annunci.</li>
      </ul>
      <h3>Identità verificata</h3>
      <p>Il segno ✓ "Identità verificata" vuol dire solo che Brigo.ch ha controllato un documento d'identità e che il nome corrisponde al profilo. Non è una garanzia sulla qualità del lavoro né sull'affidabilità della persona: per questo ci sono le recensioni.</p>
      <h3>Segnalazioni e controlli</h3>
      <p>Se qualcosa non va, usa "Segnala" sull'annuncio o sul profilo. Brigo.ch può togliere annunci, recensioni o account che non rispettano questi termini, anche senza preavviso.</p>
      <h3>Assicurazioni, tasse e sicurezza</h3>
      <p>Chi offre un lavoro si occupa da sé di eventuali assicurazioni, permessi e imposte. Per lavori rischiosi (altezze, impianti elettrici, gas…) rivolgetevi a professionisti.</p>
      <h3>Responsabilità</h3>
      <p>Brigo.ch fa il possibile perché il sito funzioni, ma non può garantire che sia sempre disponibile e senza errori. Brigo.ch non risponde di danni nati dagli accordi o dai lavori tra utenti, nei limiti consentiti dalla legge.</p>
      <h3>Modifiche e contatti</h3>
      <p>Questi termini possono cambiare: la versione valida è sempre questa pagina. Vale il diritto svizzero. Per domande: ${mail}.</p>`,
  };
  view.innerHTML = `<a class="back" href="#/annunci">← Annunci</a><div class="narrow legal">${P[kind]}
    <p class="small mut" style="margin-top:28px">${kind === "privacy" ? `Vedi anche i <a href="#/termini">Termini e condizioni</a>.` : `Vedi anche la <a href="#/privacy">Privacy</a>.`}</p></div>`;
}

// ---------- Accesso ----------
const authMsg = e => {
  const m = String(e?.message || "").toLowerCase();
  if (e?.status === 429) return "Troppi tentativi di fila. Aspetta qualche minuto e riprova.";
  if (m.includes("invalid login")) return "Email o password sbagliate.";
  if (m.includes("already registered") || m.includes("already been registered") || m.includes("already exists")) return "Esiste già un account con questa email: usa Accedi.";
  if (m.includes("email not confirmed")) return "Devi ancora confermare la tua email: inserisci il codice che ti abbiamo mandato.";
  if (m.includes("expired") || m.includes("otp") || m.includes("token")) return "Codice sbagliato o scaduto. Controlla o chiedine uno nuovo.";
  if (m.includes("rate limit") || m.includes("security purposes")) return "Hai già chiesto un codice da poco: aspetta un minuto e riprova.";
  if (m.includes("password")) return "La password deve avere almeno 6 caratteri.";
  if (m.includes("invalid") && m.includes("email")) return "Controlla l'indirizzo email.";
  return "Non è stato possibile entrare. Riprova tra poco.";
};

function showLogin(mode) {
  if (S.user && !S.user.is_anonymous) { location.hash = S.profile ? (S.after || "#/") : "#/profilo"; return; }
  const signup = mode === "signup";
  view.innerHTML = `<div class="narrow"><h2>${signup ? "Crea il tuo account" : "Accedi a Brigo"}</h2>
    <p class="mut">${signup ? "Bastano pochi secondi. Il tuo account funziona su ogni telefono." : "Entra con Google oppure con email e password."}</p>
    ${GOOGLE_ON ? `<div id="g-wrap"><div id="g-gis" class="g-gis" hidden></div><button type="button" id="g-btn" class="g-btn">${G_LOGO}<span>Continua con Google</span></button><p class="err" id="g-err" hidden></p><div class="or"><span>oppure con email</span></div></div>` : ""}
    <form class="f" id="f-login">
      ${signup ? `<label>Il tuo nome<input name="name" required maxlength="40" autocomplete="name" placeholder="Es. Marco R."><span class="small mut" style="font-weight:400">Lo vedono gli altri negli annunci.</span></label>` : ""}
      <label>Email<input name="email" type="email" required autocomplete="email" autocapitalize="off" placeholder="nome@esempio.ch"></label>
      <label>Password<input name="password" type="password" required minlength="6" autocomplete="${signup ? "new-password" : "current-password"}" placeholder="Almeno 6 caratteri"></label>
      ${signup ? `<label>Ripeti la password<input name="password2" type="password" required minlength="6" autocomplete="new-password"></label>${termsCheck()}` : ""}
      <p class="err" id="login-err" hidden></p>
      <div><button class="btn p" type="submit">${signup ? "Crea account" : "Accedi"}</button></div>
      ${signup ? "" : `<p style="margin:0"><a href="#/password">Password dimenticata?</a></p>`}
    </form>
    <p style="margin-top:20px">${signup ? `Hai già un account? <a href="#/accedi" id="switch">Accedi</a>` : `Sei nuovo? <a href="#/accedi" id="switch">Crea un account</a>`}</p></div>`;
  $("#switch").onclick = e => { e.preventDefault(); showLogin(signup ? "login" : "signup"); };
  setupGoogle(signup);
  $("#f-login").addEventListener("submit", async e => {
    e.preventDefault();
    const f = new FormData(e.target), btn = e.target.querySelector("button[type=submit]");
    const email = String(f.get("email")).trim().toLowerCase(), password = String(f.get("password"));
    if (signup && password !== String(f.get("password2"))) { const m = $("#login-err"); m.hidden = false; m.textContent = "Le due password non coincidono."; return; }
    btn.disabled = true;
    let error;
    if (signup) {
      S.pendingName = String(f.get("name")).trim();
      let data;
      ({ data, error } = await sb.auth.signUp({ email, password, options: { data: { name: S.pendingName, terms_v: TERMS_V } } }));
      if (!error && !data?.session) { showCode({ email, type: "signup" }); return; }
    } else {
      ({ error } = await sb.auth.signInWithPassword({ email, password }));
      if (error && /email not confirmed/i.test(error.message || "")) {
        await sb.auth.resend({ type: "signup", email }).catch(() => {});
        showCode({ email, type: "signup", again: true }); return;
      }
    }
    if (error) { S.pendingName = null; btn.disabled = false; console.error(error); const m = $("#login-err"); m.hidden = false; m.textContent = authMsg(error); }
  });
}

// ---------- Accesso con Google ----------
// 1) Pulsante ufficiale di Google in una finestrella: Google mostra "brigo.ch".
// 2) Se il pulsante non si carica o la finestrella non si apre, si va sulla pagina di Google (via Supabase).
const GOOGLE_ON = true;
const GOOGLE_CLIENT_ID = "1070608457707-prvmmjesiqf5elnfp3rfcb27qeggm152.apps.googleusercontent.com";
const G_LOGO = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
const gErr = () => { const m = $("#g-err"); if (m) { m.hidden = false; m.textContent = "Accesso con Google non riuscito. Riprova oppure usa email e password."; } };
async function googleRedirect(btn) {
  if (btn) btn.disabled = true;
  try { if (S.after) localStorage.setItem("fixo-after", S.after); } catch {}
  const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + "/", queryParams: { prompt: "select_account" } } });
  if (error) { console.error(error); if (btn) btn.disabled = false; gErr(); }
}
let gisLoad = null;
const loadGis = () => gisLoad ||= new Promise((ok, ko) => {
  const sc = document.createElement("script"); sc.src = "https://accounts.google.com/gsi/client"; sc.async = true;
  sc.onload = ok; sc.onerror = () => { gisLoad = null; ko(new Error("gsi")); }; document.head.append(sc);
  setTimeout(() => ko(new Error("gsi timeout")), 6000);
});
async function sha256hex(t) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
async function setupGoogle(signup) {
  const own = $("#g-btn"), box = $("#g-gis");
  if (!own) return;
  own.onclick = e => googleRedirect(e.currentTarget);   // riserva, visibile finché il pulsante di Google non è pronto
  try {
    await loadGis();
    if (!box?.isConnected) return;
    const raw = crypto.randomUUID() + crypto.randomUUID();
    google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID, nonce: await sha256hex(raw), ux_mode: "popup", use_fedcm_for_button: false, auto_select: false,
      callback: async r => {
        const { error } = await sb.auth.signInWithIdToken({ provider: "google", token: r.credential, nonce: raw });
        if (error) { console.error(error); gErr(); }
      }
    });
    // se dopo il clic la finestrella di Google non si apre (la pagina non perde il fuoco), usa la pagina di Google
    let waiting = null;
    const opened = () => { clearTimeout(waiting); waiting = null; };
    window.addEventListener("blur", opened);
    google.accounts.id.renderButton(box, {
      type: "standard", theme: "outline", size: "large", shape: "rectangular", text: signup ? "signup_with" : "continue_with",
      logo_alignment: "center", locale: "it", width: Math.min(400, Math.max(240, box.parentElement.clientWidth || 320)),
      click_listener: () => { clearTimeout(waiting); waiting = setTimeout(() => { if (document.hasFocus() && $("#g-btn")) googleRedirect(); }, 2500); }
    });
    // mostra il pulsante di Google al posto del nostro solo quando è davvero disegnato
    for (let i = 0; i < 20 && !box.querySelector("iframe"); i++) await new Promise(r => setTimeout(r, 150));
    if (box.querySelector("iframe")) { own.hidden = true; box.hidden = false; }
  } catch (e) { console.warn("Google: uso la pagina di accesso", e); }
}

// ---------- Codici via email (conferma account, password dimenticata, cambio email) ----------
function pendingCode() { try { return JSON.parse(sessionStorage.getItem("brigo-code") || "null"); } catch { return null; } }
function setPending(p) { try { p ? sessionStorage.setItem("brigo-code", JSON.stringify(p)) : sessionStorage.removeItem("brigo-code"); } catch {} }

function showCode(p) {
  setPending(p);
  if (location.hash !== "#/codice") history.replaceState(null, "", "#/codice");
  const T = {
    signup: ["Conferma la tua email", p.again ? "Il tuo account non è ancora confermato. Ti abbiamo appena mandato un nuovo codice a" : "Ti abbiamo mandato un codice a"],
    recovery: ["Recupera la password", "Se esiste un account con questa email, ti abbiamo mandato un codice a"],
    email_change: ["Conferma la nuova email", "Ti abbiamo mandato un codice al nuovo indirizzo"],
  }[p.type];
  view.innerHTML = `${p.back ? `<a class="back" href="${esc(p.back)}">← Indietro</a>` : ""}<div class="narrow"><h2>${T[0]}</h2>
    <p class="mut">${T[1]} <b>${esc(p.email)}</b>. Scrivilo qui sotto: vale 1 ora.</p>
    <form class="f" id="f-code">
      <label>Codice<input name="code" class="code-in" inputmode="numeric" autocomplete="one-time-code" required pattern="[0-9 ]{6,12}" maxlength="12" placeholder="123456"></label>
      <p class="err" id="code-err" hidden></p>
      <div><button class="btn p" type="submit">Conferma</button></div>
    </form>
    <p class="small mut" style="margin-top:18px">Non trovi l'email? Guarda anche nella cartella spam.<br>
      <a href="#" id="code-again">Mandami un nuovo codice</a> · <a href="#/accedi" id="code-cancel">Ricomincia</a></p></div>`;
  const err = $("#code-err");
  $("#code-cancel").onclick = () => setPending(null);
  $("#code-again").onclick = async e => {
    e.preventDefault();
    const { error } = p.type === "recovery" ? await sb.auth.resetPasswordForEmail(p.email) : await sb.auth.resend({ type: p.type, email: p.email });
    if (error) { err.hidden = false; err.textContent = authMsg(error); return; }
    err.hidden = true; toast("Nuovo codice inviato");
  };
  $("#f-code").addEventListener("submit", async e => {
    e.preventDefault();
    const btn = e.target.querySelector("button"), token = String(new FormData(e.target).get("code")).replace(/\D/g, "");
    btn.disabled = true; err.hidden = true;
    if (p.type === "recovery") S.recovering = true;
    const { data, error } = await sb.auth.verifyOtp({ email: p.email, token, type: p.type === "signup" ? "email" : p.type });
    if (error) { console.error(error); S.recovering = false; btn.disabled = false; err.hidden = false; err.textContent = authMsg(error); return; }
    setPending(null);
    if (p.type === "recovery") { showNewPassword(); return; }
    if (p.type === "email_change") {
      if (data?.user) S.user = data.user;
      toast("Email confermata"); location.hash = p.back || "#/miei"; return;
    }
    toast("Email confermata, benvenuto su Brigo!");
    // l'accesso fa ripartire l'app da sola (onAuthStateChange)
  });
  setTimeout(() => $("#f-code input")?.focus(), 50);
}

function showForgot() {
  view.innerHTML = `<a class="back" href="#/accedi">← Accedi</a><div class="narrow"><h2>Password dimenticata?</h2>
    <p class="mut">Scrivi l'email del tuo account: ti mandiamo un codice per sceglierne una nuova.</p>
    <form class="f" id="f-forgot"><label>Email<input name="email" type="email" required autocomplete="email" autocapitalize="off" placeholder="nome@esempio.ch"></label>
    <p class="err" id="forgot-err" hidden></p><div><button class="btn p" type="submit">Mandami il codice</button></div></form></div>`;
  $("#f-forgot").addEventListener("submit", async e => {
    e.preventDefault();
    const btn = e.target.querySelector("button"), email = String(new FormData(e.target).get("email")).trim().toLowerCase();
    btn.disabled = true;
    const { error } = await sb.auth.resetPasswordForEmail(email);
    if (error) { btn.disabled = false; const m = $("#forgot-err"); m.hidden = false; m.textContent = authMsg(error); return; }
    showCode({ email, type: "recovery", back: "#/password" });
  });
}

function showNewPassword() {
  S.recovering = true;
  view.innerHTML = `<div class="narrow"><h2>Scegli una nuova password</h2>
    <form class="f" id="f-newpw">
      <label>Nuova password<input name="p1" type="password" required minlength="6" autocomplete="new-password" placeholder="Almeno 6 caratteri"></label>
      <label>Ripeti la password<input name="p2" type="password" required minlength="6" autocomplete="new-password"></label>
      <p class="err" id="newpw-err" hidden></p><div><button class="btn p" type="submit">Salva la password</button></div></form></div>`;
  $("#f-newpw").addEventListener("submit", async e => {
    e.preventDefault();
    const f = new FormData(e.target), btn = e.target.querySelector("button"), m = $("#newpw-err");
    if (f.get("p1") !== f.get("p2")) { m.hidden = false; m.textContent = "Le due password non coincidono."; return; }
    btn.disabled = true;
    const { error } = await sb.auth.updateUser({ password: String(f.get("p1")) });
    if (error) { btn.disabled = false; m.hidden = false; m.textContent = authMsg(error); return; }
    S.recovering = false; toast("Password cambiata. Sei dentro!"); location.hash = "#/";
  });
}

function upgradeBox() {
  if (!S.user?.is_anonymous) return "";
  return `<div class="box hl"><h3>Proteggi il tuo account</h3>
    <p style="margin:0 0 12px">Ora il tuo account esiste solo su questo telefono. Aggiungi email e password per entrare anche da altri dispositivi e reti, con tutti i tuoi annunci.</p>
    <form class="f" id="f-up"><label>Email<input name="email" type="email" required autocomplete="email" autocapitalize="off"></label>
    <label>Password<input name="password" type="password" required minlength="6" autocomplete="new-password" placeholder="Almeno 6 caratteri"></label>
    <label>Ripeti la password<input name="password2" type="password" required minlength="6" autocomplete="new-password"></label>
    <p class="err" id="up-err" hidden></p><div><button class="btn p" type="submit">Salva email e password</button></div></form></div>`;
}
function bindUpgrade() {
  const form = $("#f-up"); if (!form) return;
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const f = new FormData(form), btn = form.querySelector("button"), m = $("#up-err");
    if (f.get("password") !== f.get("password2")) { m.hidden = false; m.textContent = "Le due password non coincidono."; return; }
    btn.disabled = true; m.hidden = true;
    const { data, error } = await sb.auth.updateUser({ email: String(f.get("email")).trim().toLowerCase(), password: String(f.get("password")) });
    if (error) { btn.disabled = false; m.hidden = false; m.textContent = authMsg(error); console.error(error); return; }
    if (data?.user && !data.user.is_anonymous && data.user.email) { S.user = data.user; toast("Fatto! Ora puoi accedere da qualsiasi dispositivo."); showMine(); }
    else showCode({ email: String(f.get("email")).trim().toLowerCase(), type: "email_change", back: "#/miei" });
  });
}

// Link email non valido (vecchie versioni)
{
  const q = new URLSearchParams(location.search);
  const hq = new URLSearchParams(location.hash.replace(/^#/, ""));
  if (q.get("error_description") || hq.get("error_description")) {
    setTimeout(() => toast("Il link non è valido o è scaduto."), 500);
    history.replaceState(null, "", location.pathname + "#/accedi");
  }
}

// Nuovi messaggi in tempo reale
sb.channel("chat").on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, p => {
  const m = p.new; if (!m?.offer_id || !S.user) return;
  if (m.offer_id === S.thread) { loadMessages(m.offer_id); return; }
  refreshChatBadge();
  if (m.sender !== S.user.id) {
    if (location.hash === "#/messaggi") showChats();
    else toast("Hai un nuovo messaggio");
  }
}).subscribe();

// ---------- Avvio ----------
sb.auth.onAuthStateChange((event, session) => {
  // Le chiamate a Supabase vanno fatte fuori da questo callback
  setTimeout(async () => {
    const was = S.user?.id;
    S.user = session?.user ?? null;
    if (S.ready && S.user?.id === was) return;
    termsOk = false; hideTerms();
    S.profile = await loadProfile();
    S.isAdmin = false;
    if (S.user) { const { data } = await sb.rpc("is_admin"); S.isAdmin = data === true; }
    // nome automatico solo per chi si è registrato con email (chi entra con Google sceglie il nome nella pagina "Come ti chiami?")
    const startName = S.pendingName || (S.user?.app_metadata?.provider === "email" ? S.user?.user_metadata?.name : null);
    if (S.user && !S.profile && startName) {
      const { error } = await sb.from("profiles").insert({ id: S.user.id, name: String(startName).slice(0, 40) });
      if (error) console.error(error);
      S.pendingName = null;
      S.profile = await loadProfile();
    }
    await loadFavs();
    if (S.user && !S.after) { try { S.after = localStorage.getItem("fixo-after"); localStorage.removeItem("fixo-after"); } catch {} }
    S.ready = true;
    updateHeader();
    if (S.recovering) return;
    watchNotifs();
    checkTerms();
    if (S.user && !S.profile) { if (location.hash !== "#/profilo") { location.hash = "#/profilo"; return; } return route(); }
    if (S.user && S.after) { const n = S.after; S.after = null; if (location.hash !== n) { location.hash = n; return; } }
    route();
  }, 0);
});
