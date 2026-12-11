// Fixo.ch — app principale
// Funziona come sito statico (GitHub Pages) con Supabase come database.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { flowType: "implicit" } });

// ---------- Utilità ----------
const CATS = [["casa","Casa e riparazioni"],["giardino","Giardino"],["edilizia","Edilizia"],["informatica","Informatica"],["pulizie","Pulizie"],["traslochi","Traslochi e trasporti"],["auto","Auto e moto"],["lezioni","Lezioni"],["altro","Altro"]];
const catName = c => (CATS.find(x => x[0] === c) || [0, "Altro"])[1];
const STAT = { aperto: ["Aperto", "open"], assegnato: ["Assegnato", ""], completato: ["Completato", "ok"] };
const $ = s => document.querySelector(s);
const view = $("#view");
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const chf = n => "CHF " + Number(n || 0).toLocaleString("de-CH");
const ago = iso => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "adesso"; if (m < 60) return m + " min fa";
  const h = Math.round(m / 60); if (h < 24) return h + " h fa";
  const d = Math.round(h / 24); return d === 1 ? "ieri" : d + " giorni fa";
};
const photoUrl = path => sb.storage.from("foto").getPublicUrl(path).data.publicUrl;
const stars = r => r ? `<span class="stars" aria-label="${r.avg_stars} stelle su 5">${"★".repeat(Math.round(r.avg_stars))}${"☆".repeat(5 - Math.round(r.avg_stars))}</span> <span class="small mut">(${r.n})</span>` : "";
function toast(t) { const p = document.createElement("div"); p.className = "toast"; p.textContent = t; document.body.append(p); setTimeout(() => p.remove(), 4000); }
function fail(e) { console.error(e); toast("Qualcosa non ha funzionato. Riprova tra poco."); }

// ---------- Stato ----------
const S = { user: null, profile: null, ready: false, cat: "", q: "", after: null, thread: null, photos: [] };

async function loadProfile() {
  if (!S.user) return null;
  const { data } = await sb.from("profiles").select("id,name").eq("id", S.user.id).maybeSingle();
  return data;
}
async function ratingsFor(ids) {
  const u = [...new Set(ids.filter(Boolean))];
  if (!u.length) return {};
  const { data } = await sb.from("user_ratings").select("*").in("user_id", u);
  return Object.fromEntries((data || []).map(r => [r.user_id, r]));
}

// Serve accesso e profilo: altrimenti manda al login
function needAuth() {
  if (!S.user) { S.after = location.hash; location.hash = "#/accedi"; return false; }
  if (!S.profile) { S.after = location.hash; location.hash = "#/profilo"; return false; }
  return true;
}

