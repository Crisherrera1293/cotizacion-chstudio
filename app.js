const MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const TERMINOS = [
  "El anticipo para reservar la fecha no es reembolsable, así garantizamos la disponibilidad del equipo de CH Studio en la fecha acordada",
  "La entrega se realizará únicamente cuando los pagos estén completos",
  "El cliente es responsable de descargar y resguardar el material dentro de los 90 días posteriores a la entrega digital",
  "CH Studio se reserva el derecho de usar algunas imágenes y clips con fines promocionales en portafolio, redes sociales y web, salvo pacto en contrario por escrito.",
  "Cualquier requerimiento adicional se cotiza por separado.",
  "Esta propuesta tiene una validez de 15 días calendario a partir de la fecha de emisión."
];

const STORAGE_KEY = "chstudio-cotizacion-v1";
const HISTORY_KEY = "chstudio-historial-v1";

const defaults = () => ({
  cliente: "",
  telefono: "",
  fecha: new Date().toISOString().slice(0, 10),
  descripcion: "",
  fechaServicio: "",
  horaServicio: "",
  tiempo: "",
  lugar: "",
  invitados: "",
  platos: "",
  equipo: "",
  cobertura: "",
  valorEtiqueta: "Valor total del paquete",
  valor: "",
  mostrarTotal: false,
  descuentoTipo: "porcentaje",
  descuento: "",
  direccion: "cra 1b #73-13",
  extras: [],
  entregables: [""],
  pagos: [""],
  responsabilidades: [],
  terminos: TERMINOS.slice(),
  correos: ["cristherreraph@gmail.com", "chstudiocali@gmail.com"],
  telefonos: ["3102128890"],
  servicios: [],
  clienteId: "",
  estado: "Borrador"
});

const example = () => ({
  cliente: "Susan Jimenez",
  telefono: "3023591793",
  fecha: "2025-10-03",
  descripcion: "Fotos de embarazo",
  fechaServicio: "",
  horaServicio: "por-definir",
  tiempo: "",
  lugar: "Cali",
  invitados: "",
  platos: "",
  equipo: "1 fotógrafo",
  cobertura: "",
  valorEtiqueta: "Valor total de las fotos",
  valor: "$260.000",
  mostrarTotal: true,
  descuentoTipo: "porcentaje",
  descuento: "",
  direccion: "cra 1b #73-13",
  extras: [],
  entregables: [
    "5 fotos fotos editadas, previamente seleccionadas por el cliente.",
    "Almacenamiento en nube por 90 días con link de descarga directa.",
    "Plazo de entrega: 5 días hábiles después de la selección de fotos."
  ],
  pagos: [
    "Reserva de fecha: $130.000 (no reembolsable).",
    "Saldo restante: $130.000 a más tardar el día de la sesión."
  ],
  responsabilidades: [],
  terminos: TERMINOS.slice(),
  correos: ["cristherreraph@gmail.com"],
  telefonos: ["3104137376", "3102128890"],
  clienteId: "",
  estado: "Borrador"
});

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatFecha(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return "";
  const mes = MESES[m - 1];
  return mes.charAt(0).toUpperCase() + mes.slice(1) + " " + d + " de " + y;
}

function formatHora(value) {
  if (!value || value === "por-definir") return "";
  const [h, min] = value.split(":").map(Number);
  if (Number.isNaN(h)) return "";
  const period = h < 12 ? "de la mañana" : h < 19 ? "de la tarde" : "de la noche";
  let hour12 = h % 12;
  if (hour12 === 0) hour12 = 12;
  const minutes = min ? ":" + String(min).padStart(2, "0") : ":00";
  return hour12 + minutes + " " + period;
}

function formatFechaHora(fecha, hora) {
  const fechaTxt = formatFecha(fecha);
  const horaTxt = formatHora(hora);
  if (!fechaTxt && (!hora || hora === "por-definir")) return hora === "por-definir" ? "Por definir" : "";
  if (fechaTxt && horaTxt) return fechaTxt + ", a partir de las " + horaTxt;
  if (fechaTxt && hora === "por-definir") return fechaTxt + ", hora por definir";
  if (fechaTxt) return fechaTxt;
  return "A partir de las " + horaTxt;
}

function listRow(kind, value) {
  if (kind === "extras") {
    const label = value && value.label ? value.label : "";
    const text = value && value.value ? value.value : "";
    return `<div class="extra-row">
      <input type="text" data-extra="label" placeholder="Etiqueta" value="${esc(label)}">
      <input type="text" data-extra="value" placeholder="Valor" value="${esc(text)}">
      <button class="icon-btn" type="button" data-remove aria-label="Quitar">×</button>
    </div>`;
  }
  return `<div class="list-row">
    <input type="text" value="${esc(value || "")}">
    <button class="icon-btn" type="button" data-remove aria-label="Quitar">×</button>
  </div>`;
}

function paintList(id, items, kind) {
  const el = document.getElementById(id);
  const rows = (items && items.length ? items : (kind === "optional" ? [] : [""]));
  el.innerHTML = rows.map((item) => listRow(id === "extras" ? "extras" : "text", item)).join("");
}

function readList(id) {
  const el = document.getElementById(id);
  if (id === "extras") {
    return [...el.querySelectorAll(".extra-row")].map((row) => ({
      label: row.querySelector("[data-extra=label]").value.trim(),
      value: row.querySelector("[data-extra=value]").value.trim()
    })).filter((row) => row.label || row.value);
  }
  return [...el.querySelectorAll("input")].map((input) => input.value.trim()).filter(Boolean);
}

function readForm() {
  const form = document.getElementById("form");
  const data = Object.fromEntries(new FormData(form).entries());
  data.extras = [...document.querySelectorAll("#extras .extra-row")].map((row) => ({
    label: row.querySelector("[data-extra=label]").value.trim(),
    value: row.querySelector("[data-extra=value]").value.trim()
  }));
  data.entregables = [...document.querySelectorAll("#entregables input")].map((input) => input.value.trim());
  data.pagos = [...document.querySelectorAll("#pagos input")].map((input) => input.value.trim());
  data.responsabilidades = [...document.querySelectorAll("#responsabilidades input")].map((input) => input.value.trim());
  data.terminos = [...document.querySelectorAll("#terminos input")].map((input) => input.value.trim());
  data.correos = [...document.querySelectorAll("#correos input")].map((input) => input.value.trim());
  data.telefonos = [...document.querySelectorAll("#telefonos input")].map((input) => input.value.trim());
  data.servicios = [...document.querySelectorAll("#servicios .service-row")].map((row) => ({
    nombre: row.querySelector("[data-service-name]").value.trim(),
    detalle: row.querySelector("[data-service-detail]").value.trim(),
    precio: priceFromInput(row.querySelector("[data-service-price]").value)
  }));
  data.mostrarTotal = Boolean(form.elements.mostrarTotal && form.elements.mostrarTotal.checked);
  return data;
}

