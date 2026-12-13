// Servix Admin
// Todo se guarda en este teléfono (localStorage). Usar "Exportar respaldo" de vez en cuando.

const CLAVE = "servix-admin-v1";

const TIPOS = {
  four: "Four wheel",
  pasola: "Pasola"
};

const ESTADOS = {
  reservada: "Reservada",
  entregada: "Entregada",
  devuelta: "Devuelta",
  cancelada: "Cancelada"
};

let datos = cargar();
let tabActual = "hoy";
let filtroRentas = "proximas";
let busquedaClientes = "";

/* ---------- datos ---------- */

function datosIniciales() {
  return {
    ajustes: {
      precio: { four: 50, pasola: 20 },
      deposito: { four: 100, pasola: 50 },
      tasa: 60,
      pin: ""
    },
    vehiculos: [
      { id: uid(), nombre: "Four wheel 1", tipo: "four", placa: "", enTaller: false },
      { id: uid(), nombre: "Four wheel 2", tipo: "four", placa: "", enTaller: false },
      { id: uid(), nombre: "Pasola 1", tipo: "pasola", placa: "", enTaller: false },
      { id: uid(), nombre: "Pasola 2", tipo: "pasola", placa: "", enTaller: false }
    ],
    clientes: [],
    rentas: []
  };
}

function cargar() {
  try {
    const txt = localStorage.getItem(CLAVE);
    if (txt) {
      const d = JSON.parse(txt);
      const base = datosIniciales();
      d.ajustes = Object.assign(base.ajustes, d.ajustes || {});
      d.vehiculos = d.vehiculos || [];
      d.clientes = d.clientes || [];
      d.rentas = d.rentas || [];
      return d;
    }
  } catch (e) {
    console.warn("No se pudieron leer los datos", e);
  }
  return datosIniciales();
}

function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(datos));
  } catch (e) {
    avisar("No se pudo guardar en este teléfono");
  }
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ---------- utilidades ---------- */

const $ = (sel, raiz = document) => raiz.querySelector(sel);
const $$ = (sel, raiz = document) => Array.from(raiz.querySelectorAll(sel));

function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function hoyISO(sumarDias = 0) {
  const d = new Date();
  d.setDate(d.getDate() + sumarDias);
  return isoDe(d);
}

function isoDe(d) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + dia;
}

function fechaDe(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d);
}

function diasEntre(inicio, fin) {
  const ms = fechaDe(fin) - fechaDe(inicio);
  return Math.max(1, Math.round(ms / 86400000));
}

function fechaCorta(iso) {
  if (!iso) return "";
  if (iso === hoyISO()) return "Hoy";
  if (iso === hoyISO(1)) return "Mañana";
  return fechaDe(iso).toLocaleDateString("es-DO", { weekday: "short", day: "numeric", month: "short" });
}

function usd(n) {
  return "US$" + Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function rd(n) {
  return "RD$" + Math.round(n || 0).toLocaleString("en-US");
}

function num(v) {
  const n = parseFloat(String(v).replace(",", "."));
  return isNaN(n) ? 0 : n;
}

function telWa(tel) {
  let t = String(tel || "").replace(/\D/g, "");
  if (t.length === 10) t = "1" + t;
  return t;
}

function linkWa(tel, texto) {
  return "https://wa.me/" + telWa(tel) + "?text=" + encodeURIComponent(texto);
}

let temporizador;
function avisar(txt) {
  const el = $("#aviso");
  el.textContent = txt;
  el.classList.add("is-visible");
  clearTimeout(temporizador);
  temporizador = setTimeout(() => el.classList.remove("is-visible"), 2200);
}

function cliente(id) { return datos.clientes.find(c => c.id === id); }
function vehiculo(id) { return datos.vehiculos.find(v => v.id === id); }

function calcularRenta(r) {
  const dias = diasEntre(r.inicio, r.fin);
  const bruto = dias * num(r.precioDia);
  const desc = bruto * num(r.descuento) / 100;
  return { dias, bruto, desc, total: Math.round((bruto - desc) * 100) / 100 };
}

function pendiente(r) {
  return Math.max(0, calcularRenta(r).total - num(r.pagado));
}

// Choca si el mismo vehículo está ocupado en esas fechas.
// Se permite entregar el mismo día que otro lo devuelve.
function choques(r) {
  if (!r.vehiculoId || r.estado === "cancelada" || r.estado === "devuelta") return [];
  return datos.rentas.filter(o =>
    o.id !== r.id &&
    o.vehiculoId === r.vehiculoId &&
    (o.estado === "reservada" || o.estado === "entregada") &&
    r.inicio < finReal(o) && o.inicio < finReal(r)
  );
}

// Una renta que entrega y devuelve el mismo día ocupa ese día completo
function finReal(r) {
  if (r.fin > r.inicio) return r.fin;
  const d = fechaDe(r.inicio);
  d.setDate(d.getDate() + 1);
  return isoDe(d);
}

function ocupadoHoy(v) {
  const hoy = hoyISO();
  return datos.rentas.find(r =>
    r.vehiculoId === v.id &&
    (r.estado === "entregada" || (r.estado === "reservada" && r.inicio <= hoy && finReal(r) > hoy))
  );
}

/* ---------- navegación ---------- */

function irA(tab) {
  tabActual = tab;
  $$("#tabs button").forEach(b => b.classList.toggle("is-activo", b.dataset.tab === tab));
  pintar();
  window.scrollTo(0, 0);
}

function pintar() {
  const vistas = { hoy: vistaHoy, rentas: vistaRentas, calcular: vistaCalcular, clientes: vistaClientes, flota: vistaFlota };
  $("#vista").innerHTML = vistas[tabActual]();
  if (tabActual === "calcular") prepararCalculadora();
  if (tabActual === "clientes") {
    const b = $("#buscar-cliente");
    b.addEventListener("input", () => {
      busquedaClientes = b.value;
      $("#lista-clientes").innerHTML = listaClientes();
    });
  }
}

/* ---------- vista: hoy ---------- */

function vistaHoy() {
  const hoy = hoyISO();
  const rentas = datos.rentas;
  const entregas = rentas.filter(r => r.estado === "reservada" && r.inicio === hoy);
  const devoluciones = rentas.filter(r => r.estado === "entregada" && r.fin <= hoy);
  const fuera = rentas.filter(r => r.estado === "entregada");
  const mes = hoy.slice(0, 7);
  const ingresos = rentas
    .filter(r => r.estado !== "cancelada" && r.inicio.slice(0, 7) === mes)
    .reduce((s, r) => s + calcularRenta(r).total, 0);
  const porCobrar = rentas
    .filter(r => r.estado !== "cancelada")
    .reduce((s, r) => s + pendiente(r), 0);
  const proximas = rentas
    .filter(r => r.estado === "reservada" && r.inicio > hoy && r.inicio <= hoyISO(7))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));

  return `
    <h1 class="titulo">Resumen de hoy</h1>
    <div class="resumen">
      <div class="dato"><strong>${entregas.length}</strong><span>Entregas hoy</span></div>
      <div class="dato"><strong>${devoluciones.length}</strong><span>Devoluciones pendientes</span></div>
      <div class="dato"><strong>${fuera.length}</strong><span>Vehículos fuera</span></div>
      <div class="dato"><strong>${usd(porCobrar)}</strong><span>Por cobrar</span></div>
      <div class="dato dato--oscuro" style="grid-column: span 2">
        <strong>${usd(ingresos)}</strong><span>Rentas de este mes · ${rd(ingresos * datos.ajustes.tasa)}</span>
      </div>
    </div>

    <p class="subtitulo">Entregar hoy</p>
    ${entregas.length ? `<div class="lista">${entregas.map(r => tarjetaRenta(r, "entregar")).join("")}</div>`
      : `<div class="vacio">No hay entregas para hoy.</div>`}

    <p class="subtitulo">Recibir (vence hoy o atrasadas)</p>
    ${devoluciones.length ? `<div class="lista">${devoluciones.map(r => tarjetaRenta(r, "recibir")).join("")}</div>`
      : `<div class="vacio">Nada que recibir hoy.</div>`}

    <p class="subtitulo">Próximos 7 días</p>
    ${proximas.length ? `<div class="lista">${proximas.map(r => tarjetaRenta(r)).join("")}</div>`
      : `<div class="vacio">No hay reservas en los próximos días.</div>`}
  `;
}

