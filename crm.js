const CLIENTS_KEY = "chstudio-clientes-v1";
const NEGOCIACION = ["Borrador", "Enviada", "En negociación", "Aprobada", "Rechazada"];

let clients = [];
let selectedClientId = "";
let clientTimer = null;
let crmStarted = false;
let suppressClientLink = false;

function digits(value) {
  return String(value || "").replace(/\D/g, "");
}

function quoteIso(entry) {
  const fecha = String((entry && entry.data && entry.data.fecha) || (entry && entry.fecha) || "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return fecha;
  const saved = String((entry && entry.savedAt) || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(saved) ? saved : "";
}

function quoteState(entry) {
  const value = entry && (entry.estado || (entry.data && entry.data.estado));
  return NEGOCIACION.includes(value) ? value : "Borrador";
}

function quoteClientId(entry) {
  return String((entry && (entry.clienteId || (entry.data && entry.data.clienteId))) || "");
}

window.chQuote = {
  estados: NEGOCIACION,
  iso(entry) { return quoteIso(liveEntry(entry)); },
  state(entry) { return quoteState(liveEntry(entry)); },
  clientId(entry) { return quoteClientId(liveEntry(entry)); },
  totals(entry) {
    const current = liveEntry(entry);
    return window.chStudio.computeTotals((current && current.data) || {});
  }
};

function loadClientsLocal() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CLIENTS_KEY) || "null");
    if (Array.isArray(parsed)) return parsed;
  } catch (err) { /* primera vez */ }
  return [];
}

function mergeClients(localItems, driveItems) {
  const map = new Map();
  for (const item of [...localItems, ...driveItems]) {
    if (!item || !item.id) continue;
    const prev = map.get(item.id);
    if (!prev || String(item.updatedAt) > String(prev.updatedAt)) map.set(item.id, item);
  }
  const order = [];
  const seen = new Set();
  for (const item of [...localItems, ...driveItems]) {
    if (!item || !item.id || seen.has(item.id) || !map.has(item.id)) continue;
    seen.add(item.id);
    order.push(item.id);
  }
  return order.map((id) => map.get(id));
}

function findClient(nombre, telefono) {
  const phone = digits(telefono);
  if (phone) {
    const byPhone = clients.find((client) => digits(client.telefono) === phone);
    if (byPhone) return byPhone;
  }
  const name = String(nombre || "").trim().toLowerCase();
  if (!name) return null;
  return clients.find((client) => {
    if (client.nombre.trim().toLowerCase() !== name) return false;
    const clientPhone = digits(client.telefono);
    if (phone && clientPhone && clientPhone !== phone) return false;
    return true;
  }) || null;
}

function liveEntry(entry) {
  const api = window.chStudio;
  if (!api || !entry || entry.id !== api.getCurrentId()) return entry;
  let data;
  try { data = api.readForm(); } catch (err) { return entry; }
  return {
    ...entry,
    cliente: String(data.cliente || "").trim(),
    descripcion: String(data.descripcion || "").trim(),
    valor: String(data.valor || ""),
    fecha: String(data.fecha || ""),
    estado: data.estado || entry.estado,
    clienteId: String(data.clienteId || entry.clienteId || ""),
    data
  };
}

function clientQuotes(clientId) {
  if (!clientId) return [];
  return window.chStudio.getHistory().filter((entry) => quoteClientId(entry) === clientId);
}