function applyData(data) {
  if (data.descuentoTipo !== "pesos" && data.descuentoTipo !== "porcentaje") data.descuentoTipo = "porcentaje";
  if (data.descuento == null) data.descuento = "";
  const form = document.getElementById("form");
  for (const [key, value] of Object.entries(data)) {
    const field = form.elements[key];
    if (!field || !("value" in field) || field.type === "checkbox") continue;
    field.value = value ?? "";
  }
  const totalBox = form.elements.mostrarTotal;
  if (totalBox) totalBox.checked = packageTotalChecked(data);
  paintList("extras", data.extras && data.extras.length ? data.extras : [], "optional");
  paintList("entregables", data.entregables);
  paintList("pagos", data.pagos);
  paintList("responsabilidades", data.responsabilidades, "optional");
  paintList("terminos", data.terminos);
  paintList("correos", data.correos);
  paintList("telefonos", data.telefonos);
  paintServicios(data.servicios || []);
  render();
}

function serviceRow(item) {
  const nombre = item && item.nombre ? item.nombre : "";
  const detalle = item && item.detalle ? item.detalle : "";
  const hasPrice = item && item.precio !== undefined && item.precio !== null && item.precio !== "";
  const precio = hasPrice ? formatMiles(item.precio) : "";
  return `<div class="service-row">
    <input type="text" data-service-name placeholder="Nombre del servicio" value="${esc(nombre)}">
    <button class="icon-btn" type="button" data-remove aria-label="Quitar servicio">×</button>
    <label class="field service-price"><span>Precio <em class="hint">solo en esta cotización</em></span>
      <input type="text" data-service-price inputmode="numeric" placeholder="0" value="${esc(precio)}" autocomplete="off">
    </label>
    <textarea data-service-detail placeholder="Detalle para esta cotización">${esc(detalle)}</textarea>
  </div>`;
}

function paintServicios(items) {
  document.getElementById("servicios").innerHTML = (items || []).map((item) => serviceRow(item)).join("");
}

function filled(list) {
  return (list || []).map((item) => String(item || "").trim()).filter(Boolean);
}

function row(label, value) {
  const text = String(value || "").trim();
  if (!label || !text) return "";
  return `<p class="row"><span class="k">${esc(label)}:</span> ${esc(text)}</p>`;
}

function serviceItems(items) {
  return (items || []).map((item) => {
    const nombre = String(item && item.nombre || "").trim();
    const detalle = String(item && item.detalle || "").trim();
    const text = nombre && detalle ? nombre + ": " + detalle : (nombre || detalle);
    const price = servicePriceText(item);
    if (text && price) return text + " — " + price;
    return text || price;
  }).filter(Boolean);
}

function servicePriceText(item) {
  if (!item || item.precio === "" || item.precio == null) return "";
  return formatCop(item.precio);
}

function packageTotalChecked(data) {
  if (data.mostrarTotal === true || data.mostrarTotal === "on") return true;
  if (data.mostrarTotal === false || data.mostrarTotal === "false") return false;
  const hasLinePrice = (data.servicios || []).some((item) => item && item.precio !== "" && item.precio != null);
  if (hasLinePrice) return false;
  return /\d/.test(String(data.valor || ""));
}

function serviceTable(items) {
  const rows = (items || []).map((item) => {
    const nombre = String(item && item.nombre || "").trim();
    const detalle = String(item && item.detalle || "").trim();
    const price = servicePriceText(item);
    if (!nombre && !detalle && !price) return null;
    return { nombre, detalle, price };
  }).filter(Boolean);
  if (!rows.length) return "";
  const showPrice = rows.some((row) => row.price);
  const head = `<tr><th>Descripción</th>${showPrice ? `<th class="num">Valor</th>` : ""}</tr>`;
  const body = rows.map((row) => {
    const desc = [
      row.nombre ? `<strong>${esc(row.nombre)}</strong>` : "",
      row.detalle ? `<span class="detail">${esc(row.detalle)}</span>` : ""
    ].filter(Boolean).join("");
    const value = showPrice ? `<td class="num">${esc(row.price)}</td>` : "";
    return `<tr><td>${desc}</td>${value}</tr>`;
  }).join("");
  return `<table class="price-table"><thead>${head}</thead><tbody>${body}</tbody></table>`;
}

function bullets(items) {
  const list = filled(items);
  if (!list.length) return "";
  return `<ul>${list.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`;
}

const iconMail = `<svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 7 9-7"/></svg>`;
const iconPin = `<svg viewBox="0 0 24 24" fill="white" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6a2.5 2.5 0 0 1 0 5.5z"/></svg>`;
const iconPhone = `<svg viewBox="0 0 24 24" fill="white" aria-hidden="true"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 7a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.4 11.4 0 0 0 .57 3.6 1 1 0 0 1-.25 1l-2.22 2.2z"/></svg>`;

function parseMoney(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (!digits) return 0;
  return Number(digits);
}

function priceFromInput(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  return parseMoney(raw);
}

function parsePercent(value) {
  const cleaned = String(value ?? "").trim().replace("%", "").replace(/\s/g, "").replace(",", ".");
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(100, n);
}

function formatMiles(value) {
  return Math.round(Number(value) || 0).toLocaleString("es-CO");
}

function formatCop(value) {
  return "$" + formatMiles(value);
}

function formatPercent(value) {
  const n = parsePercent(value);
  if (!n) return "";
  return String(Math.round(n * 100) / 100).replace(".", ",");
}

function marginLabel(amount) {
  const n = parseMoney(amount);
  const empresa = Math.round(n * 0.3);
  return "Empresa 30% " + formatCop(empresa) + " · Fotógrafo 70% " + formatCop(n - empresa);
}

function hasPricedServices(servicios) {
  const list = servicios || [];
  if (!list.length) return false;
  return list.every((item) => item.precio !== "" && item.precio !== undefined && item.precio !== null);
}

function discountOf(subtotal, data) {
  let descuento = 0;
  if (data.descuentoTipo === "pesos") descuento = Math.min(subtotal, parseMoney(data.descuento));
  else descuento = Math.round(subtotal * parsePercent(data.descuento) / 100);
  if (descuento < 0) descuento = 0;
  return { descuento, cliente: Math.max(0, subtotal - descuento) };
}

function computeTotals(data) {
  const priced = hasPricedServices(data.servicios);
  let subtotal = 0;
  let descuento = 0;
  let cliente = 0;
  let known = false;
  if (priced) {
    subtotal = (data.servicios || []).reduce((sum, item) => {
      return sum + (item.precio === "" || item.precio == null ? 0 : Number(item.precio) || 0);
    }, 0);
    known = true;
  } else if (/\d/.test(String(data.valor || ""))) {
    subtotal = parseMoney(data.valor);
    known = true;
  }
  if (known) {
    const cut = discountOf(subtotal, data);
    descuento = cut.descuento;
    cliente = cut.cliente;
  }
  const empresa = known ? Math.round(cliente * 0.3) : 0;
  const fotografo = known ? cliente - empresa : 0;
  return { priced, known, subtotal, descuento, cliente, empresa, fotografo };
}

