const http = require("http");
const https = require("https");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { shell } = require("electron");

const SPREADSHEET_ID = "1bEPPCK3zjW6T4rnh2i8RpX92obmCfz0xTcMwbXoQXMc";
const FOLDER_ID = "1U24DDO7-dJ64BU-6RfSe-zWce8E3nSa6";
const FOLDER_URL = "https://drive.google.com/drive/folders/" + FOLDER_ID;
const SHEET_URL = "https://docs.google.com/spreadsheets/d/" + SPREADSHEET_ID + "/edit";
const CLIENT_SHEET = "Clientes";
const QUOTE_SHEET = "Cotizaciones";
const SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/drive",
  "https://www.googleapis.com/auth/spreadsheets"
];

const CLIENT_HEADERS = ["ID", "Nombre", "Marca", "Teléfono", "Correo", "Notas", "Cotizaciones", "Total cotizado", "Última fecha", "Actualizado"];
const QUOTE_HEADERS = ["ID", "Cliente ID", "Cliente", "Teléfono", "Descripción", "Fecha", "Valor", "Estado", "Descuento", "Subtotal", "Margen empresa", "Fotógrafo", "Archivo", "ID archivo", "Guardado", "Datos"];

let appRef = null;
let queue = Promise.resolve();

function configure(app) {
  appRef = app;
}

function tokenFile() {
  return path.join(appRef.getPath("userData"), "google-token.json");
}

function clientFile() {
  return path.join(__dirname, "google-oauth.json");
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    return null;
  }
}

