// Relance — fenêtre Windows (Electron).
// L'appli reste dans la zone de notification (près de l'horloge) pour pouvoir envoyer les rappels.
const { app, BrowserWindow, Tray, Menu, ipcMain, shell, nativeImage } = require("electron");
const path = require("path");
const fs = require("fs");

app.setAppUserModelId("fr.relance.devis");
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

let win, tray, quitting = false, hintShown = false;
const startHidden = process.argv.includes("--hidden");
const icon = name => path.join(__dirname, "..", "app", "icons", name);
const backupDir = () => path.join(app.getPath("documents"), "Relance");
const exePath = () => process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;

function show() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1240, height: 820, minWidth: 380, minHeight: 500,
    show: !startHidden, autoHideMenuBar: true, backgroundColor: "#f5f5fa",
    title: "Relance", icon: icon("icon-512.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, "..", "app", "index.html"));

  // Liens tel:, mailto:, sms:, WhatsApp… : ouverts par Windows, pas dans la fenêtre.
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("file:")) { e.preventDefault(); shell.openExternal(url); } });

  win.on("close", e => {
    if (quitting) return;
    e.preventDefault(); win.hide();
    if (!hintShown && tray && process.platform === "win32") {
      hintShown = true;
      tray.displayBalloon({ iconType: "info", title: "Relance tourne en arrière-plan", content: "Pour t'envoyer les rappels. Clic droit sur l'icône Relance près de l'horloge → Quitter pour la fermer complètement." });
    }
  });
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(icon("tray.png")).resize({ width: 16, height: 16 }));
  tray.setToolTip("Relance – suivi de devis");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Ouvrir Relance", click: show },
    { type: "separator" },
    { label: "Quitter", click: () => { quitting = true; app.quit(); } }
  ]));
  tray.on("click", show);
  tray.on("double-click", show);
}

app.on("second-instance", show);
app.on("before-quit", () => { quitting = true; });

app.whenReady().then(() => {
  // Premier lancement de la version installée : démarrage automatique avec Windows activé (désactivable dans Réglages).
  const flag = path.join(app.getPath("userData"), "first-run-done");
  if (app.isPackaged && !fs.existsSync(flag)) {
    app.setLoginItemSettings({ openAtLogin: true, path: exePath(), args: ["--hidden"] });
    try { fs.writeFileSync(flag, "1"); } catch (e) {}
  }
  createWindow();
  createTray();
});

ipcMain.on("show", show);
ipcMain.handle("autostart:get", () => app.getLoginItemSettings({ path: exePath(), args: ["--hidden"] }).openAtLogin);
ipcMain.handle("autostart:set", (e, on) => { app.setLoginItemSettings({ openAtLogin: !!on, path: exePath(), args: ["--hidden"] }); return !!on; });

// Sauvegarde automatique dans Documents\Relance : un fichier principal + une copie par jour (30 derniers jours).
ipcMain.handle("backup:save", (e, json) => {
  try {
    const dir = backupDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "relance-sauvegarde.json"), json, "utf8");
    const day = new Date().toISOString().slice(0, 10);
    const hist = path.join(dir, "historique");
    fs.mkdirSync(hist, { recursive: true });
    fs.writeFileSync(path.join(hist, `relance-${day}.json`), json, "utf8");
    const old = fs.readdirSync(hist).filter(f => /^relance-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().slice(0, -30);
    old.forEach(f => fs.unlinkSync(path.join(hist, f)));
    return true;
  } catch (err) { return false; }
});
ipcMain.handle("backup:load", () => {
  try { return fs.readFileSync(path.join(backupDir(), "relance-sauvegarde.json"), "utf8"); } catch (e) { return null; }
});
ipcMain.handle("backup:folder", () => { fs.mkdirSync(backupDir(), { recursive: true }); return shell.openPath(backupDir()); });
