const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
let dashStarted = false;

function isoDate(date) {
  const z = (n) => String(n).padStart(2, "0");
  return date.getFullYear() + "-" + z(date.getMonth() + 1) + "-" + z(date.getDate());
}

function monthName(key) {
  const [year, month] = String(key || "").split("-");
  const name = MESES_CORTOS[Number(month) - 1] || key;
  return name + " " + year;
}

function currentRange() {
  const kind = document.getElementById("dash-period").value;
  const now = new Date();
  const startMonth = (year, month) => isoDate(new Date(year, month, 1));
  const endMonth = (year, month) => isoDate(new Date(year, month + 1, 0));
  if (kind === "mes") return { from: startMonth(now.getFullYear(), now.getMonth()), to: endMonth(now.getFullYear(), now.getMonth()) };
  if (kind === "anterior") return { from: startMonth(now.getFullYear(), now.getMonth() - 1), to: endMonth(now.getFullYear(), now.getMonth() - 1) };
  if (kind === "ano") return { from: now.getFullYear() + "-01-01", to: now.getFullYear() + "-12-31" };
  if (kind === "rango") return { from: document.getElementById("dash-from").value, to: document.getElementById("dash-to").value };
  return { from: "", to: "" };
}

function inRange(iso, from, to) {
  if (!from && !to) return true;
  if (!iso) return false;
  if (from && iso < from) return false;
  if (to && iso > to) return false;
  return true;
}

function periodQuotes() {
  const range = currentRange();
  return window.chStudio.getHistory().filter((entry) => inRange(window.chQuote.iso(entry), range.from, range.to));
}

function sumField(quotes, key) {
  return quotes.reduce((total, entry) => {
    const totals = window.chQuote.totals(entry);
    return total + (totals.known ? Number(totals[key]) || 0 : 0);
  }, 0);
}

function formatPct(part, total) {
  if (!total) return "—";
  return (Math.round((part / total) * 1000) / 10).toLocaleString("es-CO") + "%";
}

function shortMoney(value) {
  const n = Math.round(Number(value) || 0);
  if (n >= 1000000) return (Math.round(n / 100000) / 10).toLocaleString("es-CO") + " M";
  if (n >= 1000) return Math.round(n / 1000).toLocaleString("es-CO") + " mil";
  return String(n);
}

function shares(entry) {
  const totals = window.chQuote.totals(entry);
  if (!totals.known) return [];
  const data = entry.data || {};
  const lines = (data.servicios || []).map((item) => ({
    nombre: String(item.nombre || item.detalle || "").trim() || "Sin servicio",
    precio: item.precio === "" || item.precio == null ? 0 : Number(item.precio) || 0
  })).filter((item) => item.nombre);
  const base = lines.reduce((sum, line) => sum + line.precio, 0);
  if (!lines.length || !base) {
    return [{ nombre: String(data.descripcion || "").trim() || "Sin servicio", ingreso: totals.cliente, margen: totals.empresa }];
  }
  let usedIncome = 0;
  let usedMargin = 0;
  return lines.map((line, index) => {
    const last = index === lines.length - 1;
    const ingreso = last ? totals.cliente - usedIncome : Math.round(totals.cliente * line.precio / base);
    const margen = last ? totals.empresa - usedMargin : Math.round(totals.empresa * line.precio / base);
    usedIncome += ingreso;
    usedMargin += margen;
    return { nombre: line.nombre, ingreso, margen };
  });
}

function chartGroups(quotes) {
  const range = currentRange();
  const dates = quotes.map((entry) => window.chQuote.iso(entry)).filter(Boolean).sort();
  const from = range.from || dates[0] || "";
  const to = range.to || dates[dates.length - 1] || "";
  const severalMonths = from.slice(0, 7) !== to.slice(0, 7);
  if (severalMonths) {
    const map = new Map();
    quotes.forEach((entry) => {
      const iso = window.chQuote.iso(entry);
      const key = iso ? iso.slice(0, 7) : "Sin fecha";
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(entry);
    });
    return {
      capped: false,
      groups: [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([key, items]) => ({
        label: key === "Sin fecha" ? key : monthName(key),
        ingreso: sumField(items, "cliente"),
        margen: sumField(items, "empresa"),
        descuento: sumField(items, "descuento")
      }))
    };
  }
  const sorted = quotes.slice().sort((a, b) => window.chQuote.iso(b).localeCompare(window.chQuote.iso(a)) || String(b.savedAt).localeCompare(String(a.savedAt)));
  return {
    capped: sorted.length > 12,
    groups: sorted.slice(0, 12).map((entry) => ({
      label: entry.cliente || "Sin cliente",
      ingreso: sumField([entry], "cliente"),
      margen: sumField([entry], "empresa"),
      descuento: sumField([entry], "descuento")
    }))
  };
}

