// Relance — synchronisation PC ⇄ téléphone via Supabase, avec chiffrement de bout en bout optionnel.
//
// Principe : chaque devis est une ligne (id, updated_at, deleted, data) dans la table relance_items,
// visible uniquement par son propriétaire (Row Level Security). La version la plus récente gagne.
// Chiffrement activé : « data » est chiffré sur l'appareil (AES-GCM 256, clé tirée de la phrase secrète
// par PBKDF2) — le serveur ne stocke que des données illisibles.
// La ligne spéciale « _meta » (jamais chiffrée) dit si le chiffrement est actif, avec le sel et un témoin.
"use strict";
(() => {
  const SK = "relance.sync";
  const CFG = window.RELANCE_CONFIG || {};
  const TABLE = "/rest/v1/relance_items";
  let st = {};
  try { st = JSON.parse(localStorage.getItem(SK)) || {}; } catch (e) {}
  const store = () => localStorage.setItem(SK, JSON.stringify(st));
  const baseUrl = () => (CFG.supabaseUrl || st.url || "").trim().replace(/\/+$/, "");
  const apiKey = () => (CFG.supabaseKey || st.key || "").trim();
  const connected = () => !!(st.session && baseUrl() && apiKey());

  let busy = false, again = false, timer = null, cryptoKey = null, ui = { encForm: false, msg: "" };

  /* ---------- Chiffrement ---------- */
  const te = new TextEncoder(), td = new TextDecoder();
  function b64(buf) { const a = new Uint8Array(buf); let s = ""; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); }
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function derive(pass, salt) {
    const base = await crypto.subtle.importKey("raw", te.encode(pass), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt: unb64(salt), iterations: 310000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  }
  async function encWith(k, text) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, te.encode(text)));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
    return "enc1:" + b64(out);
  }
  async function decWith(k, s) {
    if (!s.startsWith("enc1:")) return s;
    if (!k) throw new Error("Phrase secrète requise sur cet appareil");
    const all = unb64(s.slice(5));
    return td.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, k, all.slice(12)));
  }
  async function loadKey() {
    if (st.encKey && !cryptoKey) cryptoKey = await crypto.subtle.importKey("raw", unb64(st.encKey), "AES-GCM", true, ["encrypt", "decrypt"]);
    if (!st.encKey) cryptoKey = null;
  }
  async function keepKey(k, salt) { cryptoKey = k; st.encKey = b64(await crypto.subtle.exportKey("raw", k)); st.salt = salt; store(); }
  function dropKey() { cryptoKey = null; delete st.encKey; delete st.salt; store(); }

  /* ---------- Accès au serveur ---------- */
  function frErr(status, body) {
    if (/relance_items/.test(body) && (status === 404 || /does not exist|schema cache/.test(body))) return "La table n'existe pas encore : lance le script setup.sql dans Supabase (voir le guide).";
    if (/Invalid login credentials/i.test(body)) return "Email ou mot de passe incorrect.";
    if (/Email not confirmed/i.test(body)) return "Compte pas encore confirmé : dans Supabase, coche « Auto Confirm User » ou confirme l'email.";
    if (/Invalid API key|No API key/i.test(body)) return "Clé du projet incorrecte.";
    if (status === 401 || status === 403) return "Accès refusé par le serveur (" + status + ").";
    let m = body; try { const j = JSON.parse(body); m = j.error_description || j.msg || j.message || body; } catch (e) {}
    return `Erreur du serveur (${status}) : ${String(m).slice(0, 160)}`;
  }
  async function http(url, opts) {
    try { return await fetch(url, opts); }
    catch (e) { throw new Error(navigator.onLine === false ? "Pas de connexion internet." : "Serveur injoignable. Vérifie l'adresse du projet et ta connexion."); }
  }
  async function auth(grant, body) {
    const r = await http(`${baseUrl()}/auth/v1/token?grant_type=${grant}`, { method: "POST", headers: { apikey: apiKey(), "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const t = await r.text();
    if (!r.ok) { const e = new Error(frErr(r.status, t)); e.status = r.status; throw e; }
    const j = JSON.parse(t);
    st.session = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, user: { id: j.user.id, email: j.user.email } };
    store();
  }
  async function refresh() {
    try { await auth("refresh_token", { refresh_token: st.session.refresh_token }); }
    catch (e) { if (e.status >= 400 && e.status < 500) { st.session = null; store(); throw new Error("Session expirée : reconnecte-toi."); } throw e; }
  }
  async function api(path, opts = {}, retry = true) {
    if (!st.session) throw new Error("Non connecté.");
    if (Date.now() > st.session.expires_at - 60000) await refresh();
    const r = await http(baseUrl() + path, { ...opts, headers: { apikey: apiKey(), Authorization: "Bearer " + st.session.access_token, "Content-Type": "application/json", ...(opts.headers || {}) } });
    if (r.status === 401 && retry) { await refresh(); return api(path, opts, false); }
    const t = await r.text();
    if (!r.ok) throw new Error(frErr(r.status, t));
    return t ? JSON.parse(t) : null;
  }
  async function getMeta() {
    const rows = await api(`${TABLE}?select=data&id=eq._meta`);
    return rows && rows[0] ? JSON.parse(rows[0].data) : { enc: false };
  }
  async function upsert(rows) {
    for (let i = 0; i < rows.length; i += 200)
      await api(`${TABLE}?on_conflict=user_id,id`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows.slice(i, i + 200)) });
  }
  const putMeta = meta => upsert([{ user_id: st.session.user.id, id: "_meta", updated_at: Date.now(), deleted: false, data: JSON.stringify(meta) }]);

  /* ---------- Synchronisation ---------- */
  async function pull(meta) {
    const all = [];
    const from = st.cursor || "1970-01-01T00:00:00+00:00";
    for (let off = 0; ; off += 1000) {
      const page = await api(`${TABLE}?select=id,updated_at,deleted,data,server_at&id=neq._meta&server_at=gte.${encodeURIComponent(from)}&order=server_at.asc,id.asc&limit=1000&offset=${off}`);
      all.push(...page);
      if (page.length < 1000) break;
    }
    const synced = st.synced || (st.synced = {});
    const byId = new Map(db.quotes.map(q => [q.id, q]));
    let changed = false, maxTs = from;
    for (const r of all) {
      if (r.server_at > maxTs) maxTs = r.server_at;
      if (r.id === "_settings") {
        if (!r.deleted && r.updated_at > (db.meta.settingsAt || 0)) {
          db.settings = { ...DEFAULTS, ...JSON.parse(await decWith(cryptoKey, r.data)) };
          db.meta.settingsAt = r.updated_at; changed = true;
        }
      } else {
        const local = byId.get(r.id);
        const lu = local ? (local.updatedAt || 0) : (db.deleted[r.id] || 0);
        if (r.updated_at > lu) {
          if (r.deleted) { if (local) { byId.delete(r.id); } db.deleted[r.id] = r.updated_at; }
          else { const q = JSON.parse(await decWith(cryptoKey, r.data)); q.updatedAt = r.updated_at; byId.set(r.id, q); delete db.deleted[r.id]; }
          changed = true;
        }
      }
      synced[r.id] = Math.max(synced[r.id] || 0, r.updated_at);
    }
    if (changed) {
      db.quotes = [...byId.values()];
      localStorage.setItem(KEY, JSON.stringify(db));
      if (DESKTOP) DESKTOP.saveBackup(JSON.stringify(db, null, 1));
      scheduleReminders();
      if (dlg.open) renderNav(); else if (!document.activeElement || !document.activeElement.closest || !document.activeElement.closest("#main input,#main textarea,#main select")) render();
    }
    st.cursor = maxTs; store();
    return all.length;
  }
  async function push(enc) {
    const synced = st.synced || (st.synced = {});
    const seen = id => (id in synced ? synced[id] : -1);
    const rows = [];
    for (const q of db.quotes) { const u = q.updatedAt || 0; if (u > seen(q.id)) rows.push([q.id, u, false, q]); }
    for (const [id, ts] of Object.entries(db.deleted)) if (ts > seen(id) && !db.quotes.some(q => q.id === id)) rows.push([id, ts, true, null]);
    const sa = db.meta.settingsAt || 0;
    if (sa > seen("_settings")) rows.push(["_settings", sa, false, db.settings]);
    if (!rows.length) return 0;
    const uid = st.session.user.id;
    const out = [];
    for (const [id, u, del, obj] of rows) {
      const text = del ? "" : JSON.stringify(obj);
      out.push({ user_id: uid, id, updated_at: u, deleted: del, data: del ? "" : enc ? await encWith(cryptoKey, text) : text });
    }
    await upsert(out);
    rows.forEach(([id, u]) => synced[id] = Math.max(synced[id] || 0, u));
    store();
    return rows.length;
  }
  // Une étape de synchro complète : état du chiffrement → réception → envoi.
  async function cycle() {
    await loadKey();
    const meta = await getMeta();
    st.meta = meta;
    if (meta.enc) {
      if (!cryptoKey || st.salt !== meta.salt) { dropKey(); st.needKey = true; store(); throw new Error("Chiffrement activé sur un autre appareil : entre ta phrase secrète pour continuer."); }
    } else if (st.encKey) dropKey(); // désactivé ailleurs
    st.needKey = false;
    await pull(meta);
    await push(!!meta.enc);
  }
  async function exclusive(fn) {
    while (busy) await new Promise(r => setTimeout(r, 150));
    busy = true;
    try { return await fn(); } finally { busy = false; }
  }
  async function run() {
    if (!connected()) return;
    if (busy) { again = true; return; }
    st.running = true; refreshPanel();
    try {
      await exclusive(cycle);
      st.lastSync = Date.now(); st.lastError = null;
    } catch (e) { st.lastError = e.message; }
    st.running = false; store(); refreshPanel();
    if (again) { again = false; schedule(300); }
  }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(run, ms); }

  /* ---------- Actions ---------- */
  async function login(form) {
    const f = Object.fromEntries(new FormData(form));
    let url = (f.url || "").trim(), key = (f.key || "").trim();
    const code = parseCode(url); if (code) { url = code.url; key = code.key; }
    if (!CFG.supabaseUrl) {
      if (!/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/]).+/.test(url)) return msg("L'adresse du projet doit commencer par https://");
      if (!key) return msg("Colle la clé du projet.");
      st.url = url; st.key = key;
    }
    msg("Connexion…");
    try {
      await auth("password", { email: f.email.trim(), password: f.password });
      st.cursor = null; st.synced = {}; st.lastError = null; dropKey(); store();
      ui.msg = ""; refreshPanel(true);
      await run();
      toast(st.lastError ? "Connecté, mais : " + st.lastError : "Connecté et synchronisé ✓");
    } catch (e) { msg(e.message); }
  }
  function logout() {
    if (!confirm("Se déconnecter ? Tes devis restent sur cet appareil, la synchro s'arrête.")) return;
    st = { url: st.url, key: st.key }; cryptoKey = null; store(); refreshPanel(true);
  }
  async function enableEnc(p1, p2) {
    if (p1.length < 8) return msg("La phrase secrète doit faire au moins 8 caractères.");
    if (p1 !== p2) return msg("Les deux phrases ne sont pas identiques.");
    msg("Chiffrement en cours…");
    try {
      await run(); // on récupère d'abord tout ce qui est sur le serveur
      if (st.lastError) throw new Error(st.lastError);
      await exclusive(async () => {
        const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
        const k = await derive(p1, salt);
        const check = await encWith(k, "relance-ok");
        await keepKey(k, salt);
        await putMeta({ enc: true, salt, check });
        st.meta = { enc: true, salt, check };
        st.synced = {}; store();
        await push(true); // tout est renvoyé, chiffré
      });
      ui.encForm = false; ui.msg = ""; refreshPanel(true);
      toast("Chiffrement activé 🔒");
    } catch (e) { msg(e.message); }
  }
  async function disableEnc() {
    if (!confirm("Désactiver le chiffrement ? Tes devis seront renvoyés en clair sur le serveur (toujours protégés par ton compte).")) return;
    try {
      await run();
      if (st.lastError) throw new Error(st.lastError);
      await exclusive(async () => {
        await putMeta({ enc: false });
        st.meta = { enc: false };
        dropKey(); st.synced = {}; store();
        await push(false);
      });
      refreshPanel(true); toast("Chiffrement désactivé");
    } catch (e) { msg(e.message); }
  }
  async function unlock(pass) {
    msg("Vérification…");
    try {
      const meta = st.meta && st.meta.enc ? st.meta : await exclusive(getMeta);
      const k = await derive(pass, meta.salt);
      try { if (await decWith(k, meta.check) !== "relance-ok") throw 0; } catch (e) { return msg("Phrase secrète incorrecte."); }
      await keepKey(k, meta.salt);
      st.needKey = false; ui.msg = ""; store();
      await run(); refreshPanel(true);
      toast("Déverrouillé, synchro en cours ✓");
    } catch (e) { msg(e.message); }
  }
  async function resetCloud() {
    if (!confirm("Remplacer tout ce qui est sur le serveur par les devis de CET appareil ?\n\nÀ utiliser si tu as oublié ta phrase secrète. Le chiffrement sera désactivé (tu pourras le réactiver avec une nouvelle phrase).")) return;
    try {
      await exclusive(async () => {
        await api(`${TABLE}?user_id=eq.${st.session.user.id}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
        await putMeta({ enc: false });
        st.meta = { enc: false };
        dropKey(); st.synced = {}; st.cursor = null; st.needKey = false; store();
        await push(false);
      });
      await run(); refreshPanel(true); toast("Serveur réinitialisé avec les données de cet appareil");
    } catch (e) { msg(e.message); }
  }
  const parseCode = s => { const m = /^relance:(https?:\/\/[^|\s]+)\|(\S+)$/.exec((s || "").trim()); return m ? { url: m[1], key: m[2] } : null; };
  async function copyCode() {
    const code = `relance:${baseUrl()}|${apiKey()}`;
    try { await navigator.clipboard.writeText(code); toast("Code copié : envoie-le sur ton téléphone"); }
    catch (e) { window.prompt ? prompt("Copie ce code :", code) : alert(code); }
  }

  /* ---------- Interface (panneau dans Réglages) ---------- */
  function msg(t) { ui.msg = t; const el = document.getElementById("syncMsg"); if (el) { el.textContent = t; el.style.display = t ? "block" : "none"; } }
  const since = ts => { const m = Math.round((Date.now() - ts) / 60000); return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `le ${new Date(ts).toLocaleDateString("fr-FR")}`; };
  function statusLine() {
    if (st.running) return `<span class="pill acc">⟳ Synchronisation…</span>`;
    if (st.lastError) return `<span class="pill rouge" style="white-space:normal;border-radius:10px;padding:6px 10px">⚠ ${esc(st.lastError)}</span>`;
    if (st.lastSync) return `<span class="pill vert"><i class="dot"></i>Synchronisé ${since(st.lastSync)}</span>`;
    return `<span class="pill">En attente</span>`;
  }
  function panel() {
    const m = `<div id="syncMsg" class="warn" style="display:${ui.msg ? "block" : "none"}">${esc(ui.msg)}</div>`;
    if (!connected()) return `<div class="panel" id="syncPanel"><h3>Synchronisation PC ⇄ téléphone</h3>
      <p>Connecte-toi avec le même compte sur le PC et sur le téléphone : tes devis se mettent à jour tout seuls des deux côtés. Personne d'autre ne peut les voir.</p>
      <form id="syncLogin" class="form" autocomplete="on">
        ${CFG.supabaseUrl ? "" : `<label class="f full">Adresse du projet Supabase (ou code de connexion)<input class="in" name="url" value="${esc(st.url || "")}" placeholder="https://xxxx.supabase.co" autocomplete="off" autocapitalize="off" spellcheck="false"><span class="hint">Sur le téléphone, colle simplement le code copié depuis le PC : la clé se remplit toute seule.</span></label>
        <label class="f full">Clé du projet (anon / publishable)<input class="in" name="key" value="${esc(st.key || "")}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`}
        <label class="f">Email<input class="in" name="email" type="email" required autocomplete="username" value="${esc((st.lastEmail) || "")}"></label>
        <label class="f">Mot de passe<input class="in" name="password" type="password" required autocomplete="current-password"></label>
        <div class="full">${m}<button class="btn pri" type="submit">Se connecter</button></div>
      </form></div>`;
    const enc = st.meta && st.meta.enc;
    let encBlock;
    if (st.needKey) encBlock = `<div class="warn">🔒 Le chiffrement est activé sur ton compte. Entre ta phrase secrète pour déverrouiller la synchro sur cet appareil.</div>
      <form id="syncUnlock" class="row"><input class="in" name="pass" type="password" placeholder="Phrase secrète" required style="flex:1 1 220px" autocomplete="off"><button class="btn pri">Déverrouiller</button></form>
      <p style="margin:10px 0 0">Phrase oubliée ? <button class="btn sm ghost" data-sync="reset">Repartir des devis de cet appareil</button></p>`;
    else encBlock = `<label class="sw"><input type="checkbox" data-sync="enc" ${enc ? "checked" : ""}> Chiffrement de bout en bout ${enc ? "activé 🔒" : ""}</label>
      <p style="margin:6px 0 0">${enc ? "Tes devis sont chiffrés avec ta phrase secrète avant d'être envoyés : même l'hébergeur ne peut pas les lire. Sur un nouvel appareil, la phrase secrète te sera demandée." : "Option : chiffre tes devis avec une phrase secrète avant l'envoi. Même l'hébergeur ne pourra pas les lire."}</p>
      ${ui.encForm && !enc ? `<form id="syncEnc" class="form" style="margin-top:12px">
        <label class="f">Phrase secrète (8 caractères min.)<input class="in" name="p1" type="password" required autocomplete="new-password"></label>
        <label class="f">Confirme la phrase secrète<input class="in" name="p2" type="password" required autocomplete="new-password"></label>
        <div class="full warn" style="margin:0">⚠️ Note-la bien : si tu l'oublies, impossible de lire les données du serveur. Tes devis restent quand même sur tes appareils.</div>
        <div class="full row"><button class="btn pri">Activer le chiffrement</button><button class="btn ghost" type="button" data-sync="encCancel">Annuler</button></div></form>` : ""}`;
    return `<div class="panel" id="syncPanel"><h3>Synchronisation PC ⇄ téléphone</h3>
      <div class="row" style="margin:6px 0 12px">${statusLine()}</div>
      <p style="margin-bottom:10px">Compte : <b>${esc(st.session.user.email)}</b></p>
      <div class="row" style="margin-bottom:16px"><button class="btn sm pri" data-sync="now">Synchroniser maintenant</button>${CFG.supabaseUrl ? "" : `<button class="btn sm" data-sync="code">Copier le code pour l'autre appareil</button>`}<button class="btn sm ghost" data-sync="logout">Se déconnecter</button></div>
      <div style="border-top:1px solid var(--line);padding-top:14px">${encBlock}</div>
      ${m}
      ${!st.needKey ? `<details style="margin-top:14px"><summary class="hint" style="cursor:pointer">Options avancées</summary><p style="margin:10px 0">Si les données du serveur sont inutilisables (phrase secrète oubliée…), remplace-les par celles de cet appareil.</p><button class="btn sm dang" data-sync="reset">Repartir des devis de cet appareil</button></details>` : ""}
    </div>`;
  }
  function refreshPanel(force) {
    const el = document.getElementById("syncPanel");
    if (!el) return;
    if (!force && el.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
      const s = el.querySelector(".row .pill"); if (s) s.outerHTML = statusLine();
      return;
    }
    const open = el.querySelector("details") && el.querySelector("details").open;
    el.outerHTML = panel();
    if (open) { const d = document.querySelector("#syncPanel details"); if (d) d.open = true; }
  }

  document.addEventListener("submit", e => {
    const f = e.target;
    if (f.id === "syncLogin") { e.preventDefault(); st.lastEmail = f.email.value.trim(); store(); login(f); }
    if (f.id === "syncEnc") { e.preventDefault(); enableEnc(f.p1.value, f.p2.value); }
    if (f.id === "syncUnlock") { e.preventDefault(); unlock(f.pass.value); }
  });
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-sync]"); if (!t) return;
    const a = t.dataset.sync;
    if (a === "now") run().then(() => toast(st.lastError ? st.lastError : "Synchronisé ✓"));
    if (a === "logout") logout();
    if (a === "code") copyCode();
    if (a === "reset") resetCloud();
    if (a === "encCancel") { ui.encForm = false; ui.msg = ""; refreshPanel(true); }
  });
  document.addEventListener("change", e => {
    const t = e.target; if (t.dataset.sync !== "enc") return;
    e.stopImmediatePropagation();
    if (t.checked) { t.checked = false; ui.encForm = true; ui.msg = ""; refreshPanel(true); const p = document.querySelector("#syncEnc [name=p1]"); if (p) p.focus(); }
    else { t.checked = true; disableEnc(); }
  }, true);

  window.Sync = {
    panel,
    changed: () => { if (connected()) schedule(1500); },
    run
  };
  // Déclencheurs : au démarrage, au retour sur l'appli, au retour du réseau, et chaque minute.
  st.running = false;
  if (connected()) schedule(300);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) schedule(200); });
  window.addEventListener("online", () => schedule(500));
  window.addEventListener("focus", () => schedule(1000));
  setInterval(() => { if (!document.hidden) run(); }, 60000);
  if (typeof view !== "undefined" && view === "settings") render();
})();