// ---------- Router ----------
async function route() {
  if (!S.ready) return;
  const h = location.hash || "#/";
  S.thread = null;
  window.scrollTo(0, 0);
  try {
    if (h === "#/" || h === "#") return showList();
    if (h === "#/nuovo") return needAuth() && showNew();
    if (h === "#/miei") return needAuth() && showMine();
    if (h === "#/notifiche") return needAuth() && showNotifs();
    if (h === "#/accedi") return showLogin();
    if (h === "#/profilo") return S.user ? showProfile() : (location.hash = "#/accedi");
    const m = h.match(/^#\/a\/([0-9a-f-]{36})$/);
    if (m) return showDetail(m[1]);
    location.hash = "#/";
  } catch (e) { fail(e); }
}
window.addEventListener("hashchange", route);

// ---------- Lista annunci ----------
function jobCard(j, extra = "") {
  const st = STAT[j.status] || STAT.aperto;
  const ph = (j.photos || [])[0];
  return `<a class="job ${ph ? "im" : ""}" href="#/a/${esc(j.id)}">${ph ? `<img class="th" src="${esc(photoUrl(ph))}" alt="" loading="lazy">` : ""}
  <div><h3>${esc(j.title)}</h3><div class="meta">${extra}<span class="tag ${st[1]}">${st[0]}</span><span>${esc(catName(j.cat))}</span><span>${esc(j.place)}</span><span>${j.offer_count} ${j.offer_count === 1 ? "offerta" : "offerte"}</span><span>${ago(j.created_at)}</span></div></div>
  <div class="price">${chf(j.budget)}</div></a>`;
}

function showList() {
  view.innerHTML = `<section>
    <div class="intro"><h1>Hai un lavoretto da fare? Chi lo sa fare ti fa un'offerta.</h1>
    <p>Pubblichi cosa ti serve e quanto offri, ricevi proposte, scegli tu.</p></div>
    <div class="search"><input id="q" type="search" placeholder="Cerca: finestra, siepe, computer…" aria-label="Cerca annunci" value="${esc(S.q)}"></div>
    <div class="chips" role="group" aria-label="Categorie">${[["", "Tutte"], ...CATS].map(([k, n]) => `<button class="chip" data-cat="${k}" aria-pressed="${k === S.cat}">${n}</button>`).join("")}</div>
    <p class="small mut" id="status">Caricamento annunci…</p>
    <div class="list" id="list"></div></section>`;
  let t;
  $("#q").addEventListener("input", e => { S.q = e.target.value; clearTimeout(t); t = setTimeout(loadList, 300); });
  view.querySelector(".chips").addEventListener("click", e => {
    const b = e.target.closest(".chip"); if (!b) return;
    S.cat = b.dataset.cat;
    for (const c of view.querySelectorAll(".chip")) c.setAttribute("aria-pressed", c.dataset.cat === S.cat);
    loadList();
  });
  loadList();
}

let listReq = 0;
async function loadList() {
  const my = ++listReq;
  let q = sb.from("jobs").select("id,title,cat,place,budget,status,photos,offer_count,created_at")
    .neq("status", "completato").order("created_at", { ascending: false }).limit(100);
  if (S.cat) q = q.eq("cat", S.cat);
  const term = S.q.trim().replace(/[,()%*\\.:"']/g, " ").trim();
  if (term) q = q.or(`title.ilike.%${term}%,description.ilike.%${term}%,place.ilike.%${term}%`);
  const { data, error } = await q;
  if (my !== listReq || !$("#list")) return;
  if (error) { $("#status").textContent = "Non riesco a caricare gli annunci. Riprova più tardi."; console.error(error); return; }
  $("#status").textContent = data.length ? `${data.length} annunci` : "";
  $("#list").innerHTML = data.length ? data.map(j => jobCard(j)).join("")
    : `<div class="empty">Nessun annuncio qui per ora.<br><br><a class="btn p" href="#/nuovo">Pubblica il primo</a></div>`;
}

// ---------- Dettaglio annuncio ----------
async function showDetail(id) {
  view.innerHTML = `<a class="back" href="#/">← Annunci</a><p class="mut">Caricamento…</p>`;
  const { data: j, error } = await sb.from("jobs").select("*, profiles(name)").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!j) { view.innerHTML = `<a class="back" href="#/">← Annunci</a><div class="empty">Questo annuncio non c'è più.</div>`; return; }

  const me = S.user?.id;
  const mine = me && j.owner === me;
  let offers = [];
  if (me) {
    const r = await sb.from("offers").select("*, profiles(name)").eq("job_id", id).order("price");
    if (r.error) throw r.error;
    offers = r.data;
  }
  const { data: rev } = await sb.from("reviews").select("id").eq("job_id", id).maybeSingle();
  const R = await ratingsFor([j.owner, ...offers.map(o => o.by_user)]);
  const acc = offers.find(o => o.id === j.accepted_offer);
  const myOffer = offers.find(o => o.by_user === me);
  const st = STAT[j.status] || STAT.aperto;
  const owner = j.profiles?.name || "Utente";

  let h = `<a class="back" href="#/">← Annunci</a>
  <div class="d-head"><div><span class="tag ${st[1]}">${st[0]}</span><h2>${esc(j.title)}</h2></div>
    <div><div class="small mut" style="text-align:end">offre</div><div class="price">${chf(j.budget)}</div></div></div>
  ${(j.photos || []).length ? `<div class="gal">${j.photos.map((p, i) => `<button data-zoom="${esc(photoUrl(p))}" aria-label="Ingrandisci foto ${i + 1}"><img src="${esc(photoUrl(p))}" alt="Foto ${i + 1} dell'annuncio"></button>`).join("")}</div>` : ""}
  <p class="d-body">${esc(j.description)}</p>
  <div class="facts"><span><b>Categoria:</b> ${esc(catName(j.cat))}</span><span><b>Dove:</b> ${esc(j.place)}</span><span><b>Pagamento:</b> ${esc(j.pay)}</span><span><b>Pubblicato da:</b> ${esc(owner)} ${stars(R[j.owner])}</span><span class="mut">${ago(j.created_at)}</span></div>`;

  if (mine) {
    if (acc) {
      h += `<div class="box hl"><h3>Hai scelto ${esc(acc.profiles?.name)} per ${chf(acc.price)}</h3>
        <p style="margin:0 0 12px">Accordatevi in chat su giorno, ora e pagamento (${esc(j.pay)}).</p>
        ${j.status === "assegnato" ? `<button class="btn p" data-act="done">Lavoro completato</button>` : ""}</div>`;
      if (j.status === "completato" && !rev) h += reviewForm(acc);
      h += threadBox(acc, owner);
    }
    h += `<div class="box"><h3>Offerte ricevute (${offers.length})</h3>${offers.length ? offers.map(o => `
      <div class="offer"><div><b>${esc(o.profiles?.name)}</b> ${stars(R[o.by_user])}<div class="small mut">${ago(o.created_at)}</div>
        ${o.message ? `<div style="margin-top:4px;white-space:pre-wrap">${esc(o.message)}</div>` : ""}</div>
        <div class="price">${chf(o.price)}</div>
        <div class="acts">${o.id !== j.accepted_offer ? `<button class="btn" data-act="chat" data-offer="${esc(o.id)}">Messaggi</button>` : `<span class="tag ok">Scelta</span>`}
        ${j.status === "aperto" ? `<button class="btn p" data-act="accept" data-offer="${esc(o.id)}">Accetta</button>` : ""}</div></div>`).join("")
      : `<p class="mut" style="margin:0">Ancora nessuna offerta.</p>`}</div>
      <div id="side-thread"></div>
      <p><button class="btn" data-act="delete">Elimina annuncio</button></p>`;
  } else if (myOffer) {
    const won = j.accepted_offer === myOffer.id;
    h += `<div class="box ${won ? "hl" : ""}"><h3>${won ? `${esc(owner)} ha scelto la tua offerta!` : "La tua offerta"}: ${chf(myOffer.price)}</h3>
      <p style="margin:0">${won ? `Accordatevi in chat su quando venire. Pagamento: ${esc(j.pay)}, direttamente tra voi.`
        : j.status === "aperto" ? `In attesa di risposta. Puoi scrivere a ${esc(owner)} qui sotto.` : "Il cliente ha scelto un'altra offerta."}</p>
      ${j.status === "aperto" ? `<p style="margin:12px 0 0"><button class="btn" data-act="withdraw" data-offer="${esc(myOffer.id)}">Ritira offerta</button></p>` : ""}</div>`
      + threadBox(myOffer, owner);
  } else if (j.status === "aperto") {
    h += !me ? `<div class="box hl"><h3>Lo sai fare?</h3><p style="margin:0 0 12px">Accedi per fare un'offerta e scrivere a ${esc(owner)}.</p><a class="btn p" href="#/accedi" data-after="#/a/${esc(j.id)}">Accedi</a></div>`
      : `<div class="box hl"><h3>Lo sai fare? Fai un'offerta</h3><form class="f" data-form="offer">
        <label>Il tuo prezzo (CHF)<input name="price" type="number" inputmode="numeric" min="1" max="100000" required value="${Number(j.budget) || ""}"></label>
        <label>Messaggio<textarea name="message" maxlength="600" placeholder="Esperienza, quando puoi venire, se porti tu il materiale…"></textarea></label>
        <div><button class="btn p" type="submit">Invia offerta</button></div></form></div>`;
  } else h += `<div class="box"><p style="margin:0" class="mut">Questo lavoro è già stato assegnato.</p></div>`;

  view.innerHTML = h;
  for (const th of view.querySelectorAll("[data-thread]")) loadThread(th.dataset.thread);
  if (me) markRead(id);
  bindDetail(j, offers, acc);
}

function threadBox(o, ownerName) {
  const other = o.by_user === S.user?.id ? ownerName : o.profiles?.name;
  return `<div class="box"><h3>Messaggi con ${esc(other)}</h3><div class="thread" data-thread="${esc(o.id)}"><p class="small mut" style="margin:0">Caricamento…</p></div>
    <form class="f send" data-form="msg" data-offer="${esc(o.id)}"><input name="body" required maxlength="800" placeholder="Scrivi un messaggio…" aria-label="Messaggio"><button class="btn p" type="submit">Invia</button></form></div>`;
}
function reviewForm(acc) {
  return `<div class="box"><h3>Com'è andata con ${esc(acc.profiles?.name)}?</h3><form class="f" data-form="review">
    <div class="radios">${[5, 4, 3, 2, 1].map(n => `<label><input type="radio" name="stars" value="${n}" ${n === 5 ? "checked" : ""}> ${"★".repeat(n)}</label>`).join("")}</div>
    <label>Commento<textarea name="body" maxlength="400" placeholder="Puntuale, preciso, lavoro fatto bene…"></textarea></label>
    <div><button class="btn p" type="submit">Lascia recensione</button></div></form></div>`;
}

async function loadThread(offerId) {
  const el = view.querySelector(`[data-thread="${CSS.escape(offerId)}"]`); if (!el) return;
  S.thread = offerId;
  const { data, error } = await sb.from("messages").select("id,sender,body,created_at,profiles(name)").eq("offer_id", offerId).order("created_at");
  if (error) { el.innerHTML = `<p class="err">Non riesco a caricare i messaggi.</p>`; return; }
  el.innerHTML = data.length ? data.map(m => `<div class="msg ${m.sender === S.user?.id ? "me" : ""}"><small>${esc(m.profiles?.name)} · ${ago(m.created_at)}</small>${esc(m.body)}</div>`).join("")
    : `<p class="small mut" style="margin:0">Nessun messaggio. Scrivi per chiedere dettagli o accordarvi.</p>`;
  el.scrollTop = el.scrollHeight;
}

function bindDetail(j, offers, acc) {
  view.onclick = async e => {
    const z = e.target.closest("[data-zoom]");
    if (z) {
      const lb = document.createElement("button"); lb.className = "lb"; lb.setAttribute("aria-label", "Chiudi foto");
      const im = document.createElement("img"); im.src = z.dataset.zoom; im.alt = ""; lb.append(im);
      lb.onclick = () => lb.remove(); document.body.append(lb); lb.focus(); return;
    }
    const af = e.target.closest("[data-after]"); if (af) { S.after = af.dataset.after; return; }
    const b = e.target.closest("[data-act]"); if (!b) return;
    const a = b.dataset.act;
    try {
      if (a === "chat") {
        const o = offers.find(x => x.id === b.dataset.offer);
        $("#side-thread").innerHTML = threadBox(o, j.profiles?.name);
        loadThread(o.id);
        $("#side-thread").scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (a === "accept") {
        b.disabled = true;
        const { error } = await sb.from("jobs").update({ status: "assegnato", accepted_offer: b.dataset.offer }).eq("id", j.id);
        if (error) throw error; showDetail(j.id);
      } else if (a === "done") {
        b.disabled = true;
        const { error } = await sb.from("jobs").update({ status: "completato" }).eq("id", j.id);
        if (error) throw error; showDetail(j.id);
      } else if (a === "withdraw") {
        if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Tocca di nuovo per confermare"; return; }
        const { error } = await sb.from("offers").delete().eq("id", b.dataset.offer);
        if (error) throw error; showDetail(j.id);
      } else if (a === "delete") {
        if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Tocca di nuovo per eliminare"; return; }
        b.disabled = true;
        const { error } = await sb.from("jobs").delete().eq("id", j.id);
        if (error) throw error;
        if ((j.photos || []).length) await sb.storage.from("foto").remove(j.photos);
        toast("Annuncio eliminato"); location.hash = "#/";
      }
    } catch (err) { b.disabled = false; fail(err); }
  };

  view.onsubmit = async e => {
    e.preventDefault();
    const form = e.target, f = new FormData(form), btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      if (form.dataset.form === "offer") {
        const { error } = await sb.from("offers").insert({ job_id: j.id, price: Number(f.get("price")), message: String(f.get("message") || "").trim() || null });
        if (error) throw error; toast("Offerta inviata"); showDetail(j.id); return;
      }
      if (form.dataset.form === "msg") {
        const body = String(f.get("body")).trim(); if (!body) { btn.disabled = false; return; }
        const { error } = await sb.from("messages").insert({ offer_id: form.dataset.offer, body });
        if (error) throw error; form.reset(); loadThread(form.dataset.offer);
      }
      if (form.dataset.form === "review") {
        const { error } = await sb.from("reviews").insert({ job_id: j.id, to_user: acc.by_user, stars: Number(f.get("stars")), body: String(f.get("body") || "").trim() || null });
        if (error) throw error; toast("Grazie per la recensione"); showDetail(j.id); return;
      }
    } catch (err) { fail(err); }
    btn.disabled = false;
  };
}

// Nuovi messaggi in tempo reale
sb.channel("chat").on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, p => {
  if (p.new?.offer_id && p.new.offer_id === S.thread) loadThread(S.thread);
}).subscribe();

// ---------- Notifiche ----------
const NICON = { offerta: "Nuova offerta", accettata: "Offerta accettata", messaggio: "Nuovo messaggio", recensione: "Nuova recensione" };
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
  view.innerHTML = `<a class="back" href="#/">← Annunci</a><h2 class="page-title">Notifiche</h2><p class="mut">Caricamento…</p>`;
  const { data, error } = await sb.from("notifications").select("id,kind,job_id,body,read,created_at").order("created_at", { ascending: false }).limit(50);
  if (error) throw error;
  const unread = data.filter(n => !n.read).length;
  view.innerHTML = `<a class="back" href="#/">← Annunci</a><h2 class="page-title">Notifiche</h2>
    ${unread ? `<p style="margin:0 0 12px"><button class="btn" id="read-all" style="min-height:40px;padding:6px 14px">Segna tutte come lette</button></p>` : ""}
    <div class="notifs">${data.length ? data.map(n => `<a class="notif ${n.read ? "" : "new"}" href="${n.job_id ? "#/a/" + esc(n.job_id) : "#/notifiche"}">
      <span class="dot" aria-hidden="true"></span>
      <div><div class="small mut">${esc(NICON[n.kind] || "Avviso")}${n.read ? "" : " · nuova"}</div><div class="nb">${esc(n.body)}</div><div class="when">${ago(n.created_at)}</div></div></a>`).join("")
      : `<div class="empty">Ancora nessuna notifica. Qui vedrai le offerte, i messaggi e le recensioni che ricevi.</div>`}</div>`;
  const ra = $("#read-all");
  if (ra) ra.onclick = async () => {
    ra.disabled = true;
    const { error } = await sb.from("notifications").update({ read: true }).eq("read", false);
    if (error) { ra.disabled = false; fail(error); return; }
    refreshBadge(); showNotifs();
  };
}