function migrateQuotes() {
  const api = window.chStudio;
  const history = api.getHistory();
  let changed = false;
  history.forEach((entry) => {
    const estado = quoteState(entry);
    if (entry.estado !== estado || (entry.data && entry.data.estado !== estado)) {
      entry.estado = estado;
      if (entry.data) entry.data.estado = estado;
      changed = true;
    }
    const linked = quoteClientId(entry);
    if (linked) {
      if (entry.clienteId !== linked) {
        entry.clienteId = linked;
        changed = true;
      }
      return;
    }
    if (entry.clienteBorrado || (entry.data && entry.data.clienteBorrado)) return;
    const nombre = String(entry.cliente || (entry.data && entry.data.cliente) || "").trim();
    const telefono = String((entry.data && entry.data.telefono) || "").trim();
    if (!nombre) return;
    let client = findClient(nombre, telefono);
    if (!client) {
      client = {
        id: crypto.randomUUID(),
        nombre,
        marca: "",
        telefono,
        correo: "",
        notas: "",
        updatedAt: new Date().toISOString()
      };
      clients.push(client);
    } else if (!String(client.telefono || "").trim() && telefono) {
      client.telefono = telefono;
      client.updatedAt = new Date().toISOString();
    }
    entry.clienteId = client.id;
    if (entry.data) entry.data.clienteId = client.id;
    changed = true;
  });
  if (changed) api.setHistory(history);
  return changed;
}

function renderPicker() {
  const select = document.getElementById("cliente-pick");
  if (!select) return;
  const current = select.value;
  const options = [`<option value="">Sin vincular</option>`];
  clients.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).forEach((client) => {
    const extra = client.marca ? " · " + client.marca : "";
    options.push(`<option value="${esc(client.id)}">${esc(client.nombre + extra)}</option>`);
  });
  select.innerHTML = options.join("");
  if ([...select.options].some((option) => option.value === current)) select.value = current;
}

function restoreLink() {
  const api = window.chStudio;
  const entry = api.getHistory().find((item) => item.id === api.getCurrentId());
  if (!entry) return;
  const pick = document.getElementById("cliente-pick");
  const id = quoteClientId(entry);
  if (pick && [...pick.options].some((option) => option.value === id)) pick.value = id;
  const estado = document.querySelector("[name=estado]");
  if (estado) estado.value = quoteState(entry);
}

async function writeClientsDrive() {
  if (!window.chstudio) return { ok: true };
  const status = await window.chstudio.driveStatus();
  if (!status.google) return { ok: true };
  return window.chstudio.writeClients(clients);
}

async function persistClients() {
  try { localStorage.setItem(CLIENTS_KEY, JSON.stringify(clients)); } catch (err) { /* ignore quota */ }
  clearTimeout(clientTimer);
  clientTimer = setTimeout(() => { writeClientsDrive(); }, 400);
}

function statusOptions(selected) {
  return NEGOCIACION.map((estado) => `<option${estado === selected ? " selected" : ""}>${esc(estado)}</option>`).join("");
}

