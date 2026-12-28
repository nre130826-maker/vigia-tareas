// CEREBRO DE LECTURA: aprende la posición de la cabeza al leer y detecta cuándo cambia.
// Recibe datos ya medidos (ángulos en grados), por eso se puede probar solo.
const CerebroLectura = (() => {
  const REGLAS = {
    calibrar: 5,       // segundos para aprender la posición de lectura
    giro: { alta: 15, media: 22, baja: 32 }, // grados que puede moverse la cabeza
    ojos: 0.35,        // cuánto pueden subir los ojos frente a la posición aprendida
    cerrados: 0.35,    // cuánto más cerrados que al leer
    recostado: 35,     // grados de inclinación hacia un lado
    libro: 6,          // segundos sin ver el libro para darlo por ausente
    adaptar: 0.01      // la referencia sigue despacio los cambios de postura
  };
  const mediana = a => [...a].sort((x, y) => x - y)[a.length >> 1];
  const CAMPOS = ['yaw', 'pitch', 'roll', 'abajo', 'cierre'];
  const angulo = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

  function crear(cfg) { // cfg: {espera, sensibilidad}
    const reloj = Cronometro(cfg);
    let base, muestras, tCal, usaLibro, usaCel, objs, tLibro, ultimo = null;
    function calibrar() { base = null; muestras = []; tCal = 0; objs = []; }
    calibrar();

    // cara: {yaw,pitch,roll,abajo,cierre} o null; obj: {libro,celular} solo cuando hay medición nueva
    function paso(cara, obj, t) {
      const dt = ultimo === null ? 0 : Math.min(t - ultimo, 0.5);
      ultimo = t;
      if (obj) { objs.push(obj); if (base && objs.length > 3) objs.shift(); if (obj.libro) tLibro = t; }
      if (!base) {
        if (cara) { muestras.push(cara); tCal += dt; }
        if (tCal >= REGLAS.calibrar && muestras.length >= 10) {
          base = Object.fromEntries(CAMPOS.map(k => [k, mediana(muestras.map(m => m[k]))]));
          const parte = k => objs.length ? objs.filter(o => o[k]).length / objs.length : 0;
          usaLibro = parte('libro') >= 0.6;   // solo se exige el libro si desde aquí se ve bien
          usaCel = parte('celular') < 0.2;    // si lee en una pantalla, no se cuenta como distracción
          objs = []; tLibro = t;
        }
        return { ...reloj.nada(), estado: cara ? 'calibrando' : 'sin_cara_inicio' };
      }
      return { ...reloj.paso(juzga(cara, t), 'leyendo', dt), usaLibro };
    }
    function juzga(c, t) {
      if (usaCel && objs.filter(o => o.celular).length >= 2) return 'celular';
      if (!c) return 'sin_cara';
      const g = REGLAS.giro[cfg.sensibilidad];
      if (angulo(c.roll, base.roll) > REGLAS.recostado) return 'recostado';
      if (angulo(c.yaw, base.yaw) > g || angulo(c.pitch, base.pitch) > g) return 'otro_lado';
      if (base.cierre < 0.6 && c.cierre > base.cierre + REGLAS.cerrados) return 'ojos';
      if (base.abajo - c.abajo > REGLAS.ojos) return 'otro_lado';
      if (usaLibro && t - tLibro > REGLAS.libro) return 'sin_libro';
      for (const k of CAMPOS) if (Math.abs(c[k] - base[k]) < 90) base[k] += (c[k] - base[k]) * REGLAS.adaptar;
      return 'leyendo';
    }
    return { paso, calibrar, pausa() { ultimo = null; tLibro = Infinity; } };
  }
  return { crear, REGLAS };
})();
if (typeof module !== 'undefined') module.exports = CerebroLectura;
