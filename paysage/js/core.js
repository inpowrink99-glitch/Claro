// Sève — cœur de l'appli : stockage, calculs, outils d'affichage.
"use strict";

/* ---------- Stockage (IndexedDB, tout en mémoire pendant l'utilisation) ---------- */
const DB_NAME = "seve", DB_STORE = "kv", DB_KEY = "db";
let db = null;

function idb() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(DB_STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}
async function loadDB() {
  try {
    const base = await idb();
    db = await new Promise((ok, ko) => {
      const g = base.transaction(DB_STORE).objectStore(DB_STORE).get(DB_KEY);
      g.onsuccess = () => ok(g.result || null); g.onerror = () => ko(g.error);
    });
  } catch (e) { console.warn("IndexedDB indisponible", e); }
  if (!db) db = emptyDB();
  migrate(db);
}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      const base = await idb();
      base.transaction(DB_STORE, "readwrite").objectStore(DB_STORE).put(db, DB_KEY);
    } catch (e) { toast("Enregistrement impossible : " + e.message); }
  }, 150);
}
function emptyDB() {
  return {
    v: 1,
    settings: {
      societe: "Mon entreprise de paysage", forme: "SARL", adresse: "", cp: "", ville: "", tel: "", email: "",
      siret: "", tvaIntra: "", ape: "8130Z", iban: "", bic: "", assurance: "",
      sapNumero: "", sapActif: true,
      prefixDevis: "DE", prefixFacture: "FA", validiteDevis: 30, delaiPaiement: 30,
      tauxHoraire: 45, tvaDefaut: 20, acompteDefaut: 30,
      mentionsDevis: "Devis gratuit. Les végétaux sont garantis un an sous réserve d'un arrosage conforme à nos recommandations.",
      mentionsFacture: "Pas d'escompte pour paiement anticipé. En cas de retard, pénalités au taux de 3 fois le taux d'intérêt légal et indemnité forfaitaire de 40 € pour frais de recouvrement (art. L441-10 du Code de commerce)."
    },
    counters: {}, clients: [], chantiers: [], catalogue: [], devis: [], factures: [],
    contrats: [], equipes: [], employes: [], interventions: [], intemperies: [], depenses: [], retours: []
  };
}
function migrate(d) {
  const e = emptyDB();
  for (const k in e) if (d[k] === undefined) d[k] = e[k];
  for (const k in e.settings) if (d.settings[k] === undefined) d.settings[k] = e.settings[k];
}

/* ---------- Petits outils ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const round2 = n => Math.round((+n || 0) * 100) / 100;
const eur = n => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(+n || 0);
const num = (n, d = 2) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: d }).format(+n || 0);
const pad = n => String(n).padStart(2, "0");
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const parseISO = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
const fdate = s => s ? parseISO(s).toLocaleDateString("fr-FR") : "";
const fdateLong = s => s ? parseISO(s).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) : "";
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const mondayOf = s => { const d = parseISO(s); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return iso(d); };
const isWeekend = s => { const g = parseISO(s).getDay(); return g === 0 || g === 6; };
const nextWorkday = s => { let d = addDays(s, 1); while (isWeekend(d) || db.intemperies.includes(d)) d = addDays(d, 1); return d; };

const byId = (col, id) => db[col].find(x => x.id === id);
const clientName = c => !c ? "—" : c.type === "particulier" ? [c.civilite, c.prenom, c.nom].filter(Boolean).join(" ") : (c.societe || c.nom);
const clientOf = o => byId("clients", o?.clientId);
const chantierOf = o => byId("chantiers", o?.chantierId);
const fullAddr = o => o ? [o.adresse, [o.cp, o.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";
const mapLink = o => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(fullAddr(o));

function nextNumber(kind, date) {
  const y = (date || today()).slice(0, 4);
  db.counters[kind] = db.counters[kind] || {};
  const n = (db.counters[kind][y] || 0) + 1;
  db.counters[kind][y] = n;
  const p = kind === "devis" ? db.settings.prefixDevis : db.settings.prefixFacture;
  return `${p}-${y}-${String(n).padStart(4, "0")}`;
}

/* ---------- Calculs de pièces (devis / factures) ---------- */
function totals(doc) {
  const lignes = (doc.lignes || []).filter(l => l.type !== "titre");
  const remise = (+doc.remise || 0) / 100;
  const tvas = {};
  let ht = 0, htSap = 0, mo = 0;
  for (const l of lignes) {
    const lht = round2((+l.qte || 0) * (+l.pu || 0));
    const net = lht * (1 - remise);
    ht += lht;
    tvas[l.tva] = (tvas[l.tva] || 0) + net;
    if (l.sap) htSap += net * (1 + (+l.tva || 0) / 100);
    mo += (+l.qte || 0) * (+l.temps || 0);
  }
  const remiseMt = round2(ht * remise);
  const htNet = round2(ht - remiseMt);
  const tvaLines = Object.entries(tvas).map(([t, base]) => ({ taux: +t, base: round2(base), montant: round2(base * t / 100) })).sort((a, b) => b.taux - a.taux);
  const tva = round2(tvaLines.reduce((s, x) => s + x.montant, 0));
  return { ht: round2(ht), remiseMt, htNet, tvaLines, tva, ttc: round2(htNet + tva), sapTTC: round2(htSap), heures: round2(mo) };
}
const paid = f => round2((f.paiements || []).reduce((s, p) => s + (+p.montant || 0), 0));
const resteDu = f => round2(totals(f).ttc - paid(f));
function factureStatut(f) {
  if (f.statut === "brouillon") return "brouillon";
  if (resteDu(f) <= 0.004) return "payee";
  if (f.echeance && f.echeance < today()) return "retard";
  return paid(f) > 0 ? "partiel" : "emise";
}
const STATUTS = {
  brouillon: ["Brouillon", "gris"], envoye: ["Envoyé", "bleu"], accepte: ["Accepté", "vert"], refuse: ["Refusé", "rouge"],
  emise: ["À payer", "bleu"], partiel: ["Payée en partie", "ambre"], payee: ["Payée", "vert"], retard: ["En retard", "rouge"],
  prevu: ["Prévu", "bleu"], fait: ["Fait", "vert"], annule: ["Annulé", "gris"],
  a_planifier: ["À planifier", "ambre"], en_cours: ["En cours", "bleu"], termine: ["Terminé", "vert"], prospect: ["Prospect", "gris"]
};
const badge = s => { const [t, c] = STATUTS[s] || [s, "gris"]; return `<span class="badge ${c}">${esc(t)}</span>`; };