function visibleClients() {
  const query = document.getElementById("crm-search").value.trim().toLowerCase();
  const status = document.getElementById("crm-status").value;
  return clients.filter((client) => {
    const quotes = clientQuotes(client.id);
    const blob = [client.nombre, client.marca, client.telefono, client.correo, client.notas]
      .concat(quotes.map((entry) => entry.descripcion || ""))
      .join(" ")
      .toLowerCase();
    if (query && !blob.includes(query)) return false;
    if (status && !quotes.some((entry) => quoteState(entry) === status)) return false;
    return true;
  }).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

function shownQuotes(client) {
  const status = document.getElementById("crm-status").value;
  return clientQuotes(client.id)
    .filter((entry) => !status || quoteState(entry) === status)
    .sort((a, b) => quoteIso(b).localeCompare(quoteIso(a)) || String(b.savedAt).localeCompare(String(a.savedAt)));
}

function moneyLabel(quotes) {
  const known = quotes.filter((entry) => window.chQuote.totals(entry).known);
  if (!known.length) return "Sin precio";
  const total = known.reduce((sum, entry) => sum + window.chQuote.totals(entry).cliente, 0);
  return window.chStudio.formatCop(total);
}

function renderCrm() {
  const list = document.getElementById("crm-list");
  const detail = document.getElementById("crm-detail");
  if (!list || !detail) return;
  const rows = visibleClients();
  if (!rows.length) {
    list.innerHTML = `<p class="history-empty">No hay clientes con ese filtro. Crea uno desde la cotización o quita la búsqueda.</p>`;
  } else {
    list.innerHTML = rows.map((client) => {
      const quotes = clientQuotes(client.id);
      const latest = quotes.slice().sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)))[0];
      const lastIso = quotes.map(quoteIso).filter(Boolean).sort().pop();
      const count = quotes.length === 1 ? "1 cotización" : quotes.length + " cotizaciones";
      const estado = latest ? quoteState(latest) : "";
      return `<button class="client-card${client.id === selectedClientId ? " is-on" : ""}" type="button" data-client="${esc(client.id)}">
        <strong data-card-name>${esc(client.nombre)}</strong>
        <span>${esc([client.marca, client.telefono].filter(Boolean).join(" · ") || "Sin marca ni teléfono")}</span>
        <span>${esc(count)} · ${esc(moneyLabel(quotes))}${lastIso ? " · " + esc(formatFecha(lastIso)) : ""}</span>
        ${estado ? `<em class="status-pill" data-status="${esc(estado)}">${esc(estado)}</em>` : ""}
      </button>`;
    }).join("");
  }

  const client = clients.find((item) => item.id === selectedClientId);
  if (!client) {
    detail.hidden = true;
    detail.innerHTML = "";
    return;
  }
  const status = document.getElementById("crm-status").value;
  const quotes = shownQuotes(client);
  const quoteHtml = quotes.length
    ? quotes.map((entry) => {
      const totals = window.chQuote.totals(entry);
      const price = totals.known ? window.chStudio.formatCop(totals.cliente) : (entry.valor || "Sin precio");
      const title = entry.descripcion || "Sin descripción";
      const when = formatFecha(quoteIso(entry));
      return `<article class="crm-quote">
        <div>
          <strong>${esc(title)}</strong>
          <span class="muted-line">${esc([when, price].filter(Boolean).join(" · "))}</span>
        </div>
        <label class="field"><span>Estado</span>
          <select data-crm-status data-quote="${esc(entry.id)}">${statusOptions(quoteState(entry))}</select>
        </label>
        <div class="crm-actions">
          <button class="btn-ghost" type="button" data-crm-open data-quote="${esc(entry.id)}">Abrir</button>
          <button class="btn-ghost" type="button" data-crm-copy data-quote="${esc(entry.id)}">Duplicar</button>
          <button class="btn-whatsapp" type="button" data-crm-wa data-quote="${esc(entry.id)}">WhatsApp</button>
        </div>
      </article>`;
    }).join("")
    : `<p class="history-empty">${status ? "Este cliente no tiene cotizaciones en ese estado." : "Todavía no hay cotizaciones vinculadas."}</p>`;

  detail.hidden = false;
  detail.innerHTML = `<div class="client-file">
    <h2>Ficha</h2>
    <label class="field"><span>Nombre</span><input type="text" data-client-field="nombre" value="${esc(client.nombre)}"></label>
    <label class="field"><span>Marca o empresa</span><input type="text" data-client-field="marca" value="${esc(client.marca || "")}"></label>
    <div class="row-2">
      <label class="field"><span>Teléfono / WhatsApp</span><input type="tel" data-client-field="telefono" value="${esc(client.telefono || "")}"></label>
      <label class="field"><span>Correo</span><input type="email" data-client-field="correo" value="${esc(client.correo || "")}"></label>
    </div>
    <label class="field"><span>Notas</span><textarea data-client-field="notas">${esc(client.notas || "")}</textarea></label>
    <div class="file-actions">
      <button class="btn-whatsapp" type="button" data-client-share>Compartir datos</button>
      <button class="btn-ghost" type="button" data-client-delete>Borrar cliente</button>
    </div>
    <p class="muted-line">${esc(clientQuotes(client.id).length === 1 ? "1 cotización vinculada" : clientQuotes(client.id).length + " cotizaciones vinculadas")} · ${esc(moneyLabel(clientQuotes(client.id)))}</p>
    <h2>Cotizaciones</h2>
    <div class="crm-quotes">${quoteHtml}</div>
  </div>`;
}

