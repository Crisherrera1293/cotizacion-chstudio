const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("chstudio", {
  driveStatus: () => ipcRenderer.invoke("drive-status"),
  chooseDriveFolder: () => ipcRenderer.invoke("choose-drive-folder"),
  openDriveFolder: () => ipcRenderer.invoke("open-drive-folder"),
  readHistory: () => ipcRenderer.invoke("read-history"),
  writeHistory: (items) => ipcRenderer.invoke("write-history", items),
  readCatalog: () => ipcRenderer.invoke("read-catalog"),
  writeCatalog: (items) => ipcRenderer.invoke("write-catalog", items),
  readClients: () => ipcRenderer.invoke("read-clients"),
  writeClients: (items) => ipcRenderer.invoke("write-clients", items),
  savePdf: (payload) => ipcRenderer.invoke("save-pdf", payload),
  sharePdf: (payload) => ipcRenderer.invoke("share-pdf", payload),
  openPdf: (fileName) => ipcRenderer.invoke("open-pdf", fileName),
  deletePdf: (fileName) => ipcRenderer.invoke("delete-pdf", fileName),
  openExternal: (url) => ipcRenderer.invoke("open-external", url)
});