/* ---------- Interface : toast, fenêtres, formulaires ---------- */
function toast(msg) {
  $$(".toast").forEach(x => x.remove());
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg; t.setAttribute("role", "status");
  document.body.append(t);
  setTimeout(() => t.classList.add("out"), 2600);
  setTimeout(() => t.remove(), 3000);
}

function modal(title, bodyHTML, { wide = false, actions = [] } = {}) {
  return new Promise(resolve => {
    const wrap = document.createElement("div");
    wrap.className = "modal-bg";
    wrap.innerHTML = `<div class="modal ${wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header><h2>${esc(title)}</h2><button class="ib" data-x aria-label="Fermer">${ICON.x}</button></header>
      <div class="mbody">${bodyHTML}</div>
      ${actions.length ? `<footer>${actions.map((a, i) => `<button class="btn ${a.cls || ""}" data-a="${i}">${esc(a.label)}</button>`).join("")}</footer>` : ""}
    </div>`;
    const close = v => { wrap.remove(); document.removeEventListener("keydown", onKey); resolve(v); };
    const onKey = e => { if (e.key === "Escape") close(null); };
    document.addEventListener("keydown", onKey);
    wrap.addEventListener("click", e => {
      if (e.target === wrap || e.target.closest("[data-x]")) return close(null);
      const b = e.target.closest("[data-a]");
      if (b) { const a = actions[+b.dataset.a]; const v = a.value ? a.value(wrap) : a.label; if (v !== false) close(v); }
    });
    document.body.append(wrap);
    wrap.close = close;
    const first = wrap.querySelector(".mbody input,.mbody select,.mbody textarea");
    (first || wrap.querySelector("[data-x]")).focus();
    if (wrap.querySelector(".mbody")) wrap.querySelector(".mbody").wrap = wrap;
    modal.current = wrap;
  });
}
const confirmBox = (title, text, ok = "Confirmer", danger = false) =>
  modal(title, `<p>${esc(text)}</p>`, { actions: [{ label: "Annuler", cls: "ghost", value: () => null }, { label: ok, cls: danger ? "danger" : "primary", value: () => true }] });