function ensureOpenEntry() {
  const api = window.chStudio;
  render();
  const data = api.readForm();
  data.estado = quoteState({ estado: data.estado });
  const history = api.getHistory();
  let entry = history.find((item) => item.id === api.getCurrentId());
  if (!entry) {
    const has = [data.cliente, data.descripcion, data.valor].some((value) => String(value || "").trim());
    if (!has && !data.clienteId) return null;
    entry = api.makeEntry(data, "");
    history.unshift(entry);
    api.setCurrentId(entry.id);
  }
  entry.estado = data.estado;
  entry.clienteId = String(data.clienteId || "");
  if (entry.clienteId) entry.clienteBorrado = false;
  entry.cliente = String(data.cliente || "").trim();
  entry.descripcion = String(data.descripcion || "").trim();
  const totals = api.computeTotals(data);
  entry.valor = totals.known ? api.formatCop(totals.cliente) : String(data.valor || "").trim();
  entry.fecha = String(data.fecha || "");
  entry.data = api.snapshot(data);
  entry.data.estado = entry.estado;
  entry.data.clienteId = entry.clienteId;
  if (entry.clienteBorrado) entry.data.clienteBorrado = true;
  api.setHistory(history);
  return entry;
}

async function linkSelected() {
  const id = document.getElementById("cliente-pick").value;
  const client = clients.find((item) => item.id === id);
  if (client) {
    const nombre = document.querySelector("[name=cliente]");
    const tel = document.querySelector("[name=telefono]");
    if (!nombre.value.trim()) nombre.value = client.nombre;
    if (!tel.value.trim() && client.telefono) tel.value = client.telefono;
  }
  const entry = ensureOpenEntry();
  if (entry) await window.chStudio.persistHistory();
  renderCrm();
}

async function createFromQuote() {
  const api = window.chStudio;
  const data = api.readForm();
  const nombre = String(data.cliente || "").trim();
  if (!nombre) {
    api.setStatus("Escribe el nombre del cliente para guardarlo.", "error");
    return;
  }
  let client = findClient(nombre, data.telefono);
  if (!client) {
    client = {
      id: crypto.randomUUID(),
      nombre,
      marca: "",
      telefono: String(data.telefono || "").trim(),
      correo: "",
      notas: "",
      updatedAt: new Date().toISOString()
    };
    clients.push(client);
    await persistClients();
  }
  renderPicker();
  document.getElementById("cliente-pick").value = client.id;
  selectedClientId = client.id;
  await linkSelected();
  api.setStatus("Cliente vinculado a esta cotización.", "ok");
}

function openQuote(id) {
  const api = window.chStudio;
  const entry = api.getHistory().find((item) => item.id === id);
  if (!entry || !entry.data) return;
  api.setCurrentId(id);
  api.applyData(entry.data);
  const estado = document.querySelector("[name=estado]");
  if (estado) estado.value = quoteState(entry);
  const pick = document.getElementById("cliente-pick");
  const linked = quoteClientId(entry);
  if (pick && [...pick.options].some((option) => option.value === linked)) pick.value = linked;
  api.showView("quote");
}

async function duplicateQuote(id) {
  const api = window.chStudio;
  const entry = api.getHistory().find((item) => item.id === id);
  if (!entry || !entry.data) return;
  const data = api.snapshot(entry.data);
  data.estado = "Borrador";
  data.clienteId = quoteClientId(entry);
  const copy = api.makeEntry(data, "");
  copy.estado = "Borrador";
  copy.clienteId = data.clienteId;
  copy.data.estado = "Borrador";
  copy.data.clienteId = data.clienteId;
  const history = api.getHistory();
  history.unshift(copy);
  api.setHistory(history);
  api.setCurrentId(copy.id);
  api.applyData(copy.data);
  const pick = document.getElementById("cliente-pick");
  if (pick && [...pick.options].some((option) => option.value === copy.clienteId)) pick.value = copy.clienteId;
  api.showView("quote");
  await api.persistHistory();
  api.setStatus("Cotización duplicada como borrador.", "ok");
}

