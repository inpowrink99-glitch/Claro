// Relance — suivi de devis et relances clients.
// Une seule base de code pour Windows (Electron), Android (Capacitor) et le navigateur.
"use strict";

/* ---------- Plateforme ---------- */
const CAP = window.Capacitor;
const NATIVE = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
const DESKTOP = window.relanceDesktop || null; // fourni par electron/preload.js
const plug = name => (NATIVE && window.capacitorExports ? window.capacitorExports.registerPlugin(name) : null);
const LN = plug("LocalNotifications"), FS = plug("Filesystem"), SHARE = plug("Share");

/* ---------- Données ---------- */
const KEY = "relance.v1";
const DEFAULTS = {
  greenDays: 7, redDays: 14, delay: 7, validity: 30,
  tierHigh: 10000, tierMid: 3000,
  notif: true, notifHour: 9,
  signature: "",
  emailSubject: "Relance – devis « {objet} »",
  emailBody: "Bonjour {contact},\n\nJe me permets de revenir vers vous au sujet du devis « {objet} » d'un montant de {montant}, que je vous ai transmis le {date}.\n\nAvez-vous pu en prendre connaissance ? Je reste à votre disposition pour en discuter ou l'ajuster si besoin.\n\nBien cordialement,\n{signature}",
  smsBody: "Bonjour {contact}, je me permets de revenir vers vous au sujet du devis « {objet} » ({montant}). Avez-vous pu le regarder ? Bonne journée. {signature}"
};
const STATUS = { en_cours: "En attente", gagne: "Signé", perdu: "Perdu" };
const CHANNELS = { appel: ["📞", "Appel"], email: ["✉️", "Email"], sms: ["💬", "SMS"], whatsapp: ["🟢", "WhatsApp"], rdv: ["🤝", "Rendez-vous"], autre: ["•", "Autre"] };

let db = blank();
function blank() { return { quotes: [], deleted: {}, settings: { ...DEFAULTS }, meta: {} }; }
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.quotes)) return normalize(d); } catch (e) {}
  return null;
}
function normalize(d) {
  return { quotes: d.quotes || [], deleted: d.deleted || {}, settings: { ...DEFAULTS, ...(d.settings || {}) }, meta: d.meta || {} };
}
let backupTimer;
function save() {
  localStorage.setItem(KEY, JSON.stringify(db));
  if (DESKTOP) { clearTimeout(backupTimer); backupTimer = setTimeout(() => DESKTOP.saveBackup(JSON.stringify(db, null, 1)), 800); }
  scheduleReminders();
  if (window.Sync) window.Sync.changed();
}
const S = () => db.settings;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- Dates ---------- */
const pad = n => String(n).padStart(2, "0");
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5); // b - a, en jours
const fmtDate = s => s ? parse(s).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: parse(s).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }) : "—";
const ago = n => n <= 0 ? "aujourd'hui" : n === 1 ? "hier" : `il y a ${n} j`;
const money = n => (Number(n) || 0).toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: (Number(n) % 1) ? 2 : 0 });
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- Règles métier ---------- */
const isOpen = q => q.status === "en_cours";
const contacts = q => (q.history || []).filter(h => h.type === "relance" || h.type === "reponse");
function lastContact(q) { return contacts(q).reduce((m, h) => h.date > m ? h.date : m, q.sentAt || q.createdAt.slice(0, 10)); }
const age = q => diff(lastContact(q), today());
function heat(q) {
  if (!isOpen(q)) return "closed";
  const a = age(q);
  return a < S().greenDays ? "vert" : a < S().redDays ? "orange" : "rouge";
}
const isDue = q => isOpen(q) && q.nextAt && q.nextAt <= today();
const nRelances = q => (q.history || []).filter(h => h.type === "relance").length;
const tier = q => (q.amount >= S().tierHigh ? 3 : q.amount >= S().tierMid ? 2 : 1);
const expiresIn = q => (isOpen(q) && q.validUntil ? diff(today(), q.validUntil) : null);
// Priorité : d'abord ce qui est à relancer, puis les plus gros montants, puis les plus anciens contacts.
const byPriority = (a, b) => (isDue(b) - isDue(a)) || (b.amount - a.amount) || (age(b) - age(a));

function nextLabel(q) {
  if (!isOpen(q) || !q.nextAt) return "";
  const d = diff(today(), q.nextAt);
  if (d < 0) return [`Relance en retard de ${-d} j`, "rouge"];
  if (d === 0) return ["À relancer aujourd'hui", "orange"];
  if (d === 1) return ["Relance demain", "acc"];
  return [`Relance dans ${d} j`, "acc"];
}
function fill(tpl, q) {
  const v = { client: q.client, contact: q.contact || "", objet: q.title, montant: money(q.amount), date: fmtDate(q.sentAt), signature: S().signature };
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)).replace(/Bonjour ,/g, "Bonjour,").replace(/Bonjour  /g, "Bonjour ").trim();
}

/* ---------- Icônes ---------- */
const I = {
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
  stats: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>',
  set: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>'
};

/* ---------- Navigation ---------- */
const TABS = [["today", "Aujourd'hui", I.today], ["quotes", "Devis", I.list], ["stats", "Bilan", I.stats], ["settings", "Réglages", I.set]];
let view = "today";
const ui = { q: "", status: "en_cours", sort: "prio" };

function renderNav() {
  const due = db.quotes.filter(isDue).length;
  const html = TABS.map(([k, label, ic]) => `<button data-tab="${k}" class="${view === k ? "on" : ""}">${ic}<span>${label}</span>${k === "today" && due ? `<span class="cnt">${due}</span>` : ""}</button>`).join("");
  $("#tabs").innerHTML = html; $("#bottom").innerHTML = html;
}
function go(v) { view = v; render(); window.scrollTo(0, 0); }
function render() {
  renderNav();
  $("#main").innerHTML = { today: viewToday, quotes: viewQuotes, stats: viewStats, settings: viewSettings }[view]();
}
const $ = s => document.querySelector(s);