function oauthClient() {
  const parsed = readJson(clientFile());
  if (!parsed) return null;
  const installed = parsed.installed || parsed.web || parsed;
  const clientId = installed.client_id || installed.clientId || "";
  const clientSecret = installed.client_secret || installed.clientSecret || "";
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

function enqueue(task) {
  const run = queue.then(task, task);
  queue = run.then(() => {}, () => {});
  return run;
}

function request(method, url, { headers, body } = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const payload = body == null ? null : Buffer.isBuffer(body) ? body : Buffer.from(body);
    const req = https.request({
      protocol: target.protocol,
      hostname: target.hostname,
      path: target.pathname + target.search,
      method,
      headers: Object.assign({}, headers, payload ? { "Content-Length": payload.length } : {})
    }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        const raw = Buffer.concat(chunks);
        const text = raw.toString("utf8");
        if (res.statusCode >= 400) {
          reject(new Error("Google respondió " + res.statusCode + ". " + text.slice(0, 280)));
          return;
        }
        if (!text) {
          resolve({});
          return;
        }
        try {
          resolve(JSON.parse(text));
        } catch (err) {
          resolve({ raw: text });
        }
      });
    });
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function formPost(url, fields) {
  const body = new URLSearchParams(fields).toString();
  return request("POST", url, {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
}

async function saveToken(token) {
  const next = {
    access_token: token.access_token,
    refresh_token: token.refresh_token,
    expires_at: Date.now() + (Number(token.expires_in) || 3600) * 1000,
    email: token.email || ""
  };
  if (!next.refresh_token) {
    const previous = readJson(tokenFile());
    if (previous && previous.refresh_token) next.refresh_token = previous.refresh_token;
  }
  await fs.promises.mkdir(path.dirname(tokenFile()), { recursive: true });
  await fs.promises.writeFile(tokenFile(), JSON.stringify(next), "utf8");
  return next;
}

async function userEmail(accessToken) {
  try {
    const info = await request("GET", "https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: "Bearer " + accessToken }
    });
    return info.email || "";
  } catch (err) {
    return "";
  }
}

async function accessToken() {
  const saved = readJson(tokenFile());
  if (!saved || !saved.refresh_token) return "";
  if (saved.access_token && saved.expires_at > Date.now() + 60000) return saved.access_token;
  const client = oauthClient();
  if (!client) return "";
  const refreshed = await formPost("https://oauth2.googleapis.com/token", {
    client_id: client.clientId,
    client_secret: client.clientSecret,
    refresh_token: saved.refresh_token,
    grant_type: "refresh_token"
  });
  refreshed.refresh_token = saved.refresh_token;
  refreshed.email = saved.email;
  const stored = await saveToken(refreshed);
  return stored.access_token;
}

function missingClientMessage() {
  return "La hoja CRM y la carpeta de Drive ya están definidas, pero esta app todavía no tiene permiso de Google. Hay que autorizar a chstudiocali@gmail.com, que es el dueño de esos archivos.";
}

function connect() {
  const client = oauthClient();
  if (!client) return Promise.resolve({ ok: false, message: missingClientMessage() });
  return new Promise((resolve) => {
    let redirect = "";
    const server = http.createServer();
    const state = crypto.randomBytes(16).toString("hex");
    const verifier = crypto.randomBytes(32).toString("base64url");
    const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      server.close();
      resolve(result);
    };
    const timer = setTimeout(() => finish({ ok: false, message: "Se agotó el tiempo para iniciar sesión en Google." }), 180000);
    server.on("error", (err) => finish({ ok: false, message: "No se pudo abrir el inicio de sesión de Google. " + err.message }));
    server.on("request", async (req, res) => {
      const url = new URL(req.url, "http://127.0.0.1");
      if (url.pathname !== "/") {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end("<body style='font-family:sans-serif'><p>Ya puedes volver a Cotización CH Studio.</p></body>");
      if (url.searchParams.get("state") !== state) {
        finish({ ok: false, message: "Google no confirmó el inicio de sesión." });
        return;
      }
      const code = url.searchParams.get("code");
      if (!code) {
        finish({ ok: false, message: "Google no entregó el permiso." });
        return;
      }
      try {
        const token = await formPost("https://oauth2.googleapis.com/token", {
          client_id: client.clientId,
          client_secret: client.clientSecret,
          code,
          code_verifier: verifier,
          grant_type: "authorization_code",
          redirect_uri: redirect
        });
        token.email = await userEmail(token.access_token);
        await saveToken(token);
        finish({ ok: true, email: token.email });
      } catch (err) {
        finish({ ok: false, message: "No se pudo completar el acceso a Google. " + err.message });
      }
    });
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      redirect = "http://127.0.0.1:" + port;
      const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      auth.searchParams.set("client_id", client.clientId);
      auth.searchParams.set("redirect_uri", redirect);
      auth.searchParams.set("response_type", "code");
      auth.searchParams.set("scope", SCOPES.join(" "));
      auth.searchParams.set("access_type", "offline");
      auth.searchParams.set("prompt", "consent");
      auth.searchParams.set("code_challenge", challenge);
      auth.searchParams.set("code_challenge_method", "S256");
      auth.searchParams.set("state", state);
      auth.searchParams.set("login_hint", "chstudiocali@gmail.com");
      shell.openExternal(auth.toString());
    });
  });
}

async function api(method, url, body) {
  const token = await accessToken();
  if (!token) {
    const error = new Error(missingClientMessage());
    error.code = "NO_GOOGLE";
    throw error;
  }
  return request(method, url, {
    headers: {
      Authorization: "Bearer " + token,
      ...(body && !Buffer.isBuffer(body) ? { "Content-Type": "application/json" } : {})
    },
    body: body && !Buffer.isBuffer(body) ? JSON.stringify(body) : body
  });
}

function money(value) {
  const digits = String(value == null ? "" : value).replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}

function quoteNumbers(entry) {
  const totals = entry && entry.totales;
  if (totals && typeof totals === "object") {
    return {
      valor: Number(totals.cliente) || 0,
      descuento: Number(totals.descuento) || 0,
      subtotal: Number(totals.subtotal) || 0,
      empresa: Number(totals.empresa) || 0,
      fotografo: Number(totals.fotografo) || 0
    };
  }
  const valor = money(entry && entry.valor);
  return { valor, descuento: 0, subtotal: valor, empresa: Math.round(valor * 0.3), fotografo: valor - Math.round(valor * 0.3) };
}