function clientFacingValue(data) {
  const totals = computeTotals(data);
  if (totals.known) return formatCop(totals.cliente);
  return String(data.valor || "").trim();
}

function paintMargin(totals) {
  const set = (key, value) => {
    const el = document.querySelector(`[data-sum="${key}"]`);
    if (el) el.textContent = value;
  };
  document.getElementById("precio-note").hidden = !totals.known;
  const pending = (document.querySelectorAll("#servicios .service-row").length > 0) && !totals.priced;
  document.getElementById("precio-falta").hidden = !pending;
  const hint = document.querySelector("[data-valor-hint]");
  const showPackage = document.querySelector("[name=mostrarTotal]");
  if (hint) {
    if (showPackage && !showPackage.checked) hint.textContent = "no sale en el PDF";
    else if (!totals.priced && totals.descuento) hint.textContent = "antes del descuento";
    else hint.textContent = "lo ve el cliente";
  }
  if (totals.known) {
    set("subtotal", formatCop(totals.subtotal));
    set("descuento", totals.descuento ? "−" + formatCop(totals.descuento) : formatCop(0));
  }
  if (!totals.known) {
    set("cliente", "—");
    set("empresa", "—");
    set("fotografo", "—");
    return;
  }
  set("cliente", formatCop(totals.cliente));
  set("empresa", formatCop(totals.empresa));
  set("fotografo", formatCop(totals.fotografo));
}

function syncDiscountField() {
  const tipo = document.querySelector("[name=descuentoTipo]");
  const input = document.querySelector("[name=descuento]");
  if (!tipo || !input) return;
  const pesos = tipo.value === "pesos";
  input.placeholder = pesos ? "50000" : "10";
  input.inputMode = pesos ? "numeric" : "decimal";
}

function syncQuotePrice(data) {
  syncDiscountField();
  const valor = document.querySelector("#form [name=valor]");
  if (valor.readOnly && !hasPricedServices(data.servicios)) {
    const partial = (data.servicios || []).reduce((sum, item) => {
      if (item.precio === "" || item.precio == null) return sum;
      return sum + (Number(item.precio) || 0);
    }, 0);
    if (partial) valor.value = formatCop(partial);
    else {
      const discountInput = document.querySelector("[name=descuento]");
      if (discountInput) discountInput.value = "";
      data.descuento = "";
    }
    data.valor = valor.value;
  }
  const totals = computeTotals(data);
  paintMargin(totals);
  if (!totals.priced) {
    valor.readOnly = false;
    valor.classList.remove("is-locked");
    return data;
  }
  const text = formatCop(totals.cliente);
  valor.value = text;
  valor.readOnly = true;
  valor.classList.add("is-locked");
  data.valor = text;
  return data;
}

function render() {
  const data = syncQuotePrice(readForm());
  const fecha = formatFecha(data.fecha);
  const entregables = filled(data.entregables);
  const pagos = filled(data.pagos);
  const responsabilidades = filled(data.responsabilidades);
  const terminos = filled(data.terminos);
  const correos = filled(data.correos);
  const telefonos = filled(data.telefonos);
  const extras = (data.extras || []).filter((item) => item.label && item.value);

  const service = [
    row("Descripción del servicio", data.descripcion),
    serviceTable(data.servicios),
    row("Fecha y hora", formatFechaHora(data.fechaServicio, data.horaServicio)),
    row("Tiempo estimado", data.tiempo),
    row("Lugar", data.lugar),
    row("Cantidad de invitados", data.invitados),
    row("Cantidad de platos", data.platos),
    row("Equipo humano", data.equipo),
    row("Cobertura", data.cobertura),
    extras.map((item) => row(item.label.replace(/:$/, ""), item.value)).join(""),
    entregables.length ? `<p class="row"><span class="k">Entregables:</span></p>${bullets(entregables)}` : ""
  ].join("");

  const totals = computeTotals(data);
  const clientPrice = totals.known ? formatCop(totals.cliente) : data.valor;
  const showTotal = data.mostrarTotal && String(clientPrice || "").trim();
  const invest = [
    showTotal && totals.descuento ? row("Subtotal", formatCop(totals.subtotal)) : "",
    showTotal && totals.descuento ? row("Descuento", "−" + formatCop(totals.descuento)) : "",
    showTotal ? row(data.valorEtiqueta || "Valor total del paquete", clientPrice) : "",
    pagos.length ? `<p class="row"><span class="k">Condiciones de pago:</span></p>${bullets(pagos)}` : ""
  ].join("");

  const phonesHtml = telefonos.length
    ? `<div class="phones">${telefonos.map((tel) => `<div class="contact-line">${iconPhone}<span>${esc(tel)}</span></div>`).join("")}</div>`
    : "";

  const addressHtml = data.direccion.trim()
    ? `<div class="contact-line addr">${iconPin}<span>${esc(data.direccion.trim())}</span></div>`
    : "";

  document.getElementById("sheet").innerHTML = `
    <div class="sheet-main">
      <img class="logo" src="assets/logo.png" alt="CH Studio">
      <div class="client">
        <p><strong>Cliente:</strong> ${esc(data.cliente.trim())}</p>
        <p><strong>Teléfono:</strong> ${esc(data.telefono.trim())}</p>
        <p><strong>Fecha:</strong> ${esc(fecha)}</p>
      </div>
      <h2 class="doc-title">Cotización</h2>
      <div class="service">${service}</div>
      ${invest.trim() ? `<h2 class="section-title">Inversión</h2><div class="invest">${invest}</div>` : ""}
      ${responsabilidades.length ? `<h2 class="section-title">Responsabilidades del cliente</h2>${bullets(responsabilidades)}` : ""}
      <div class="spacer"></div>
      ${terminos.length ? `<section class="terms"><h2>Términos y condiciones</h2>${bullets(terminos)}</section>` : ""}
    </div>
    <footer class="foot">
      <img class="foot-mark" src="assets/footer-ch.png" alt="">
      <div class="foot-contact">
        <h3>CONTACTO:</h3>
        <div class="contact-grid">
          <div>
            ${correos.length ? `<div class="contact-line">${iconMail}<div class="emails">${correos.map(esc).join("<br>")}</div></div>` : ""}
            ${addressHtml}
          </div>
          ${phonesHtml}
        </div>
      </div>
    </footer>`;

  const nombre = data.cliente.trim();
  document.title = nombre ? `Cotización CH Studio - ${nombre}` : "Cotización CH Studio";
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (err) { /* ignore quota */ }
}

document.getElementById("form").addEventListener("input", render);
document.getElementById("form").addEventListener("change", render);
document.getElementById("form").addEventListener("focusout", (event) => {
  const input = event.target;
  if (input.matches("[data-service-price]")) {
    if (!input.value.trim()) return;
    input.value = formatMiles(parseMoney(input.value));
    return;
  }
  if (input.name !== "descuento") return;
  if (!input.value.trim()) return;
  const tipo = document.querySelector("[name=descuentoTipo]").value;
  input.value = tipo === "pesos" ? formatMiles(parseMoney(input.value)) : formatPercent(input.value);
  render();
});

