const { app, BrowserWindow, screen, ipcMain, shell, clipboard } = require("electron");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const google = require("./google");

app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");

function safePdfName(name) {
  const base = path.basename(String(name || "")).replace(/[<>:"/\\|?*\u0000-\u001F]/g, "").trim();
  if (!base || base === "." || base === "..") return "";
  return base.toLowerCase().endsWith(".pdf") ? base : base + ".pdf";
}

function negotiationState(item) {
  const allowed = ["Borrador", "Enviada", "En negociación", "Aprobada", "Rechazada"];
  const direct = item && item.estado;
  const nested = item && item.data && item.data.estado;
  if (allowed.includes(direct)) return direct;
  if (allowed.includes(nested)) return nested;
  return "Borrador";
}

function plainEntry(item) {
  if (!item || typeof item !== "object") return null;
  let data = {};
  try {
    data = JSON.parse(JSON.stringify(item.data || {}));
  } catch (err) {
    data = {};
  }
  return {
    id: String(item.id || ""),
    savedAt: String(item.savedAt || ""),
    cliente: String(item.cliente || ""),
    descripcion: String(item.descripcion || ""),
    valor: String(item.valor || ""),
    fecha: String(item.fecha || ""),
    fileName: safePdfName(item.fileName),
    fileId: String(item.fileId || "").slice(0, 120),
    estado: negotiationState(item),
    clienteId: String(item.clienteId || (item.data && item.data.clienteId) || "").slice(0, 80),
    clienteBorrado: Boolean(item.clienteBorrado || (item.data && item.data.clienteBorrado)),
    totales: plainTotals(item),
    data
  };
}

function plainTotals(item) {
  const totals = item && item.totales;
  if (!totals || typeof totals !== "object") return null;
  const num = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
  };
  return {
    subtotal: num(totals.subtotal),
    descuento: num(totals.descuento),
    cliente: num(totals.cliente),
    empresa: num(totals.empresa),
    fotografo: num(totals.fotografo)
  };
}

ipcMain.handle("drive-status", async () => {
  const current = await google.status();
  return { folder: "", google: current.google, email: current.email, needsClient: current.needsClient };
});

ipcMain.handle("choose-drive-folder", async () => {
  return google.connect();
});

ipcMain.handle("open-drive-folder", async () => {
  await google.openFolder();
  return { ok: true, folder: google.FOLDER_URL };
});

ipcMain.handle("read-history", async () => {
  try {
    const parsed = await google.readHistory();
    return Array.isArray(parsed) ? parsed.map(plainEntry).filter((item) => item && item.id) : [];
  } catch (err) {
    return [];
  }
});

ipcMain.handle("write-history", async (_event, items) => {
  if (!Array.isArray(items)) return { ok: false, message: "El historial no es válido." };
  const safe = items.slice(0, 500).map(plainEntry).filter((item) => item && item.id);
  return google.writeHistory(safe);
});

function plainMoney(value) {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(String(value).replace(/\D/g, ""));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.round(n), 999999999999);
}

function plainCatalog(items) {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 400).map((item) => {
    if (!item || typeof item !== "object") return null;
    const id = String(item.id || "").trim();
    if (!id) return null;
    return {
      id,
      categoria: String(item.categoria || "Otros").slice(0, 80),
      nombre: String(item.nombre || "").slice(0, 160),
      detalle: String(item.detalle || "").slice(0, 800),
      precio: plainMoney(item.precio),
      updatedAt: String(item.updatedAt || "")
    };
  }).filter(Boolean);
}

ipcMain.handle("read-catalog", async () => []);

ipcMain.handle("write-catalog", async () => ({ ok: true }));

function plainClient(item) {
  if (!item || typeof item !== "object") return null;
  const id = String(item.id || "").trim().slice(0, 80);
  const nombre = String(item.nombre || "").trim().slice(0, 160);
  if (!id || !nombre) return null;
  return {
    id,
    nombre,
    marca: String(item.marca || "").trim().slice(0, 160),
    telefono: String(item.telefono || "").trim().slice(0, 40),
    correo: String(item.correo || "").trim().slice(0, 160),
    notas: String(item.notas || "").trim().slice(0, 2000),
    updatedAt: String(item.updatedAt || "")
  };
}

function plainClients(items) {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 1000).map(plainClient).filter(Boolean);
}

ipcMain.handle("read-clients", async () => {
  try {
    const parsed = await google.readClients();
    return plainClients(parsed);
  } catch (err) {
    return [];
  }
});

ipcMain.handle("write-clients", async (_event, items) => {
  return google.writeClients(plainClients(items));
});

