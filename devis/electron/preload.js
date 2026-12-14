// Pont minimal et sûr entre la page et Windows.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("relanceDesktop", {
  show: () => ipcRenderer.send("show"),
  getAutoStart: () => ipcRenderer.invoke("autostart:get"),
  setAutoStart: on => ipcRenderer.invoke("autostart:set", on),
  saveBackup: json => ipcRenderer.invoke("backup:save", json),
  loadBackup: () => ipcRenderer.invoke("backup:load"),
  openBackupFolder: () => ipcRenderer.invoke("backup:folder")
});
