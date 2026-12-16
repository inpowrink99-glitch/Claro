// Sève — coquille, navigation, tableau de bord, planning, mode terrain.
"use strict";

const NAV = [
  ["dashboard", "Tableau de bord", "home"],
  ["planning", "Planning", "cal"],
  ["terrain", "Mode terrain", "phone"],
  ["clients", "Clients", "users"],
  ["chantiers", "Chantiers", "site"],
  ["devis", "Devis", "quote"],
  ["factures", "Factures", "invoice"],
  ["contrats", "Contrats d'entretien", "repeat"],
  ["catalogue", "Ouvrages et prix", "book"],
  ["equipe", "Équipes", "team"],
  ["reglages", "Réglages", "gear"]
];
const TABS = [["dashboard", "Accueil", "home"], ["planning", "Planning", "cal"], ["terrain", "Terrain", "phone"], ["devis", "Devis", "quote"], ["plus", "Plus", "more"]];
const PARENT = { client: "clients", chantier: "chantiers", devisEdit: "devis", facture: "factures", attestations: "factures" };

function route() {
  const parts = (location.hash.replace(/^#\/?/, "") || "dashboard").split("/");
  let [name, id] = parts;
  if (name === "devis" && id) name = "devisEdit";
  return { name, id };
}
const go = h => { location.hash = "#/" + h; };

function shell() {
  document.body.insertAdjacentHTML("afterbegin", `
  <div id="shell">
    <aside id="side">
      <div class="logo">${LOGO}<div><b>Sève</b><small>${esc(db.settings.societe)}</small></div></div>
      <nav>${NAV.map(([k, l, i]) => `<a href="#/${k}" data-nav="${k}">${ICON[i]}<span>${l}</span></a>`).join("")}</nav>
      <div class="side-foot">Données enregistrées sur cet appareil</div>
    </aside>
    <main id="main" tabindex="-1"></main>
    <nav id="tabs">${TABS.map(([k, l, i]) => `<a href="${k === "plus" ? "#" : "#/" + k}" data-tab="${k}">${ICON[i]}<span>${l}</span></a>`).join("")}</nav>
  </div>
  <div id="printzone"></div>
  <div id="tip" role="tooltip"></div>`);
  $('[data-tab="plus"]').addEventListener("click", e => { e.preventDefault(); plusMenu(); });
}
const LOGO = `<svg class="lg" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="11" fill="var(--brand)"/><path d="M20 31V19" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M20 19c-6.5 0-9.5-4-9.5-9.5 6.5 0 9.5 4 9.5 9.5Z" fill="#cfe9b8"/><path d="M20 23.5c5.5 0 8.5-3 8.5-8.5-5.5 0-8.5 3-8.5 8.5Z" fill="#fff"/></svg>`;

function plusMenu() {
  modal("Menu", `<div class="menu-grid">${NAV.map(([k, l, i]) => `<a href="#/${k}" class="menu-it">${ICON[i]}<span>${l}</span></a>`).join("")}</div>`).then(() => {});
  $$(".menu-it").forEach(a => a.addEventListener("click", () => modal.current?.close(null)));
}

function render() {
  const { name, id } = route();
  const v = VIEWS[name] || VIEWS.dashboard;
  const key = VIEWS[name] ? name : "dashboard";
  const active = PARENT[key] || key;
  $$("[data-nav]").forEach(a => a.classList.toggle("on", a.dataset.nav === active));
  $$("[data-tab]").forEach(a => a.classList.toggle("on", a.dataset.tab === active || (a.dataset.tab === "plus" && !TABS.some(t => t[0] === active))));
  const main = freshMain();
  v(main, id);
  $(".logo small").textContent = db.settings.societe;
  window.scrollTo(0, 0);
}
const rerender = () => { save(); render(); };

function head(title, sub = "", actions = "", back = "") {
  return `<header class="phead">
    ${back ? `<a class="ib back" href="#/${back}" aria-label="Retour">${ICON.back}</a>` : ""}
    <div class="pt"><h1>${esc(title)}</h1>${sub ? `<p>${sub}</p>` : ""}</div>
    <div class="pa">${actions}</div>
  </header>`;
}
const btn = (act, label, icon = "", cls = "") => `<button class="btn ${cls}" data-act="${act}">${icon ? ICON[icon] : ""}<span>${esc(label)}</span></button>`;
function on(root, handlers) {
  root.addEventListener("click", e => {
    const el = e.target.closest("[data-act]");
    if (!el || !root.contains(el)) return;
    const h = handlers[el.dataset.act];
    if (h) { e.preventDefault(); h(el.dataset.id, el, e); }
  });
}
function empty(text, action = "") { return `<div class="empty">${LOGO}<p>${esc(text)}</p>${action}</div>`; }

/* ======================= Tableau de bord ======================= */
function factureCA(f) { return f.statut === "brouillon" ? 0 : totals(f).htNet; }

function viewDashboard(root) {
  const t = today(), ym = t.slice(0, 7);
  const fact = db.factures.filter(f => f.statut !== "brouillon");
  const caMois = fact.filter(f => f.date.startsWith(ym)).reduce((s, f) => s + factureCA(f), 0);
  const caAn = fact.filter(f => f.date.startsWith(t.slice(0, 4))).reduce((s, f) => s + factureCA(f), 0);
  const aEncaisser = fact.reduce((s, f) => s + Math.max(0, resteDu(f)), 0);
  const retard = fact.filter(f => factureStatut(f) === "retard");
  const enAttente = db.devis.filter(d => d.statut === "envoye");
  const accepted = db.devis.filter(d => d.statut === "accepte").length, refused = db.devis.filter(d => d.statut === "refuse").length;
  const taux = accepted + refused ? Math.round(accepted / (accepted + refused) * 100) : null;
  const ajd = db.interventions.filter(i => i.date === t && i.statut !== "annule");
  const aRelancer = enAttente.filter(d => d.date <= addDays(t, -7));
  const contratsAFacturer = db.contrats.filter(c => c.actif && inSeason(c, +t.slice(5, 7)) && !(c.factures || {})[ym]);
  const h = new Date().getHours();
  const hello = h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir";

  root.innerHTML = head(hello, fdateLong(t).replace(/^./, c => c.toUpperCase()), btn("newDevis", "Nouveau devis", "plus", "primary")) + `
  <section class="kpis">
    ${kpi("Facturé ce mois (HT)", eur(caMois), `${eur(caAn)} depuis janvier`)}
    ${kpi("Reste à encaisser", eur(aEncaisser), retard.length ? `<span class="neg">${retard.length} facture${retard.length > 1 ? "s" : ""} en retard</span>` : "Aucun retard", "#/factures")}
    ${kpi("Devis en attente", String(enAttente.length), eur(enAttente.reduce((s, d) => s + totals(d).htNet, 0)) + " HT", "#/devis")}
    ${kpi("Devis signés", taux === null ? "—" : taux + " %", `${accepted} accepté${accepted > 1 ? "s" : ""}, ${refused} refusé${refused > 1 ? "s" : ""}`)}
  </section>
  <div class="cols">
    <section class="card">
      <div class="ch"><h2>Aujourd'hui</h2><a href="#/planning" class="lnk">Planning</a></div>
      ${ajd.length ? `<ul class="list">${ajd.map(i => interRow(i)).join("")}</ul>` : `<p class="mut">Rien de prévu aujourd'hui.</p>`}
    </section>
    <section class="card">
      <div class="ch"><h2>À faire</h2></div>
      <ul class="list todo">
        ${retard.map(f => `<li><div><b>Relancer ${esc(clientName(clientOf(f)))}</b><small>Facture ${esc(f.numero)} · échue le ${fdate(f.echeance)} · ${eur(resteDu(f))}</small></div><button class="btn sm" data-act="relance" data-id="${f.id}">${ICON.mail}<span>Relancer</span></button></li>`).join("")}
        ${aRelancer.map(d => `<li><div><b>Relancer le devis ${esc(d.numero)}</b><small>${esc(clientName(clientOf(d)))} · envoyé le ${fdate(d.date)} · ${eur(totals(d).ttc)} TTC</small></div><a class="btn sm" href="#/devis/${d.id}">Ouvrir</a></li>`).join("")}
        ${contratsAFacturer.map(c => `<li><div><b>Facturer le contrat ${esc(c.libelle)}</b><small>${esc(clientName(clientOf(c)))} · ${MOIS[+t.slice(5, 7) - 1]} · ${eur(c.montantHT)} HT</small></div><a class="btn sm" href="#/contrats">Contrats</a></li>`).join("")}
        ${!retard.length && !aRelancer.length && !contratsAFacturer.length ? `<li class="mut">Tout est à jour.</li>` : ""}
      </ul>
    </section>
  </div>
  ${filTerrain()}
  <section class="card">
    <div class="ch"><h2>Chiffre d'affaires facturé (HT), 12 derniers mois</h2></div>
    ${caChart()}
  </section>`;
  on(root, {
    newDevis: () => newDevis(),
    relance: id => relanceFacture(byId("factures", id)),
    repondre: id => repondreRetour(byId("retours", id)),
    regle: id => { const r = byId("retours", id); r.statut = "traite"; r.traiteLe = new Date().toISOString(); toast("Marqué comme réglé"); rerender(); },
    devisRetour: id => { const r = byId("retours", id); const ch = byId("chantiers", r.chantierId); r.statut = "traite"; r.reponse = r.reponse || "Devis en préparation."; save(); newDevis(ch?.clientId, ch?.id); },
    zoomPh: (id, el) => modal("Photo", `<img class="zoom" src="${el.src}" alt="">`, { wide: true })
  });
  bindChart(root);
}
/* ---------- Fil du terrain : ce que les équipes font et signalent ---------- */
const RETOUR_TYPES = {
  probleme: ["Problème sur place", "rouge", "Client absent, accès impossible, casse…"],
  materiel: ["Matériel ou fournitures", "ambre", "Il manque quelque chose pour finir"],
  supplement: ["Travaux en plus à chiffrer", "bleu", "Le client demande autre chose"],
  info: ["Info pour le bureau", "gris", "Avancement, remarque"]
};
function feedEvents() {
  const ev = [];
  const emp = id => byId("employes", id)?.nom || "Quelqu'un";
  for (const i of db.interventions) {
    const ch = chantierOf(i)?.nom || i.libelle;
    for (const p of i.pointages || []) {
      ev.push({ at: p.debut, who: emp(p.employeId), txt: `a commencé chez <b>${esc(ch)}</b>`, kind: "start" });
      if (p.fin) ev.push({ at: p.fin, who: emp(p.employeId), txt: `a arrêté son pointage chez <b>${esc(ch)}</b> (${num(hoursOf(p), 1)} h)`, kind: "stop" });
    }
    for (const ph of i.photos || []) if (ph.at) ev.push({ at: ph.at, who: ph.auteur || "", txt: `a ajouté une photo · <b>${esc(ch)}</b>`, photo: ph.data, kind: "photo" });
    if (i.termineLe) ev.push({ at: i.termineLe, who: emp(i.termineePar), txt: `a terminé « ${esc(i.libelle)} » chez <b>${esc(ch)}</b>${i.signature ? " · signé par le client" : " · sans signature"}`, sig: i.signature, kind: "done" });
  }
  for (const r of db.retours) ev.push({ at: r.at, retour: r, who: emp(r.employeId), kind: "retour" });
  return ev.filter(e => e.at).sort((a, b) => b.at.localeCompare(a.at));
}
function quand(isoTime) {
  const d = new Date(isoTime), day = iso(d), h = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return day === today() ? h : day === addDays(today(), -1) ? "hier " + h : fdate(day) + " " + h;
}
function retourHTML(r, office) {
  const [lab, col] = RETOUR_TYPES[r.type] || RETOUR_TYPES.info;
  const ch = byId("chantiers", r.chantierId);
  return `<div class="retour ${r.statut}">
    <div class="rh2"><span class="badge ${col}">${lab}</span>${r.statut === "traite" ? badge("termine").replace("Terminé", "Réglé") : ""}</div>
    <p>${esc(r.texte).replace(/\n/g, "<br>")}</p>
    ${r.photo ? `<img class="rph" src="${r.photo}" alt="Photo jointe" data-act="zoomPh">` : ""}
    ${r.reponse ? `<p class="rep"><b>Bureau :</b> ${esc(r.reponse)}</p>` : ""}
    ${office && r.statut !== "traite" ? `<div class="acts">${btn("repondre", "Répondre", "mail", "sm").replace('data-act="repondre"', `data-act="repondre" data-id="${r.id}"`)}${r.type === "supplement" && ch ? btn("devisRetour", "Faire le devis", "quote", "sm").replace('data-act="devisRetour"', `data-act="devisRetour" data-id="${r.id}"`) : ""}${btn("regle", "Réglé", "check", "sm ok").replace('data-act="regle"', `data-act="regle" data-id="${r.id}"`)}</div>` : ""}
  </div>`;
}
function filTerrain() {
  const ev = feedEvents().slice(0, 14);
  const ouverts = db.retours.filter(r => r.statut !== "traite").length;
  const onSite = db.interventions.flatMap(i => (i.pointages || []).filter(p => !p.fin).map(p => byId("employes", p.employeId)?.nom.split(" ")[0])).filter(Boolean);
  return `<section class="card feed">
    <div class="ch"><h2>Fil du terrain ${ouverts ? `<span class="badge rouge">${ouverts} à traiter</span>` : ""}</h2><span class="mut sm">${onSite.length ? `${ICON.play} Sur chantier : ${esc(onSite.join(", "))}` : "Personne ne pointe en ce moment"}</span></div>
    ${ev.length ? `<ol class="fl">${ev.map(e => `<li class="${e.kind}"><time>${quand(e.at)}</time><div><b class="who">${esc(e.who)}</b> ${e.retour ? `a signalé · <b>${esc(byId("chantiers", e.retour.chantierId)?.nom || "")}</b>${retourHTML(e.retour, true)}` : e.txt}${e.photo ? `<img class="rph" src="${e.photo}" alt="Photo du chantier" data-act="zoomPh">` : ""}${e.sig ? `<img class="fsig" src="${e.sig}" alt="Signature du client">` : ""}</div></li>`).join("")}</ol>` : `<p class="mut">Les pointages, photos, fins d'intervention et signalements des équipes apparaîtront ici.</p>`}
  </section>`;
}
async function repondreRetour(r) {
  const v = await formModal("Répondre à l'équipe", [{ k: "reponse", label: "Votre réponse (visible sur le téléphone de l'équipe)", type: "textarea", req: true }, { k: "regle", label: "Marquer comme réglé", type: "checkbox", def: true }], { reponse: r.reponse });
  if (!v) return;
  r.reponse = v.reponse; if (v.regle) { r.statut = "traite"; r.traiteLe = new Date().toISOString(); }
  toast("Réponse envoyée"); rerender();
}
const kpi = (l, v, s, href) => `<${href ? `a href="${href}"` : "div"} class="kpi"><span>${esc(l)}</span><b>${v}</b><small>${s}</small></${href ? "a" : "div"}>`;
function interRow(i) {
  const ch = chantierOf(i), eq = byId("equipes", i.equipeId);
  return `<li><span class="dot" style="background:${eq?.couleur || "var(--mut)"}"></span><div><b>${esc(ch?.nom || i.libelle)}</b><small>${esc(i.libelle)} · ${esc(eq?.nom || "Sans équipe")} · ${num(i.duree, 1)} h</small></div>${badge(i.statut)}</li>`;
}
function relanceFacture(f) {
  const c = clientOf(f);
  const s = db.settings;
  const body = `Bonjour,\n\nSauf erreur de notre part, la facture ${f.numero} du ${fdate(f.date)}, d'un montant de ${eur(resteDu(f))} TTC, arrivée à échéance le ${fdate(f.echeance)}, reste impayée.\n\nNous vous remercions de bien vouloir procéder à son règlement${s.iban ? ` par virement sur le compte ${s.iban}` : ""}.\n\nSi votre paiement a été envoyé entre-temps, merci de ne pas tenir compte de ce message.\n\nCordialement,\n${s.societe}\n${s.tel}`;
  f.relances = (f.relances || []).concat(today());
  save();
  location.href = `mailto:${encodeURIComponent(c?.email || "")}?subject=${encodeURIComponent("Relance facture " + f.numero)}&body=${encodeURIComponent(body)}`;
  toast("Relance préparée dans votre messagerie");
}

function caChart() {
  const now = parseISO(today());
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    const v = db.factures.filter(f => f.statut !== "brouillon" && f.date.startsWith(ym)).reduce((s, f) => s + factureCA(f), 0);
    months.push({ ym, label: MOIS[d.getMonth()].slice(0, 3) + ".", full: `${MOIS[d.getMonth()]} ${d.getFullYear()}`, v });
  }
  const max = Math.max(1, ...months.map(m => m.v));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step;
  const W = 720, H = 240, L = 56, B = 26, T = 10, R = 8;
  const pw = W - L - R, ph = H - B - T, bw = pw / 12;
  let grid = "";
  for (let v = 0; v <= top; v += step) {
    const y = T + ph - v / top * ph;
    grid += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" class="gl"/><text x="${L - 8}" y="${y + 4}" class="ax" text-anchor="end">${v >= 1000 ? num(v / 1000, 1) + " k" : num(v, 0)}</text>`;
  }
  const bars = months.map((m, i) => {
    const hgt = m.v / top * ph, x = L + i * bw + 3, w = bw - 6, y = T + ph - hgt;
    const r = Math.min(4, hgt, w / 2);
    const path = hgt > 0 ? `M${x},${T + ph}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${T + ph}Z` : "";
    return `<g class="bar" data-tip="${esc(m.full)} : ${esc(eur(m.v))} HT"><rect x="${L + i * bw}" y="${T}" width="${bw}" height="${ph}" fill="transparent"/>${path ? `<path d="${path}" class="${i === 11 ? "cur" : ""}"/>` : ""}<text x="${L + i * bw + bw / 2}" y="${H - 6}" class="ax" text-anchor="middle">${m.label}</text></g>`;
  }).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Chiffre d'affaires facturé hors taxes par mois sur 12 mois">${grid}<line x1="${L}" x2="${W - R}" y1="${T + ph}" y2="${T + ph}" class="base"/>${bars}</svg>
  <details class="tbl"><summary>Voir les chiffres</summary><table class="t"><thead><tr><th>Mois</th><th class="r">CA HT</th></tr></thead><tbody>${months.map(m => `<tr><td>${m.full}</td><td class="r">${eur(m.v)}</td></tr>`).join("")}</tbody></table></details>`;
}
function niceStep(max) { const raw = max / 4, p = 10 ** Math.floor(Math.log10(raw)), n = raw / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
function bindChart(root) {
  const tip = $("#tip");
  root.querySelectorAll("[data-tip]").forEach(g => {
    g.addEventListener("pointerenter", e => { tip.textContent = g.dataset.tip; tip.classList.add("on"); g.classList.add("hov"); });
    g.addEventListener("pointermove", e => { tip.style.left = e.clientX + "px"; tip.style.top = e.clientY - 12 + "px"; });
    g.addEventListener("pointerleave", () => { tip.classList.remove("on"); g.classList.remove("hov"); });
  });
}

/* ======================= Planning ======================= */
let planWeek = null;
function viewPlanning(root) {
  planWeek = planWeek || mondayOf(today());
  const days = [0, 1, 2, 3, 4, 5].map(i => addDays(planWeek, i));
  const rows = [...db.equipes, { id: "", nom: "Sans équipe", couleur: "#8a8f87" }];
  const ints = db.interventions.filter(i => i.date >= days[0] && i.date <= days[5]);
  const end = days[5];
  const card = i => {
    const ch = chantierOf(i), eq = byId("equipes", i.equipeId);
    return `<button class="ev ${i.statut}" draggable="true" data-act="editInt" data-id="${i.id}" style="--c:${eq?.couleur || "#8a8f87"}"><b>${esc(ch?.nom || i.libelle)}</b><small>${esc(i.libelle)} · ${num(i.duree, 1)} h</small>${i.contratId ? `<i title="Contrat d'entretien">${ICON.repeat}</i>` : ""}</button>`;
  };
  const sub = `Semaine du ${parseISO(days[0]).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })} au ${parseISO(end).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}`;
  root.innerHTML = head("Planning", sub, `<div class="seg"><button class="btn" data-act="prev" aria-label="Semaine précédente">${ICON.left}</button><button class="btn" data-act="now">Cette semaine</button><button class="btn" data-act="next" aria-label="Semaine suivante">${ICON.right}</button></div>${btn("add", "Intervention", "plus", "primary")}`) + `
  <div class="plan" style="--rows:${rows.length}">
    <div class="pc corner"></div>
    ${days.map(d => { const rain = db.intemperies.includes(d); return `<div class="pc dh ${d === today() ? "today" : ""} ${rain ? "rain" : ""}"><span>${JOURS[(parseISO(d).getDay() + 6) % 7]} ${parseISO(d).getDate()}</span><button class="ib sm ${rain ? "on" : ""}" data-act="rain" data-id="${d}" aria-label="${rain ? "Retirer l'intempérie" : "Marquer une intempérie"}" title="${rain ? "Intempérie : cliquer pour retirer" : "Marquer une intempérie"}">${ICON.rain}</button></div>`; }).join("")}
    ${rows.map(r => `<div class="pc rh"><span class="dot" style="background:${r.couleur}"></span>${esc(r.nom)}</div>${days.map(d => `<div class="pc cell ${db.intemperies.includes(d) ? "rain" : ""}" data-day="${d}" data-eq="${r.id}">${ints.filter(i => i.date === d && (i.equipeId || "") === r.id).map(card).join("")}<button class="addc" data-act="addAt" data-id="${d}|${r.id}" aria-label="Ajouter le ${fdate(d)}">${ICON.plus}</button></div>`).join("")}`).join("")}
  </div>
  <div class="plan-m">
    ${days.map(d => { const di = ints.filter(i => i.date === d); return `<section class="card"><div class="ch"><h2>${fdateLong(d)}</h2><button class="ib sm ${db.intemperies.includes(d) ? "on" : ""}" data-act="rain" data-id="${d}" aria-label="Intempérie">${ICON.rain}</button></div>${di.length ? di.map(card).join("") : `<p class="mut">Rien de prévu.</p>`}</section>`; }).join("")}
  </div>
  <p class="hint">Glissez une intervention vers un autre jour ou une autre équipe pour la déplacer. Le nuage marque un jour d'intempérie et propose de reporter les interventions.</p>`;
  on(root, {
    prev: () => { planWeek = addDays(planWeek, -7); render(); },
    next: () => { planWeek = addDays(planWeek, 7); render(); },
    now: () => { planWeek = mondayOf(today()); render(); },
    add: () => editIntervention(null, { date: today() }),
    addAt: id => { const [d, e] = id.split("|"); editIntervention(null, { date: d, equipeId: e }); },
    editInt: id => editIntervention(byId("interventions", id)),
    rain: d => toggleRain(d)
  });
  // Glisser-déposer
  root.addEventListener("dragstart", e => { const b = e.target.closest(".ev"); if (b) { e.dataTransfer.setData("text/plain", b.dataset.id); b.classList.add("drag"); } });
  root.addEventListener("dragover", e => { const c = e.target.closest(".cell"); if (c) { e.preventDefault(); c.classList.add("over"); } });
  root.addEventListener("dragleave", e => { const c = e.target.closest(".cell"); if (c) c.classList.remove("over"); });
  root.addEventListener("drop", e => {
    const c = e.target.closest(".cell"); if (!c) return;
    e.preventDefault();
    const it = byId("interventions", e.dataTransfer.getData("text/plain"));
    if (it) { it.date = c.dataset.day; it.equipeId = c.dataset.eq; rerender(); }
  });
}
async function toggleRain(d) {
  const i = db.intemperies.indexOf(d);
  if (i >= 0) { db.intemperies.splice(i, 1); return rerender(); }
  db.intemperies.push(d);
  const prevus = db.interventions.filter(x => x.date === d && x.statut === "prevu");
  if (prevus.length && await confirmBox("Intempérie le " + fdate(d), `Reporter les ${prevus.length} intervention(s) prévue(s) ce jour au prochain jour ouvré sans intempérie ?`, "Reporter")) {
    const nd = nextWorkday(d);
    prevus.forEach(x => { x.date = nd; x.notes = (x.notes ? x.notes + "\n" : "") + `Reporté du ${fdate(d)} (intempérie)`; });
    toast(`Reporté au ${fdateLong(nd)}`);
  }
  rerender();
}
const chantierOptions = () => [["", "— Aucun —"], ...db.chantiers.filter(c => c.statut !== "termine").map(c => [c.id, `${c.nom} (${clientName(clientOf(c))})`])];
const equipeOptions = () => [["", "Sans équipe"], ...db.equipes.map(e => [e.id, e.nom])];
async function editIntervention(it, defaults = {}) {
  const fields = [
    { k: "chantierId", label: "Chantier", type: "select", options: chantierOptions(), full: true },
    { k: "libelle", label: "Travaux à faire", req: true, full: true, ph: "Ex. : taille des haies" },
    { k: "date", label: "Date", type: "date", req: true },
    { k: "duree", label: "Durée prévue (heures)", type: "number", def: 7 },
    { k: "equipeId", label: "Équipe", type: "select", options: equipeOptions() },
    { k: "statut", label: "État", type: "select", options: [["prevu", "Prévu"], ["fait", "Fait"], ["annule", "Annulé"]], def: "prevu" },
    { k: "notes", label: "Consignes pour l'équipe", type: "textarea", full: true }
  ];
  if (it && !it.chantierId) fields[0].options = chantierOptions();
  if (it?.chantierId && !fields[0].options.some(o => o[0] === it.chantierId)) fields[0].options.push([it.chantierId, chantierOf(it)?.nom || "?"]);
  const extra = it && (it.photos?.length || it.signature || it.pointages?.length) ? `<div class="fld full"><label>Retour du terrain</label>${interRecap(it)}</div>` : "";
  const r = await formModal(it ? "Intervention" : "Nouvelle intervention", fields, it || defaults, {
    extra, onDelete: it ? () => { db.interventions = db.interventions.filter(x => x !== it); rerender(); } : null
  });
  if (!r) return;
  if (it) Object.assign(it, r); else db.interventions.push(Object.assign({ id: uid(), photos: [], pointages: [] }, r));
  rerender();
}
function interRecap(it) {
  const h = (it.pointages || []).map(p => { const e = byId("employes", p.employeId); return `${esc(e?.nom || "?")} : ${p.fin ? num(hoursOf(p), 2) + " h" : "en cours"}`; }).join("<br>");
  return `<div class="recap">${h ? `<p>${h}</p>` : ""}${it.photos?.length ? `<div class="thumbs">${it.photos.map(p => `<img src="${p.data}" alt="Photo du ${fdate(p.date)}">`).join("")}</div>` : ""}${it.signature ? `<p class="mut">Signé par le client${it.signataire ? " (" + esc(it.signataire) + ")" : ""} :</p><img class="sig" src="${it.signature}" alt="Signature du client">` : ""}</div>`;
}
const hoursOf = p => p.fin ? (new Date(p.fin) - new Date(p.debut)) / 3600000 : 0;

/* ======================= Mode terrain ======================= */
let terrainDay = null;
function viewTerrain(root) {
  const moiId = localStorage.getItem("seve-moi");
  const moi = byId("employes", moiId);
  if (!moi) {
    root.innerHTML = head("Mode terrain", "Pour les équipes sur les chantiers") + `<section class="card"><h2>Qui êtes-vous ?</h2><p class="mut">Choisissez votre nom une fois. Le téléphone s'en souviendra.</p>
      ${db.employes.length ? `<div class="pick">${db.employes.map(e => `<button class="btn big" data-act="me" data-id="${e.id}">${esc(e.nom)}<small>${esc(byId("equipes", e.equipeId)?.nom || "")}</small></button>`).join("")}</div>` : `<p>Ajoutez d'abord les salariés dans <a href="#/equipe">Équipes</a>.</p>`}</section>`;
    on(root, { me: id => { localStorage.setItem("seve-moi", id); render(); } });
    return;
  }
  const day = terrainDay || today();
  const list = db.interventions.filter(i => i.date === day && i.statut !== "annule" && (i.equipeId === moi.equipeId || !i.equipeId));
  const running = db.interventions.flatMap(i => (i.pointages || []).filter(p => p.employeId === moi.id && !p.fin).map(p => ({ i, p })))[0];
  const mon = mondayOf(today());
  const weekH = db.interventions.filter(i => i.date >= mon).flatMap(i => i.pointages || []).filter(p => p.employeId === moi.id).reduce((s, p) => s + hoursOf(p), 0);
  root.innerHTML = head(`Bonjour ${moi.nom.split(" ")[0]}`, `${esc(byId("equipes", moi.equipeId)?.nom || "")} · ${num(weekH, 1)} h pointées cette semaine`, `<button class="btn ghost sm" data-act="swap">Changer de personne</button>`) + `
  <div class="daysw">
    <button class="btn" data-act="dprev" aria-label="Jour précédent">${ICON.left}</button>
    <b>${day === today() ? "Aujourd'hui" : fdateLong(day)}</b>
    <button class="btn" data-act="dnext" aria-label="Jour suivant">${ICON.right}</button>
  </div>
  ${running ? `<div class="running">${ICON.play}<div><b>Pointage en cours</b><small>${esc(chantierOf(running.i)?.nom || running.i.libelle)} depuis ${new Date(running.p.debut).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</small></div><button class="btn danger" data-act="stop" data-id="${running.i.id}">${ICON.stop}<span>Arrêter</span></button></div>` : ""}
  ${list.length ? list.map(i => terrainCard(i, moi, running)).join("") : empty("Aucune intervention prévue pour votre équipe ce jour-là.")}`;
  on(root, {
    swap: () => { localStorage.removeItem("seve-moi"); render(); },
    dprev: () => { terrainDay = addDays(day, -1); render(); },
    dnext: () => { terrainDay = addDays(day, 1); render(); },
    start: id => {
      if (running) running.p.fin = new Date().toISOString();
      const it = byId("interventions", id);
      it.pointages = it.pointages || [];
      it.pointages.push({ id: uid(), employeId: moi.id, debut: new Date().toISOString(), fin: null });
      toast("Pointage démarré"); rerender();
    },
    stop: id => {
      const it = byId("interventions", id);
      const p = it.pointages.find(p => p.employeId === moi.id && !p.fin);
      if (p) p.fin = new Date().toISOString();
      toast(`Pointage arrêté : ${num(hoursOf(p), 2)} h`); rerender();
    },
    photo: id => {
      const inp = document.createElement("input");
      inp.type = "file"; inp.accept = "image/*"; inp.capture = "environment"; inp.multiple = true;
      inp.onchange = async () => {
        const it = byId("interventions", id);
        for (const f of inp.files) {
          const data = await readPhoto(f);
          const ph = { id: uid(), data, date: today(), at: new Date().toISOString(), auteur: moi.nom, employeId: moi.id };
          it.photos.push(ph);
          const ch = chantierOf(it); if (ch) ch.photos.push(Object.assign({}, ph, { legende: it.libelle }));
        }
        toast("Photo ajoutée"); rerender();
      };
      inp.click();
    },
    note: async id => {
      const it = byId("interventions", id);
      const r = await formModal("Note de chantier", [{ k: "notes", label: "Ce qui a été fait, ce qui reste, le matériel à prévoir…", type: "textarea", rows: 6 }], it);
      if (r) { it.notes = r.notes; rerender(); }
    },
    finish: id => finishIntervention(byId("interventions", id), moi),
    signaler: id => signaler(byId("interventions", id), moi)
  });
}
function terrainCard(i, moi, running) {
  const ch = chantierOf(i), cl = clientOf(ch);
  const mine = running && running.i.id === i.id;
  const hours = (i.pointages || []).reduce((s, p) => s + hoursOf(p), 0);
  return `<article class="card tcard ${i.statut}">
    <div class="ch"><h2>${esc(ch?.nom || i.libelle)}</h2>${badge(i.statut)}</div>
    <p class="big">${esc(i.libelle)}</p>
    ${ch ? `<p class="mut">${esc(clientName(cl))} · ${esc(fullAddr(ch))}</p>` : ""}
    ${ch?.notes ? `<p class="note">${esc(ch.notes)}</p>` : ""}
    ${i.notes ? `<p class="note">${esc(i.notes).replace(/\n/g, "<br>")}</p>` : ""}
    <div class="acts">
      ${ch ? `<a class="btn" href="${mapLink(ch)}" target="_blank" rel="noopener">${ICON.map}<span>Itinéraire</span></a>` : ""}
      ${cl?.tel ? `<a class="btn" href="tel:${esc(cl.tel.replace(/\s/g, ""))}">${ICON.call}<span>Appeler</span></a>` : ""}
      ${mine ? `<button class="btn danger" data-act="stop" data-id="${i.id}">${ICON.stop}<span>Arrêter</span></button>` : `<button class="btn primary" data-act="start" data-id="${i.id}">${ICON.play}<span>Pointer</span></button>`}
      <button class="btn" data-act="photo" data-id="${i.id}">${ICON.cam}<span>Photo</span></button>
      <button class="btn" data-act="note" data-id="${i.id}">${ICON.quote}<span>Note</span></button>
      <button class="btn warn" data-act="signaler" data-id="${i.id}">${ICON.mail}<span>Signaler au bureau</span></button>
      ${i.statut !== "fait" ? `<button class="btn ok" data-act="finish" data-id="${i.id}">${ICON.sign}<span>Terminer et faire signer</span></button>` : ""}
    </div>
    ${hours || i.photos?.length ? `<p class="mut sm">${num(hours, 1)} h pointées · ${i.photos?.length || 0} photo(s)</p>` : ""}
    ${i.photos?.length ? `<div class="thumbs">${i.photos.slice(-6).map(p => `<img src="${p.data}" alt="Photo">`).join("")}</div>` : ""}
    ${(() => { const rs = db.retours.filter(r => r.chantierId === i.chantierId && r.at >= addDays(today(), -7)).sort((a, b) => b.at.localeCompare(a.at)); return rs.length ? `<div class="rlist"><p class="mut sm">Signalements de la semaine sur ce chantier</p>${rs.map(r => retourHTML(r, false)).join("")}</div>` : ""; })()}
  </article>`;
}
async function signaler(it, moi) {
  let photo = null;
  const p = modal("Signaler au bureau", `<form class="grid2" onsubmit="return false">
    <div class="fld full"><label>De quoi s'agit-il ?</label><div class="rtypes">${Object.entries(RETOUR_TYPES).map(([k, [l, c, h]], n) => `<label class="rtype"><input type="radio" name="type" value="${k}" ${n === 0 ? "checked" : ""}><span><b>${l}</b><small>${h}</small></span></label>`).join("")}</div></div>
    ${fieldHTML({ k: "texte", label: "Message", type: "textarea", rows: 4, req: true, full: true })}
    <div class="fld full"><button type="button" class="btn" data-ph>${ICON.cam}<span>Joindre une photo</span></button><img class="rph" hidden alt="Photo jointe"></div>
  </form>`, { actions: [{ label: "Annuler", cls: "ghost", value: () => null }, { label: "Envoyer au bureau", cls: "primary", value: w => { const f = w.querySelector("form"); if (!f.reportValidity()) return false; return { type: f.type.value, texte: f.texte.value.trim() }; } }] });
  const w = modal.current;
  w.querySelector("[data-ph]").addEventListener("click", () => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; inp.capture = "environment";
    inp.onchange = async () => { photo = await readPhoto(inp.files[0]); const img = w.querySelector("img.rph"); img.src = photo; img.hidden = false; };
    inp.click();
  });
  const r = await p;
  if (!r) return;
  db.retours.push({ id: uid(), at: new Date().toISOString(), employeId: moi.id, chantierId: it.chantierId, interventionId: it.id, type: r.type, texte: r.texte, photo, statut: "ouvert", reponse: "" });
  toast("Envoyé au bureau"); rerender();
}
async function finishIntervention(it, moi) {
  setTimeout(() => sigPad($(".sigpad")), 0);
  const r = await modal("Fin d'intervention", `<form class="grid2" onsubmit="return false">
    ${fieldHTML({ k: "signataire", label: "Nom du client présent (facultatif)", full: true })}
    <div class="fld full"><label>Signature du client</label><canvas class="sigpad" width="600" height="220" aria-label="Zone de signature"></canvas><button type="button" class="btn sm ghost" data-clear>Effacer</button><small>Si le client est absent, laissez vide.</small></div>
  </form>`, { actions: [{ label: "Annuler", cls: "ghost", value: () => null }, { label: "Valider", cls: "primary", value: w => ({ signataire: w.querySelector('[name="signataire"]').value, sig: w.querySelector("canvas").dataset.drawn ? w.querySelector("canvas").toDataURL("image/png") : null }) }] });
  if (!r) return;
  (it.pointages || []).forEach(p => { if (!p.fin && p.employeId === moi.id) p.fin = new Date().toISOString(); });
  it.statut = "fait"; it.signataire = r.signataire; if (r.sig) it.signature = r.sig;
  it.termineLe = new Date().toISOString(); it.termineePar = moi.id;
  toast("Intervention terminée"); rerender();
}
function sigPad(c) {
  if (!c) return;
  const g = c.getContext("2d");
  g.lineWidth = 2.5; g.lineCap = "round"; g.strokeStyle = "#1b2a1f";
  let down = false;
  const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  c.addEventListener("pointerdown", e => { down = true; c.setPointerCapture(e.pointerId); g.beginPath(); g.moveTo(...pos(e)); });
  c.addEventListener("pointermove", e => { if (!down) return; g.lineTo(...pos(e)); g.stroke(); c.dataset.drawn = "1"; });
  c.addEventListener("pointerup", () => down = false);
  c.parentElement.querySelector("[data-clear]").addEventListener("click", () => { g.clearRect(0, 0, c.width, c.height); delete c.dataset.drawn; });
}

/* ======================= Démarrage ======================= */
// Une zone principale neuve à chaque affichage : les écouteurs de la page précédente disparaissent avec elle.
function freshMain() { const old = $("#main"), n = old.cloneNode(false); old.replaceWith(n); return n; }
function welcome() {
  freshMain();
  $("#main").innerHTML = `<section class="welcome">${LOGO}<h1>Bienvenue dans Sève</h1>
    <p>Devis, factures, planning des équipes et contrats d'entretien, pensés pour les paysagistes.</p>
    <div class="acts"><button class="btn primary big" data-act="demo">Découvrir avec des données d'exemple</button><button class="btn big" data-act="blank">Commencer avec mon entreprise</button></div>
    <p class="mut sm">Vos données restent sur cet appareil. Vous pourrez repartir de zéro à tout moment dans Réglages.</p></section>`;
  on($("#main"), {
    demo: () => { db = seedDemo(); localStorage.removeItem("seve-moi"); save(); go("dashboard"); render(); toast("Données d'exemple chargées"); },
    blank: () => { db.catalogue = defaultCatalogue(); db.started = true; save(); go("reglages"); render(); toast("Renseignez les informations de votre entreprise"); }
  });
}

const VIEWS = {
  dashboard: viewDashboard, planning: viewPlanning, terrain: viewTerrain,
  clients: viewClients, client: viewClient, chantiers: viewChantiers, chantier: viewChantier,
  devis: viewDevisList, devisEdit: viewDevisEdit, factures: viewFactures, facture: viewFacture, attestations: viewAttestations,
  contrats: viewContrats, catalogue: viewCatalogue, equipe: viewEquipe, reglages: viewReglages
};

(async function start() {
  await loadDB();
  shell();
  window.addEventListener("hashchange", render);
  if (!db.started && !db.clients.length && !db.catalogue.length) welcome();
  else render();
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