document.getElementById("form").addEventListener("click", (event) => {
  const remove = event.target.closest("[data-remove]");
  if (remove) {
    const rowEl = remove.closest(".list-row, .extra-row, .service-row");
    if (!rowEl) return;
    const list = rowEl.parentElement;
    rowEl.remove();
    if (!list.children.length && list.id !== "extras" && list.id !== "responsabilidades" && list.id !== "servicios") {
      list.insertAdjacentHTML("beforeend", listRow("text", ""));
    }
    render();
    return;
  }
  const add = event.target.closest("[data-add]");
  if (add) {
    const id = add.getAttribute("data-add");
    document.getElementById(id).insertAdjacentHTML("beforeend", listRow(id === "extras" ? "extras" : "text", ""));
    const inputs = document.getElementById(id).querySelectorAll("input");
    inputs[inputs.length - (id === "extras" ? 2 : 1)].focus();
  }
});

let history = [];
let currentId = null;

function snapshot(data) {
  return JSON.parse(JSON.stringify(data));
}

function pdfFileName(data) {
  const cliente = String(data.cliente || "").trim() || "Sin cliente";
  const fecha = String(data.fecha || "").trim() || new Date().toISOString().slice(0, 10);
  return ("Cotización " + cliente + " " + fecha + ".pdf").replace(/[<>:"/\\|?*\u0000-\u001F]/g, "").replace(/\s+/g, " ").trim();
}

function formatSavedAt(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const mes = MESES[date.getMonth()].slice(0, 3);
  const hour = date.getHours();
  const minute = String(date.getMinutes()).padStart(2, "0");
  const period = hour < 12 ? "a. m." : "p. m.";
  const hour12 = hour % 12 || 12;
  return date.getDate() + " " + mes + ". " + date.getFullYear() + ", " + hour12 + ":" + minute + " " + period;
}

function setStatus(text, kind) {
  const status = document.getElementById("history-status");
  status.textContent = text;
  status.classList.toggle("is-ok", kind === "ok");
  status.classList.toggle("is-error", kind === "error");
}

function mergeHistory(localItems, driveItems) {
  const map = new Map();
  for (const item of [...localItems, ...driveItems]) {
    if (!item || !item.id) continue;
    const prev = map.get(item.id);
    if (!prev || String(item.savedAt) > String(prev.savedAt)) map.set(item.id, item);
  }
  return [...map.values()].sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
}

function sameQuote(a, b) {
  if (!a || !b) return false;
  return ["cliente", "telefono", "descripcion", "valor", "fecha", "fechaServicio", "lugar"].every((key) => {
    return String(a[key] || "") === String(b[key] || "");
  });
}

function makeEntry(data, fileName) {
  const copy = snapshot(data);
  return {
    id: crypto.randomUUID(),
    savedAt: new Date().toISOString(),
    cliente: String(copy.cliente || "").trim(),
    descripcion: String(copy.descripcion || "").trim(),
    valor: clientFacingValue(copy),
    fecha: String(copy.fecha || ""),
    fileName: fileName || "",
    data: copy
  };
}

function renderHistory() {
  const list = document.getElementById("history-list");
  if (!history.length) {
    list.innerHTML = `<p class="history-empty">Todavía no hay cotizaciones guardadas.</p>`;
    return;
  }
  list.innerHTML = history.map((entry) => {
    const title = entry.cliente || "Sin cliente";
    const subtitle = [entry.descripcion || "Sin descripción", entry.valor, formatFecha(entry.fecha)].filter(Boolean).join(" · ");
    const where = entry.fileId ? "PDF en Drive · " + formatSavedAt(entry.savedAt) : "Sin PDF en Drive · " + formatSavedAt(entry.savedAt);
    const pdfButton = entry.fileId && window.chstudio
      ? `<button class="icon-btn history-pdf" type="button" data-pdf aria-label="Abrir PDF">PDF</button>`
      : `<span></span>`;
    return `<article class="history-item${entry.id === currentId ? " is-current" : ""}" data-id="${esc(entry.id)}">
      <button class="history-open" type="button">
        <strong>${esc(title)}</strong>
        <span>${esc(subtitle)}</span>
        <span>${esc(where)}</span>
      </button>
      ${pdfButton}
      <button class="icon-btn" type="button" data-delete aria-label="Quitar del historial">×</button>
    </article>`;
  }).join("");
}

async function persistHistory() {
  history.forEach((entry) => {
    const totals = computeTotals(entry.data || {});
    if (totals.known) entry.totales = totals;
  });
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch (err) { /* ignore quota */ }
  let drive = { ok: true };
  if (window.chstudio) {
    const status = await window.chstudio.driveStatus();
    if (status.google) drive = await window.chstudio.writeHistory(history);
  }
  renderHistory();
  try { if (window.chCrm) window.chCrm.refresh(); } catch (err) { /* la ficha se vuelve a pintar al abrir Clientes */ }
  try { if (window.chDash) window.chDash.refresh(); } catch (err) { /* el tablero se vuelve a pintar al abrir Ingresos */ }
  return drive;
}

function rememberDraft(data) {
  const hasContent = [data.cliente, data.descripcion, data.valor].some((value) => String(value || "").trim());
  if (!hasContent || history.length) return;
  const entry = makeEntry(data, "");
  history = [entry];
  currentId = entry.id;
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch (err) { /* ignore quota */ }
}

async function saveQuote() {
  render();
  const data = readForm();
  let entry = history.find((item) => item.id === currentId);
  if (!entry) {
    entry = makeEntry(data, "");
    currentId = entry.id;
    history.unshift(entry);
  }
  const desiredName = pdfFileName(data);
  entry.savedAt = new Date().toISOString();
  entry.cliente = String(data.cliente || "").trim();
  entry.descripcion = String(data.descripcion || "").trim();
  entry.valor = clientFacingValue(data);
  entry.fecha = String(data.fecha || "");
  entry.data = snapshot(data);
  entry.estado = ["Borrador", "Enviada", "En negociación", "Aprobada", "Rechazada"].includes(data.estado) ? data.estado : (entry.estado || "Borrador");
  entry.clienteId = String(data.clienteId || "");
  if (entry.clienteId) entry.clienteBorrado = false;
  entry.data.estado = entry.estado;
  entry.data.clienteId = entry.clienteId;
  if (entry.clienteBorrado) entry.data.clienteBorrado = true;
  history = [entry, ...history.filter((item) => item.id !== entry.id)];

  if (!window.chstudio) {
    await persistHistory();
    setStatus("Cotización guardada en el historial de este navegador.", "ok");
    window.print();
    return;
  }

  const previousId = entry.fileId || "";
  const result = await window.chstudio.savePdf({
    fileName: desiredName,
    fileId: previousId
  });
  if (!result.ok) {
    await persistHistory();
    setStatus(result.message || "No se pudo guardar el PDF en Drive. Pulsa Conectar Google e inicia sesión con chstudiocali@gmail.com.", "error");
    return;
  }
  if (previousId && result.fileId && previousId !== result.fileId) {
    await window.chstudio.deletePdf(previousId);
  }
  entry.fileName = result.fileName;
  entry.fileId = result.fileId;
  const saved = await persistHistory();
  if (!saved.ok) {
    setStatus("El PDF se guardó en Drive, pero no se pudo actualizar la hoja CRM.", "error");
    return;
  }
  setStatus("PDF guardado en el Drive de chstudiocali@gmail.com: " + result.fileName, "ok");
}

async function openHistory(id) {
  const entry = history.find((item) => item.id === id);
  if (!entry || !entry.data) return;
  currentId = entry.id;
  applyData(entry.data);
  renderHistory();
}

async function openHistoryPdf(id) {
  const entry = history.find((item) => item.id === id);
  if (!entry || !entry.fileId || !window.chstudio) return;
  const result = await window.chstudio.openPdf(entry.fileId);
  if (!result.ok) setStatus(result.message || "No se pudo abrir el PDF.", "error");
}

async function removeHistory(id) {
  const entry = history.find((item) => item.id === id);
  if (!entry) return;
  const hasPdf = Boolean(entry.fileId);
  const message = hasPdf
    ? "¿Quitar esta cotización del historial y borrar su PDF de Drive?"
    : "¿Quitar esta cotización del historial?";
  if (!window.confirm(message)) return;
  if (hasPdf && window.chstudio) {
    const result = await window.chstudio.deletePdf(entry.fileId);
    if (!result.ok) {
      setStatus(result.message || "No se pudo borrar el PDF.", "error");
      return;
    }
  }
  history = history.filter((item) => item.id !== id);
  if (currentId === id) currentId = null;
  await persistHistory();
  setStatus(hasPdf ? "Cotización y PDF eliminados." : "Cotización quitada del historial.", "ok");
}

function whatsappPhone(value) {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 10) digits = "57" + digits;
  if (digits.length < 11 || digits.length > 15) return "";
  return digits;
}

function whatsappMessage(data) {
  const lines = ["Hola, te comparto la cotización de CH Studio.", ""];
  const cliente = String(data.cliente || "").trim();
  const descripcion = String(data.descripcion || "").trim();
  const lugar = String(data.lugar || "").trim();
  const totals = computeTotals(data);
  const valor = totals.known ? formatCop(totals.cliente) : String(data.valor || "").trim();
  const cuando = formatFechaHora(data.fechaServicio, data.horaServicio);
  if (cliente) lines.push("Cliente: " + cliente);
  if (descripcion) lines.push("Servicio: " + descripcion);
  const servicios = serviceItems(data.servicios);
  if (servicios.length) {
    lines.push("", "Servicios:");
    servicios.forEach((item) => lines.push("• " + item));
  }
  if (cuando) lines.push("Fecha y hora: " + cuando);
  if (lugar) lines.push("Lugar: " + lugar);
  if (data.mostrarTotal && totals.descuento) {
    lines.push("Subtotal: " + formatCop(totals.subtotal));
    lines.push("Descuento: −" + formatCop(totals.descuento));
  }
  if (data.mostrarTotal && valor) lines.push((String(data.valorEtiqueta || "Valor").replace(/:$/, "")) + ": " + valor);
  const pagos = filled(data.pagos);
  if (pagos.length) {
    lines.push("", "Condiciones de pago:");
    pagos.forEach((item) => lines.push("• " + item));
  }
  lines.push("", "Quedo atento a tus comentarios.");
  return lines.join("\n");
}

async function openUrl(url) {
  if (window.chstudio) {
    const result = await window.chstudio.openExternal(url);
    if (!result.ok) return { ok: false, message: result.message || "No se pudo abrir el enlace." };
    return { ok: true };
  }
  const opened = window.open(url, "_blank", "noopener");
  if (!opened) return { ok: false, message: "El navegador bloqueó la ventana. Permite ventanas emergentes para este sitio." };
  return { ok: true };
}

function loadHtml2Canvas() {
  if (window.html2canvas) return Promise.resolve(window.html2canvas);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "html2canvas.min.js";
    script.onload = () => resolve(window.html2canvas);
    script.onerror = () => reject(new Error("No se pudo preparar la imagen del PDF."));
    document.head.appendChild(script);
  });
}