// ---------- Nuovo annuncio ----------
function showNew() {
  S.photos = [];
  view.innerHTML = `<a class="back" href="#/">← Annunci</a><h2 class="page-title">Pubblica un lavoretto</h2>
  <form class="f" id="f-new" style="padding-bottom:40px">
    <label>Cosa ti serve<input name="title" required minlength="3" maxlength="80" placeholder="Es. Riparare finestra rotta in cucina"></label>
    <div class="row">
      <label>Categoria<select name="cat" required><option value="">Scegli…</option>${CATS.map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select></label>
      <label>Località<input name="place" required minlength="2" maxlength="40" placeholder="Es. Sementina"></label>
    </div>
    <label>Descrizione<textarea name="description" required minlength="5" maxlength="1200" placeholder="Spiega il lavoro, le misure, i tempi, se il materiale c'è già…"></textarea></label>
    <div style="display:grid;gap:8px"><span style="font-weight:600;font-size:15px">Foto (fino a 4, facoltative)</span>
      <div class="prev" id="ph-prev"></div>
      <label class="drop" id="ph-drop"><input type="file" id="ph-in" accept="image/*" multiple>+ Aggiungi foto</label></div>
    <label>Quanto offri (CHF)<input name="budget" type="number" inputmode="numeric" min="1" max="100000" required placeholder="100"></label>
    <fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600;font-size:15px;margin-bottom:6px">Come preferisci pagare</legend>
      <div class="radios">
        <label><input type="radio" name="pay" value="TWINT" checked> TWINT</label>
        <label><input type="radio" name="pay" value="Contanti"> Contanti</label>
        <label><input type="radio" name="pay" value="TWINT o contanti"> Indifferente</label>
      </div></fieldset>
    <p class="small mut" style="margin:0">Il pagamento avviene direttamente tra te e chi fa il lavoro.</p>
    <p class="err" id="new-err" hidden></p>
    <div><button class="btn p" type="submit">Pubblica</button></div>
  </form>`;

  const drawPrev = () => {
    $("#ph-prev").innerHTML = S.photos.map((p, i) => `<div><img src="${p.url}" alt="Foto ${i + 1}"><button type="button" data-unph="${i}" aria-label="Togli foto ${i + 1}">×</button></div>`).join("");
    $("#ph-drop").hidden = S.photos.length >= 4;
  };
  $("#ph-in").addEventListener("change", async e => {
    const files = [...e.target.files].filter(f => f.type.startsWith("image/")).slice(0, 4 - S.photos.length);
    e.target.value = "";
    for (const f of files) { const blob = await shrink(f); S.photos.push({ blob, url: URL.createObjectURL(blob) }); }
    drawPrev();
  });
  $("#ph-prev").addEventListener("click", e => { const b = e.target.closest("[data-unph]"); if (b) { S.photos.splice(Number(b.dataset.unph), 1); drawPrev(); } });

  $("#f-new").addEventListener("submit", async e => {
    e.preventDefault();
    const f = new FormData(e.target), btn = e.target.querySelector("button[type=submit]"), err = $("#new-err");
    btn.disabled = true; err.hidden = true;
    try {
      const paths = [];
      for (let i = 0; i < S.photos.length; i++) {
        btn.textContent = `Carico foto ${i + 1} di ${S.photos.length}…`;
        const path = `${S.user.id}/${crypto.randomUUID()}.jpg`;
        const { error } = await sb.storage.from("foto").upload(path, S.photos[i].blob, { contentType: "image/jpeg" });
        if (error) throw error;
        paths.push(path);
      }
      btn.textContent = "Pubblico…";
      const { data, error } = await sb.from("jobs").insert({
        title: String(f.get("title")).trim(), cat: f.get("cat"), place: String(f.get("place")).trim(),
        description: String(f.get("description")).trim(), budget: Number(f.get("budget")), pay: f.get("pay"), photos: paths
      }).select("id").single();
      if (error) throw error;
      location.hash = "#/a/" + data.id;
    } catch (x) {
      console.error(x); btn.disabled = false; btn.textContent = "Pubblica";
      err.hidden = false; err.textContent = "Non è stato possibile pubblicare. Controlla i campi e la connessione, poi riprova.";
    }
  });
}