function tarjetaRenta(r, accion) {
  const c = cliente(r.clienteId) || { nombre: "Sin cliente" };
  const v = vehiculo(r.vehiculoId);
  const calc = calcularRenta(r);
  const debe = pendiente(r);
  const atrasada = r.estado === "entregada" && r.fin < hoyISO();

  let botones = "";
  if (accion === "entregar") {
    botones = `<div class="item__acciones">
      <span class="btn btn--sm" data-estado="entregada" data-id="${r.id}">Marcar entregada</span>
      ${c.telefono ? `<a class="btn btn--sm btn--verde" href="${linkWa(c.telefono, mensajeRenta(r, "recordatorio"))}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
    </div>`;
  } else if (accion === "recibir") {
    botones = `<div class="item__acciones">
      <span class="btn btn--sm" data-estado="devuelta" data-id="${r.id}">Marcar devuelta</span>
      ${c.telefono ? `<a class="btn btn--sm btn--verde" href="${linkWa(c.telefono, mensajeRenta(r, "devolucion"))}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
    </div>`;
  }

  return `
    <div class="item" data-renta="${r.id}" role="button" tabindex="0">
      <div class="item__fila">
        <span class="item__nombre">${esc(c.nombre)}</span>
        <span class="tag tag--${atrasada ? "taller" : r.estado}">${atrasada ? "Atrasada" : ESTADOS[r.estado]}</span>
      </div>
      <p class="item__det">${esc(v ? v.nombre : "Sin vehículo")} · ${fechaCorta(r.inicio)} → ${fechaCorta(r.fin)} (${calc.dias} ${calc.dias === 1 ? "día" : "días"})</p>
      ${r.lugar ? `<p class="item__det">📍 ${esc(r.lugar)}${r.hora ? " · " + esc(r.hora) : ""}</p>` : ""}
      <div class="item__fila" style="margin-top:6px">
        <span class="item__det">${debe > 0 ? "Debe " + usd(debe) : "Pagado"}</span>
        <span class="item__monto">${usd(calc.total)}</span>
      </div>
      ${botones}
    </div>`;
}

/* ---------- vista: rentas ---------- */

function vistaRentas() {
  const hoy = hoyISO();
  const filtros = {
    proximas: ["Próximas", r => r.estado === "reservada"],
    activas: ["Fuera ahora", r => r.estado === "entregada"],
    deben: ["Con saldo", r => r.estado !== "cancelada" && pendiente(r) > 0],
    historial: ["Historial", r => r.estado === "devuelta" || r.estado === "cancelada"],
    todas: ["Todas", () => true]
  };
  const lista = datos.rentas
    .filter(filtros[filtroRentas][1])
    .sort((a, b) => filtroRentas === "historial" ? b.inicio.localeCompare(a.inicio) : a.inicio.localeCompare(b.inicio));

  return `
    <h1 class="titulo">Rentas</h1>
    <div class="chips">
      ${Object.entries(filtros).map(([k, f]) =>
        `<button class="chip ${k === filtroRentas ? "is-activo" : ""}" data-filtro="${k}">${f[0]}</button>`).join("")}
    </div>
    ${lista.length ? `<div class="lista">${lista.map(r => tarjetaRenta(r, r.estado === "reservada" && r.inicio <= hoy ? "entregar" : r.estado === "entregada" ? "recibir" : "")).join("")}</div>`
      : `<div class="vacio">No hay rentas aquí todavía.<br>Toca el botón <b>+</b> para crear una.</div>`}
  `;
}

/* ---------- vista: calculadora ---------- */

function vistaCalcular() {
  const a = datos.ajustes;
  return `
    <h1 class="titulo">Calculadora</h1>
    <div class="tarjeta">
      <div class="fila2">
        <div class="campo">
          <label for="c-tipo">Vehículo</label>
          <select id="c-tipo">
            <option value="four">Four wheel</option>
            <option value="pasola">Pasola</option>
          </select>
        </div>
        <div class="campo">
          <label for="c-cant">Cantidad</label>
          <input id="c-cant" type="number" inputmode="numeric" min="1" value="1">
        </div>
      </div>
      <div class="fila2">
        <div class="campo">
          <label for="c-inicio">Desde</label>
          <input id="c-inicio" type="date" value="${hoyISO()}">
        </div>
        <div class="campo">
          <label for="c-fin">Hasta</label>
          <input id="c-fin" type="date" value="${hoyISO(1)}">
        </div>
      </div>
      <div class="fila2">
        <div class="campo">
          <label for="c-precio">Precio por día (US$)</label>
          <input id="c-precio" type="number" inputmode="decimal" value="${a.precio.four}">
        </div>
        <div class="campo">
          <label for="c-desc">Descuento (%)</label>
          <input id="c-desc" type="number" inputmode="decimal" min="0" max="100" value="0">
        </div>
      </div>
      <div class="campo">
        <label><input id="c-dep" type="checkbox" checked style="width:auto;min-height:0;margin-right:6px;-webkit-appearance:checkbox;appearance:auto"> Incluir depósito de garantía</label>
      </div>
      <div id="c-total"></div>
      <div class="campo" style="margin-top:14px">
        <label for="c-tel">WhatsApp del cliente (opcional)</label>
        <input id="c-tel" type="tel" inputmode="tel" placeholder="809 000 0000">
      </div>
      <div class="btns btns--2">
        <a class="btn btn--verde" id="c-enviar" href="#" target="_blank" rel="noopener">Enviar cotización</a>
        <button class="btn" id="c-crear" type="button">Crear renta</button>
      </div>
    </div>
  `;
}

function prepararCalculadora() {
  const tipo = $("#c-tipo");
  const campos = ["#c-cant", "#c-inicio", "#c-fin", "#c-precio", "#c-desc", "#c-dep", "#c-tel"];

  tipo.addEventListener("change", () => {
    $("#c-precio").value = datos.ajustes.precio[tipo.value];
    actualizar();
  });
  campos.forEach(s => $(s).addEventListener("input", actualizar));
  $("#c-crear").addEventListener("click", () => {
    const v = datos.vehiculos.find(x => x.tipo === tipo.value && !x.enTaller);
    abrirRenta(null, {
      vehiculoId: v ? v.id : "",
      inicio: $("#c-inicio").value,
      fin: $("#c-fin").value,
      precioDia: num($("#c-precio").value),
      descuento: num($("#c-desc").value),
      telefono: $("#c-tel").value
    });
  });
  actualizar();

  function actualizar() {
    const cant = Math.max(1, Math.round(num($("#c-cant").value)));
    let inicio = $("#c-inicio").value || hoyISO();
    let fin = $("#c-fin").value || inicio;
    if (fin < inicio) fin = inicio;
    const dias = diasEntre(inicio, fin);
    const precio = num($("#c-precio").value);
    const bruto = dias * precio * cant;
    const desc = bruto * num($("#c-desc").value) / 100;
    const total = bruto - desc;
    const deposito = $("#c-dep").checked ? datos.ajustes.deposito[tipo.value] * cant : 0;
    const tasa = datos.ajustes.tasa;

    $("#c-total").innerHTML = `
      <div class="total">
        <div class="total__linea"><span>${cant} × ${TIPOS[tipo.value]} × ${dias} ${dias === 1 ? "día" : "días"}</span><span>${usd(bruto)}</span></div>
        ${desc ? `<div class="total__linea"><span>Descuento</span><span>−${usd(desc)}</span></div>` : ""}
        ${deposito ? `<div class="total__linea"><span>Depósito (se devuelve)</span><span>${usd(deposito)}</span></div>` : ""}
        <div class="total__grande">
          <span>Total renta</span>
          <div><strong>${usd(total)}</strong><div class="total__rd">${rd(total * tasa)}</div></div>
        </div>
        ${deposito ? `<div class="total__linea" style="margin-top:6px"><span>A pagar al recibir (con depósito)</span><span>${usd(total + deposito)}</span></div>` : ""}
      </div>`;

    const texto =
      "Hola 👋 Esta es tu cotización de Servix Solutions Group:\n\n" +
      `🏍️ ${cant} × ${TIPOS[tipo.value]}\n` +
      `📅 ${fechaDe(inicio).toLocaleDateString("es-DO", { day: "numeric", month: "long" })} al ${fechaDe(fin).toLocaleDateString("es-DO", { day: "numeric", month: "long" })} (${dias} ${dias === 1 ? "día" : "días"})\n` +
      (desc ? `🏷️ Descuento: ${num($("#c-desc").value)}%\n` : "") +
      `💵 Total: ${usd(total)} (${rd(total * tasa)})\n` +
      (deposito ? `🔒 Depósito de garantía: ${usd(deposito)} (se devuelve al entregar)\n` : "") +
      "\n¿Te lo reservo?";

    const tel = $("#c-tel").value;
    $("#c-enviar").href = tel.replace(/\D/g, "").length >= 10
      ? linkWa(tel, texto)
      : "https://wa.me/?text=" + encodeURIComponent(texto);
  }
}

/* ---------- vista: clientes ---------- */

function vistaClientes() {
  return `
    <h1 class="titulo">Clientes</h1>
    <input class="buscar" id="buscar-cliente" type="search" placeholder="Buscar por nombre o teléfono" value="${esc(busquedaClientes)}">
    <div id="lista-clientes">${listaClientes()}</div>
  `;
}

function listaClientes() {
  const q = busquedaClientes.trim().toLowerCase();
  const lista = datos.clientes
    .filter(c => !q || (c.nombre + " " + c.telefono).toLowerCase().includes(q))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));

  if (!datos.clientes.length) return `<div class="vacio">Los clientes se agregan solos cuando creas una renta.</div>`;
  if (!lista.length) return `<div class="vacio">No se encontró ningún cliente.</div>`;

  return `<div class="lista">${lista.map(c => {
    const suyas = datos.rentas.filter(r => r.clienteId === c.id && r.estado !== "cancelada");
    const gastado = suyas.reduce((s, r) => s + calcularRenta(r).total, 0);
    return `
      <div class="item" data-cliente="${c.id}" role="button" tabindex="0">
        <div class="item__fila">
          <span class="item__nombre">${esc(c.nombre)}</span>
          <span class="item__monto">${usd(gastado)}</span>
        </div>
        <p class="item__det">${esc(c.telefono || "Sin teléfono")} · ${suyas.length} ${suyas.length === 1 ? "renta" : "rentas"}</p>
      </div>`;
  }).join("")}</div>`;
}