function clientRows(clients, quotes) {
  const rows = [CLIENT_HEADERS];
  (clients || []).forEach((client) => {
    const mine = (quotes || []).filter((entry) => {
      if (entry.clienteId && entry.clienteId === client.id) return true;
      return !entry.clienteId && entry.cliente && entry.cliente === client.nombre;
    });
    const total = mine.reduce((sum, entry) => sum + quoteNumbers(entry).valor, 0);
    const last = mine.map((entry) => entry.fecha || "").filter(Boolean).sort().pop() || "";
    rows.push([
      client.id,
      client.nombre,
      client.marca || "",
      client.telefono || "",
      client.correo || "",
      client.notas || "",
      mine.length,
      total,
      last,
      client.updatedAt || ""
    ]);
  });
  return rows;
}

function quoteRows(quotes) {
  const rows = [QUOTE_HEADERS];
  (quotes || []).forEach((entry) => {
    const numbers = quoteNumbers(entry);
    const phone = entry.data && entry.data.telefono ? entry.data.telefono : "";
    const fileUrl = entry.fileId ? "https://drive.google.com/file/d/" + entry.fileId + "/view" : "";
    let datos = "";
    try {
      datos = JSON.stringify(entry);
    } catch (err) {
      datos = "";
    }
    rows.push([
      entry.id,
      entry.clienteId || "",
      entry.cliente || "",
      phone,
      entry.descripcion || "",
      entry.fecha || "",
      numbers.valor,
      entry.estado || "Borrador",
      numbers.descuento,
      numbers.subtotal,
      numbers.empresa,
      numbers.fotografo,
      fileUrl,
      entry.fileId || "",
      entry.savedAt || "",
      datos
    ]);
  });
  return rows;
}

async function spreadsheet() {
  return api("GET", "https://sheets.googleapis.com/v4/spreadsheets/" + SPREADSHEET_ID + "?fields=sheets.properties");
}

async function ensureSheets() {
  const doc = await spreadsheet();
  const titles = new Set((doc.sheets || []).map((sheet) => sheet.properties && sheet.properties.title));
  const requests = [];
  [CLIENT_SHEET, QUOTE_SHEET].forEach((title) => {
    if (!titles.has(title)) requests.push({ addSheet: { properties: { title } } });
  });
  if (requests.length) {
    await api("POST", "https://sheets.googleapis.com/v4/spreadsheets/" + SPREADSHEET_ID + ":batchUpdate", { requests });
  }
}

async function writeSheet(title, rows) {
  const clearRange = encodeURIComponent(title);
  await api("POST", "https://sheets.googleapis.com/v4/spreadsheets/" + SPREADSHEET_ID + "/values/" + clearRange + ":clear", {});
  const encoded = encodeURIComponent(title + "!A1");
  await api("PUT", "https://sheets.googleapis.com/v4/spreadsheets/" + SPREADSHEET_ID + "/values/" + encoded + "?valueInputOption=RAW", {
    range: title + "!A1",
    majorDimension: "ROWS",
    values: rows
  });
}

async function hideQuotePayload() {
  const doc = await spreadsheet();
  const sheet = (doc.sheets || []).find((item) => item.properties && item.properties.title === QUOTE_SHEET);
  if (!sheet) return;
  await api("POST", "https://sheets.googleapis.com/v4/spreadsheets/" + SPREADSHEET_ID + ":batchUpdate", {
    requests: [{
      updateDimensionProperties: {
        range: { sheetId: sheet.properties.sheetId, dimension: "COLUMNS", startIndex: 15, endIndex: 16 },
        properties: { hiddenByUser: true },
        fields: "hiddenByUser"
      }
    }]
  });
}

