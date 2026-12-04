// ================================================================
//  GRÁFICAS (SVG hechas a mano, sin librerías)
// ================================================================
(function () {
  let idUnico = 0;
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

  function pasoBonito(rango, marcas) {
    const crudo = rango / marcas, p = Math.pow(10, Math.floor(Math.log10(crudo)));
    const f = crudo / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }
  const fmt = (v) => Math.round(v).toLocaleString("es-MX");

  // opciones:
  //   series: [{ nombre, datos:[[t,v]], color, area, grosor, punteada }]
  //   umbral, xMin, xMax, alto, formatoX(t), formatoTip(t), marcasX
  window.graficaLineas = function (cont, op) {
    const W = Math.max(280, cont.clientWidth), H = op.alto || 260;
    const chico = W < 520;
    const m = { t: 16, r: chico ? 10 : 18, b: 34, l: chico ? 46 : 58 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;

    const todos = op.series.flatMap(s => s.datos);
    const xMin = op.xMin ?? Math.min(...todos.map(d => d[0]));
    const xMax = op.xMax ?? Math.max(...todos.map(d => d[0]));
    const vMax = Math.max(op.umbral * 1.3, ...todos.map(d => d[1]) , 1);
    const paso = pasoBonito(vMax, chico ? 4 : 5);
    const yMax = Math.ceil((vMax * 1.05) / paso) * paso;

    const X = (t) => m.l + ((t - xMin) / (xMax - xMin || 1)) * iw;
    const Y = (v) => m.t + ih - (v / yMax) * ih;
    const id = "g" + (++idUnico);
    const cMuted = css("--muted"), cGrid = css("--grid"), cBad = css("--bad"), cUmbral = css("--umbral");

    let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">`;
    s += `<defs>`;
    op.series.forEach((se, i) => {
      s += `<linearGradient id="${id}a${i}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${se.color}" stop-opacity="${se.areaOpacidad || .32}"/>
        <stop offset="1" stop-color="${se.color}" stop-opacity="0"/></linearGradient>`;
    });
    s += `<clipPath id="${id}c"><rect x="${m.l}" y="${m.t}" width="${iw}" height="${ih}"/></clipPath></defs>`;

    // Zona de peligro (arriba del umbral)
    if (op.zona) s += `<rect x="${m.l}" y="${m.t}" width="${iw}" height="${Y(op.umbral) - m.t}" fill="${cBad}" opacity=".05"/>`;

    // Rejilla Y
    for (let v = 0; v <= yMax + 1e-6; v += paso) {
      s += `<line x1="${m.l}" x2="${m.l + iw}" y1="${Y(v)}" y2="${Y(v)}" stroke="${cGrid}" />`;
      s += `<text x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end" class="eje">${fmt(v)}</text>`;
    }
    // Marcas X
    const nx = chico ? Math.min(op.marcasX || 4, W < 380 ? 3 : 4) : (op.marcasX || 6);
    for (let i = 0; i <= nx; i++) {
      const t = xMin + (i / nx) * (xMax - xMin);
      const anc = i === 0 ? "start" : i === nx ? "end" : "middle";
      s += `<text x="${X(t)}" y="${H - 8}" text-anchor="${anc}" class="eje">${op.formatoX(t)}</text>`;
    }

    // Series
    s += `<g clip-path="url(#${id}c)">`;
    op.series.forEach((se, i) => {
      if (!se.datos.length) return;
      const pts = se.datos.map(d => `${X(d[0]).toFixed(1)},${Y(d[1]).toFixed(1)}`);
      if (se.area) {
        s += `<path d="M${X(se.datos[0][0])},${Y(0)} L${pts.join(" L")} L${X(se.datos[se.datos.length - 1][0])},${Y(0)} Z" fill="url(#${id}a${i})"/>`;
      }
      s += `<polyline points="${pts.join(" ")}" fill="none" stroke="${se.color}" stroke-width="${se.grosor || 2.2}"
        stroke-linejoin="round" stroke-linecap="round" ${se.punteada ? 'stroke-dasharray="4 4"' : ""} opacity="${se.opacidad || 1}"/>`;
    });
    s += `</g>`;

    // Línea de umbral
    const yu = Y(op.umbral);
    s += `<line x1="${m.l}" x2="${m.l + iw}" y1="${yu}" y2="${yu}" stroke="${cUmbral}" stroke-width="1.6" stroke-dasharray="6 5"/>`;
    s += `<g transform="translate(${m.l + iw - 4},${yu - 7})"><text text-anchor="end" class="etiqueta-umbral" fill="${cUmbral}">Umbral ${fmt(op.umbral)}</text></g>`;

    // Punto del último valor (gráfica en vivo)
    if (op.puntoFinal) {
      const se = op.series[0], d = se.datos[se.datos.length - 1];
      if (d) s += `<circle cx="${X(d[0])}" cy="${Y(d[1])}" r="9" fill="${se.color}" opacity=".18" class="pulso"/>
                   <circle cx="${X(d[0])}" cy="${Y(d[1])}" r="4.5" fill="${se.color}" stroke="${css("--card-solid")}" stroke-width="2"/>`;
    }
    // Capa de interacción
    s += `<g class="cursor" style="display:none"><line y1="${m.t}" y2="${m.t + ih}" stroke="${cMuted}" stroke-dasharray="3 3"/>`;
    op.series.forEach((se) => { s += `<circle r="4.5" fill="${se.color}" stroke="${css("--card-solid")}" stroke-width="2"/>`; });
    s += `</g><rect class="captura" x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent"/>`;
    s += `</svg><div class="tip" style="display:none"></div>`;
    cont.innerHTML = s;

    // Tooltip
    const svg = cont.querySelector("svg"), cur = svg.querySelector(".cursor"), tip = cont.querySelector(".tip");
    const ref = op.series[0].datos;
    function mostrar(px) {
      if (!ref.length) return;
      const t = xMin + ((px - m.l) / iw) * (xMax - xMin);
      let lo = 0, hi = ref.length - 1;
      while (hi - lo > 1) { const md = (lo + hi) >> 1; if (ref[md][0] < t) lo = md; else hi = md; }
      const k = Math.abs(ref[lo][0] - t) < Math.abs(ref[hi][0] - t) ? lo : hi;
      const tx = X(ref[k][0]);
      cur.style.display = "";
      cur.querySelector("line").setAttribute("x1", tx); cur.querySelector("line").setAttribute("x2", tx);
      const filas = op.series.map((se, i) => {
        const d = se.datos[Math.min(k, se.datos.length - 1)];
        const c = cur.querySelectorAll("circle")[i];
        c.setAttribute("cx", tx); c.setAttribute("cy", Y(d[1]));
        return `<div class="tip-fila"><i style="background:${se.color}"></i>${se.nombre}<b>${fmt(d[1])}</b></div>`;
      }).join("");
      tip.innerHTML = `<div class="tip-titulo">${op.formatoTip(ref[k][0])}</div>${filas}`;
      tip.style.display = "";
      const izq = tx + 14 + tip.offsetWidth > W ? tx - 14 - tip.offsetWidth : tx + 14;
      tip.style.left = izq + "px";
      tip.style.top = Math.max(4, Y(ref[k][1]) - tip.offsetHeight - 10) + "px";
    }
    const pos = (ev) => (ev.clientX - svg.getBoundingClientRect().left) * (W / svg.getBoundingClientRect().width);
    const zona = svg.querySelector(".captura");
    zona.addEventListener("pointermove", (ev) => { cont._hx = pos(ev); mostrar(cont._hx); });
    zona.addEventListener("pointerdown", (ev) => { cont._hx = pos(ev); mostrar(cont._hx); });
    zona.addEventListener("pointerleave", () => { cont._hx = null; cur.style.display = "none"; tip.style.display = "none"; });
    if (cont._hx != null) mostrar(cont._hx);
  };

  // Medidor semicircular
  window.medidor = function (cont, valor, umbral, color) {
    const r = 86, cx = 110, cy = 104, L = Math.PI * r;
    const f = Math.min(valor / 4095, 1), fu = umbral / 4095;
    const existente = cont.querySelector(".medidor-valor");
    if (existente && cont._umbral === umbral) {          // solo animar
      existente.setAttribute("stroke-dashoffset", L * (1 - f));
      existente.setAttribute("stroke", color);
      return;
    }
    cont._umbral = umbral;
    const ang = Math.PI * (1 - fu);
    const ux1 = cx + (r - 15) * Math.cos(ang), uy1 = cy - (r - 15) * Math.sin(ang);
    const ux2 = cx + (r + 15) * Math.cos(ang), uy2 = cy - (r + 15) * Math.sin(ang);
    const arco = `M${cx - r},${cy} A${r},${r} 0 0 1 ${cx + r},${cy}`;
    cont.innerHTML = `<svg viewBox="0 0 220 118" class="medidor-svg">
      <path d="${arco}" fill="none" stroke="${css("--track")}" stroke-width="16" stroke-linecap="round"/>
      <path d="${arco}" fill="none" stroke="${color}" stroke-width="16" stroke-linecap="round"
        stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - f)}" class="medidor-valor"/>
      <line x1="${ux1}" y1="${uy1}" x2="${ux2}" y2="${uy2}" stroke="${css("--umbral")}" stroke-width="3" stroke-linecap="round"/>
    </svg>`;
  };
})();