/* ---------- vista: flota ---------- */

function vistaFlota() {
  const lista = datos.vehiculos.slice().sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nombre.localeCompare(b.nombre));
  const libres = lista.filter(v => !v.enTaller && !ocupadoHoy(v)).length;

  return `
    <h1 class="titulo">Flota</h1>
    <div class="resumen" style="margin-bottom:14px">
      <div class="dato"><strong>${libres}</strong><span>Disponibles hoy</span></div>
      <div class="dato"><strong>${lista.length}</strong><span>Vehículos en total</span></div>
    </div>
    <div class="lista">
      ${lista.map(v => {
        const r = ocupadoHoy(v);
        const c = r && cliente(r.clienteId);
        const estado = v.enTaller ? `<span class="tag tag--taller">En taller</span>`
          : r ? `<span class="tag tag--entregada">Rentado</span>`
          : `<span class="tag tag--libre">Disponible</span>`;
        return `
          <div class="item" data-vehiculo="${v.id}" role="button" tabindex="0">
            <div class="item__fila">
              <span class="item__nombre">${esc(v.nombre)}</span>
              ${estado}
            </div>
            <p class="item__det">${TIPOS[v.tipo]}${v.placa ? " · " + esc(v.placa) : ""}${r ? " · " + esc(c ? c.nombre : "") + " hasta " + fechaCorta(r.fin) : ""}</p>
          </div>`;
      }).join("")}
    </div>
    <div class="btns"><button class="btn btn--blanco btn--full" id="btn-vehiculo" type="button">+ Agregar vehículo</button></div>
  `;
}