// Rimpicciolisce le foto (max 1600 px, JPEG) prima di caricarle
async function shrink(file) {
  try {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return (await new Promise(r => c.toBlob(r, "image/jpeg", 0.82))) || file;
  } catch { return file; }
}

// ---------- I miei ----------
async function showMine() {
  view.innerHTML = `<a class="back" href="#/">← Annunci</a><h2 class="page-title">I miei lavoretti</h2><p class="mut">Caricamento…</p>`;
  const cols = "id,title,cat,place,budget,status,photos,offer_count,created_at,accepted_offer";
  const [jr, or] = await Promise.all([
    sb.from("jobs").select(cols).eq("owner", S.user.id).order("created_at", { ascending: false }),
    sb.from("offers").select(`id,price,jobs!offers_job_id_fkey(${cols})`).eq("by_user", S.user.id).order("created_at", { ascending: false })
  ]);
  if (jr.error || or.error) throw jr.error || or.error;
  view.innerHTML = `<a class="back" href="#/">← Annunci</a><h2 class="page-title">I miei lavoretti</h2>
    <p class="mut" style="margin:0">Ciao ${esc(S.profile.name)}${S.user.email ? ` (${esc(S.user.email)})` : ""} · <a href="#/profilo">cambia nome</a> · <button class="btn" id="logout" style="min-height:36px;padding:4px 12px;white-space:normal">Esci</button></p>
    ${upgradeBox()}
    <h3 class="sec">Annunci che ho pubblicato</h3><div class="list" style="padding:0">${jr.data.length ? jr.data.map(j => jobCard(j)).join("") : '<div class="empty">Nessun annuncio pubblicato.</div>'}</div>
    <h3 class="sec">Lavori a cui ho fatto un'offerta</h3><div class="list" style="padding:0 0 24px">${or.data.filter(o => o.jobs).length
      ? or.data.filter(o => o.jobs).map(o => jobCard(o.jobs, `<span><b>La mia offerta: ${chf(o.price)}</b>${o.jobs.accepted_offer === o.id ? " · scelta!" : ""}</span>`)).join("")
      : '<div class="empty">Nessuna offerta fatta.</div>'}</div>`;
  bindUpgrade();
  $("#logout").onclick = async e => {
    const b = e.currentTarget;
    if (S.user?.is_anonymous && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Senza email e password perdi questo account: tocca di nuovo per uscire"; return; }
    await sb.auth.signOut(); location.hash = "#/";
  };
}

// ---------- Accesso ----------
const authMsg = e => {
  const m = String(e?.message || "").toLowerCase();
  if (e?.status === 429) return "Troppi tentativi di fila. Aspetta qualche minuto e riprova.";
  if (m.includes("invalid login")) return "Email o password sbagliate.";
  if (m.includes("already registered") || m.includes("already been registered") || m.includes("already exists")) return "Esiste già un account con questa email: usa Accedi.";
  if (m.includes("password")) return "La password deve avere almeno 6 caratteri.";
  if (m.includes("email not confirmed")) return "Supabase chiede di confermare l'email. Va spenta in Supabase: Authentication → Sign In / Providers → Email → Confirm email.";
  if (m.includes("invalid") && m.includes("email")) return "Controlla l'indirizzo email.";
  return "Non è stato possibile entrare. Riprova tra poco.";
};

function showLogin(mode) {
  if (S.user && !S.user.is_anonymous) { location.hash = S.profile ? (S.after || "#/") : "#/profilo"; return; }
  const signup = mode === "signup";
  view.innerHTML = `<div class="narrow"><h2>${signup ? "Crea il tuo account" : "Accedi a Fixo"}</h2>
    <p class="mut">${signup ? "Ti servono solo email e password. Così il tuo account funziona su ogni telefono." : "Entra con email e password."}</p>
    <form class="f" id="f-login">
      ${signup ? `<label>Il tuo nome<input name="name" required maxlength="40" autocomplete="name" placeholder="Es. Marco R."><span class="small mut" style="font-weight:400">Lo vedono gli altri negli annunci.</span></label>` : ""}
      <label>Email<input name="email" type="email" required autocomplete="email" autocapitalize="off" placeholder="nome@esempio.ch"></label>
      <label>Password<input name="password" type="password" required minlength="6" autocomplete="${signup ? "new-password" : "current-password"}" placeholder="Almeno 6 caratteri"></label>
      <p class="err" id="login-err" hidden></p>
      <div><button class="btn p" type="submit">${signup ? "Crea account" : "Accedi"}</button></div>
    </form>
    <p style="margin-top:20px">${signup ? `Hai già un account? <a href="#/accedi" id="switch">Accedi</a>` : `Sei nuovo? <a href="#/accedi" id="switch">Crea un account</a>`}</p></div>`;
  $("#switch").onclick = e => { e.preventDefault(); showLogin(signup ? "login" : "signup"); };
  $("#f-login").addEventListener("submit", async e => {
    e.preventDefault();
    const f = new FormData(e.target), btn = e.target.querySelector("button[type=submit]");
    const email = String(f.get("email")).trim().toLowerCase(), password = String(f.get("password"));
    btn.disabled = true;
    let error;
    if (signup) {
      S.pendingName = String(f.get("name")).trim();
      let data;
      ({ data, error } = await sb.auth.signUp({ email, password }));
      if (!error && !data?.session) error = { message: "email not confirmed" };
    } else {
      ({ error } = await sb.auth.signInWithPassword({ email, password }));
    }
    if (error) { S.pendingName = null; btn.disabled = false; console.error(error); const m = $("#login-err"); m.hidden = false; m.textContent = authMsg(error); }
    // se va bene, continua in onAuthStateChange
  });
}

// Trasforma un vecchio account "solo nome" in un account con email e password
function upgradeBox() {
  if (!S.user?.is_anonymous) return "";
  return `<div class="box hl"><h3>Proteggi il tuo account</h3>
    <p style="margin:0 0 12px">Ora il tuo account esiste solo su questo telefono. Aggiungi email e password per entrare anche da altri dispositivi e reti, con tutti i tuoi annunci.</p>
    <form class="f" id="f-up"><label>Email<input name="email" type="email" required autocomplete="email" autocapitalize="off"></label>
    <label>Password<input name="password" type="password" required minlength="6" autocomplete="new-password" placeholder="Almeno 6 caratteri"></label>
    <p class="err" id="up-err" hidden></p><div><button class="btn p" type="submit">Salva email e password</button></div></form></div>`;
}
function bindUpgrade() {
  const form = $("#f-up"); if (!form) return;
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const f = new FormData(form), btn = form.querySelector("button"), m = $("#up-err");
    btn.disabled = true; m.hidden = true;
    const { data, error } = await sb.auth.updateUser({ email: String(f.get("email")).trim().toLowerCase(), password: String(f.get("password")) });
    if (error) { btn.disabled = false; m.hidden = false; m.textContent = authMsg(error); console.error(error); return; }
    if (data?.user && !data.user.is_anonymous) { S.user = data.user; toast("Fatto! Ora puoi accedere da qualsiasi dispositivo."); showMine(); }
    else { btn.disabled = false; m.hidden = false; m.textContent = "Supabase chiede di confermare l'email: in Supabase va spenta la conferma via email."; }
  });
}