// fields : [{k, label, type: text|number|date|select|textarea|checkbox|email|tel|color, options:[[v,label]], req, step, help, full}]
function fieldHTML(f, v) {
  const id = "f_" + f.k;
  const val = v ?? f.def ?? "";
  const req = f.req ? "required" : "";
  let input;
  if (f.type === "select") input = `<select id="${id}" name="${f.k}" ${req}>${f.options.map(([o, l]) => `<option value="${esc(o)}" ${String(o) === String(val) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  else if (f.type === "textarea") input = `<textarea id="${id}" name="${f.k}" rows="${f.rows || 3}" ${req}>${esc(val)}</textarea>`;
  else if (f.type === "checkbox") return `<label class="chk ${f.full ? "full" : ""}"><input type="checkbox" id="${id}" name="${f.k}" ${val ? "checked" : ""}> <span>${esc(f.label)}</span>${f.help ? `<small>${esc(f.help)}</small>` : ""}</label>`;
  else input = `<input id="${id}" name="${f.k}" type="${f.type || "text"}" value="${esc(val)}" ${f.step ? `step="${f.step}"` : f.type === "number" ? 'step="any"' : ""} ${req} ${f.ph ? `placeholder="${esc(f.ph)}"` : ""} ${f.type === "number" ? 'inputmode="decimal"' : ""}>`;
  return `<div class="fld ${f.full || f.type === "textarea" ? "full" : ""}"><label for="${id}">${esc(f.label)}${f.req ? " *" : ""}</label>${input}${f.help ? `<small>${esc(f.help)}</small>` : ""}</div>`;
}
function readFields(root, fields) {
  const out = {};
  for (const f of fields) {
    const el = root.querySelector(`[name="${f.k}"]`);
    if (!el) continue;
    if (f.type === "checkbox") out[f.k] = el.checked;
    else if (f.type === "number") out[f.k] = el.value === "" ? "" : +el.value.replace(",", ".");
    else out[f.k] = el.value.trim();
  }
  return out;
}
async function formModal(title, fields, values = {}, { okLabel = "Enregistrer", extra = "", onDelete } = {}) {
  const actions = [];
  if (onDelete) actions.push({ label: "Supprimer", cls: "danger left", value: () => "__delete" });
  actions.push({ label: "Annuler", cls: "ghost", value: () => null });
  actions.push({
    label: okLabel, cls: "primary", value: w => {
      const form = w.querySelector("form");
      if (!form.reportValidity()) return false;
      return readFields(form, fields);
    }
  });
  const r = await modal(title, `<form class="grid2" onsubmit="return false">${fields.map(f => fieldHTML(f, values[f.k])).join("")}${extra}</form>`, { actions, wide: fields.length > 6 });
  if (r === "__delete") { if (await confirmBox("Supprimer", "Cette suppression est définitive.", "Supprimer", true)) { onDelete(); return null; } return null; }
  return r;
}

/* ---------- Photos : réduction avant stockage ---------- */
function readPhoto(file, max = 1280) {
  return new Promise((ok, ko) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      ok(c.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = ko;
    img.src = URL.createObjectURL(file);
  });
}

/* ---------- Icônes (traits simples) ---------- */
const ic = p => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ICON = {
  home: ic('<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
  users: ic('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-3.5 3.2-5.5 6.5-5.5s6 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.7c2 .7 3.3 2.6 3.5 5.3"/>'),
  site: ic('<path d="M12 21V11"/><path d="M12 11c-4 0-6-2.5-6-6 4 0 6 2.5 6 6Z"/><path d="M12 14c3.5 0 5.5-2 5.5-5.5-3.5 0-5.5 2-5.5 5.5Z"/><path d="M5 21h14"/>'),
  quote: ic('<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4"/><path d="M10 12h6M10 16h6"/>'),
  invoice: ic('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>'),
  repeat: ic('<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>'),
  cal: ic('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  phone: ic('<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>'),
  book: ic('<path d="M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M9 7h7"/>'),
  gear: ic('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>'),
  team: ic('<circle cx="12" cy="7" r="3"/><path d="M6 21v-2a6 6 0 0 1 12 0v2"/><circle cx="4.5" cy="10" r="2"/><circle cx="19.5" cy="10" r="2"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>'),
  x: ic('<path d="M6 6l12 12M18 6 6 18"/>'),
  back: ic('<path d="M15 5l-7 7 7 7"/>'),
  left: ic('<path d="M15 5l-7 7 7 7"/>'),
  right: ic('<path d="M9 5l7 7-7 7"/>'),
  print: ic('<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>'),
  map: ic('<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  call: ic('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
  mail: ic('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
  cam: ic('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  rain: ic('<path d="M7 15a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8a3.5 3.5 0 0 1 .5 7"/><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/>'),
  check: ic('<path d="M5 12.5 10 17 19 7"/>'),
  play: ic('<path d="M7 4v16l13-8z"/>'),
  stop: ic('<rect x="6" y="6" width="12" height="12" rx="1.5"/>'),
  trash: ic('<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>'),
  up: ic('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  down: ic('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  calc: ic('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>'),
  copy: ic('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
  more: ic('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'),
  search: ic('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'),
  euro: ic('<path d="M17 6.5A7 7 0 1 0 17 17.5"/><path d="M4 10h9M4 14h9"/>'),
  sign: ic('<path d="M3 17c3-1 4-9 7-9s-1 9 2 9 3-4 5-4 2 3 4 3"/><path d="M3 21h18"/>')
};