/* ---------- hoja (formularios) ---------- */

function abrirHoja(titulo, html) {
  $("#hoja-titulo").textContent = titulo;
  $("#hoja-cuerpo").innerHTML = html;
  $("#hoja").hidden = false;
  document.body.style.overflow = "hidden";
  $("#hoja-cuerpo").scrollTop = 0;
}

function cerrarHoja() {
  $("#hoja").hidden = true;
  document.body.style.overflow = "";
}

/* renta */

function abrirRenta(id, previo = {}) {
  const r = id ? datos.rentas.find(x => x.id === id) : null;
  const c = r ? cliente(r.clienteId) : null;
  const a = datos.ajustes;
  const v0 = previo.vehiculoId || (r && r.vehiculoId) || "";
  const precio0 = r ? r.precioDia : previo.precioDia ?? (v0 && vehiculo(v0) ? a.precio[vehiculo(v0).tipo] : a.precio.four);

  const opcionesVeh = datos.vehiculos.map(v =>
    `<option value="${v.id}" ${v.id === v0 ? "selected" : ""}>${esc(v.nombre)}${v.enTaller ? " (en taller)" : ""}</option>`).join("");

  abrirHoja(r ? "Editar renta" : "Nueva renta", `
    <form id="form-renta" autocomplete="off">
      <div id="r-choque"></div>
      <div class="campo">
        <label for="r-nombre">Cliente</label>
        <input id="r-nombre" list="lista-nombres" required value="${esc(c ? c.nombre : "")}" placeholder="Nombre del cliente">
        <datalist id="lista-nombres">${datos.clientes.map(x => `<option value="${esc(x.nombre)}">`).join("")}</datalist>
      </div>
      <div class="campo">
        <label for="r-tel">Teléfono / WhatsApp</label>
        <input id="r-tel" type="tel" inputmode="tel" value="${esc(c ? c.telefono : previo.telefono || "")}" placeholder="809 000 0000">
      </div>
      <div class="campo">
        <label for="r-veh">Vehículo</label>
        <select id="r-veh" required>
          <option value="">Elige uno</option>
          ${opcionesVeh}
        </select>
      </div>
      <div class="fila2">
        <div class="campo">
          <label for="r-inicio">Entrega</label>
          <input id="r-inicio" type="date" required value="${r ? r.inicio : previo.inicio || hoyISO()}">
        </div>
        <div class="campo">
          <label for="r-fin">Devolución</label>
          <input id="r-fin" type="date" required value="${r ? r.fin : previo.fin || hoyISO(1)}">
        </div>
      </div>
      <div class="fila2">
        <div class="campo">
          <label for="r-hora">Hora de entrega</label>
          <input id="r-hora" type="time" value="${r ? esc(r.hora || "") : "09:00"}">
        </div>
        <div class="campo">
          <label for="r-estado">Estado</label>
          <select id="r-estado">
            ${Object.entries(ESTADOS).map(([k, t]) => `<option value="${k}" ${(r ? r.estado : "reservada") === k ? "selected" : ""}>${t}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="campo">
        <label for="r-lugar">Lugar de entrega</label>
        <input id="r-lugar" value="${esc(r ? r.lugar : "")}" placeholder="Hotel, villa o local">
      </div>
      <div class="fila2">
        <div class="campo">
          <label for="r-precio">Precio por día (US$)</label>
          <input id="r-precio" type="number" inputmode="decimal" value="${precio0}">
        </div>
        <div class="campo">
          <label for="r-desc">Descuento (%)</label>
          <input id="r-desc" type="number" inputmode="decimal" min="0" max="100" value="${r ? r.descuento || 0 : previo.descuento || 0}">
        </div>
      </div>
      <div class="fila2">
        <div class="campo">
          <label for="r-pagado">Pagado (US$)</label>
          <input id="r-pagado" type="number" inputmode="decimal" value="${r ? r.pagado || 0 : 0}">
        </div>
        <div class="campo">
          <label for="r-dep">Depósito recibido (US$)</label>
          <input id="r-dep" type="number" inputmode="decimal" value="${r ? r.deposito || 0 : 0}">
        </div>
      </div>
      <div id="r-total"></div>
      <div class="campo" style="margin-top:14px">
        <label for="r-notas">Notas</label>
        <textarea id="r-notas" placeholder="Gasolina, daños, documento recibido...">${esc(r ? r.notas : "")}</textarea>
      </div>
      <div class="btns">
        <button class="btn btn--naranja btn--full" type="submit">Guardar</button>
        ${r ? `
          <div class="btns btns--2" style="margin-top:0">
            <a class="btn btn--verde" id="r-wa" href="#" target="_blank" rel="noopener">Confirmar por WhatsApp</a>
            <button class="btn btn--rojo" type="button" id="r-borrar">Eliminar</button>
          </div>` : ""}
      </div>
    </form>
  `);

  const form = $("#form-renta");
  const veh = $("#r-veh");

  // Al escribir un nombre que ya existe, llena su teléfono
  $("#r-nombre").addEventListener("change", e => {
    const ex = datos.clientes.find(x => x.nombre.toLowerCase() === e.target.value.trim().toLowerCase());
    if (ex && !$("#r-tel").value) $("#r-tel").value = ex.telefono || "";
  });

  veh.addEventListener("change", () => {
    const v = vehiculo(veh.value);
    if (v) $("#r-precio").value = a.precio[v.tipo];
    refrescar();
  });
  ["#r-inicio", "#r-fin", "#r-precio", "#r-desc", "#r-pagado", "#r-estado"].forEach(s => $(s).addEventListener("input", refrescar));
  refrescar();

  form.addEventListener("submit", e => {
    e.preventDefault();
    const borrador = leerFormRenta(r);
    if (!borrador.nombre) return avisar("Escribe el nombre del cliente");
    if (!borrador.vehiculoId) return avisar("Elige un vehículo");
    if (borrador.fin < borrador.inicio) return avisar("La devolución no puede ser antes de la entrega");
    if (choques(borrador).length && !confirm("Ese vehículo ya está reservado en esas fechas. ¿Guardar de todas formas?")) return;

    const cl = buscarOCrearCliente(borrador.nombre, borrador.telefono);
    const renta = Object.assign(r || { id: uid(), creada: new Date().toISOString() }, {
      clienteId: cl.id,
      vehiculoId: borrador.vehiculoId,
      inicio: borrador.inicio,
      fin: borrador.fin,
      hora: borrador.hora,
      estado: borrador.estado,
      lugar: borrador.lugar,
      precioDia: borrador.precioDia,
      descuento: borrador.descuento,
      pagado: borrador.pagado,
      deposito: borrador.deposito,
      notas: borrador.notas
    });
    if (!r) datos.rentas.push(renta);
    guardar();
    cerrarHoja();
    pintar();
    avisar(r ? "Renta actualizada" : "Renta creada");
  });

  if (r) {
    $("#r-borrar").addEventListener("click", () => {
      if (!confirm("¿Eliminar esta renta? No se puede deshacer.")) return;
      datos.rentas = datos.rentas.filter(x => x.id !== r.id);
      guardar();
      cerrarHoja();
      pintar();
      avisar("Renta eliminada");
    });
  }

  function refrescar() {
    const b = leerFormRenta(r);
    const calc = calcularRenta(b);
    const debe = Math.max(0, calc.total - b.pagado);
    $("#r-total").innerHTML = `
      <div class="total">
        <div class="total__linea"><span>${calc.dias} ${calc.dias === 1 ? "día" : "días"} × ${usd(b.precioDia)}</span><span>${usd(calc.bruto)}</span></div>
        ${calc.desc ? `<div class="total__linea"><span>Descuento</span><span>−${usd(calc.desc)}</span></div>` : ""}
        <div class="total__linea"><span>Pagado</span><span>${usd(b.pagado)}</span></div>
        <div class="total__grande">
          <span>${debe > 0 ? "Falta cobrar" : "Total"}</span>
          <div><strong>${usd(debe > 0 ? debe : calc.total)}</strong><div class="total__rd">${rd((debe > 0 ? debe : calc.total) * a.tasa)}</div></div>
        </div>
      </div>`;

    const otros = choques(b);
    $("#r-choque").innerHTML = otros.length
      ? `<div class="alerta">⚠️ Este vehículo ya está ocupado: ${otros.map(o => esc((cliente(o.clienteId) || {}).nombre || "otra renta") + " (" + fechaCorta(o.inicio) + " → " + fechaCorta(o.fin) + ")").join(", ")}</div>`
      : "";

    if (r && $("#r-wa")) {
      const tel = $("#r-tel").value;
      $("#r-wa").href = linkWa(tel, mensajeRenta(Object.assign({}, r, b), "confirmacion"));
    }
  }
}

function leerFormRenta(r) {
  return {
    id: r ? r.id : "_nuevo",
    nombre: $("#r-nombre").value.trim(),
    telefono: $("#r-tel").value.trim(),
    vehiculoId: $("#r-veh").value,
    inicio: $("#r-inicio").value || hoyISO(),
    fin: $("#r-fin").value || $("#r-inicio").value || hoyISO(1),
    hora: $("#r-hora").value,
    estado: $("#r-estado").value,
    lugar: $("#r-lugar").value.trim(),
    precioDia: num($("#r-precio").value),
    descuento: num($("#r-desc").value),
    pagado: num($("#r-pagado").value),
    deposito: num($("#r-dep").value),
    notas: $("#r-notas").value.trim()
  };
}

function buscarOCrearCliente(nombre, telefono) {
  const tel = telefono.replace(/\D/g, "");
  let c = datos.clientes.find(x => tel && x.telefono && x.telefono.replace(/\D/g, "") === tel)
    || datos.clientes.find(x => x.nombre.toLowerCase() === nombre.toLowerCase());
  if (c) {
    c.nombre = nombre;
    if (telefono) c.telefono = telefono;
  } else {
    c = { id: uid(), nombre, telefono, documento: "", zona: "", notas: "" };
    datos.clientes.push(c);
  }
  return c;
}

function mensajeRenta(r, tipo) {
  const c = cliente(r.clienteId) || { nombre: r.nombre || "" };
  const v = vehiculo(r.vehiculoId);
  const calc = calcularRenta(r);
  const nombre = (r.nombre || c.nombre || "").split(" ")[0];
  const fecha = iso => fechaDe(iso).toLocaleDateString("es-DO", { weekday: "long", day: "numeric", month: "long" });

  if (tipo === "recordatorio") {
    return `Hola ${nombre} 👋 Te escribimos de Servix. Hoy te entregamos tu ${v ? v.nombre.replace(/\s\d+$/, "") : "vehículo"}` +
      (r.hora ? ` a las ${r.hora}` : "") + (r.lugar ? ` en ${r.lugar}` : "") +
      ". Recuerda tener a mano tu licencia o pasaporte. ¡Nos vemos!";
  }
  if (tipo === "devolucion") {
    return `Hola ${nombre} 👋 Te recordamos que hoy toca devolver el ${v ? v.nombre.replace(/\s\d+$/, "") : "vehículo"}. ` +
      "Avísanos a qué hora y dónde lo recogemos. ¡Gracias por rodar con Servix!";
  }
  const debe = Math.max(0, calc.total - num(r.pagado));
  return `Hola ${nombre} 👋 Tu reserva con Servix Solutions Group está confirmada:\n\n` +
    `🏍️ ${v ? v.nombre.replace(/\s\d+$/, "") : ""}\n` +
    `📅 Entrega: ${fecha(r.inicio)}${r.hora ? " a las " + r.hora : ""}\n` +
    `📅 Devolución: ${fecha(r.fin)}\n` +
    (r.lugar ? `📍 ${r.lugar}\n` : "") +
    `💵 Total: ${usd(calc.total)} (${calc.dias} ${calc.dias === 1 ? "día" : "días"})\n` +
    (num(r.pagado) ? `✅ Pagado: ${usd(r.pagado)}\n` : "") +
    (debe ? `⏳ Pendiente: ${usd(debe)}\n` : "") +
    "\nTrae tu licencia o pasaporte. ¡Gracias por elegirnos!";
}

/* cliente */

function abrirCliente(id) {
  const c = cliente(id);
  if (!c) return;
  const suyas = datos.rentas.filter(r => r.clienteId === id).sort((a, b) => b.inicio.localeCompare(a.inicio));

  abrirHoja(c.nombre, `
    <form id="form-cliente">
      <div class="campo"><label for="cl-nombre">Nombre</label><input id="cl-nombre" required value="${esc(c.nombre)}"></div>
      <div class="campo"><label for="cl-tel">Teléfono / WhatsApp</label><input id="cl-tel" type="tel" inputmode="tel" value="${esc(c.telefono)}"></div>
      <div class="campo"><label for="cl-doc">Licencia o pasaporte</label><input id="cl-doc" value="${esc(c.documento)}" placeholder="Opcional"></div>
      <div class="campo"><label for="cl-zona">Hotel o zona</label><input id="cl-zona" value="${esc(c.zona)}"></div>
      <div class="campo"><label for="cl-notas">Notas</label><textarea id="cl-notas">${esc(c.notas)}</textarea></div>
      <div class="btns btns--2">
        <button class="btn btn--naranja" type="submit">Guardar</button>
        ${c.telefono ? `<a class="btn btn--verde" href="${linkWa(c.telefono, "Hola " + c.nombre.split(" ")[0] + " 👋 Te escribimos de Servix Solutions Group.")}" target="_blank" rel="noopener">WhatsApp</a>` : `<span></span>`}
      </div>
    </form>
    <p class="subtitulo">Historial</p>
    ${suyas.length ? `<div class="lista">${suyas.map(r => tarjetaRenta(r)).join("")}</div>` : `<div class="vacio">Sin rentas.</div>`}
    <div class="btns"><button class="btn btn--rojo btn--full" id="cl-borrar" type="button">Eliminar cliente</button></div>
  `);

  $("#form-cliente").addEventListener("submit", e => {
    e.preventDefault();
    c.nombre = $("#cl-nombre").value.trim() || c.nombre;
    c.telefono = $("#cl-tel").value.trim();
    c.documento = $("#cl-doc").value.trim();
    c.zona = $("#cl-zona").value.trim();
    c.notas = $("#cl-notas").value.trim();
    guardar();
    cerrarHoja();
    pintar();
    avisar("Cliente guardado");
  });

  $("#cl-borrar").addEventListener("click", () => {
    if (suyas.length) return avisar("Tiene rentas guardadas. Elimínalas primero.");
    if (!confirm("¿Eliminar este cliente?")) return;
    datos.clientes = datos.clientes.filter(x => x.id !== id);
    guardar();
    cerrarHoja();
    pintar();
  });
}

/* vehículo */

function abrirVehiculo(id) {
  const v = id ? vehiculo(id) : null;
  abrirHoja(v ? v.nombre : "Nuevo vehículo", `
    <form id="form-veh">
      <div class="campo"><label for="v-nombre">Nombre</label><input id="v-nombre" required value="${esc(v ? v.nombre : "")}" placeholder="Ej: Four wheel azul"></div>
      <div class="fila2">
        <div class="campo">
          <label for="v-tipo">Tipo</label>
          <select id="v-tipo">
            ${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}" ${v && v.tipo === k ? "selected" : ""}>${t}</option>`).join("")}
          </select>
        </div>
        <div class="campo"><label for="v-placa">Placa</label><input id="v-placa" value="${esc(v ? v.placa : "")}" placeholder="Opcional"></div>
      </div>
      <div class="campo">
        <label><input id="v-taller" type="checkbox" ${v && v.enTaller ? "checked" : ""} style="width:auto;min-height:0;margin-right:6px;-webkit-appearance:checkbox;appearance:auto"> En taller (no disponible)</label>
      </div>
      <div class="btns ${v ? "btns--2" : ""}">
        <button class="btn btn--naranja" type="submit">Guardar</button>
        ${v ? `<button class="btn btn--rojo" type="button" id="v-borrar">Eliminar</button>` : ""}
      </div>
    </form>
  `);

  $("#form-veh").addEventListener("submit", e => {
    e.preventDefault();
    const nuevo = v || { id: uid() };
    nuevo.nombre = $("#v-nombre").value.trim();
    nuevo.tipo = $("#v-tipo").value;
    nuevo.placa = $("#v-placa").value.trim();
    nuevo.enTaller = $("#v-taller").checked;
    if (!v) datos.vehiculos.push(nuevo);
    guardar();
    cerrarHoja();
    pintar();
  });

  if (v) {
    $("#v-borrar").addEventListener("click", () => {
      if (datos.rentas.some(r => r.vehiculoId === v.id && (r.estado === "reservada" || r.estado === "entregada"))) {
        return avisar("Tiene rentas activas o reservadas");
      }
      if (!confirm("¿Eliminar " + v.nombre + "?")) return;
      datos.vehiculos = datos.vehiculos.filter(x => x.id !== v.id);
      guardar();
      cerrarHoja();
      pintar();
    });
  }
}

/* ajustes */

function abrirAjustes() {
  const a = datos.ajustes;
  abrirHoja("Ajustes", `
    <form id="form-aj">
      <p class="subtitulo" style="margin-top:4px">Precios por día (US$)</p>
      <div class="fila2">
        <div class="campo"><label for="aj-pf">Four wheel</label><input id="aj-pf" type="number" inputmode="decimal" value="${a.precio.four}"></div>
        <div class="campo"><label for="aj-pp">Pasola</label><input id="aj-pp" type="number" inputmode="decimal" value="${a.precio.pasola}"></div>
      </div>
      <p class="subtitulo">Depósito de garantía (US$)</p>
      <div class="fila2">
        <div class="campo"><label for="aj-df">Four wheel</label><input id="aj-df" type="number" inputmode="decimal" value="${a.deposito.four}"></div>
        <div class="campo"><label for="aj-dp">Pasola</label><input id="aj-dp" type="number" inputmode="decimal" value="${a.deposito.pasola}"></div>
      </div>
      <div class="campo">
        <label for="aj-tasa">Tasa del dólar (RD$ por US$1)</label>
        <input id="aj-tasa" type="number" inputmode="decimal" value="${a.tasa}">
        <p class="ayuda">Se usa para mostrar los montos en pesos.</p>
      </div>
      <div class="campo">
        <label for="aj-pin">PIN para abrir la app</label>
        <input id="aj-pin" type="password" inputmode="numeric" maxlength="6" value="${esc(a.pin)}" placeholder="Déjalo vacío para no usar PIN">
      </div>
      <button class="btn btn--naranja btn--full" type="submit">Guardar ajustes</button>
    </form>

    <p class="subtitulo">Respaldo</p>
    <p class="ayuda" style="margin-bottom:10px">Los datos viven solo en este teléfono. Exporta un respaldo cada semana y guárdalo en Archivos, iCloud o WhatsApp.</p>
    <div class="btns btns--2" style="margin-top:0">
      <button class="btn" id="aj-exportar" type="button">Exportar respaldo</button>
      <label class="btn btn--claro" for="aj-importar">Importar respaldo</label>
    </div>
    <input id="aj-importar" type="file" accept="application/json,.json" hidden>
    <div class="btns"><button class="btn btn--rojo btn--full" id="aj-borrar" type="button">Borrar todos los datos</button></div>
    <p class="ayuda" style="text-align:center;margin-top:20px">Servix Admin · hecho por ViRav Studio</p>
  `);

  $("#form-aj").addEventListener("submit", e => {
    e.preventDefault();
    a.precio.four = num($("#aj-pf").value);
    a.precio.pasola = num($("#aj-pp").value);
    a.deposito.four = num($("#aj-df").value);
    a.deposito.pasola = num($("#aj-dp").value);
    a.tasa = num($("#aj-tasa").value) || a.tasa;
    a.pin = $("#aj-pin").value.replace(/\D/g, "");
    guardar();
    cerrarHoja();
    pintar();
    avisar("Ajustes guardados");
  });

  $("#aj-exportar").addEventListener("click", exportar);

  $("#aj-importar").addEventListener("change", e => {
    const archivo = e.target.files[0];
    if (!archivo) return;
    const lector = new FileReader();
    lector.onload = () => {
      try {
        const d = JSON.parse(lector.result);
        if (!d.rentas || !d.vehiculos) throw new Error("formato");
        if (!confirm("Esto reemplaza los datos actuales por los del respaldo. ¿Continuar?")) return;
        localStorage.setItem(CLAVE, JSON.stringify(d));
        datos = cargar();
        cerrarHoja();
        pintar();
        avisar("Respaldo importado");
      } catch (err) {
        avisar("Ese archivo no es un respaldo válido");
      }
    };
    lector.readAsText(archivo);
  });

  $("#aj-borrar").addEventListener("click", () => {
    if (!confirm("¿Borrar TODOS los datos? Exporta un respaldo antes si lo necesitas.")) return;
    if (!confirm("Última confirmación: se borran rentas, clientes y flota.")) return;
    datos = datosIniciales();
    guardar();
    cerrarHoja();
    pintar();
    avisar("Datos borrados");
  });
}

function exportar() {
  const json = JSON.stringify(datos, null, 2);
  const nombre = "servix-respaldo-" + hoyISO() + ".json";
  const archivo = new File([json], nombre, { type: "application/json" });

  // En iPhone, compartir deja guardarlo en Archivos o mandarlo por WhatsApp
  if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
    navigator.share({ files: [archivo], title: "Respaldo Servix" }).catch(() => {});
    return;
  }
  const url = URL.createObjectURL(archivo);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- PIN ---------- */

function revisarPin() {
  const pin = datos.ajustes.pin;
  if (!pin) return;
  const bloqueo = $("#bloqueo");
  const entrada = $("#pin-entrada");
  bloqueo.hidden = false;
  entrada.value = "";
  setTimeout(() => entrada.focus(), 100);
  entrada.oninput = () => {
    $("#pin-error").textContent = "";
    if (entrada.value.length >= pin.length) {
      if (entrada.value === pin) {
        bloqueo.hidden = true;
      } else {
        $("#pin-error").textContent = "PIN incorrecto";
        entrada.value = "";
      }
    }
  };
}

/* ---------- eventos generales ---------- */

$("#tabs").addEventListener("click", e => {
  const b = e.target.closest("button[data-tab]");
  if (b) irA(b.dataset.tab);
});

$("#btn-nueva").addEventListener("click", () => abrirRenta(null));
$("#btn-ajustes").addEventListener("click", abrirAjustes);

$("#hoja").addEventListener("click", e => {
  if (e.target.closest("[data-cerrar]")) cerrarHoja();
});

document.addEventListener("click", e => {
  const est = e.target.closest("[data-estado]");
  if (est) {
    e.stopPropagation();
    const r = datos.rentas.find(x => x.id === est.dataset.id);
    if (r) {
      r.estado = est.dataset.estado;
      guardar();
      pintar();
      avisar(r.estado === "entregada" ? "Marcada como entregada" : "Marcada como devuelta");
    }
    return;
  }
  if (e.target.closest("a")) return;

  const filtro = e.target.closest("[data-filtro]");
  if (filtro) {
    filtroRentas = filtro.dataset.filtro;
    pintar();
    return;
  }

  const ren = e.target.closest("[data-renta]");
  if (ren) return abrirRenta(ren.dataset.renta);

  const cli = e.target.closest("[data-cliente]");
  if (cli) return abrirCliente(cli.dataset.cliente);

  const veh = e.target.closest("[data-vehiculo]");
  if (veh) return abrirVehiculo(veh.dataset.vehiculo);

  if (e.target.closest("#btn-vehiculo")) abrirVehiculo(null);
});

document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("#hoja").hidden) cerrarHoja();
  if (e.key === "Enter" && e.target.matches(".item[role=button]")) e.target.click();
});

// Volver a pedir el PIN cuando la app vuelve de segundo plano
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    revisarPin();
    pintar();
  }
});

/* ---------- inicio ---------- */

const textoFecha = new Date().toLocaleDateString("es-DO", { weekday: "long", day: "numeric", month: "long" });
$("#fecha-hoy").textContent = textoFecha.charAt(0).toUpperCase() + textoFecha.slice(1);
pintar();
revisarPin();

if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