// Se si arriva da un link email non valido, lo diciamo e si usa il codice
{
  const q = new URLSearchParams(location.search);
  const hq = new URLSearchParams(location.hash.replace(/^#/, ""));
  if (q.get("error_description") || hq.get("error_description")) {
    setTimeout(() => toast("Il link non è valido o è scaduto. Chiedine uno nuovo e usa l'ultimo arrivato."), 500);
    history.replaceState(null, "", location.pathname + "#/accedi");
  }
}

function showProfile() {
  view.innerHTML = `<div class="narrow"><h2>${S.profile ? "Cambia nome" : "Come ti chiami?"}</h2>
    <p class="mut">È il nome che vedono gli altri negli annunci e nelle offerte. Va bene anche nome e iniziale del cognome.</p>
    <form class="f" id="f-prof"><label>Nome<input name="name" required maxlength="40" value="${esc(S.profile?.name || "")}" placeholder="Es. Marco R."></label>
    <div><button class="btn p" type="submit">Salva</button></div></form></div>`;
  $("#f-prof").addEventListener("submit", async e => {
    e.preventDefault();
    const name = String(new FormData(e.target).get("name")).trim(), btn = e.target.querySelector("button");
    btn.disabled = true;
    const { error } = S.profile
      ? await sb.from("profiles").update({ name }).eq("id", S.user.id)
      : await sb.from("profiles").insert({ id: S.user.id, name });
    if (error) { btn.disabled = false; fail(error); return; }
    S.profile = await loadProfile();
    const next = S.after || "#/"; S.after = null;
    location.hash = next === "#/profilo" ? "#/" : next;
  });
}

// ---------- Avvio ----------
sb.auth.onAuthStateChange((event, session) => {
  // Le chiamate a Supabase vanno fatte fuori da questo callback
  setTimeout(async () => {
    const was = S.user?.id;
    S.user = session?.user ?? null;
    if (S.ready && S.user?.id === was) return;
    S.profile = await loadProfile();
    if (S.user && !S.profile && S.pendingName) {
      const { error } = await sb.from("profiles").insert({ id: S.user.id, name: S.pendingName });
      if (error) console.error(error);
      S.pendingName = null;
      S.profile = await loadProfile();
    }
    if (S.user && !S.after) { try { S.after = localStorage.getItem("fixo-after"); localStorage.removeItem("fixo-after"); } catch {} }
    S.ready = true;
    watchNotifs();
    if (S.user && !S.profile) { if (location.hash !== "#/profilo") { location.hash = "#/profilo"; return; } return route(); }
    if (S.user && S.after) { const n = S.after; S.after = null; if (location.hash !== n) { location.hash = n; return; } }
    route();
  }, 0);
});