function dataUrlToBytes(dataUrl) {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function concatBytes(parts) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  parts.forEach((part) => {
    out.set(part, offset);
    offset += part.length;
  });
  return out;
}

function buildPdf(pages) {
  const enc = new TextEncoder();
  const chunks = [];
  const offsets = [];
  let length = 0;
  function append(bytes) {
    chunks.push(bytes);
    length += bytes.length;
  }
  function appendText(value) { append(enc.encode(value)); }
  function startObject(number) {
    offsets[number] = length;
    appendText(number + " 0 obj\n");
  }
  function endObject() { appendText("endobj\n"); }

  appendText("%PDF-1.4\n");
  startObject(1);
  appendText("<< /Type /Catalog /Pages 2 0 R >>\n");
  endObject();
  const kids = pages.map((_, index) => (3 + index * 3) + " 0 R").join(" ");
  startObject(2);
  appendText("<< /Type /Pages /Kids [" + kids + "] /Count " + pages.length + " >>\n");
  endObject();
  pages.forEach((page, index) => {
    const pageObj = 3 + index * 3;
    const contentObj = pageObj + 1;
    const imageObj = pageObj + 2;
    const content = "q 595.28 0 0 841.89 0 0 cm /Im0 Do Q\n";
    startObject(pageObj);
    appendText("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Contents " + contentObj + " 0 R /Resources << /XObject << /Im0 " + imageObj + " 0 R >> >> >>\n");
    endObject();
    startObject(contentObj);
    appendText("<< /Length " + content.length + " >>\nstream\n" + content + "endstream\n");
    endObject();
    startObject(imageObj);
    appendText("<< /Type /XObject /Subtype /Image /Width " + page.width + " /Height " + page.height + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + page.bytes.length + " >>\nstream\n");
    append(page.bytes);
    appendText("\nendstream\n");
    endObject();
  });
  const xrefAt = length;
  const total = 2 + pages.length * 3;
  appendText("xref\n0 " + (total + 1) + "\n");
  appendText("0000000000 65535 f \n");
  for (let number = 1; number <= total; number += 1) {
    appendText(String(offsets[number]).padStart(10, "0") + " 00000 n \n");
  }
  appendText("trailer\n<< /Size " + (total + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefAt + "\n%%EOF");
  return concatBytes(chunks);
}

function canvasToPdf(canvas) {
  const pageHeight = Math.max(1, Math.round(canvas.width * 297 / 210));
  const pages = [];
  for (let y = 0; y < canvas.height; y += pageHeight) {
    const sliceH = Math.min(pageHeight, canvas.height - y);
    const slice = document.createElement("canvas");
    slice.width = canvas.width;
    slice.height = pageHeight;
    const ctx = slice.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, slice.width, slice.height);
    ctx.drawImage(canvas, 0, y, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
    pages.push({
      bytes: dataUrlToBytes(slice.toDataURL("image/jpeg", 0.92)),
      width: slice.width,
      height: slice.height
    });
  }
  return new Blob([buildPdf(pages)], { type: "application/pdf" });
}

async function renderSheetPdf() {
  const html2canvas = await loadHtml2Canvas();
  const sheet = document.getElementById("sheet");
  const host = document.createElement("div");
  host.className = "share-host";
  host.setAttribute("aria-hidden", "true");
  const clone = sheet.cloneNode(true);
  host.appendChild(clone);
  document.documentElement.classList.add("is-capture");
  document.body.appendChild(host);
  try {
    const canvas = await html2canvas(clone, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      width: 794,
      windowWidth: 794
    });
    return canvasToPdf(canvas);
  } finally {
    host.remove();
    document.documentElement.classList.remove("is-capture");
  }
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function shareFileWithText(file, text) {
  const withText = { files: [file], title: "Cotización CH Studio", text };
  if (navigator.canShare && navigator.canShare(withText)) {
    await navigator.share(withText);
    return "text";
  }
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.clipboard.writeText(text); } catch (err) { /* el PDF igual se comparte */ }
    await navigator.share({ files: [file], title: "Cotización CH Studio" });
    return "file";
  }
  return "";
}

