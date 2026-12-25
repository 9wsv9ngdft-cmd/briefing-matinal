// 🔔 Notification « franceinfo en direct » : le bouton de l'écran de la maison prévient chaque téléphone abonné ici.
// Aucune autre appli à installer. Sur iPhone, Apple exige que la page soit sur l'écran d'accueil (iOS 16.4 ou plus) :
// la carte montre donc les 3 gestes dans Safari, puis un seul bouton une fois la page ouverte depuis son icône.
(() => {
  const API = "https://wouaf-notifs.6fgbcr2vtp.workers.dev";
  const HIDE_KEY = "briefing_matinal_notif_masquee";
  const card = document.getElementById("notif-card");
  if (!card) return;

  const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const canPush = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const post = (path, body) => fetch(API + path, { method: "POST", body: JSON.stringify(body) }); // sans en-tête : pas de requête préalable

  const SHARE = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3m0 0L8 7m4-4 4 4M7 11H5v10h14V11h-2"/></svg>';
  const PLUS = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  const ICON = '<img src="./assets/icon-180.png" width="34" height="34" alt="" />';

  function show(html) {
    card.innerHTML = html;
    card.classList.remove("hidden");
  }

  function steps() {
    show(`
      <h3>📺 Reçois franceinfo sur ton iPhone</h3>
      <ol class="notif-steps">
        <li>${SHARE}<strong>Partager</strong><small>en bas de Safari (ou dans •••)</small></li>
        <li>${PLUS}<strong>Sur l'écran d'accueil</strong><small>puis Ajouter</small></li>
        <li>${ICON}<strong>Ouvre l'icône</strong><small>et touche Activer</small></li>
      </ol>
      <button type="button" class="notif-link" data-notif="hide">Pas maintenant</button>`);
  }

  function offer(msg) {
    show(`
      <h3>📺 Reçois franceinfo sur ton téléphone</h3>
      <button type="button" class="notif-main" data-notif="on">🔔 Activer</button>
      <p class="notif-msg" role="status">${msg || "Un appui sur l'écran de la maison, et le direct arrive ici."}</p>`);
  }

  function active(msg) {
    show(`<p class="notif-ok" role="status">${msg || "🔔 franceinfo : activé sur ce téléphone"}</p>
      <button type="button" class="notif-link" data-notif="off">Arrêter</button>`);
  }

  const toBytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

  async function currentSub() {
    const reg = await navigator.serviceWorker.getRegistration("./");
    return reg ? reg.pushManager.getSubscription() : null;
  }

  async function turnOn() {
    // la permission se demande tout de suite après le toucher (sinon l'iPhone refuse)
    const perm = await Notification.requestPermission();
    if (perm !== "granted") {
      offer("Les notifications sont refusées. Réglages › Notifications › Briefing pour les autoriser.");
      return;
    }
    offer("Un instant…");
    try {
      await navigator.serviceWorker.register("./sw.js");
      const reg = await navigator.serviceWorker.ready;
      const res = await fetch(API + "/key");
      const { key } = await res.json();
      const sub = (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) }));
      const saved = await post("/brief/abo", { sub: sub.toJSON() });
      if (!saved.ok) throw new Error(`HTTP ${saved.status}`);
      active("✓ C'est activé ! Appuie sur le bouton jaune de l'écran pour essayer.");
    } catch {
      offer("Ça n'a pas marché. Réessaie dans un moment.");
    }
  }

  async function turnOff() {
    try {
      const sub = await currentSub();
      if (sub) {
        await post("/brief/abo", { sub: sub.toJSON(), off: 1 }).catch(() => {});
        await sub.unsubscribe();
      }
    } catch {
      // déjà désabonné
    }
    offer("C'est arrêté sur ce téléphone.");
  }

  card.addEventListener("click", (e) => {
    const b = e.target.closest("[data-notif]");
    if (!b) return;
    if (b.dataset.notif === "on") turnOn();
    if (b.dataset.notif === "off") turnOff();
    if (b.dataset.notif === "hide") {
      localStorage.setItem(HIDE_KEY, "1");
      card.classList.add("hidden");
    }
  });

  async function start() {
    if (isIos && !standalone) {
      if (!localStorage.getItem(HIDE_KEY)) steps();
      return;
    }
    if (!canPush) return;
    try {
      const sub = Notification.permission === "granted" ? await currentSub() : null;
      if (!sub) return offer();
      active();
      post("/brief/abo", { sub: sub.toJSON() }).catch(() => {}); // rappelle l'abonnement au serveur, s'il l'avait oublié
    } catch {
      offer();
    }
  }
  start();
})();