let lastClients = [];
let lastQuotes = [];
let cacheReady = false;

async function ensureCache() {
  if (cacheReady) return;
  await ensureSheets();
  lastClients = await readClients();
  lastQuotes = await readHistory();
  cacheReady = true;
}

async function pushSheets() {
  await ensureSheets();
  await writeSheet(CLIENT_SHEET, clientRows(lastClients, lastQuotes));
  await writeSheet(QUOTE_SHEET, quoteRows(lastQuotes));
  try {
    await hideQuotePayload();
  } catch (err) { /* la columna de respaldo puede quedar visible */ }
}

async function readSheet(title) {
  const encoded = encodeURIComponent(title + "!A1:Z");
  try {
    const result = await api("GET", "https://sheets.googleapis.com/v4/spreadsheets/" + SPREADSHEET_ID + "/values/" + encoded);
    return result.values || [];
  } catch (err) {
    if (/400|404/.test(err.message)) return [];
    throw err;
  }
}

function rowsToObjects(values) {
  if (!values.length) return [];
  const headers = values[0];
  return values.slice(1).filter((row) => row.some((cell) => String(cell || "").trim())).map((row) => {
    const item = {};
    headers.forEach((header, index) => { item[header] = row[index] == null ? "" : row[index]; });
    return item;
  });
}

async function readClients() {
  const rows = rowsToObjects(await readSheet(CLIENT_SHEET));
  return rows.map((row) => ({
    id: String(row.ID || ""),
    nombre: String(row.Nombre || ""),
    marca: String(row.Marca || ""),
    telefono: String(row["Teléfono"] || ""),
    correo: String(row.Correo || ""),
    notas: String(row.Notas || ""),
    updatedAt: String(row.Actualizado || "")
  })).filter((item) => item.id && item.nombre);
}

async function readHistory() {
  const rows = rowsToObjects(await readSheet(QUOTE_SHEET));
  return rows.map((row) => {
    if (row.Datos) {
      try {
        const parsed = JSON.parse(row.Datos);
        if (parsed && parsed.id) return parsed;
      } catch (err) { /* la fila sigue sirviendo sin el respaldo */ }
    }
    return {
      id: String(row.ID || ""),
      savedAt: String(row.Guardado || ""),
      cliente: String(row.Cliente || ""),
      descripcion: String(row["Descripción"] || ""),
      valor: row.Valor === "" || row.Valor == null ? "" : String(row.Valor),
      fecha: String(row.Fecha || ""),
      fileName: "",
      fileId: String(row["ID archivo"] || ""),
      estado: String(row.Estado || "Borrador"),
      clienteId: String(row["Cliente ID"] || ""),
      data: {}
    };
  }).filter((item) => item.id);
}

async function writeClients(items) {
  return enqueue(async () => {
    try {
      await ensureCache();
      lastClients = items;
      await pushSheets();
      return { ok: true };
    } catch (err) {
      return explainFailure(err);
    }
  });
}

async function writeHistory(items) {
  return enqueue(async () => {
    try {
      await ensureCache();
      lastQuotes = items;
      await pushSheets();
      return { ok: true };
    } catch (err) {
      return explainFailure(err);
    }
  });
}