async function shareWhatsApp() {
  render();
  const data = readForm();
  const text = whatsappMessage(data);
  const fileName = pdfFileName(data);
  const button = document.getElementById("whatsapp");
  button.disabled = true;
  setStatus("Preparando el PDF para WhatsApp...");
  try {
    if (window.chstudio && window.chstudio.sharePdf) {
      const result = await window.chstudio.sharePdf({ fileName, text });
      setStatus(
        result.ok
          ? "Elige WhatsApp para enviar el PDF. El mensaje quedó copiado: pégalo como comentario del archivo."
          : (result.message || "No se pudo compartir el PDF."),
        result.ok ? "ok" : "error"
      );
      return;
    }
    const blob = await renderSheetPdf();
    const file = new File([blob], fileName, { type: "application/pdf" });
    const shared = await shareFileWithText(file, text);
    if (shared === "text") {
      setStatus("Elige WhatsApp para enviar el PDF con el mensaje.", "ok");
      return;
    }
    if (shared === "file") {
      setStatus("Elige WhatsApp para enviar el PDF. El mensaje quedó copiado para pegarlo.", "ok");
      return;
    }
    downloadBlob(blob, fileName);
    const phone = whatsappPhone(data.telefono);
    const url = phone
      ? "https://wa.me/" + phone + "?text=" + encodeURIComponent(text)
      : "https://wa.me/?text=" + encodeURIComponent(text);
    const opened = await openUrl(url);
    setStatus(
      opened.ok
        ? "Descargué el PDF y abrí WhatsApp. Adjunta el archivo al mensaje."
        : (opened.message || "Descargué el PDF, pero no se pudo abrir WhatsApp."),
      opened.ok ? "ok" : "error"
    );
  } catch (err) {
    if (err && err.name === "AbortError") {
      setStatus("No se envió la cotización.");
      return;
    }
    setStatus("No se pudo compartir el PDF. " + (err && err.message ? err.message : ""), "error");
  } finally {
    button.disabled = false;
  }
}

document.getElementById("whatsapp").addEventListener("click", () => {
  shareWhatsApp();
});
document.getElementById("print").addEventListener("click", async () => {
  const button = document.getElementById("print");
  button.disabled = true;
  button.textContent = "Guardando...";
  try {
    await saveQuote();
  } finally {
    button.disabled = false;
    button.textContent = "Generar PDF";
  }
});
document.getElementById("example").addEventListener("click", () => {
  const current = readForm();
  const sample = example();
  if (filled(current.correos).length) sample.correos = current.correos;
  if (filled(current.telefonos).length) sample.telefonos = current.telefonos;
  if (current.direccion.trim()) sample.direccion = current.direccion;
  if (filled(current.terminos).length) sample.terminos = current.terminos;
  currentId = null;
  applyData(sample);
  renderHistory();
});
document.getElementById("clear").addEventListener("click", () => {
  const current = readForm();
  const fresh = defaults();
  fresh.terminos = filled(current.terminos).length ? current.terminos : fresh.terminos;
  fresh.correos = filled(current.correos).length ? current.correos : fresh.correos;
  fresh.telefonos = filled(current.telefonos).length ? current.telefonos : fresh.telefonos;
  fresh.direccion = current.direccion.trim() || fresh.direccion;
  fresh.valorEtiqueta = current.valorEtiqueta.trim() || fresh.valorEtiqueta;
  currentId = null;
  applyData(fresh);
  renderHistory();
});
document.getElementById("history-list").addEventListener("click", (event) => {
  const item = event.target.closest("[data-id]");
  if (!item) return;
  const id = item.getAttribute("data-id");
  if (event.target.closest("[data-delete]")) {
    removeHistory(id);
    return;
  }
  if (event.target.closest("[data-pdf]")) {
    openHistoryPdf(id);
    return;
  }
  openHistory(id);
});
document.getElementById("choose-drive").addEventListener("click", async () => {
  const chosen = await window.chstudio.chooseDriveFolder();
  if (!chosen.ok) {
    setStatus(chosen.message || "No se pudo conectar con Google.", "error");
    return;
  }
  const remote = await window.chstudio.readHistory();
  history = mergeHistory(history, remote);
  await persistHistory();
  if (window.chCrm) await window.chCrm.syncDrive();
  const who = chosen.email ? " con " + chosen.email : "";
  setStatus("Conectado" + who + ". Los PDF quedan en la carpeta de Drive y los clientes en la hoja CRM.", "ok");
});
document.getElementById("open-drive").addEventListener("click", async () => {
  await window.chstudio.openDriveFolder();
  setStatus("Abrí la carpeta de cotizaciones en el Drive de chstudiocali@gmail.com.", "ok");
});