function clientShareText(client) {
  const lines = [client.nombre || "Cliente"];
  if (client.marca) lines.push("Marca: " + client.marca);
  if (client.telefono) lines.push("Teléfono: " + client.telefono);
  if (client.correo) lines.push("Correo: " + client.correo);
  if (client.notas) lines.push("Notas: " + client.notas);
  const quotes = clientQuotes(client.id);
  if (quotes.length) {
    lines.push("", "Cotizaciones:");
    quotes.forEach((entry) => {
      const totals = window.chQuote.totals(entry);
      const price = totals.known ? window.chStudio.formatCop(totals.cliente) : (entry.valor || "Sin precio");
      const when = formatFecha(quoteIso(entry));
      lines.push("• " + [entry.descripcion || "Sin descripción", when, price, quoteState(entry)].filter(Boolean).join(" · "));
    });
  }
  return lines.join("\n");
}

async function shareClient(id) {
  const client = clients.find((item) => item.id === id);
  if (!client) return;
  const api = window.chStudio;
  const text = clientShareText(client);
  if (navigator.share) {
    try {
      await navigator.share({ title: client.nombre || "Cliente", text });
      api.setStatus("Datos de " + (client.nombre || "el cliente") + " listos para compartir.", "ok");
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }
  const opened = await api.openUrl("https://wa.me/?text=" + encodeURIComponent(text));
  api.setStatus(
    opened.ok ? "WhatsApp se abrió con los datos del cliente." : (opened.message || "No se pudo compartir."),
    opened.ok ? "ok" : "error"
  );
}

async function deleteClient(id) {
  const client = clients.find((item) => item.id === id);
  if (!client) return;
  const quotes = clientQuotes(id);
  const extra = quotes.length
    ? " Las cotizaciones siguen en el historial y no vuelven a crear este cliente."
    : "";
  if (!window.confirm("¿Borrar a " + client.nombre + "?" + extra)) return;
  const api = window.chStudio;
  const history = api.getHistory();
  let changed = false;
  history.forEach((entry) => {
    if (quoteClientId(entry) !== id) return;
    entry.clienteId = "";
    entry.clienteBorrado = true;
    if (entry.data) {
      entry.data.clienteId = "";
      entry.data.clienteBorrado = true;
    }
    changed = true;
  });
  if (changed) {
    api.setHistory(history);
    await api.persistHistory();
  }
  clients = clients.filter((item) => item.id !== id);
  if (selectedClientId === id) selectedClientId = "";
  suppressClientLink = true;
  renderPicker();
  const pick = document.getElementById("cliente-pick");
  if (pick && pick.value === id) pick.value = "";
  suppressClientLink = false;
  await persistClients();
  renderCrm();
  try { if (window.chDash) window.chDash.refresh(); } catch (err) { /* el tablero se actualiza al abrirlo */ }
  api.setStatus(client.nombre + " salió de Clientes. Las cotizaciones siguen en el historial.", "ok");
}

async function followWhatsApp(id) {
  const api = window.chStudio;
  const entry = api.getHistory().find((item) => item.id === id);
  if (!entry) return;
  const client = clients.find((item) => item.id === quoteClientId(entry));
  const phone = api.whatsappPhone((entry.data && entry.data.telefono) || (client && client.telefono) || "");
  const nombre = String(entry.cliente || (client && client.nombre) || "").trim();
  const descripcion = String(entry.descripcion || "").trim();
  const totals = window.chQuote.totals(entry);
  const valor = totals.known ? api.formatCop(totals.cliente) : String(entry.valor || "").trim();
  const lines = ["Hola, te escribo de CH Studio para hacer seguimiento a tu cotización.", ""];
  if (nombre) lines.push("Cliente: " + nombre);
  if (descripcion) lines.push("Servicio: " + descripcion);
  if (valor) lines.push("Valor: " + valor);
  lines.push("", "Quedo atento a tus comentarios.");
  const text = encodeURIComponent(lines.join("\n"));
  const url = phone ? "https://wa.me/" + phone + "?text=" + text : "https://wa.me/?text=" + text;
  const opened = await api.openUrl(url);
  api.setStatus(
    opened.ok ? "WhatsApp se abrió con el seguimiento listo para enviar." : (opened.message || "No se pudo abrir WhatsApp."),
    opened.ok ? "ok" : "error"
  );
}

async function syncDrive() {
  if (!window.chstudio) return;
  const remote = await window.chstudio.readClients();
  if (remote.length) clients = mergeClients(clients, remote);
  const changed = migrateQuotes();
  try { localStorage.setItem(CLIENTS_KEY, JSON.stringify(clients)); } catch (err) { /* ignore quota */ }
  if (changed) await window.chStudio.persistHistory();
  await writeClientsDrive();
  renderPicker();
  renderCrm();
}

async function bootCrm(event) {
  if (crmStarted) return;
  crmStarted = true;
  const detail = (event && event.detail) || window.chStudioReady || {};
  const folderReady = Boolean(detail.folderReady);
  clients = loadClientsLocal();
  let remoteEmpty = true;
  if (window.chstudio && folderReady) {
    const remote = await window.chstudio.readClients();
    remoteEmpty = !remote.length;
    if (remote.length) clients = mergeClients(clients, remote);
  }
  const changed = migrateQuotes();
  try { localStorage.setItem(CLIENTS_KEY, JSON.stringify(clients)); } catch (err) { /* ignore quota */ }
  if (changed) await window.chStudio.persistHistory();
  if (window.chstudio && folderReady && (changed || remoteEmpty)) await writeClientsDrive();
  renderPicker();
  restoreLink();
  renderCrm();
  window.chCrm = {
    refresh() {
      renderPicker();
      renderCrm();
    },
    syncDrive
  };
}

document.getElementById("cliente-pick").addEventListener("change", () => {
  if (suppressClientLink) return;
  linkSelected();
});
document.getElementById("cliente-create").addEventListener("click", () => { createFromQuote(); });
document.querySelector("[name=estado]").addEventListener("change", async () => {
  const entry = ensureOpenEntry();
  if (entry) await window.chStudio.persistHistory();
});
document.getElementById("crm-search").addEventListener("input", renderCrm);
document.getElementById("crm-status").addEventListener("change", renderCrm);
document.getElementById("crm-list").addEventListener("click", (event) => {
  const card = event.target.closest("[data-client]");
  if (!card) return;
  selectedClientId = card.getAttribute("data-client");
  renderCrm();
});
document.getElementById("crm-detail").addEventListener("input", (event) => {
  const key = event.target.getAttribute("data-client-field");
  if (!key || !selectedClientId) return;
  const client = clients.find((item) => item.id === selectedClientId);
  if (!client) return;
  client[key] = event.target.value;
  client.updatedAt = new Date().toISOString();
  const cardName = document.querySelector(`#crm-list [data-client="${CSS.escape(selectedClientId)}"] [data-card-name]`);
  if (cardName && key === "nombre") cardName.textContent = client.nombre || "Sin nombre";
  persistClients();
});
document.getElementById("crm-detail").addEventListener("change", async (event) => {
  const select = event.target.closest("[data-crm-status]");
  if (!select) return;
  const entry = window.chStudio.getHistory().find((item) => item.id === select.getAttribute("data-quote"));
  if (!entry) return;
  const estado = quoteState({ estado: select.value });
  entry.estado = estado;
  if (entry.data) entry.data.estado = estado;
  entry.savedAt = new Date().toISOString();
  if (window.chStudio.getCurrentId() === entry.id) {
    const field = document.querySelector("[name=estado]");
    if (field) field.value = estado;
  }
  await window.chStudio.persistHistory();
});
document.getElementById("crm-detail").addEventListener("click", async (event) => {
  const open = event.target.closest("[data-crm-open]");
  const copy = event.target.closest("[data-crm-copy]");
  const wa = event.target.closest("[data-crm-wa]");
  const share = event.target.closest("[data-client-share]");
  const remove = event.target.closest("[data-client-delete]");
  if (open) openQuote(open.getAttribute("data-quote"));
  if (copy) await duplicateQuote(copy.getAttribute("data-quote"));
  if (wa) await followWhatsApp(wa.getAttribute("data-quote"));
  if (share && selectedClientId) await shareClient(selectedClientId);
  if (remove && selectedClientId) await deleteClient(selectedClientId);
});

if (window.chStudioReady) bootCrm();
window.addEventListener("chstudio-ready", bootCrm);