/* ---------- Vue : Aujourd'hui ---------- */
function viewToday() {
  const open = db.quotes.filter(isOpen);
  if (!db.quotes.length) return `
    <div class="empty" style="padding:40px 20px">
      <b>Bienvenue dans Relance 👋</b>
      Ajoute tes devis : l'appli te dit qui relancer, quand, et dans quel ordre.<br><br>
      <div class="row" style="justify-content:center">
        <button class="btn pri" data-act="new">Ajouter mon premier devis</button>
        <button class="btn ghost" data-act="demo">Voir avec des exemples</button>
      </div>
    </div>`;
  const due = open.filter(isDue).sort(byPriority);
  const t = today(), week = addDays(t, 7);
  const soon = open.filter(q => !isDue(q) && q.nextAt && q.nextAt <= week).sort((a, b) => a.nextAt.localeCompare(b.nextAt) || b.amount - a.amount);
  const exp = open.filter(q => { const e = expiresIn(q); return e !== null && e <= 7; }).sort((a, b) => a.validUntil.localeCompare(b.validUntil));
  const sum = a => a.reduce((s, q) => s + (Number(q.amount) || 0), 0);
  const month = t.slice(0, 7);
  const won = db.quotes.filter(q => q.status === "gagne" && (q.closedAt || "").startsWith(month));
  const cold = open.filter(q => heat(q) === "rouge");
  const demo = db.quotes.some(q => q.demo);
  return `
    ${demo ? `<div class="warn">Ce sont des devis d'exemple. <button class="btn sm" data-act="cleardemo" style="margin-left:6px">Les effacer et commencer</button></div>` : ""}
    <div class="tiles">
      <div class="tile ${due.length ? "hot" : ""}"><small>À relancer</small><b class="num">${due.length}</b><em class="num">${money(sum(due))} en jeu</em></div>
      <div class="tile"><small>Devis en attente</small><b class="num">${open.length}</b><em class="num">${money(sum(open))}</em></div>
      <div class="tile"><small>Sans nouvelles depuis ${S().redDays} j+</small><b class="num" style="color:${cold.length ? "var(--rouge)" : "inherit"}">${cold.length}</b><em class="num">${money(sum(cold))}</em></div>
      <div class="tile"><small>Signé ce mois-ci</small><b class="num" style="color:var(--vert)">${money(sum(won))}</b><em>${won.length} devis</em></div>
    </div>
    <div class="h"><h2>À relancer maintenant</h2><span>classés par priorité : montant puis ancienneté</span></div>
    ${due.length ? `<div class="list">${due.map(q => card(q, true)).join("")}</div>` : `<div class="empty"><b>Rien à relancer aujourd'hui ✨</b>Toutes tes relances sont à jour.</div>`}
    ${exp.length ? `<div class="h"><h2>Validité qui expire</h2><span>bon prétexte pour relancer</span></div><div class="list">${exp.map(q => card(q)).join("")}</div>` : ""}
    <div class="h"><h2>Dans les 7 prochains jours</h2></div>
    ${soon.length ? `<div class="list">${soon.map(q => card(q)).join("")}</div>` : `<div class="empty">Aucune relance prévue cette semaine.</div>`}
    ${legend()}`;
}
function legend() {
  return `<div class="legend"><span><i class="dot" style="color:var(--vert)"></i>Contact il y a moins de ${S().greenDays} j</span><span><i class="dot" style="color:var(--orange)"></i>${S().greenDays} à ${S().redDays - 1} j</span><span><i class="dot" style="color:var(--rouge)"></i>${S().redDays} j ou plus</span><span class="prio">★★★</span><span style="margin-left:-8px">gros montant (≥ ${money(S().tierHigh)})</span></div>`;
}

function card(q, quick) {
  const h = heat(q), nl = nextLabel(q), e = expiresIn(q), n = nRelances(q), t = tier(q);
  const stars = "★".repeat(t) + "<i>" + "★".repeat(3 - t) + "</i>";
  return `<div class="card ${h}">
    <button class="open" data-open="${q.id}" aria-label="Ouvrir le devis ${esc(q.client)}"></button>
    <div class="r1">
      <div class="who"><b>${esc(q.client)}</b><span>${esc(q.title)}</span></div>
      <div class="amt"><b class="num">${money(q.amount)}</b><span class="prio" title="Priorité selon le montant">${stars}</span></div>
    </div>
    <div class="meta">
      ${isOpen(q) ? `<span class="pill ${h}"><i class="dot"></i>Dernier contact ${ago(age(q))}</span>` : `<span class="pill ${q.status === "gagne" ? "vert" : ""}">${STATUS[q.status]}${q.closedAt ? " le " + fmtDate(q.closedAt) : ""}</span>`}
      ${nl ? `<span class="pill ${nl[1]}">${nl[0]}</span>` : ""}
      ${n ? `<span class="pill">${n} relance${n > 1 ? "s" : ""}</span>` : ""}
      ${e !== null && e <= 7 ? `<span class="pill rouge">${e < 0 ? "Validité dépassée" : e === 0 ? "Expire aujourd'hui" : `Expire dans ${e} j`}</span>` : ""}
    </div>
    ${quick ? `<div class="acts">
      <button class="btn sm pri" data-log="${q.id}">✓ J'ai relancé</button>
      ${q.phone ? `<a class="btn sm" href="tel:${esc(q.phone.replace(/\s/g, ""))}" data-contact="${q.id}:appel">📞 Appeler</a>` : ""}
      ${q.email ? `<a class="btn sm" href="${mailto(q)}" data-contact="${q.id}:email">✉️ Email</a>` : ""}
    </div>` : ""}
  </div>`;
}
const mailto = q => `mailto:${encodeURIComponent(q.email || "")}?subject=${encodeURIComponent(fill(S().emailSubject, q))}&body=${encodeURIComponent(fill(S().emailBody, q))}`;
const smsto = q => `sms:${(q.phone || "").replace(/\s/g, "")}?body=${encodeURIComponent(fill(S().smsBody, q))}`;
function waLink(q) {
  let p = (q.phone || "").replace(/[^\d+]/g, "");
  if (p.startsWith("+")) p = p.slice(1); else if (p.startsWith("00")) p = p.slice(2); else if (p.startsWith("0")) p = "33" + p.slice(1);
  return `https://wa.me/${p}?text=${encodeURIComponent(fill(S().smsBody, q))}`;
}

/* ---------- Vue : Devis ---------- */
function viewQuotes() {
  const words = ui.q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  let list = db.quotes.filter(q => ui.status === "tous" || q.status === ui.status);
  if (words.length) list = list.filter(q => { const s = [q.client, q.contact, q.title, q.notes, q.email, q.phone].join(" ").toLowerCase(); return words.every(w => s.includes(w)); });
  const sorts = {
    prio: byPriority,
    amount: (a, b) => b.amount - a.amount,
    old: (a, b) => lastContact(a).localeCompare(lastContact(b)),
    next: (a, b) => (a.nextAt || "9").localeCompare(b.nextAt || "9"),
    recent: (a, b) => (b.sentAt || "").localeCompare(a.sentAt || "")
  };
  list.sort(sorts[ui.sort]);
  const total = list.reduce((s, q) => s + (Number(q.amount) || 0), 0);
  const counts = k => db.quotes.filter(q => k === "tous" || q.status === k).length;
  return `
    <div class="filters">
      <label class="search">${I.search}<input id="search" type="search" placeholder="Rechercher un client, un chantier…" value="${esc(ui.q)}" aria-label="Rechercher"></label>
      <div class="seg" role="group" aria-label="Statut">${[["en_cours", "En attente"], ["gagne", "Signés"], ["perdu", "Perdus"], ["tous", "Tous"]].map(([k, l]) => `<button data-status="${k}" class="${ui.status === k ? "on" : ""}">${l} <span class="num" style="opacity:.6">${counts(k)}</span></button>`).join("")}</div>
      <select class="sel" id="sort" aria-label="Trier">${[["prio", "Tri : priorité"], ["amount", "Tri : montant"], ["old", "Tri : sans nouvelles depuis le plus longtemps"], ["next", "Tri : date de relance"], ["recent", "Tri : plus récents"]].map(([k, l]) => `<option value="${k}" ${ui.sort === k ? "selected" : ""}>${l}</option>`).join("")}</select>
    </div>
    <div class="sum num">${list.length} devis · ${money(total)}</div>
    ${list.length ? `<div class="list">${list.map(q => card(q, isDue(q))).join("")}</div>` : `<div class="empty"><b>Aucun devis ici</b>${db.quotes.length ? "Change les filtres ou la recherche." : `<button class="btn pri" data-act="new" style="margin-top:10px">Ajouter un devis</button>`}</div>`}
    ${legend()}`;
}