const CATALOG_KEY = "chstudio-servicios-v1";
const CATALOG_SEED = [
  ["sesion-fotos-60", "Servicios Individuales", "Sesión fotos 60 min", "Todas las fotos con edición profesional de color y luz", 350000],
  ["fotografia-1h-raw", "Servicios Individuales", "Servicio fotografía 1h RAW", "Registro fotográfico sin edición. Entrega directa en RAW", 250000],
  ["video-1-min", "Servicios Individuales", "Video individual (1 min)", "Video corto tipo Reel/TikTok (grabación y edición)", 300000],
  ["video-3-4-min", "Servicios Individuales", "Video individual (3 a 4 min)", "Video de formato medio/largo (grabación y edición)", 600000],
  ["dia-extra", "Servicios Individuales", "Día extra de grabación", "Jornada adicional de rodaje para paquetes o producciones", 560000],
  ["creacion-guion", "Servicios Individuales", "Creación de guión", "Propuesta narrativa y estructura para videos de hasta 1 min", 60000],
  ["fotografo-por-horas", "Servicio por horas", "Fotógrafo por horas", "Mínimo 2h, se entrega todo el material", 300000],
  ["paquete-1-creadores", "Paquetes Creadores", "Paquete #1 creadores", "8 Videos mensuales (máx 1 min, grabación y edición) + Pack fotografía carrusel. 1 día de rodaje", 1450000],
  ["paquete-2-creadores", "Paquetes Creadores", "Paquete #2 creadores", "12 Videos mensuales (máx 1 min, grabación y edición) + Pack fotografía carrusel. Hasta 2 días de rodaje", 2100000],
  ["mascotas-esencial", "Fotografía Mascotas", "Esencial", "60 min, 10 fotos editadas, fondo negro + locación, tutor + perro. Digital", 280000],
  ["mascotas-signature", "Fotografía Mascotas", "Signature", "Hasta 2h, 15 fotos editadas, fondo negro + locación, tutor + perro, Cuadro 20x30", 450000],
  ["mascotas-legado", "Fotografía Mascotas", "Legado", "Hasta 2h, 15 fotos editadas, 2 cuadros 20x30 + 1 retablo 30x45, guía + obsequio", 620000],
  ["mascotas-foto-adicional", "Fotografía Mascotas", "Foto adicional", "Unidad de fotografía adicional editada", 50000],
  ["sesion-digital", "Precios Social & Combos", "Sesión digital sola", "Entrega en formato digital de alta resolución", 300000],
  ["cuadro-50x70", "Precios Social & Combos", "Cuadro 50x70", "Impresión de alta calidad cuadro 50x70", 100000],
  ["sesion-cuadro-50x70", "Precios Social & Combos", "Sesión + Cuadro 50x70", "Sesión fotográfica + Cuadro impreso 50x70", 380000],
  ["photobook-20x60", "Precios Social & Combos", "Photobook 20x60", "Photobook impreso 20x60", 1080000],
  ["photobook-20x60-cuadro", "Precios Social & Combos", "Photobook 20x60 + Cuadro 50x70", "Photobook 20x60 + Cuadro impreso 50x70", 1180000],
  ["photobook-30x60", "Precios Social & Combos", "Photobook 30x60", "Photobook impreso 30x60", 1200000],
  ["photobook-30x60-cuadro", "Precios Social & Combos", "Photobook 30x60 + Cuadro 50x70", "Photobook 30x60 + Cuadro impreso 50x70", 1300000]
];
const SEED_PRICE = new Map(CATALOG_SEED.map((item) => [item[0], item[4]]));

let catalog = [];
let catalogTimer = null;

function seedCatalog() {
  return CATALOG_SEED.map((item) => ({
    id: item[0],
    categoria: item[1],
    nombre: item[2],
    detalle: item[3],
    precio: item[4],
    updatedAt: "2026-12-14T00:00:00.000Z"
  }));
}

function loadCatalogLocal() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CATALOG_KEY) || "null");
    if (Array.isArray(parsed)) return parsed;
  } catch (err) { /* primera vez */ }
  return null;
}