function safePdfName(name) {
  const base = path.basename(String(name || "")).replace(/[<>:"/\\|?*\u0000-\u001F]/g, "").trim();
  if (!base || base === "." || base === "..") return "";
  return base.toLowerCase().endsWith(".pdf") ? base : base + ".pdf";
}

async function findFile(name) {
  const q = "name = '" + name.replace(/'/g, "\\'") + "' and '" + FOLDER_ID + "' in parents and trashed = false";
  const result = await api("GET", "https://www.googleapis.com/drive/v3/files?q=" + encodeURIComponent(q) + "&fields=files(id,name)&pageSize=1&supportsAllDrives=true");
  return result.files && result.files[0] ? result.files[0] : null;
}

async function uploadBytes(fileId, name, bytes) {
  const token = await accessToken();
  if (!token) {
    const error = new Error(missingClientMessage());
    error.code = "NO_GOOGLE";
    throw error;
  }
  if (fileId) {
    await request("PATCH", "https://www.googleapis.com/upload/drive/v3/files/" + fileId + "?uploadType=media&supportsAllDrives=true", {
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/pdf" },
      body: bytes
    });
    if (name) {
      await api("PATCH", "https://www.googleapis.com/drive/v3/files/" + fileId + "?supportsAllDrives=true", { name });
    }
    return fileId;
  }
  const boundary = "chstudio-" + crypto.randomBytes(8).toString("hex");
  const meta = JSON.stringify({ name, parents: [FOLDER_ID], mimeType: "application/pdf" });
  const body = Buffer.concat([
    Buffer.from("--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + meta + "\r\n"),
    Buffer.from("--" + boundary + "\r\nContent-Type: application/pdf\r\n\r\n"),
    bytes,
    Buffer.from("\r\n--" + boundary + "--\r\n")
  ]);
  const created = await request("POST", "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true", {
    headers: { Authorization: "Bearer " + token, "Content-Type": "multipart/related; boundary=" + boundary },
    body
  });
  return created.id;
}

async function savePdf({ fileName, fileId, bytes }) {
  const name = safePdfName(fileName) || "Cotización CH Studio.pdf";
  return enqueue(async () => {
    try {
      let id = String(fileId || "");
      if (!id) {
        const existing = await findFile(name);
        if (existing) id = existing.id;
      }
      const savedId = await uploadBytes(id, name, bytes);
      return { ok: true, fileName: name, fileId: savedId, folder: FOLDER_URL };
    } catch (err) {
      return explainFailure(err);
    }
  });
}

async function openPdf(fileId) {
  const id = String(fileId || "");
  if (!id) return { ok: false, message: "Ese PDF todavía no está en la carpeta de Drive." };
  await shell.openExternal("https://drive.google.com/file/d/" + encodeURIComponent(id) + "/view");
  return { ok: true };
}

async function deletePdf(fileId) {
  const id = String(fileId || "");
  if (!id) return { ok: true };
  return enqueue(async () => {
    try {
      await api("PATCH", "https://www.googleapis.com/drive/v3/files/" + id + "?supportsAllDrives=true", { trashed: true });
    } catch (err) {
      if (!/404/.test(err.message)) return { ok: false, message: "No se pudo borrar el PDF de Drive." };
    }
    return { ok: true };
  });
}

async function status() {
  const client = oauthClient();
  const saved = readJson(tokenFile());
  const connected = Boolean(client && saved && saved.refresh_token);
  return {
    google: connected,
    connected,
    email: saved && saved.email ? saved.email : "",
    folderUrl: FOLDER_URL,
    sheetUrl: SHEET_URL,
    needsClient: !client
  };
}

function openFolder() {
  return shell.openExternal(FOLDER_URL);
}

function explainFailure(err) {
  if (err && err.code === "NO_GOOGLE") return { ok: false, message: err.message };
  const text = err && err.message ? err.message : "No se pudo guardar en Google.";
  if (/403/.test(text)) {
    return { ok: false, message: "Esa cuenta de Google no puede editar la hoja CRM o la carpeta. Entra con chstudiocali@gmail.com." };
  }
  return { ok: false, message: text };
}

module.exports = {
  configure,
  connect,
  status,
  openFolder,
  readClients: () => enqueue(() => readClients()).catch((err) => { throw err; }),
  readHistory: () => enqueue(() => readHistory()),
  writeClients,
  writeHistory,
  savePdf,
  openPdf,
  deletePdf,
  explainFailure,
  FOLDER_URL,
  SHEET_URL
};