/* ---------- Vue : Bilan ---------- */
function viewStats() {
  const qs = db.quotes, won = qs.filter(q => q.status === "gagne"), lost = qs.filter(q => q.status === "perdu"), open = qs.filter(isOpen);
  const sum = a => a.reduce((s, q) => s + (Number(q.amount) || 0), 0);
  const rate = won.length + lost.length ? Math.round(won.length / (won.length + lost.length) * 100) : null;
  const rateEur = sum(won) + sum(lost) ? Math.round(sum(won) / (sum(won) + sum(lost)) * 100) : null;
  const avgDays = won.length ? Math.round(won.reduce((s, q) => s + Math.max(0, diff(q.sentAt, q.closedAt || today())), 0) / won.length) : null;
  const avgRel = won.length ? (won.reduce((s, q) => s + nRelances(q), 0) / won.length).toFixed(1).replace(".", ",") : null;
  // 6 derniers mois
  const months = [];
  const d = new Date(); d.setDate(1);
  for (let i = 5; i >= 0; i--) { const m = new Date(d.getFullYear(), d.getMonth() - i, 1); months.push(iso(m).slice(0, 7)); }
  const rows = months.map(m => {
    const sent = qs.filter(q => (q.sentAt || "").startsWith(m));
    const w = won.filter(q => (q.closedAt || "").startsWith(m));
    return { m, sent: sent.length, sentEur: sum(sent), won: w.length, wonEur: sum(w) };
  });
  const max = Math.max(1, ...rows.map(r => Math.max(r.sentEur, r.wonEur)));
  const label = m => parse(m + "-01").toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });
  return `
    <div class="tiles">
      <div class="tile"><small>Taux de signature</small><b class="num">${rate === null ? "—" : rate + " %"}</b><em>${won.length} signés / ${lost.length} perdus</em></div>
      <div class="tile"><small>En valeur</small><b class="num">${rateEur === null ? "—" : rateEur + " %"}</b><em class="num">${money(sum(won))} signés</em></div>
      <div class="tile"><small>Délai moyen de signature</small><b class="num">${avgDays === null ? "—" : avgDays + " j"}</b><em>après envoi du devis</em></div>
      <div class="tile"><small>Relances avant signature</small><b class="num">${avgRel ?? "—"}</b><em>en moyenne</em></div>
    </div>
    <div class="h"><h2>6 derniers mois</h2><span>montants envoyés et signés</span></div>
    <div class="panel">
      ${rows.map(r => `<div style="display:grid;grid-template-columns:64px 1fr;gap:10px;align-items:center;margin:8px 0">
        <b style="font-size:14px;text-transform:capitalize">${label(r.m)}</b>
        <div>
          <div style="display:flex;align-items:center;gap:8px;font-size:13px"><i style="height:12px;border-radius:6px;background:var(--acc);opacity:.35;width:${(r.sentEur / max * 70).toFixed(1)}%"></i><span class="num">${money(r.sentEur)} envoyés (${r.sent})</span></div>
          <div style="display:flex;align-items:center;gap:8px;font-size:13px;margin-top:3px"><i style="height:12px;border-radius:6px;background:var(--vert);width:${(r.wonEur / max * 70).toFixed(1)}%"></i><span class="num">${money(r.wonEur)} signés (${r.won})</span></div>
        </div></div>`).join("")}
    </div>
    <div class="h"><h2>En attente</h2></div>
    <div class="tiles">
      ${["vert", "orange", "rouge"].map(h => { const a = open.filter(q => heat(q) === h); return `<div class="tile"><small><i class="dot" style="display:inline-block;color:var(--${h})"></i> ${h === "vert" ? "Contact récent" : h === "orange" ? "À surveiller" : "Sans nouvelles"}</small><b class="num">${a.length}</b><em class="num">${money(sum(a))}</em></div>`; }).join("")}
      <div class="tile"><small>Total en attente</small><b class="num">${open.length}</b><em class="num">${money(sum(open))}</em></div>
    </div>
    ${lost.some(q => q.lostReason) ? `<div class="h"><h2>Pourquoi je perds des devis</h2></div><div class="panel">${Object.entries(lost.reduce((m, q) => { const r = (q.lostReason || "Non précisé").trim(); m[r] = (m[r] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).map(([r, n]) => `<div class="row" style="justify-content:space-between;padding:4px 0"><span>${esc(r)}</span><b class="num">${n}</b></div>`).join("")}</div>` : ""}`;
}

/* ---------- Vue : Réglages ---------- */
function viewSettings() {
  const s = S();
  const num = (k, label, hint, min = 0) => `<label class="f">${label}<input class="in" type="number" min="${min}" data-set="${k}" value="${esc(s[k])}">${hint ? `<span class="hint">${hint}</span>` : ""}</label>`;
  return `
    ${window.Sync ? window.Sync.panel() : ""}
    <div class="panel"><h3>Code couleur</h3><p>Selon le nombre de jours depuis le dernier contact avec le client (envoi du devis, relance ou réponse).</p>
      <div class="form">${num("greenDays", "Vert jusqu'à (jours)", "En dessous : contact récent", 1)}${num("redDays", "Rouge à partir de (jours)", "Entre les deux : orange", 2)}</div></div>
    <div class="panel"><h3>Relances</h3><p>Délai proposé par défaut entre deux relances, et durée de validité d'un nouveau devis.</p>
      <div class="form">${num("delay", "Relancer après (jours)", "", 1)}${num("validity", "Validité d'un devis (jours)", "", 1)}</div></div>
    <div class="panel"><h3>Priorité selon le montant</h3><p>Les étoiles ★ aident à voir les gros devis à relancer en premier.</p>
      <div class="form">${num("tierHigh", "★★★ à partir de (€)")}${num("tierMid", "★★ à partir de (€)")}</div></div>
    <div class="panel"><h3>Rappels</h3><p>${NATIVE ? "Une notification par jour, à l'heure choisie, quand des devis sont à relancer — même appli fermée." : DESKTOP ? "Une notification Windows par jour, à l'heure choisie, quand des devis sont à relancer. Relance reste dans la barre des tâches (près de l'horloge) pour pouvoir te prévenir." : "Notification quand des devis sont à relancer, si la page est ouverte."}</p>
      <div class="row" style="margin-bottom:12px"><label class="sw"><input type="checkbox" data-set="notif" ${s.notif ? "checked" : ""}> Activer les rappels</label>
      <label class="sw" style="font-weight:400">à <select class="sel" data-set="notifHour">${Array.from({ length: 16 }, (_, i) => i + 6).map(h => `<option value="${h}" ${+s.notifHour === h ? "selected" : ""}>${h} h</option>`).join("")}</select></label>
      <button class="btn sm ghost" data-act="testnotif">Tester</button></div>
      ${DESKTOP ? `<label class="sw"><input type="checkbox" id="autostart" ${db.meta.autostart ? "checked" : ""}> Lancer Relance au démarrage de Windows (discrètement)</label>` : ""}
    </div>
    <div class="panel"><h3>Messages de relance</h3><p>Préremplis quand tu touches Email ou SMS. Variables : {client} {contact} {objet} {montant} {date} {signature}</p>
      <div class="form">
        <label class="f full">Signature<input class="in" data-set="signature" value="${esc(s.signature)}" placeholder="Jean Dupont – Menuiserie Dupont – 06 12 34 56 78"></label>
        <label class="f full">Objet de l'email<input class="in" data-set="emailSubject" value="${esc(s.emailSubject)}"></label>
        <label class="f full">Email<textarea class="in" rows="8" data-set="emailBody">${esc(s.emailBody)}</textarea></label>
        <label class="f full">SMS / WhatsApp<textarea class="in" rows="3" data-set="smsBody">${esc(s.smsBody)}</textarea></label>
        <div class="full"><button class="btn sm ghost" data-act="resettpl">Remettre les messages par défaut</button></div>
      </div></div>
    <div class="panel"><h3>Sauvegarde dans un fichier</h3>
      <p>Pour garder une copie de sécurité, ou transférer sans la synchro : <b>Exporter</b> ici, envoie-toi le fichier (mail, WhatsApp, clé USB, Drive…), puis <b>Importer</b> sur l'autre appareil. L'import fusionne : la version la plus récente de chaque devis est gardée, rien n'est perdu.${DESKTOP ? "<br>Sur PC, une sauvegarde automatique est aussi faite à chaque modification dans <b>Documents\\Relance</b>." : ""}</p>
      <div class="row">
        <button class="btn pri" data-act="export">Exporter la sauvegarde</button>
        <button class="btn" data-act="import">Importer une sauvegarde</button>
        <button class="btn ghost" data-act="csv">Exporter pour Excel</button>
        ${DESKTOP ? `<button class="btn ghost" data-act="folder">Ouvrir le dossier des sauvegardes</button>` : ""}
      </div>
      ${db.meta.lastExport ? `<p style="margin:12px 0 0">Dernier export : ${fmtDate(db.meta.lastExport)}</p>` : ""}
    </div>
    <div class="panel"><h3>Zone sensible</h3><div class="row">
      ${db.quotes.some(q => q.demo) ? `<button class="btn" data-act="cleardemo">Effacer les exemples</button>` : `<button class="btn ghost" data-act="demo">Ajouter des exemples</button>`}
      <button class="btn dang" data-act="wipe">Tout effacer</button></div></div>
    <p class="hint" style="text-align:center">Relance 1.1.3 · ${db.quotes.length} devis</p>`;
}

/* ---------- Fenêtre devis ---------- */
const dlg = $("#dlg");
let cur = null; // id du devis ouvert
function openDlg(html) {
  dlg.innerHTML = html;
  if (!dlg.open) { dlg.showModal(); history.pushState({ dlg: 1 }, ""); }
  dlg.scrollTop = 0;
}
function closeDlg() { if (dlg.open) { dlg.close(); if (history.state && history.state.dlg) history.back(); } cur = null; }
window.addEventListener("popstate", () => { if (dlg.open) { dlg.close(); cur = null; render(); } });
dlg.addEventListener("cancel", e => { e.preventDefault(); closeDlg(); render(); });
dlg.addEventListener("click", e => { if (e.target === dlg) { closeDlg(); render(); } });
const find = id => db.quotes.find(q => q.id === id);

function showQuote(id, logOpen, channel) {
  const q = find(id); if (!q) return;
  cur = id;
  const h = heat(q), nl = nextLabel(q), e = expiresIn(q), n = nRelances(q);
  const hist = [...(q.history || [])].sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0));
  const icon = it => it.type === "reponse" ? "↩️" : it.type === "statut" ? (it.text.includes("Signé") ? "🎉" : "🏁") : it.type === "note" ? "📝" : (CHANNELS[it.channel] || CHANNELS.autre)[0];
  const title = it => it.type === "reponse" ? `Le client a répondu${it.channel ? " · " + CHANNELS[it.channel][1] : ""}` : it.type === "relance" ? `Relance · ${(CHANNELS[it.channel] || CHANNELS.autre)[1]}` : it.type === "note" ? "Note" : "Statut";
  openDlg(`
    <div class="dh">
      <div style="flex:1"><h2>${esc(q.client)}</h2><div class="sub">${esc(q.title)}</div></div>
      <button class="x" data-act="close" aria-label="Fermer">${I.x}</button>
    </div>
    <div class="db">
      <div class="row" style="justify-content:space-between;align-items:flex-end">
        <div><div class="big num">${money(q.amount)}</div><span class="prio">${"★".repeat(tier(q))}<i>${"★".repeat(3 - tier(q))}</i></span></div>
        <div class="meta" style="justify-content:flex-end">
          ${isOpen(q) ? `<span class="pill ${h}"><i class="dot"></i>Dernier contact ${ago(age(q))}</span>` : `<span class="pill ${q.status === "gagne" ? "vert" : ""}">${STATUS[q.status]}</span>`}
          ${nl ? `<span class="pill ${nl[1]}">${nl[0]}</span>` : ""}
        </div>
      </div>
      ${e !== null && e <= 7 ? `<div class="warn">${e < 0 ? `La validité du devis est dépassée depuis ${-e} j : pense à le renvoyer actualisé.` : `La validité du devis se termine ${e === 0 ? "aujourd'hui" : `dans ${e} j`} : c'est le moment de relancer.`}</div>` : ""}
      ${isOpen(q) && n >= 3 && h === "rouge" ? `<div class="warn">Déjà ${n} relances sans nouvelles. Tu peux tenter un dernier appel, ou classer ce devis comme perdu pour garder une liste claire.</div>` : ""}
      ${isOpen(q) ? `<div class="contact">
        ${q.phone ? `<a class="btn" href="tel:${esc(q.phone.replace(/\s/g, ""))}" data-contact="${q.id}:appel"><span>📞</span>Appeler</a>` : `<button class="btn" disabled><span>📞</span>Appeler</button>`}
        ${q.phone ? `<a class="btn" href="${smsto(q)}" data-contact="${q.id}:sms"><span>💬</span>SMS</a>` : `<button class="btn" disabled><span>💬</span>SMS</button>`}
        ${q.phone ? `<a class="btn" href="${waLink(q)}" ${NATIVE ? "" : 'target="_blank" rel="noopener"'} data-contact="${q.id}:whatsapp"><span>🟢</span>WhatsApp</a>` : `<button class="btn" disabled><span>🟢</span>WhatsApp</button>`}
        ${q.email ? `<a class="btn" href="${mailto(q)}" data-contact="${q.id}:email"><span>✉️</span>Email</a>` : `<button class="btn" disabled><span>✉️</span>Email</button>`}
      </div>` : ""}
      <div id="logZone">${isOpen(q) ? (logOpen ? logForm(q, channel) : `<div class="row"><button class="btn pri" data-log="${q.id}" style="flex:1">✓ J'ai relancé</button><button class="btn" data-reply="${q.id}" style="flex:1">↩️ Le client a répondu</button></div>`) : ""}</div>
      ${isOpen(q) ? `<div class="row" style="margin-top:10px"><button class="btn ok" data-act="won" style="flex:1">🎉 Devis signé</button><button class="btn dang" data-act="lost" style="flex:1">Perdu</button></div>`
        : `<div class="row" style="margin-top:10px"><button class="btn" data-act="reopen">Remettre en attente</button></div>`}
      <div class="box"><h3>Informations</h3><dl class="kv">
        ${q.contact ? `<dt>Contact</dt><dd>${esc(q.contact)}</dd>` : ""}
        ${q.phone ? `<dt>Téléphone</dt><dd>${esc(q.phone)}</dd>` : ""}
        ${q.email ? `<dt>Email</dt><dd>${esc(q.email)}</dd>` : ""}
        ${q.ref ? `<dt>N° de devis</dt><dd>${esc(q.ref)}</dd>` : ""}
        <dt>Envoyé le</dt><dd>${fmtDate(q.sentAt)}</dd>
        <dt>Valable jusqu'au</dt><dd>${fmtDate(q.validUntil)}</dd>
        ${isOpen(q) ? `<dt>Prochaine relance</dt><dd>${fmtDate(q.nextAt)}</dd>` : ""}
        ${q.status === "perdu" && q.lostReason ? `<dt>Raison</dt><dd>${esc(q.lostReason)}</dd>` : ""}
        ${q.notes ? `<dt>Notes</dt><dd style="white-space:pre-wrap">${esc(q.notes)}</dd>` : ""}
      </dl></div>
      <div class="box"><h3>Historique</h3>
        <div class="row" style="margin-bottom:8px"><input class="in" id="noteIn" placeholder="Ajouter une note…" style="flex:1"><button class="btn sm" data-act="addnote">Ajouter</button></div>
        <ul class="tl">${hist.map(it => `<li><span class="ic">${icon(it)}</span><div class="tx"><b>${title(it)}</b>${it.text && it.type !== "statut" ? `<div style="white-space:pre-wrap">${esc(it.text)}</div>` : it.type === "statut" ? `<div>${esc(it.text)}</div>` : ""}<small>${fmtDate(it.date)}</small></div><button class="del" data-delh="${it.id}" aria-label="Supprimer">${I.x}</button></li>`).join("")}
        <li><span class="ic">📄</span><div class="tx"><b>Devis envoyé</b><small>${fmtDate(q.sentAt)}</small></div></li></ul>
      </div>
      <div class="foot"><button class="btn" data-act="edit">Modifier</button><button class="btn" data-act="dup">Dupliquer</button><div class="sp"></div><button class="btn dang" data-act="del">Supprimer</button></div>
    </div>`);
}

let logState = {};
function logForm(q, channel, reply) {
  logState = { type: reply ? "reponse" : "relance", channel: channel || (q.phone ? "appel" : "email"), next: reply ? 7 : S().delay };
  const nextOpts = [[2, "2 j"], [S().delay, `${S().delay} j`], [14, "2 sem."], [30, "1 mois"]].filter((v, i, a) => a.findIndex(x => x[0] === v[0]) === i).sort((a, b) => a[0] - b[0]);
  return `<div class="box" style="background:var(--card);border:2px solid var(--acc)">
    <h3>${reply ? "Le client a répondu" : "J'ai relancé"}</h3>
    <div class="f" style="margin-bottom:10px"><span class="hint" style="font-weight:600;font-size:13px">Par</span><div class="chips" id="chCh">${Object.entries(CHANNELS).map(([k, [ic, l]]) => `<button data-ch="${k}" class="${logState.channel === k ? "on" : ""}">${ic} ${l}</button>`).join("")}</div></div>
    <label class="f" style="margin-bottom:10px">${reply ? "Ce qu'il a dit" : "Note (facultatif)"}<textarea class="in" id="logNote" rows="2" placeholder="${reply ? "Ex. : il compare avec un autre devis, rappeler après le 15" : "Ex. : messagerie, laissé un message"}"></textarea></label>
    <div class="f" style="margin-bottom:12px"><span class="hint" style="font-weight:600;font-size:13px">Prochaine relance dans</span>
      <div class="chips" id="chNext">${nextOpts.map(([d, l]) => `<button data-next="${d}" class="${logState.next === d ? "on" : ""}">${l}</button>`).join("")}<input type="date" class="in" id="nextDate" style="width:auto;padding:5px 8px" value="${addDays(today(), logState.next)}" aria-label="Date de la prochaine relance"></div></div>
    <div class="row"><button class="btn pri" data-act="savelog">Enregistrer</button><button class="btn ghost" data-act="cancellog">Annuler</button></div>
  </div>`;
}

function editForm(q) {
  const isNew = !q;
  const t = today();
  q = q || { client: "", contact: "", phone: "", email: "", title: "", amount: "", ref: "", sentAt: t, validUntil: addDays(t, S().validity), nextAt: addDays(t, S().delay), notes: "", status: "en_cours" };
  cur = q.id || null;
  openDlg(`
    <div class="dh"><div style="flex:1"><h2>${isNew ? "Nouveau devis" : "Modifier le devis"}</h2></div><button class="x" data-act="${isNew ? "close" : "back"}" aria-label="Fermer">${I.x}</button></div>
    <form class="db" id="qform" autocomplete="off">
      <div class="form">
        <label class="f">Client *<input class="in" name="client" required value="${esc(q.client)}" placeholder="Nom du client ou de l'entreprise" list="clients"></label>
        <label class="f">Interlocuteur<input class="in" name="contact" value="${esc(q.contact)}" placeholder="Ex. : M. Martin"></label>
        <label class="f">Téléphone<input class="in" name="phone" type="tel" value="${esc(q.phone)}" placeholder="06 12 34 56 78"></label>
        <label class="f">Email<input class="in" name="email" type="email" value="${esc(q.email)}" placeholder="client@exemple.fr"></label>
        <label class="f full">Objet du devis *<input class="in" name="title" required value="${esc(q.title)}" placeholder="Ex. : Rénovation salle de bain"></label>
        <label class="f">Montant HT (€) *<input class="in" name="amount" type="number" step="0.01" min="0" required value="${esc(q.amount)}" inputmode="decimal"></label>
        <label class="f">N° de devis<input class="in" name="ref" value="${esc(q.ref)}" placeholder="Ex. : D-2026-042"></label>
        <label class="f">Envoyé le<input class="in" name="sentAt" type="date" required value="${esc(q.sentAt)}"></label>
        <label class="f">Valable jusqu'au<input class="in" name="validUntil" type="date" value="${esc(q.validUntil)}"></label>
        <label class="f">Première relance le<input class="in" name="nextAt" type="date" value="${esc(q.nextAt)}"><span class="hint">Par défaut : ${S().delay} j après l'envoi</span></label>
        <label class="f">Statut<select class="in" name="status">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${q.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <label class="f full">Notes<textarea class="in" name="notes" rows="3" placeholder="Infos utiles : budget, délais, concurrent…">${esc(q.notes)}</textarea></label>
      </div>
      <datalist id="clients">${[...new Set(db.quotes.map(x => x.client))].map(c => `<option value="${esc(c)}">`).join("")}</datalist>
      <div class="foot"><button class="btn pri" type="submit">${isNew ? "Ajouter le devis" : "Enregistrer"}</button><button class="btn ghost" type="button" data-act="${isNew ? "close" : "back"}">Annuler</button></div>
    </form>`);
  const f = $("#qform");
  // Le n° de téléphone / email d'un client déjà connu est repris automatiquement.
  f.client.addEventListener("change", () => {
    const prev = db.quotes.filter(x => x.client.toLowerCase() === f.client.value.trim().toLowerCase()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
    if (prev) ["contact", "phone", "email"].forEach(k => { if (!f[k].value) f[k].value = prev[k] || ""; });
  });
  let touchedNext = !isNew;
  f.nextAt.addEventListener("input", () => touchedNext = true);
  f.sentAt.addEventListener("change", () => {
    if (!f.sentAt.value) return;
    if (!touchedNext) f.nextAt.value = addDays(f.sentAt.value, S().delay);
    if (isNew) f.validUntil.value = addDays(f.sentAt.value, S().validity);
  });
  f.addEventListener("submit", e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f));
    v.amount = Math.max(0, parseFloat(String(v.amount).replace(",", ".")) || 0);
    ["client", "contact", "phone", "email", "title", "ref", "notes"].forEach(k => v[k] = (v[k] || "").trim());
    if (v.status === "en_cours" && !v.nextAt) v.nextAt = addDays(v.sentAt, S().delay);
    const now = Date.now();
    let target;
    if (isNew) {
      target = { id: uid(), createdAt: new Date().toISOString(), history: [], ...v };
      if (v.status !== "en_cours") target.closedAt = today();
      db.quotes.push(target);
    } else {
      target = find(q.id);
      if (target.status !== v.status) setStatus(target, v.status, true);
      Object.assign(target, v);
    }
    target.updatedAt = now;
    delete target.demo;
    save();
    toast(isNew ? "Devis ajouté" : "Modifications enregistrées");
    history.replaceState({ dlg: 1 }, "");
    showQuote(target.id);
  });
  setTimeout(() => (isNew ? f.client : null)?.focus(), 50);
}

function setStatus(q, st, silent) {
  if (q.status === st) return;
  q.status = st;
  q.closedAt = st === "en_cours" ? null : today();
  q.history = q.history || [];
  q.history.push({ id: uid(), type: "statut", date: today(), at: Date.now(), text: st === "gagne" ? "Devis Signé 🎉" : st === "perdu" ? "Devis perdu" + (q.lostReason ? " – " + q.lostReason : "") : "Remis en attente" });
  if (st === "en_cours" && (!q.nextAt || q.nextAt < today())) q.nextAt = addDays(today(), S().delay);
  q.updatedAt = Date.now();
  if (!silent) save();
}

/* ---------- Événements ---------- */
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-tab],[data-open],[data-log],[data-reply],[data-act],[data-status],[data-ch],[data-next],[data-delh],[data-contact],[data-reason]");
  if (!t) return;
  const d = t.dataset;
  if (d.tab) return go(d.tab);
  if (d.reason) { $("#lostIn").value = d.reason; t.parentElement.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === t)); return; }
  if (d.open) return showQuote(d.open);
  if (d.status) { ui.status = d.status; return render(); }
  if (d.contact) {
    // Après un appel / mail / SMS, on propose directement d'enregistrer la relance.
    const [id, ch] = d.contact.split(":");
    setTimeout(() => showQuote(id, true, ch), 400);
    return;
  }
  if (d.log) return showQuote(d.log, true);
  if (d.reply) { const q = find(d.reply); $("#logZone").innerHTML = logForm(q, q.phone ? "appel" : "email", true); return; }
  if (d.ch) { logState.channel = d.ch; $("#chCh").querySelectorAll("button").forEach(b => b.classList.toggle("on", b === t)); return; }
  if (d.next) { logState.next = +d.next; $("#nextDate").value = addDays(today(), +d.next); $("#chNext").querySelectorAll("button").forEach(b => b.classList.toggle("on", b === t)); return; }
  if (d.delh) {
    const q = find(cur); if (!q || !confirm("Supprimer cette ligne de l'historique ?")) return;
    q.history = q.history.filter(h => h.id !== d.delh); q.updatedAt = Date.now(); save(); return showQuote(q.id);
  }
  const q = cur ? find(cur) : null;
  switch (d.act) {
    case "new": return editForm(null);
    case "close": closeDlg(); return render();
    case "back": return cur ? showQuote(cur) : (closeDlg(), render());
    case "edit": return editForm(q);
    case "dup": {
      const c = { ...q, id: uid(), title: q.title + " (copie)", history: [], status: "en_cours", sentAt: today(), validUntil: addDays(today(), S().validity), nextAt: addDays(today(), S().delay), closedAt: null, createdAt: new Date().toISOString(), updatedAt: Date.now() };
      delete c.demo; delete c.lostReason;
      db.quotes.push(c); save(); toast("Devis dupliqué"); return editForm(c);
    }
    case "del":
      if (!confirm(`Supprimer définitivement le devis « ${q.title} » de ${q.client} ?`)) return;
      db.quotes = db.quotes.filter(x => x.id !== q.id); db.deleted[q.id] = Date.now(); save(); closeDlg(); toast("Devis supprimé"); return render();
    case "won": setStatus(q, "gagne"); toast("Bravo ! Devis signé 🎉"); return showQuote(q.id);
    case "lost":
      $("#logZone").innerHTML = `<div class="box" style="background:var(--card);border:2px solid var(--rouge)">
        <h3>Pourquoi ce devis est perdu ?</h3>
        <div class="chips" style="margin-bottom:10px">${["Trop cher", "Pas de nouvelles", "Concurrent", "Projet abandonné", "Délais trop longs"].map(r => `<button data-reason="${r}">${r}</button>`).join("")}</div>
        <input class="in" id="lostIn" placeholder="Raison (facultatif)" style="margin-bottom:12px">
        <div class="row"><button class="btn dang" data-act="savelost">Classer perdu</button><button class="btn ghost" data-act="cancellog">Annuler</button></div></div>`;
      $("#logZone").scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    case "savelost": q.lostReason = $("#lostIn").value.trim(); setStatus(q, "perdu"); toast("Devis classé perdu"); return showQuote(q.id);
    case "reopen": setStatus(q, "en_cours"); return showQuote(q.id);
    case "cancellog": return showQuote(q.id);
    case "savelog": {
      const next = $("#nextDate").value || addDays(today(), logState.next);
      q.history = q.history || [];
      q.history.push({ id: uid(), type: logState.type, channel: logState.channel, date: today(), at: Date.now(), text: $("#logNote").value.trim() });
      q.nextAt = next; q.updatedAt = Date.now(); save();
      toast(`${logState.type === "reponse" ? "Réponse notée" : "Relance enregistrée"} · prochaine le ${fmtDate(next)}`);
      return showQuote(q.id);
    }
    case "addnote": {
      const v = $("#noteIn").value.trim(); if (!v) return;
      q.history.push({ id: uid(), type: "note", date: today(), at: Date.now(), text: v }); q.updatedAt = Date.now(); save(); return showQuote(q.id);
    }
    case "demo": addDemo(); toast("Exemples ajoutés"); return go("today");
    case "cleardemo":
      db.quotes.filter(x => x.demo).forEach(x => db.deleted[x.id] = Date.now());
      db.quotes = db.quotes.filter(x => !x.demo); save(); toast("Exemples effacés"); return render();
    case "wipe":
      if (!confirm("Effacer TOUS les devis de cet appareil ? Pense à exporter une sauvegarde avant.")) return;
      if (!confirm("Vraiment tout effacer ? Cette action est définitive.")) return;
      db.quotes.forEach(x => db.deleted[x.id] = Date.now()); db.quotes = []; save(); toast("Tout a été effacé"); return go("today");
    case "resettpl": ["emailSubject", "emailBody", "smsBody"].forEach(k => S()[k] = DEFAULTS[k]); db.meta.settingsAt = Date.now(); save(); toast("Messages réinitialisés"); return render();
    case "import": { const f = $("#fileIn"); f.value = ""; return f.click(); }
    case "export": return exportBackup();
    case "csv": return exportCsv();
    case "folder": return DESKTOP && DESKTOP.openBackupFolder();
    case "testnotif": return testNotif();
  }
});
document.addEventListener("input", e => {
  if (e.target.id === "search") {
    ui.q = e.target.value;
    const pos = e.target.selectionStart; render(); const s = $("#search"); s.focus(); s.setSelectionRange(pos, pos);
  }
});
document.addEventListener("change", e => {
  const t = e.target;
  if (t.id === "sort") { ui.sort = t.value; return render(); }
  if (t.id === "nextDate") { logState.next = Math.max(0, diff(today(), t.value)); $("#chNext").querySelectorAll("button").forEach(b => b.classList.toggle("on", +b.dataset.next === logState.next)); return; }
  if (t.id === "autostart") { db.meta.autostart = t.checked; localStorage.setItem(KEY, JSON.stringify(db)); DESKTOP.setAutoStart(t.checked); return toast(t.checked ? "Relance démarrera avec Windows" : "Démarrage automatique désactivé"); }
  if (t.dataset.set) {
    const k = t.dataset.set;
    let v = t.type === "checkbox" ? t.checked : t.value;
    if (typeof DEFAULTS[k] === "number") { v = Math.max(0, parseFloat(v) || 0); if (k === "redDays" && v <= S().greenDays) v = S().greenDays + 1; if (k === "greenDays" && v >= S().redDays) v = S().redDays - 1; v = Math.max(k === "tierHigh" || k === "tierMid" ? 0 : 1, v); }
    S()[k] = v; db.meta.settingsSet = true; db.meta.settingsAt = Date.now(); save();
    if (k === "notif" && v) askNotifPermission();
    if (t.type !== "textarea" && t.tagName !== "TEXTAREA") { renderNav(); }
    toast("Réglage enregistré");
  }
});
$("#newBtn").addEventListener("click", () => editForm(null));
// Le sélecteur de fichier vit en dehors de l'écran, pour ne jamais être remplacé pendant le choix d'un fichier
// (sur Android, l'appli passe en arrière-plan et l'écran est redessiné au retour).
$("#fileIn").addEventListener("change", e => { const f = e.target.files && e.target.files[0]; if (f) importBackup(f); });

let toastTimer;
function toast(msg) {
  let el = $(".toast"); if (!el) { el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.textContent = msg; el.style.display = "block";
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.style.display = "none", 2600);
}

/* ---------- Sauvegarde, import, export ---------- */
async function saveFile(name, text, mime) {
  if (NATIVE && FS && SHARE) {
    const r = await FS.writeFile({ path: name, data: text, directory: "CACHE", encoding: "utf8" });
    await SHARE.share({ title: name, url: r.uri, dialogTitle: "Enregistrer ou envoyer le fichier" }).catch(() => {});
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function exportBackup() {
  db.meta.lastExport = today(); localStorage.setItem(KEY, JSON.stringify(db));
  await saveFile(`relance-sauvegarde-${today()}.json`, JSON.stringify({ app: "relance", version: 1, exportedAt: new Date().toISOString(), ...db }, null, 1), "application/json");
  toast("Sauvegarde exportée"); render();
}
function exportCsv() {
  const cols = [["Client", q => q.client], ["Interlocuteur", q => q.contact], ["Téléphone", q => q.phone], ["Email", q => q.email], ["N° devis", q => q.ref], ["Objet", q => q.title], ["Montant HT", q => String(q.amount).replace(".", ",")], ["Statut", q => STATUS[q.status]], ["Envoyé le", q => q.sentAt], ["Valable jusqu'au", q => q.validUntil], ["Dernier contact", q => lastContact(q)], ["Jours sans nouvelles", q => isOpen(q) ? age(q) : ""], ["Prochaine relance", q => isOpen(q) ? q.nextAt : ""], ["Nb relances", q => nRelances(q)], ["Clôturé le", q => q.closedAt || ""], ["Raison perte", q => q.lostReason || ""], ["Notes", q => q.notes]];
  const cell = v => { v = String(v ?? ""); return /[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  const lines = [cols.map(c => c[0]).join(";"), ...[...db.quotes].sort(byPriority).map(q => cols.map(c => cell(c[1](q))).join(";"))];
  saveFile(`relance-devis-${today()}.csv`, "﻿" + lines.join("\r\n"), "text/csv;charset=utf-8");
}
// Fusion : pour chaque devis, la version modifiée le plus récemment l'emporte ; les suppressions sont respectées.
function merge(other) {
  const del = { ...db.deleted };
  Object.entries(other.deleted || {}).forEach(([id, ts]) => { del[id] = Math.max(del[id] || 0, ts); });
  const map = new Map(db.quotes.map(q => [q.id, q]));
  let added = 0, updated = 0;
  (other.quotes || []).forEach(q => {
    if (!q || !q.id) return;
    const mine = map.get(q.id);
    if (!mine) { map.set(q.id, q); added++; } else if ((q.updatedAt || 0) > (mine.updatedAt || 0)) { map.set(q.id, q); updated++; }
  });
  let removed = 0;
  for (const [id, q] of map) if (del[id] && del[id] >= (q.updatedAt || 0)) { map.delete(id); removed++; }
  db.quotes = [...map.values()]; db.deleted = del;
  return { added, updated, removed };
}
async function importBackup(file) {
  toast("Lecture du fichier…");
  let text;
  try { text = await file.text(); }
  catch (e) { return alert("Impossible de lire ce fichier sur cet appareil. Essaie de le télécharger à nouveau, puis réessaie."); }
  let data;
  try { data = JSON.parse(text.replace(/^\uFEFF/, "")); } catch (e) { data = null; }
  if (!data || !Array.isArray(data.quotes)) return alert(`Le fichier « ${file.name} » n'est pas une sauvegarde Relance (il faut un fichier .json exporté par Relance).`);
  const r = merge(data);
  if (!db.meta.settingsSet && data.settings) { db.settings = { ...DEFAULTS, ...data.settings }; db.meta.settingsAt = Date.now(); }
  save();
  alert(`Import terminé ✓\n\n${r.added} devis ajouté(s), ${r.updated} mis à jour${r.removed ? `, ${r.removed} supprimé(s)` : ""}.\nTu as maintenant ${db.quotes.length} devis.`);
  go("today");
}

/* ---------- Rappels ---------- */
function dueOn(day) { return db.quotes.filter(q => isOpen(q) && q.nextAt && q.nextAt <= day).sort(byPriority); }
function notifText(list) {
  const total = list.reduce((s, q) => s + (Number(q.amount) || 0), 0);
  return {
    title: list.length === 1 ? `1 devis à relancer (${money(total)})` : `${list.length} devis à relancer (${money(total)})`,
    body: list.slice(0, 3).map(q => `${q.client} – ${money(q.amount)}`).join("\n") + (list.length > 3 ? `\n+ ${list.length - 3} autre(s)` : "")
  };
}
let schedTimer;
function scheduleReminders() { if (NATIVE && LN) { clearTimeout(schedTimer); schedTimer = setTimeout(scheduleNative, 600); } }
async function scheduleNative() {
  try {
    const pending = await LN.getPending();
    if (pending.notifications.length) await LN.cancel({ notifications: pending.notifications.map(n => ({ id: n.id })) });
    if (!S().notif) return;
    const perm = await LN.checkPermissions();
    if (perm.display !== "granted") return;
    const now = new Date(), list = [];
    for (let i = 0; i < 60; i++) {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, +S().notifHour, 0, 0);
      if (at <= now) continue;
      const due = dueOn(iso(at)); if (!due.length) continue;
      const t = notifText(due);
      list.push({ id: 1000 + i, title: t.title, body: t.body, largeBody: t.body, smallIcon: "ic_stat_relance", iconColor: "#4f46e5", schedule: { at, allowWhileIdle: true } });
    }
    if (list.length) await LN.schedule({ notifications: list });
  } catch (e) { console.warn("Rappels", e); }
}
async function askNotifPermission() {
  if (NATIVE && LN) { const r = await LN.requestPermissions().catch(() => ({})); scheduleReminders(); return r.display === "granted"; }
  if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission();
  return "Notification" in window && Notification.permission === "granted";
}
async function testNotif() {
  const ok = await askNotifPermission();
  if (!ok) return alert("Les notifications sont bloquées. Autorise-les dans les réglages de l'appareil pour recevoir les rappels.");
  const due = dueOn(today());
  const t = due.length ? notifText(due) : { title: "Relance", body: "Les rappels fonctionnent 👍" };
  if (NATIVE) await LN.schedule({ notifications: [{ id: 999, title: t.title, body: t.body, smallIcon: "ic_stat_relance", iconColor: "#4f46e5", schedule: { at: new Date(Date.now() + 2000) } }] });
  else showWebNotif(t);
}
function showWebNotif(t) {
  const n = new Notification(t.title, { body: t.body, icon: "icons/icon-192.png", tag: "relance" });
  n.onclick = () => { DESKTOP && DESKTOP.show(); window.focus(); go("today"); };
}
// Windows / navigateur : vérifie régulièrement (l'appli reste ouverte dans la barre des tâches).
function checkWebReminder() {
  if (NATIVE || !S().notif || !("Notification" in window) || Notification.permission !== "granted") return;
  const now = new Date();
  if (now.getHours() < +S().notifHour || db.meta.lastNotif === today()) return;
  const due = dueOn(today()); if (!due.length) return;
  db.meta.lastNotif = today(); localStorage.setItem(KEY, JSON.stringify(db));
  showWebNotif(notifText(due));
}

/* ---------- Exemples ---------- */
function addDemo() {
  const t = today(), d = n => addDays(t, n), now = Date.now();
  const mk = (o, hist = []) => ({ id: uid(), demo: true, createdAt: new Date().toISOString(), updatedAt: now, status: "en_cours", contact: "", email: "", phone: "", ref: "", notes: "", validUntil: addDays(o.sentAt, 30), history: hist.map(([type, channel, n, text]) => ({ id: uid(), type, channel, date: d(n), at: now + n, text: text || "" })), ...o });
  db.quotes.push(
    mk({ client: "SCI Les Tilleuls", contact: "Mme Bernard", phone: "06 12 34 56 78", email: "bernard@exemple.fr", title: "Réfection toiture 180 m²", amount: 24800, sentAt: d(-21), nextAt: d(-2), ref: "D-2026-101" }, [["relance", "email", -12, "Pas de réponse"]]),
    mk({ client: "M. et Mme Lefèvre", contact: "M. Lefèvre", phone: "07 98 76 54 32", title: "Cuisine sur mesure", amount: 12350, sentAt: d(-9), nextAt: t, ref: "D-2026-108" }),
    mk({ client: "Boulangerie Petit", contact: "Julien", phone: "06 55 44 33 22", email: "contact@boulangerie.fr", title: "Mise aux normes électriques", amount: 4200, sentAt: d(-30), nextAt: d(-5), validUntil: d(3) }, [["relance", "appel", -26, "Messagerie"], ["relance", "sms", -21], ["relance", "email", -16]]),
    mk({ client: "Mme Garcia", phone: "06 01 02 03 04", title: "Remplacement chauffe-eau", amount: 1650, sentAt: d(-4), nextAt: d(3) }),
    mk({ client: "Cabinet Moreau", contact: "Dr Moreau", email: "moreau@exemple.fr", title: "Aménagement salle d'attente", amount: 8900, sentAt: d(-16), nextAt: d(5) }, [["reponse", "appel", -3, "Attend l'accord de son associé, rappeler la semaine prochaine"]]),
    mk({ client: "M. Roux", phone: "06 11 22 33 44", title: "Terrasse bois 30 m²", amount: 6700, sentAt: d(-40), status: "gagne", closedAt: d(-25), nextAt: null }, [["relance", "appel", -33]]),
    mk({ client: "Mme Fontaine", title: "Salle de bain complète", amount: 9800, sentAt: d(-60), status: "perdu", closedAt: d(-30), lostReason: "Trop cher", nextAt: null }, [["relance", "email", -50], ["relance", "appel", -40]])
  );
  save();
}

/* ---------- Démarrage ---------- */
async function init() {
  const local = load();
  if (local) db = local;
  else if (DESKTOP) {
    // Première ouverture sur PC (ou données effacées) : on récupère la sauvegarde automatique si elle existe.
    try { const txt = await DESKTOP.loadBackup(); if (txt) { const d = JSON.parse(txt); if (Array.isArray(d.quotes)) { db = normalize(d); localStorage.setItem(KEY, JSON.stringify(db)); } } } catch (e) {}
  }
  render();
  if (DESKTOP) { DESKTOP.getAutoStart().then(v => { db.meta.autostart = v; const el = $("#autostart"); if (el) el.checked = v; }); }
  if (NATIVE) {
    if (S().notif) await askNotifPermission();
    scheduleReminders();
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { if (!dlg.open && !document.activeElement?.matches?.("input,textarea,select")) render(); scheduleReminders(); } });
    try { LN.addListener("localNotificationActionPerformed", () => go("today")); } catch (e) {}
  } else {
    checkWebReminder();
    setInterval(checkWebReminder, 5 * 60 * 1000);
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  // Passage à minuit : on rafraîchit les couleurs et les compteurs.
  let day = today();
  setInterval(() => { if (today() !== day) { day = today(); if (!dlg.open) render(); else renderNav(); } }, 60 * 1000);
}
init();
