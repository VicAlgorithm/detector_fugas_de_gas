// ================================================================
//  FUENTES DE DATOS
//  Las dos fuentes (demo y esp32) entregan lo mismo a la página:
//    estado   → { gas, umbral, alarma, valvula, actuadorOnline,
//                 detectorOnline, ultimaSenal, ts }
//    vivo     → [[tiempo, lectura], ...]  (últimos minutos)
//    muestras → [[t5min, promedio, maximo], ...]  (historial)
//    eventos  → [{ inicio, fin, pico, valvulaCerrada }, ...]
// ================================================================
(function () {
  const MIN = 60e3, HORA = 60 * MIN, DIA = 24 * HORA, CUBETA = 5 * MIN;

  // ---------- Utilidades ----------
  function aleatorioSemilla(a) {            // generador repetible
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

  // Agrupa muestras de 5 min en cubetas más grandes
  function agrupar(muestras, desde, hasta, tamano) {
    const mapa = new Map();
    for (const [t, prom, max] of muestras) {
      if (t < desde || t > hasta) continue;
      const k = Math.floor(t / tamano) * tamano;
      const c = mapa.get(k) || { s: 0, n: 0, m: 0 };
      c.s += prom; c.n++; c.m = Math.max(c.m, max);
      mapa.set(k, c);
    }
    const llaves = [...mapa.keys()].sort((a, b) => a - b);
    return {
      promedio: llaves.map(k => [k + tamano / 2, mapa.get(k).s / mapa.get(k).n]),
      maximo: llaves.map(k => [k + tamano / 2, mapa.get(k).m])
    };
  }

  const RANGOS = {
    dia:    { dur: DIA,      cubeta: 30 * MIN },
    semana: { dur: 7 * DIA,  cubeta: 3 * HORA },
    mes:    { dur: 30 * DIA, cubeta: 8 * HORA }
  };

  function historialDe(fuente, rango) {
    const r = RANGOS[rango], ahora = Date.now(), desde = ahora - r.dur;
    const g = agrupar(fuente.muestras, desde, ahora, r.cubeta);
    const dentro = fuente.muestras.filter(m => m[0] >= desde);
    const ev = fuente.eventos.filter(e => e.inicio >= desde);
    const promedio = dentro.length ? dentro.reduce((s, m) => s + m[1], 0) / dentro.length : 0;
    const maximo = dentro.reduce((s, m) => Math.max(s, m[2]), 0);
    const alerta = ev.reduce((s, e) => s + ((e.fin || ahora) - e.inicio), 0);
    return { ...g, desde, hasta: ahora, stats: { promedio, maximo, fugas: ev.length, alerta } };
  }

  // Acumula una lectura en la cubeta de 5 min correspondiente
  function acumular(fuente, t, v) {
    const k = Math.floor(t / CUBETA) * CUBETA;
    const ult = fuente.muestras[fuente.muestras.length - 1];
    if (ult && ult[0] === k) {
      ult[3] = (ult[3] || 1) + 1;
      ult[1] += (v - ult[1]) / ult[3];
      ult[2] = Math.max(ult[2], v);
    } else {
      fuente.muestras.push([k, v, v, 1]);
    }
    const corte = t - 31 * DIA;
    while (fuente.muestras.length && fuente.muestras[0][0] < corte) fuente.muestras.shift();
  }

  // Detecta inicio / fin de fuga a partir de lecturas
  function seguirEventos(fuente, t, v, umbral, valvula) {
    let ev = fuente.eventoActual;
    if (v > umbral && !ev) {
      ev = fuente.eventoActual = { inicio: t, fin: null, pico: v, valvulaCerrada: false };
      fuente.eventos.push(ev);
    }
    if (ev) {
      ev.pico = Math.max(ev.pico, v);
      if (valvula === "cerrada") ev.valvulaCerrada = true;
      if (v < umbral * 0.95) { ev.fin = t; fuente.eventoActual = null; }
    }
  }

  // ================================================================
  //  MODO DEMO — simula un mes de lecturas y lecturas en vivo
  // ================================================================
  function FuenteDemo(cfg) {
    const rnd = aleatorioSemilla(20261203);
    const umbral = cfg.umbral;
    this.muestras = []; this.eventos = []; this.vivo = []; this.eventoActual = null;

    // Nivel normal de la casa: más alto a las horas de cocinar
    function base(t) {
      const d = new Date(t), h = d.getHours() + d.getMinutes() / 60;
      const coc = (c, a) => a * Math.exp(-((h - c) ** 2) / 0.45);
      return 640 + coc(8.2, 170) + coc(14.5, 240) + coc(20.3, 210) + 25 * Math.sin(t / 7.3e6);
    }
    this.base = base;

    // Fugas del último mes (días antes de hoy, pico)
    const ahora = Date.now();
    const fugas = [[27.4, 2650], [19.7, 3380], [12.2, 2240], [6.6, 3050], [3.3, 2480], [0.28, 2890]]
      .map(([d, p]) => ({ t0: ahora - d * DIA, pico: p, dur: (4 + rnd() * 7) * MIN }));
    function fuga(t) {
      let s = 0;
      for (const f of fugas) {
        const x = t - f.t0;
        if (x < 0 || x > f.dur * 3) continue;
        const subida = Math.min(1, x / (1.2 * MIN));
        const bajada = x > f.dur * 0.35 ? Math.exp(-(x - f.dur * 0.35) / (f.dur * 0.35)) : 1;
        s += (f.pico - 700) * subida * bajada;
      }
      return s;
    }

    // Un mes de historial, minuto a minuto
    const inicio = Math.floor((ahora - 30 * DIA) / CUBETA) * CUBETA;
    for (let t = inicio; t < ahora - CUBETA; t += CUBETA) {
      let s = 0, m = 0;
      for (let i = 0; i < 5; i++) {
        const tt = t + i * MIN;
        const v = limitar(base(tt) + (rnd() - 0.5) * 70 + fuga(tt), 0, 4095);
        s += v; m = Math.max(m, v);
        seguirEventos(this, tt, v, umbral, "cerrada");
      }
      this.muestras.push([t, s / 5, m, 5]);
    }
    this.eventoActual = null;
    if (this.eventos[2]) this.eventos[2].valvulaCerrada = false;   // una vez el actuador no tenía luz

    // Estado en vivo
    this.estado = {
      gas: base(ahora), umbral, alarma: false, valvula: "abierta",
      actuadorOnline: true, detectorOnline: true, ultimaSenal: ahora, ts: ahora
    };
    // Rellenar la gráfica en vivo con los últimos minutos
    const ventana = cfg.minutosEnVivo * MIN;
    for (let t = ahora - ventana; t < ahora; t += cfg.intervaloMs)
      this.vivo.push([t, base(t) + (rnd() - 0.5) * 60]);

    let fugaVivo = null, ruido = 0;
    this.simularFuga = () => { if (!fugaVivo) fugaVivo = { t0: Date.now(), pico: 2700 + rnd() * 800 }; };
    this.rearmar = () => { if (this.estado.gas < umbral) this.estado.alarma = false; return !this.estado.alarma; };
    this.reabrirValvula = () => { if (!this.estado.alarma) this.estado.valvula = "abierta"; return this.estado.valvula === "abierta"; };
    this.alternarLuz = () => { this.estado.actuadorOnline = !this.estado.actuadorOnline; this.estado.ultimaSenal = Date.now(); };

    this.iniciar = (alActualizar) => {
      const paso = () => {
        const t = Date.now(), e = this.estado;
        ruido = ruido * 0.8 + (rnd() - 0.5) * 30;
        let v = base(t) + ruido;
        if (fugaVivo) {
          const x = (t - fugaVivo.t0) / 1000;
          const k = x < 6 ? x / 6 : x < 16 ? 1 : Math.exp(-(x - 16) / 9);
          v += (fugaVivo.pico - 700) * k;
          if (x > 60) fugaVivo = null;
        }
        v = limitar(v, 0, 4095);
        e.gas = v; e.ts = t;
        if (v > umbral && !e.alarma) {
          e.alarma = true;
          if (e.actuadorOnline) setTimeout(() => { if (e.actuadorOnline) e.valvula = "cerrada"; }, 1200);
        }
        if (e.actuadorOnline) e.ultimaSenal = t;
        this.vivo.push([t, v]);
        while (this.vivo.length && this.vivo[0][0] < t - ventana) this.vivo.shift();
        acumular(this, t, v);
        seguirEventos(this, t, v, umbral, e.valvula);
        alActualizar();
      };
      paso();
      setInterval(paso, cfg.intervaloMs);
    };
    this.historial = (r) => historialDe(this, r);
  }

  // ================================================================
  //  MODO NUBE — lee Firebase Realtime Database (donde sube el ESP32)
  //    /estado          { gas, umbral, alarma, valvula, actuador, ts }
  //    /historial/<ts>  { p: promedio, m: máximo }   (cada 5 min)
  //    /eventos/<ts>    { inicio, fin, pico, valvulaCerrada }
  //  ts = segundos desde 1970 (hora de internet del ESP32)
  // ================================================================
  function FuenteNube(cfg) {
    const base = cfg.firebaseUrl.replace(/\/$/, "");
    const leer = async (ruta) => {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 8000);
      try {
        const r = await fetch(base + ruta, { signal: ctl.signal, cache: "no-store" });
        if (!r.ok) throw new Error(r.status);
        return await r.json();
      } finally { clearTimeout(to); }
    };
    this.muestras = []; this.eventos = []; this.vivo = []; this.eventoActual = null;
    this.estado = {
      gas: 0, umbral: cfg.umbral, alarma: false, valvula: "abierta",
      actuadorOnline: false, detectorOnline: false, ultimaSenal: 0, ts: 0
    };
    const ventana = cfg.minutosEnVivo * MIN;
    let ultimaClave = null, ultimoTs = 0;

    const cargarHistorial = async () => {
      const desde = ultimaClave || String(Math.floor((Date.now() - 31 * DIA) / 1000));
      const q = '/historial.json?orderBy="$key"&startAt="' + desde + '"';
      const d = await leer(encodeURI(q)) || {};
      const claves = Object.keys(d).sort();
      for (const k of claves) {
        const t = Number(k) * 1000;
        const i = this.muestras.findIndex(m => m[0] === t);
        const fila = [t, Number(d[k].p) || 0, Number(d[k].m) || 0, 1];
        if (i >= 0) this.muestras[i] = fila; else this.muestras.push(fila);
      }
      this.muestras.sort((x, y) => x[0] - y[0]);
      if (claves.length) ultimaClave = claves[claves.length - 1];
    };
    const cargarEventos = async () => {
      const d = await leer("/eventos.json") || {};
      this.eventos = Object.values(d).map(e => ({
        inicio: Number(e.inicio), fin: Number(e.fin) || null,
        pico: Number(e.pico) || 0, valvulaCerrada: !!e.valvulaCerrada
      })).filter(e => e.inicio > 0);
    };

    this.iniciar = (alActualizar) => {
      const paso = async () => {
        const e = this.estado;
        try {
          const d = await leer("/estado.json");
          if (d) {
            const ts = Number(d.ts) * 1000;
            e.gas = Number(d.gas) || 0;
            e.umbral = Number(d.umbral) || cfg.umbral;
            e.alarma = !!d.alarma;
            e.valvula = d.valvula === "cerrada" ? "cerrada" : "abierta";
            e.actuadorOnline = !!d.actuador;
            if (e.actuadorOnline) e.ultimaSenal = ts;
            e.ts = ts;
            if (ts && ts !== ultimoTs) { this.vivo.push([ts, e.gas]); ultimoTs = ts; }
          }
        } catch (err) { /* sin internet o sin datos */ }
        e.detectorOnline = e.ts > 0 && Date.now() - e.ts < cfg.tiempoSinSenalMs;
        if (!e.detectorOnline) e.actuadorOnline = false;
        const t = Date.now();
        while (this.vivo.length && this.vivo[0][0] < t - ventana) this.vivo.shift();
        alActualizar();
      };
      const lento = async () => {
        try { await cargarHistorial(); } catch (e) {}
        try { await cargarEventos(); } catch (e) {}
        alActualizar(true);
      };
      lento(); paso();
      setInterval(paso, cfg.intervaloMs);
      setInterval(lento, 60e3);
    };
    this.historial = (r) => historialDe(this, r);
  }

  window.crearFuente = (cfg) => {
    const configurado = cfg.firebaseUrl && !/TU-PROYECTO/i.test(cfg.firebaseUrl);
    cfg.modo = (cfg.modo === "nube" && configurado) ? "nube" : "demo";
    return cfg.modo === "nube" ? new FuenteNube(cfg) : new FuenteDemo(cfg);
  };
})();