function chartSvg(groups) {
  const width = 640;
  const height = 280;
  const padL = 52;
  const padB = 72;
  const padT = 12;
  const padR = 8;
  const max = Math.max(...groups.map((group) => Math.max(group.ingreso, group.margen)), 1);
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const slot = innerW / groups.length;
  const barW = Math.max(4, Math.min(16, slot * 0.28));
  let grid = "";
  for (let tick = 0; tick <= 4; tick += 1) {
    const y = padT + innerH - (innerH * tick / 4);
    const value = Math.round(max * tick / 4);
    grid += `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#ececec"/>`;
    grid += `<text x="${padL - 6}" y="${y + 3}" text-anchor="end" font-size="10" fill="#777">${esc(shortMoney(value))}</text>`;
  }
  const bars = groups.map((group, index) => {
    const x = padL + slot * index + slot / 2;
    const incomeH = innerH * group.ingreso / max;
    const marginH = innerH * group.margen / max;
    const base = padT + innerH;
    const label = group.label.length > 16 ? group.label.slice(0, 15) + "…" : group.label;
    return `<rect x="${(x - barW - 1).toFixed(1)}" y="${(base - incomeH).toFixed(1)}" width="${barW}" height="${incomeH.toFixed(1)}" fill="#b7e04a" rx="2"><title>${esc(group.label)} · ingresos ${esc(window.chStudio.formatCop(group.ingreso))}</title></rect>
      <rect x="${(x + 1).toFixed(1)}" y="${(base - marginH).toFixed(1)}" width="${barW}" height="${marginH.toFixed(1)}" fill="#3f4d22" rx="2"><title>${esc(group.label)} · margen ${esc(window.chStudio.formatCop(group.margen))}</title></rect>
      <text x="${x.toFixed(1)}" y="${base + 16}" text-anchor="end" font-size="10" fill="#444" transform="rotate(-40 ${x.toFixed(1)} ${base + 16})">${esc(label)}</text>`;
  }).join("");
  return `<svg class="dash-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Ingresos contra margen de la empresa">${grid}${bars}</svg>`;
}

function breakdown(quotes) {
  const mode = document.getElementById("dash-group").value;
  if (mode === "servicio") {
    const map = new Map();
    quotes.forEach((entry) => {
      shares(entry).forEach((share) => {
        const prev = map.get(share.nombre) || 0;
        map.set(share.nombre, prev + share.ingreso);
      });
    });
    return [...map.entries()]
      .map(([label, ingreso]) => ({ label, ingreso, status: "" }))
      .sort((a, b) => b.ingreso - a.ingreso);
  }
  return window.chQuote.estados.map((estado) => {
    const items = quotes.filter((entry) => window.chQuote.state(entry) === estado);
    return { label: estado + " · " + items.length, ingreso: sumField(items, "cliente"), status: estado, count: items.length };
  }).filter((row) => row.count);
}

