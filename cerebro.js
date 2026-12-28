// CEREBRO: recibe los 21 puntos de cada mano y decide qué está pasando.
// No usa la cámara ni la pantalla, por eso se puede probar solo.

// Cronómetro común: cuenta el tiempo en la tarea y decide cuándo avisar.
function Cronometro(cfg) {
  let racha = 0, sin = 0, avisado = false, proximo = cfg.espera;
  const r = { escribiendo: 0, total: 0, distracciones: 0 };
  return {
    nada: () => ({ sin, avisado, avisar: false, ...r }),
    paso(estado, bueno, dt) {
      r.total += dt;
      let avisar = false;
      if (estado === bueno) {
        racha += dt; r.escribiendo += dt;
        if (racha >= 1) { sin = 0; avisado = false; proximo = cfg.espera; } // un segundo seguido = retomó
      } else {
        racha = 0; sin += dt;
        if (sin >= proximo) {
          avisar = true;
          if (!avisado) r.distracciones++;
          avisado = true; proximo = sin + cfg.espera;
        }
      }
      return { estado, sin, avisado, avisar, ...r };
    }
  };
}

const Cerebro = (() => {
  const REGLAS = {
    ventana: 2,        // segundos de movimiento que se analizan
    pinza: 0.62,       // separación máxima entre pulgar e índice (en tamaños de mano)
    dedos: 1.75,       // qué tan estirados pueden estar los otros dedos
    amplio: 1.7,       // recorrido a partir del cual el movimiento ya no es escribir
    quieto: { baja: 0.12, media: 0.07, alta: 0.04 } // recorrido mínimo para contar como movimiento
  };
  const dist = (a, b, asp) => Math.hypot((a.x - b.x) * asp, a.y - b.y);

  function crear(cfg) { // cfg: {espera, sensibilidad, zona:{x,y,w,h}}
    let hist = {}, ultimo = null;
    const reloj = Cronometro(cfg);

    function mano(m, t, asp) {
      const p = m.puntos, tam = dist(p[0], p[9], asp) || 1e-6;
      const punta = { x: (p[4].x + p[8].x) / 2, y: (p[4].y + p[8].y) / 2 };
      const h = hist[m.id] || (hist[m.id] = []);
      const previo = h[h.length - 1];
      // suaviza el temblor propio del detector
      const s = previo ? { x: previo.x + (punta.x - previo.x) * .5, y: previo.y + (punta.y - previo.y) * .5, t } : { ...punta, t };
      h.push(s);
      while (h.length && t - h[0].t > REGLAS.ventana) h.shift();
      const z = cfg.zona;
      if (punta.x < z.x || punta.x > z.x + z.w || punta.y < z.y || punta.y > z.y + z.h) return 'fuera';
      const pinza = dist(p[4], p[8], asp) / tam;
      const dedos = (dist(p[12], p[0], asp) + dist(p[16], p[0], asp) + dist(p[20], p[0], asp)) / 3 / tam;
      if (pinza > REGLAS.pinza || dedos > REGLAS.dedos) return 'otro';
      if (t - h[0].t < 0.8) return 'mirando';
      const xs = h.map(q => q.x * asp), ys = h.map(q => q.y);
      const recorrido = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / tam;
      if (recorrido > REGLAS.amplio) return 'otro';
      return recorrido < REGLAS.quieto[cfg.sensibilidad] ? 'quieto' : 'escribiendo';
    }

    // manos: [{id, puntos}], t en segundos, asp = ancho/alto del video
    function paso(manos, t, asp) {
      const dt = ultimo === null ? 0 : Math.min(t - ultimo, 0.5); // una pausa larga no cuenta
      ultimo = t;
      for (const id in hist) if (!manos.some(m => m.id === id) && t - hist[id][hist[id].length - 1].t > 0.6) delete hist[id];
      const vistos = manos.map(m => mano(m, t, asp));
      const estado = ['escribiendo', 'mirando', 'otro', 'quieto', 'fuera'].find(e => vistos.includes(e)) || 'sin_mano';
      return reloj.paso(estado, 'escribiendo', dt);
    }
    return { paso, pausa() { ultimo = null; hist = {}; } };
  }
  return { crear, REGLAS };
})();
if (typeof module !== 'undefined') { module.exports = Cerebro; globalThis.Cronometro = Cronometro; }
