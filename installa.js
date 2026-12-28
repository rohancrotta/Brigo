// Brigo.ch — "Aggiungi alla schermata Home"
// Android (Chrome, Samsung Internet, Edge): il pulsante apre la finestra di installazione del telefono.
// iPhone/iPad: Apple non lo permette ai siti, quindi il pulsante mostra i passaggi da fare in Safari.
// Il banner appare solo su mobile, nella pagina degli annunci, se l'app non è già installata.
// Chi lo chiude non lo rivede per 30 giorni; il link "Installa l'app" in fondo alla pagina resta sempre.

(() => {
  const KEY = "brigo-installa-chiuso";
  const GIORNI = 30;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const inApp = /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly/i.test(ua);
  const installata = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const mobile = () => matchMedia("(max-width: 767px)").matches;
  let promptAndroid = null;

  if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  if (installata()) return;

  const chiusoDiRecente = () => {
    try { const t = +localStorage.getItem(KEY) || 0; return Date.now() - t < GIORNI * 864e5; } catch { return false; }
  };
  const segnaChiuso = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch {} };
  const disponibile = () => ios || !!promptAndroid;

  // ---- banner ----
  const banner = document.createElement("div");
  banner.className = "inst";
  banner.hidden = true;
  banner.setAttribute("role", "region");
  banner.setAttribute("aria-label", "Installa Brigo");
  banner.innerHTML = `<img src="icon-192.png" alt="" width="40" height="40">
    <div class="inst-t"><b>Brigo sul tuo telefono</b><span>Aggiungila alla schermata Home: si apre come un'app.</span></div>
    <button type="button" class="inst-ok">Installa</button>
    <button type="button" class="inst-x" aria-label="Chiudi">×</button>`;
  document.body.appendChild(banner);

  const mostraBanner = () => {
    const home = (location.hash || "#/") === "#/" || location.hash === "#" || location.hash === "#/annunci";
    banner.hidden = !(home && mobile() && disponibile() && !chiusoDiRecente() && !installata());
  };

  // ---- link fisso in fondo alla pagina ----
  const piede = document.querySelector("footer.foot .foot-links:last-child");
  let link = null;
  const mostraLink = () => {
    if (!piede || !disponibile() || installata()) return;
    if (!link) {
      link = document.createElement("a");
      link.href = "#";
      link.textContent = "Installa l'app";
      link.onclick = e => { e.preventDefault(); installa(); };
      piede.append(" · ", link);
    }
  };

  // ---- istruzioni per iPhone ----
  const icShare = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>`;
  const icPlus = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>`;
  let foglio = null;
  const istruzioniIos = () => {
    if (!foglio) {
      foglio = document.createElement("div");
      foglio.className = "inst-sheet";
      foglio.innerHTML = `<div class="inst-card" role="dialog" aria-modal="true" aria-labelledby="inst-h">
        <h3 id="inst-h">Aggiungi Brigo alla schermata Home</h3>
        ${inApp ? `<p class="inst-warn">Sei nel browser di un'altra app (es. Instagram): da qui non si può installare. Tocca <b>···</b> in alto a destra e scegli <b>Apri nel browser</b>, poi segui questi passaggi.</p>` : ""}
        <ol>
          <li><span class="inst-ic">${icShare}</span><span>In Safari tocca <b>Condividi</b>. Se non lo vedi, tocca prima <b>···</b> accanto all'indirizzo.</span></li>
          <li><span class="inst-ic">${icPlus}</span><span>Scorri e tocca <b>Aggiungi alla schermata Home</b>.</span></li>
          <li><span class="inst-ic"><b>✓</b></span><span>Tocca <b>Aggiungi</b>: trovi Brigo tra le tue app.</span></li>
        </ol>
        <button type="button" class="btn p inst-fine">Ho capito</button>
      </div>`;
      foglio.onclick = e => { if (e.target === foglio || e.target.closest(".inst-fine")) foglio.hidden = true; };
      document.body.appendChild(foglio);
    }
    foglio.hidden = false;
    foglio.querySelector(".inst-fine").focus();
  };

  async function installa() {
    if (promptAndroid) {
      const p = promptAndroid;
      promptAndroid = null;
      p.prompt();
      const { outcome } = await p.userChoice.catch(() => ({}));
      if (outcome !== "accepted") segnaChiuso();
      banner.hidden = true;
      return;
    }
    if (ios) istruzioniIos();
  }

  banner.querySelector(".inst-ok").onclick = installa;
  banner.querySelector(".inst-x").onclick = () => { segnaChiuso(); banner.hidden = true; };

  addEventListener("beforeinstallprompt", e => { e.preventDefault(); promptAndroid = e; mostraLink(); mostraBanner(); });
  addEventListener("appinstalled", () => { promptAndroid = null; banner.hidden = true; link?.remove(); });
  addEventListener("hashchange", mostraBanner);
  addEventListener("resize", mostraBanner);
  addEventListener("keydown", e => { if (e.key === "Escape" && foglio && !foglio.hidden) foglio.hidden = true; });

  // su iPhone il banner arriva dopo qualche secondo, per non coprire subito la pagina
  if (ios) setTimeout(() => { mostraLink(); mostraBanner(); }, 2500);
})();