function mergeCatalog(localItems, driveItems) {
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

function groupedCatalog() {
  const groups = [];
  const index = new Map();
  catalog.forEach((item) => {
    const categoria = String(item.categoria || "").trim() || "Otros";
    if (!index.has(categoria)) {
      index.set(categoria, groups.length);
      groups.push({ categoria, items: [] });
    }
    groups[index.get(categoria)].items.push(item);
  });
  return groups;
}

function catalogCard(item) {
  const precio = item.precio === undefined || item.precio === null || item.precio === "" ? "" : formatMiles(item.precio);
  return `<article class="catalog-item" data-id="${esc(item.id)}">
    <label class="field"><span>Categoría</span><input type="text" data-cat="categoria" value="${esc(item.categoria || "")}"></label>
    <label class="field"><span>Nombre</span><input type="text" data-cat="nombre" value="${esc(item.nombre || "")}"></label>
    <label class="field"><span>Descripción</span><textarea data-cat="detalle">${esc(item.detalle || "")}</textarea></label>
    <label class="field"><span>Precio (COP)</span><input type="text" data-cat="precio" inputmode="numeric" value="${esc(precio)}" autocomplete="off"></label>
    <p class="split-hint" data-split>${esc(marginLabel(item.precio))}</p>
    <button class="btn-ghost" type="button" data-catalog-delete>Quitar del catálogo</button>
  </article>`;
}

function renderCatalog() {
  const list = document.getElementById("catalog-list");
  const datalist = document.getElementById("categorias");
  const groups = groupedCatalog();
  datalist.innerHTML = groups.map((group) => `<option value="${esc(group.categoria)}"></option>`).join("");
  if (!groups.length) {
    list.innerHTML = `<p class="history-empty">El catálogo está vacío. Agrega el primer servicio arriba.</p>`;
    return;
  }
  list.innerHTML = groups.map((group) => {
    return `<h3 class="catalog-group">${esc(group.categoria)}</h3>` + group.items.map(catalogCard).join("");
  }).join("");
}

function renderCatalogPicker() {
  const select = document.getElementById("catalog-pick");
  const current = select.value;
  const options = [`<option value="">Seleccionar servicio</option>`];
  groupedCatalog().forEach((group) => {
    const items = group.items.filter((item) => String(item.nombre || "").trim());
    if (!items.length) return;
    options.push(`<optgroup label="${esc(group.categoria)}">`);
    items.forEach((item) => {
      const price = item.precio === "" || item.precio == null ? "" : " · " + formatCop(item.precio);
      options.push(`<option value="${esc(item.id)}">${esc(item.nombre.trim() + price)}</option>`);
    });
    options.push("</optgroup>");
  });
  select.innerHTML = options.join("");
  if ([...select.options].some((option) => option.value === current)) select.value = current;
}

function persistCatalog() {
  try { localStorage.setItem(CATALOG_KEY, JSON.stringify(catalog)); } catch (err) { /* ignore quota */ }
  clearTimeout(catalogTimer);
  catalogTimer = setTimeout(() => { writeCatalogDrive(); }, 400);
}

async function writeCatalogDrive() {
  if (!window.chstudio) return { ok: true };
  const status = await window.chstudio.driveStatus();
  if (!status.folder) return { ok: true };
  return window.chstudio.writeCatalog(catalog);
}

async function loadCatalog(folderReady) {
  const local = loadCatalogLocal();
  catalog = local || seedCatalog();
  let remoteEmpty = true;
  if (window.chstudio && folderReady) {
    const remote = await window.chstudio.readCatalog();
    remoteEmpty = !remote.length;
    if (remote.length) catalog = mergeCatalog(catalog, remote);
  }
  const priced = ensurePrices(catalog);
  catalog = priced.items;
  try { localStorage.setItem(CATALOG_KEY, JSON.stringify(catalog)); } catch (err) { /* ignore quota */ }
  renderCatalogPicker();
  if (window.chstudio && folderReady && (priced.changed || remoteEmpty)) await writeCatalogDrive();
}

function ensurePrices(items) {
  let changed = false;
  const next = items.map((item) => {
    const missing = item.precio === undefined || item.precio === null || item.precio === "";
    if (!missing) {
      const precio = parseMoney(item.precio);
      if (precio !== item.precio) {
        changed = true;
        return { ...item, precio };
      }
      return item;
    }
    changed = true;
    return {
      ...item,
      precio: SEED_PRICE.has(item.id) ? SEED_PRICE.get(item.id) : 0,
      updatedAt: new Date().toISOString()
    };
  });
  return { items: next, changed };
}

function showView(name) {
  document.getElementById("quote-view").hidden = name !== "quote";
  document.getElementById("catalog-view").hidden = name !== "catalog";
  document.getElementById("crm-view").hidden = name !== "crm";
  document.getElementById("dash-view").hidden = name !== "dash";
  document.getElementById("show-quote").classList.toggle("is-on", name === "quote");
  document.getElementById("show-catalog").classList.toggle("is-on", name === "catalog");
  document.getElementById("show-crm").classList.toggle("is-on", name === "crm");
  document.getElementById("show-dash").classList.toggle("is-on", name === "dash");
  document.querySelector(".app").classList.toggle("is-wide", name === "crm" || name === "dash");
  if (name === "quote") renderCatalogPicker();
  if (name === "catalog") renderCatalog();
  if (name === "crm" && window.chCrm) window.chCrm.refresh();
  if (name === "dash" && window.chDash) window.chDash.refresh();
}

document.getElementById("show-quote").addEventListener("click", () => showView("quote"));
document.getElementById("show-catalog").addEventListener("click", () => showView("catalog"));
document.getElementById("show-crm").addEventListener("click", () => showView("crm"));
document.getElementById("show-dash").addEventListener("click", () => showView("dash"));
document.getElementById("add-service").addEventListener("click", () => {
  const select = document.getElementById("catalog-pick");
  const item = catalog.find((service) => service.id === select.value);
  if (!item) return;
  const list = document.getElementById("servicios");
  list.insertAdjacentHTML("beforeend", serviceRow({ nombre: item.nombre, detalle: item.detalle, precio: parseMoney(item.precio) }));
  select.value = "";
  const prices = list.querySelectorAll("[data-service-price]");
  prices[prices.length - 1].focus();
  render();
});
document.getElementById("catalog-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(event.target);
  const nombre = String(data.get("nombre") || "").trim();
  const detalle = String(data.get("detalle") || "").trim();
  const categoria = String(data.get("categoria") || "").trim() || "Otros";
  const precio = parseMoney(data.get("precio"));
  if (!nombre || !detalle) return;
  catalog.push({
    id: crypto.randomUUID(),
    categoria,
    nombre,
    detalle,
    precio,
    updatedAt: new Date().toISOString()
  });
  event.target.reset();
  persistCatalog();
  renderCatalog();
  renderCatalogPicker();
});
document.getElementById("catalog-list").addEventListener("input", (event) => {
  const card = event.target.closest("[data-id]");
  const key = event.target.getAttribute("data-cat");
  if (!card || !key) return;
  const item = catalog.find((service) => service.id === card.getAttribute("data-id"));
  if (!item) return;
  if (key === "precio") {
    item.precio = parseMoney(event.target.value);
    const hint = card.querySelector("[data-split]");
    if (hint) hint.textContent = marginLabel(item.precio);
    renderCatalogPicker();
  } else {
    item[key] = event.target.value;
  }
  item.updatedAt = new Date().toISOString();
  persistCatalog();
});
document.getElementById("catalog-list").addEventListener("focusout", (event) => {
  if (!event.target.matches("[data-cat=precio]")) return;
  const precio = parseMoney(event.target.value);
  event.target.value = formatMiles(precio);
  const card = event.target.closest("[data-id]");
  if (!card) return;
  const item = catalog.find((service) => service.id === card.getAttribute("data-id"));
  if (!item) return;
  item.precio = precio;
  const hint = card.querySelector("[data-split]");
  if (hint) hint.textContent = marginLabel(precio);
  item.updatedAt = new Date().toISOString();
  persistCatalog();
  renderCatalogPicker();
});
document.getElementById("catalog-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-catalog-delete]");
  if (!button) return;
  const card = button.closest("[data-id]");
  const item = catalog.find((service) => service.id === card.getAttribute("data-id"));
  if (!item) return;
  if (!window.confirm("¿Quitar “" + (item.nombre || "este servicio") + "” del catálogo? Las cotizaciones ya hechas no cambian.")) return;
  catalog = catalog.filter((service) => service.id !== item.id);
  persistCatalog();
  renderCatalog();
  renderCatalogPicker();
});

async function init() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch (err) { saved = null; }
  if (saved && saved.fechaHora === "Por definir" && !saved.horaServicio) saved.horaServicio = "por-definir";
  try { history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch (err) { history = []; }
  if (!Array.isArray(history)) history = [];

  const useExample = new URLSearchParams(location.search).has("ejemplo");
  let folderReady = false;
  if (window.chstudio) {
    document.getElementById("choose-drive").hidden = false;
    document.getElementById("open-drive").hidden = false;
    try {
      const status = await window.chstudio.driveStatus();
      if (status.google) {
        folderReady = true;
        const remote = await window.chstudio.readHistory();
        history = mergeHistory(history, remote);
        const saved = await persistHistory();
        const who = status.email ? " de " + status.email : " de chstudiocali@gmail.com";
        if (saved.ok) setStatus("Cotizaciones y clientes se guardan en el Drive" + who + ".", "ok");
        else setStatus(saved.message || "No se pudo actualizar la hoja CRM.", "error");
      } else {
        setStatus("Pulsa Conectar Google e inicia sesión con chstudiocali@gmail.com. Esa cuenta es la dueña de la hoja CRM y de la carpeta.");
      }
    } catch (err) {
      setStatus("No pude leer Google Drive. El historial sigue en este equipo.", "error");
    }
  } else {
    setStatus("Esta lista queda en este navegador. Para guardarla en la hoja CRM y en Drive, abre la aplicación de escritorio.");
  }

  await loadCatalog(false);
  const data = useExample ? example() : (saved && saved.cliente !== undefined ? saved : defaults());
  if (!useExample) {
    const match = history.find((item) => sameQuote(item.data, data));
    if (match) currentId = match.id;
    else rememberDraft(data);
  }
  applyData(data);
  renderHistory();
  window.chStudio = {
    getHistory: () => history,
    setHistory: (items) => { history = items; },
    getCurrentId: () => currentId,
    setCurrentId: (id) => { currentId = id; },
    persistHistory,
    applyData,
    showView,
    setStatus,
    computeTotals,
    formatCop,
    formatFecha,
    makeEntry,
    snapshot,
    readForm,
    whatsappPhone,
    openUrl
  };
  window.chStudioReady = { folderReady };
  window.dispatchEvent(new CustomEvent("chstudio-ready", { detail: { folderReady } }));
}

init();
