// ================================================================
//  LÓGICA DE LA PÁGINA
// ================================================================
(function () {
  const C = window.CONFIG;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const fmt = (v) => Math.round(v).toLocaleString("es-MX");

  // ---------- Formatos de fecha ----------
  const opH = { hour: "2-digit", minute: "2-digit", hour12: false };
  const fHora = new Intl.DateTimeFormat("es-MX", opH);
  const fHoraSeg = new Intl.DateTimeFormat("es-MX", { ...opH, second: "2-digit" });
  const fDiaCorto = new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "numeric" });
  const fFecha = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" });
  const fFechaLarga = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long" });
  const fCompleta = new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "numeric", month: "short", ...opH });
  const limpiar = (s) => s.replace(/\./g, "");
  const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function duracion(ms) {
    const s = Math.round(ms / 1000);
    if (s < 60) return s + " s";
    const m = Math.round(s / 60);
    if (m < 60) return m + " min";
    const h = Math.floor(m / 60);
    return h + " h" + (m % 60 ? " " + (m % 60) + " min" : "");
  }
  function hace(t) {
    const s = (Date.now() - t) / 1000;
    if (s < 60) return "hace " + Math.max(1, Math.round(s)) + " s";
    if (s < 3600) return "hace " + Math.round(s / 60) + " min";
    if (s < 86400) return "hace " + Math.round(s / 3600) + " h";
    const d = Math.round(s / 86400);
    return "hace " + d + (d === 1 ? " día" : " días");
  }

  // ---------- Reloj ----------
  const reloj = () => { $("#reloj").textContent = limpiar(fHoraSeg.format(new Date())); };
  reloj(); setInterval(reloj, 1000);

  // ---------- Fuente de datos ----------
  const fuente = window.crearFuente(C);
  const esDemo = C.modo !== "nube";
  $$(".minVivo").forEach(el => el.textContent = C.minutosEnVivo);
  $("#pieModo").textContent = esDemo ? "modo demostración, datos simulados" : "datos en vivo desde Firebase";
  $("#panelDemo").hidden = !esDemo;

  // ---------- Lectura principal ----------
  function dibujarPortada() {
    const e = fuente.estado, r = e.gas / e.umbral;
    const cerrada = e.valvula === "cerrada";
    $("#lecturaValor").textContent = Math.round(e.gas);
    $("#escalaUmbral").style.left = (e.umbral / 4095 * 100) + "%";
    $("#escalaMarca").style.left = Math.min(100, e.gas / 4095 * 100) + "%";
    $("#pctUmbral").textContent = Math.round(r * 100) + " %";
    $("#valUmbral").textContent = fmt(e.umbral);
    const ult = fuente.vivo.map(d => d[1]);
    $("#miniPico").textContent = ult.length ? fmt(Math.max(...ult)) : "—";

    let frase, sub, clase = "";
    if (e.alarma && e.gas >= e.umbral) {
      clase = "peligro"; frase = "Hay una fuga de gas.";
      sub = cerrada ? "La válvula se cerró sola. Ventila el lugar y no prendas aparatos eléctricos."
          : !e.actuadorOnline ? "El actuador no tiene señal: cierra la válvula de gas a mano."
          : "Cerrando la válvula…";
    } else if (e.alarma) {
      clase = "peligro"; frase = "La fuga ya bajó.";
      sub = "La alarma sigue activa. Ventila bien y presiona el botón de rearme del detector.";
    } else if (r >= 0.6) {
      clase = "precaucion"; frase = "Hay algo de gas en el aire.";
      sub = "La lectura está cerca del umbral. Revisa la estufa y el tanque.";
    } else {
      frase = "El aire está limpio.";
      sub = cerrada ? "La válvula sigue cerrada. Ábrela a mano cuando sea seguro."
                    : "Lectura normal. Si cruza el umbral, la válvula se cierra sola.";
    }
    const portada = $(".portada");
    portada.classList.remove("peligro", "precaucion");
    if (clase) portada.classList.add(clase);
    if ($("#frase").textContent !== frase) $("#frase").textContent = frase;
    $("#fraseSub").textContent = sub;
  }

  function dibujarVivo() {
    const e = fuente.estado, ahora = e.ts || Date.now();
    const col = e.alarma ? css("--rojo") : css("--tinta");
    window.graficaLineas($("#graficaVivo"), {
      series: [{ nombre: "Gas", datos: fuente.vivo, color: col, area: true, areaOpacidad: .07, grosor: 1.6 }],
      umbral: e.umbral, zona: false,
      xMin: ahora - C.minutosEnVivo * 60e3, xMax: ahora,
      alto: window.innerWidth < 640 ? 240 : 300,
      formatoX: (t) => limpiar(fHora.format(t)),
      formatoTip: (t) => limpiar(fHoraSeg.format(t)),
      puntoFinal: true, marcasX: 5
    });
  }

  // ---------- Estados ----------
  function ponerEstado(id, cls, valor, sub) {
    const el = $(id);
    el.classList.remove("ok", "warn", "bad");
    if (cls) el.classList.add(cls);
    el.querySelector(".estado-val span").textContent = valor;
    el.querySelector(".estado-sub").textContent = sub;
  }

  function dibujarEstados() {
    const e = fuente.estado, cerrada = e.valvula === "cerrada";
    if (e.actuadorOnline) ponerEstado("#estActuador", "ok", "Conectado", "Tiene corriente · señal " + hace(e.ultimaSenal));
    else ponerEstado("#estActuador", "bad", "Sin señal", e.ultimaSenal ? "¿Se fue la luz? Última señal a las " + limpiar(fHora.format(e.ultimaSenal)) : "Todavía no se ha conectado");

    if (cerrada) ponerEstado("#estValvula", "warn", "Cerrada", "Se abre a mano cuando sea seguro");
    else ponerEstado("#estValvula", "ok", "Abierta", "El gas pasa normalmente");

    if (e.detectorOnline) ponerEstado("#estDetector", "ok", "En línea", "Sensor MQ-2 midiendo");
    else ponerEstado("#estDetector", "bad", "Sin señal", e.ts ? "Última lectura " + hace(e.ts) : "Esperando la primera lectura");

    const p = $("#pildoraModo");
    p.className = "modo " + (esDemo ? "" : e.detectorOnline ? "vivo" : "caido");
    p.querySelector("span").textContent = esDemo ? "Demostración" : e.detectorOnline ? "En vivo" : "Sin conexión";

    const aviso = $("#aviso");
    let titulo = null, detalle = "", ambar = false;
    if (e.alarma) {
      titulo = "Fuga de gas detectada.";
      detalle = cerrada ? "Válvula cerrada automáticamente." : !e.actuadorOnline ? "El actuador no responde." : "Cerrando válvula…";
    } else if (!e.detectorOnline) {
      titulo = "El detector no está mandando datos."; ambar = true;
      detalle = fuente.estado.ts ? "Última lectura a las " + limpiar(fHora.format(fuente.estado.ts)) + ". Puede estar sin internet: guarda las lecturas y las sube al reconectarse."
                                 : "Todavía no llega ninguna lectura. Revisa que el ESP32 esté conectado a internet.";
    }
    aviso.hidden = !titulo;
    aviso.classList.toggle("ambar", ambar);
    if (titulo) { $("#avisoTitulo").textContent = titulo; $("#avisoDetalle").textContent = detalle; }
  }

  // ---------- Historial ----------
  let rango = "dia";
  const NOMBRES = { dia: "últimas 24 horas", semana: "últimos 7 días", mes: "últimos 30 días" };
  $$(".pestanas button").forEach((b) => {
    b.addEventListener("click", () => {
      rango = b.dataset.rango;
      $$(".pestanas button").forEach(x => x.classList.toggle("activo", x === b));
      $("#graficaHist")._hx = null;
      dibujarHistorial();
    });
  });

  function dibujarHistorial() {
    const h = fuente.historial(rango), e = fuente.estado;
    $("#histRango").textContent = NOMBRES[rango];
    $("#stProm").textContent = h.promedio.length ? fmt(h.stats.promedio) : "—";
    $("#stMax").textContent = h.promedio.length ? fmt(h.stats.maximo) : "—";
    $("#stMax").classList.toggle("bad", h.stats.maximo > e.umbral);
    $("#stFugas").textContent = h.stats.fugas;
    $("#stFugas").classList.toggle("bad", h.stats.fugas > 0);
    $("#stAlerta").textContent = h.stats.alerta ? duracion(h.stats.alerta) : "0 min";

    const cont = $("#graficaHist");
    if (!h.promedio.length) {
      cont.innerHTML = `<div class="vacio">Todavía no hay historial; se irá llenando con las lecturas.</div>`;
      return;
    }
    const fx = rango === "dia" ? (t) => limpiar(fHora.format(t))
             : rango === "semana" ? (t) => limpiar(fDiaCorto.format(t))
             : (t) => limpiar(fFecha.format(t));
    window.graficaLineas(cont, {
      series: [
        { nombre: "Promedio", datos: h.promedio, color: css("--tinta"), grosor: 1.6 },
        { nombre: "Máximo", datos: h.maximo, color: css("--max"), grosor: 1.2 }
      ],
      umbral: e.umbral, zona: false, xMin: h.desde, xMax: h.hasta,
      alto: window.innerWidth < 640 ? 250 : 330,
      formatoX: fx,
      formatoTip: (t) => limpiar(fCompleta.format(t)),
      marcasX: rango === "semana" ? 7 : 6
    });
  }

  // ---------- Registro de fugas ----------
  let verTodas = false, firmaRegistro = "", vistos = null;
  $("#btnVerTodas").addEventListener("click", () => { verTodas = !verTodas; firmaRegistro = ""; dibujarRegistro(); });

  function dibujarRegistro() {
    const ev = [...fuente.eventos].sort((a, b) => b.inicio - a.inicio);
    const firma = ev.length + "|" + ev.slice(0, 8).map(e => (e.fin || 0) + ":" + Math.round(e.pico) + ":" + e.valvulaCerrada).join(",") + "|" + Math.floor(Date.now() / 10e3);
    if (firma === firmaRegistro) return;
    firmaRegistro = firma;
    $("#conteoFugas").textContent = ev.length + (ev.length === 1 ? " registro" : " registros");
    const lista = $("#listaFugas");
    if (!ev.length) {
      lista.innerHTML = `<div class="fila sin">Sin fugas registradas.</div>`;
      $("#btnVerTodas").hidden = true;
      return;
    }
    const nuevos = vistos ? ev.filter(e => !vistos.has(e.inicio)).map(e => e.inicio) : [];
    vistos = new Set(ev.map(e => e.inicio));
    const mostrar = verTodas ? ev : ev.slice(0, 6);
    lista.innerHTML = mostrar.map(e => {
      const activa = !e.fin;
      return `<div class="fila ${activa ? "activa" : ""} ${nuevos.includes(e.inicio) ? "nueva" : ""}">
        <span class="fecha"><b>${mayus(limpiar(fFechaLarga.format(e.inicio)))} · ${limpiar(fHora.format(e.inicio))}</b><small>${activa ? "en curso" : hace(e.inicio)}</small></span>
        <span class="dur">${activa ? "En curso · " + duracion(Date.now() - e.inicio) : duracion(e.fin - e.inicio)}</span>
        <span class="pico">${fmt(e.pico)}</span>
        <span class="valv ${e.valvulaCerrada ? "" : "no"}"><i></i>${e.valvulaCerrada ? "Cerrada sola" : "Sin cierre"}</span>
      </div>`;
    }).join("");
    const btn = $("#btnVerTodas");
    btn.hidden = ev.length <= 6;
    btn.textContent = verTodas ? "Ver menos" : "Ver las " + ev.length;
  }

  // ---------- Simulación ----------
  if (esDemo) {
    const msg = (t) => { $("#demoMsg").textContent = t; };
    $("#btnFuga").addEventListener("click", () => { fuente.simularFuga(); msg("La lectura va a subir…"); window.scrollTo({ top: 0, behavior: "smooth" }); });
    $("#btnRearmar").addEventListener("click", () => msg(fuente.rearmar() ? "Alarma rearmada." : "Aún hay gas arriba del umbral."));
    $("#btnAbrir").addEventListener("click", () => msg(fuente.reabrirValvula() ? "Válvula abierta (en la vida real, a mano)." : "Primero rearma la alarma."));
    $("#btnLuz").addEventListener("click", () => {
      fuente.alternarLuz();
      $("#btnLuz").textContent = fuente.estado.actuadorOnline ? "Cortar luz al actuador" : "Regresar luz al actuador";
      msg(fuente.estado.actuadorOnline ? "El actuador volvió a tener corriente." : "Sin luz: el actuador deja de mandar señal.");
    });
  }

  // ---------- Ciclo principal ----------
  let ultimoHist = 0, numEventos = -1;
  function actualizar(forzar) {
    dibujarPortada(); dibujarVivo(); dibujarEstados(); dibujarRegistro();
    const t = Date.now();
    if (forzar === true || t - ultimoHist > 60e3 || fuente.eventos.length !== numEventos) {
      dibujarHistorial(); ultimoHist = t; numEventos = fuente.eventos.length;
    }
  }
  function dibujarTodo() { firmaRegistro = ""; dibujarPortada(); dibujarVivo(); dibujarEstados(); dibujarHistorial(); dibujarRegistro(); }
  let espera;
  window.addEventListener("resize", () => { clearTimeout(espera); espera = setTimeout(dibujarTodo, 150); });

  fuente.iniciar(actualizar);
  dibujarHistorial();
})();