function renderDash() {
  if (!window.chStudio || !window.chQuote) return;
  const quotes = periodQuotes();
  const scope = document.getElementById("dash-scope").value;
  const viewed = scope === "aprobadas" ? quotes.filter((entry) => window.chQuote.state(entry) === "Aprobada") : quotes;
  const projected = quotes.filter((entry) => window.chQuote.state(entry) !== "Rechazada");
  const approved = quotes.filter((entry) => window.chQuote.state(entry) === "Aprobada");
  const rejected = quotes.filter((entry) => window.chQuote.state(entry) === "Rechazada");
  const incomeProjected = sumField(projected, "cliente");
  const incomeApproved = sumField(approved, "cliente");
  const discountProjected = sumField(projected, "descuento");
  const discountApproved = sumField(approved, "descuento");
  const marginProjected = sumField(projected, "empresa");
  const marginApproved = sumField(approved, "empresa");
  const baseIncome = scope === "aprobadas" ? incomeApproved : incomeProjected;
  const baseMargin = scope === "aprobadas" ? marginApproved : marginProjected;
  const decided = approved.length + rejected.length;
  const cop = window.chStudio.formatCop;

  document.getElementById("dash-cards").innerHTML = `
    <article class="dash-card"><span>Ingresos proyectados</span><strong>${esc(cop(incomeProjected))}</strong><small>Aprobados ${esc(cop(incomeApproved))}</small><small>Descuentos ${esc(cop(discountProjected))} · aprobados ${esc(cop(discountApproved))}</small></article>
    <article class="dash-card"><span>Margen empresa</span><strong>${esc(cop(marginProjected))}</strong><small>Aprobado ${esc(cop(marginApproved))}</small></article>
    <article class="dash-card"><span>Margen</span><strong>${esc(formatPct(baseMargin, baseIncome))}</strong><small>${scope === "aprobadas" ? "Sobre lo aprobado" : "Sobre lo proyectado, sin rechazadas"}</small></article>
    <article class="dash-card"><span>Tasa de cierre</span><strong>${esc(formatPct(approved.length, decided))}</strong><small>${esc((approved.length === 1 ? "1 aprobada" : approved.length + " aprobadas") + " · " + (rejected.length === 1 ? "1 rechazada" : rejected.length + " rechazadas"))}</small></article>`;

  const chart = chartGroups(viewed);
  const chartHost = document.getElementById("dash-chart");
  if (!chart.groups.length) {
    chartHost.innerHTML = `<p class="history-empty">No hay cotizaciones en este periodo.</p>`;
  } else {
    const note = chart.capped ? `<p class="muted-line">El gráfico muestra las 12 cotizaciones más recientes. Las tarjetas incluyen todo el periodo.</p>` : "";
    const scopeNote = scope === "aprobadas" ? "Solo cotizaciones aprobadas." : "Todas las cotizaciones del periodo.";
    const list = chart.groups.map((group) => {
      const discount = group.descuento ? `, descuento ${esc(cop(group.descuento))}` : "";
      return `<li>${esc(group.label)}: ingresos ${esc(cop(group.ingreso))}, margen ${esc(cop(group.margen))}${discount}</li>`;
    }).join("");
    chartHost.innerHTML = `${chartSvg(chart.groups)}
      <div class="dash-legend"><span><i class="swatch-income"></i>Ingresos</span><span><i class="swatch-margin"></i>Margen empresa</span></div>
      <p class="muted-line">${esc(scopeNote)}</p>
      ${note}
      <ul class="dash-data">${list}</ul>`;
  }

  const rows = breakdown(viewed);
  document.getElementById("dash-break-title").textContent = document.getElementById("dash-group").value === "servicio"
    ? "Por servicio"
    : "Por estado de negociación";
  const max = Math.max(...rows.map((row) => row.ingreso), 1);
  document.getElementById("dash-break").innerHTML = rows.length
    ? rows.map((row) => `<div class="break-row">
        <span>${esc(row.label)}</span>
        <div class="break-track"><div class="break-fill" data-status="${esc(row.status)}" style="width:${Math.round(row.ingreso / max * 100)}%"></div></div>
        <strong>${esc(cop(row.ingreso))}</strong>
      </div>`).join("")
    : `<p class="history-empty">No hay montos para desglosar en este periodo.</p>`;
}

function toggleRange() {
  const custom = document.getElementById("dash-period").value === "rango";
  document.getElementById("dash-from-field").hidden = !custom;
  document.getElementById("dash-to-field").hidden = !custom;
  if (!custom) return;
  const now = new Date();
  if (!document.getElementById("dash-from").value) {
    document.getElementById("dash-from").value = isoDate(new Date(now.getFullYear(), now.getMonth(), 1));
  }
  if (!document.getElementById("dash-to").value) document.getElementById("dash-to").value = isoDate(now);
}

function bootDash() {
  if (dashStarted || !window.chStudio) return;
  dashStarted = true;
  toggleRange();
  renderDash();
  window.chDash = { refresh: renderDash };
  ["dash-period", "dash-scope", "dash-group"].forEach((id) => {
    document.getElementById(id).addEventListener("change", () => {
      toggleRange();
      renderDash();
    });
  });
  document.getElementById("dash-from").addEventListener("change", renderDash);
  document.getElementById("dash-to").addEventListener("change", renderDash);
}

if (window.chStudioReady) bootDash();
window.addEventListener("chstudio-ready", bootDash);