ipcMain.handle("save-pdf", async (event, payload) => {
  try {
    const win = BrowserWindow.fromWebContents(event.sender);
    const pdf = await win.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
      margins: { marginType: "none" }
    });
    const saved = await google.savePdf({
      fileName: payload && payload.fileName,
      fileId: payload && payload.fileId,
      bytes: pdf
    });
    if (saved.ok) console.log("PDF guardado en Drive:", saved.fileId);
    return saved;
  } catch (err) {
    console.error(err);
    return { ok: false, message: "No se pudo guardar el PDF. " + (err && err.message ? err.message : "") };
  }
});

function shareFileOnWindows(filePath) {
  const script = [
    "$path = $env:CHSTUDIO_SHARE_FILE",
    "$shellApp = New-Object -ComObject Shell.Application",
    "$dir = [System.IO.Path]::GetDirectoryName($path)",
    "$leaf = [System.IO.Path]::GetFileName($path)",
    "$item = $shellApp.NameSpace($dir).ParseName($leaf)",
    "if (-not $item) { exit 2 }",
    "$want = [string][char]67 + 'ompartir'",
    "$count = $item.Verbs().Count",
    "for ($i = 0; $i -lt $count; $i++) {",
    "  $candidate = $item.Verbs().Item($i)",
    "  $label = (($candidate.Name -replace '&', '')).Trim()",
    "  if ($label -eq $want -or $label -eq 'Share') { $candidate.DoIt(); exit 0 }",
    "}",
    "exit 3"
  ].join("; ");
  return new Promise((resolve) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-STA", "-Command", script], {
      env: Object.assign({}, process.env, { CHSTUDIO_SHARE_FILE: filePath }),
      windowsHide: true
    });
    child.on("error", () => resolve(false));
    child.on("exit", (code) => resolve(code === 0));
  });
}

ipcMain.handle("share-pdf", async (event, payload) => {
  try {
    const win = BrowserWindow.fromWebContents(event.sender);
    const pdf = await win.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
      margins: { marginType: "none" }
    });
    const fileName = safePdfName(payload && payload.fileName) || "Cotización CH Studio.pdf";
    const dest = path.join(app.getPath("temp"), Date.now() + " " + fileName);
    await fs.promises.writeFile(dest, pdf);
    if (payload && payload.text) clipboard.writeText(String(payload.text));
    const opened = await shareFileOnWindows(dest);
    if (!opened) return { ok: false, message: "No se pudo abrir la ventana para compartir el PDF." };
    return { ok: true };
  } catch (err) {
    console.error(err);
    return { ok: false, message: "No se pudo preparar el PDF para WhatsApp." };
  }
});

ipcMain.handle("open-pdf", async (_event, fileId) => {
  return google.openPdf(fileId);
});

ipcMain.handle("open-external", async (_event, url) => {
  let parsed;
  try {
    parsed = new URL(String(url || ""));
  } catch (err) {
    return { ok: false, message: "No se pudo abrir WhatsApp." };
  }
  const allowed = parsed.protocol === "https:" && (parsed.hostname === "wa.me" || parsed.hostname === "api.whatsapp.com");
  if (!allowed) return { ok: false, message: "No se pudo abrir WhatsApp." };
  await shell.openExternal(parsed.href);
  return { ok: true };
});

ipcMain.handle("delete-pdf", async (_event, fileId) => {
  return google.deletePdf(fileId);
});

function createWindow() {
  const area = screen.getPrimaryDisplay().workAreaSize;
  const win = new BrowserWindow({
    width: Math.min(1440, area.width),
    height: Math.min(900, area.height),
    minWidth: 360,
    minHeight: 560,
    center: true,
    show: false,
    title: "Cotización CH Studio",
    backgroundColor: "#efefef",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.once("ready-to-show", () => {
    if (win.isDestroyed()) return;
    win.show();
    win.focus();
    console.log("Ventana de Cotización CH Studio abierta.");
    console.log("Carpeta de Drive:", google.FOLDER_URL);
  });

  win.webContents.on("did-fail-load", (_event, code, description) => {
    console.error("No se pudo cargar la página:", code, description);
  });

  win.webContents.on("render-process-gone", (_event, details) => {
    console.error("La ventana se cerró:", details.reason);
  });

  win.loadFile(path.join(__dirname, "index.html"));
  win.webContents.once("did-finish-load", () => {
    if (win.isDestroyed()) return;
    win.webContents.openDevTools({ mode: "bottom", activate: true });
  });
}

app.whenReady().then(() => {
  google.configure(app);
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
