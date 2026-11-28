/**
 * ====================================================================
 * CARGADOR DE LIBRERÍAS EXTERNAS BAJO DEMANDA
 * A-Frame y <model-viewer> traen cada uno su propia copia de three.js.
 * Se cargan en cola (una después de otra) y se limpia la marca global
 * window.__THREE__ antes de cada una, para evitar el aviso
 * "Multiple instances of Three.js being imported" en la consola.
 * ====================================================================
 */

(function () {
  'use strict';

  let queue = Promise.resolve();
  const cache = {};

  function inject(src, isModule) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      if (isModule) s.type = 'module';
      s.src = src;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
      document.head.appendChild(s);
    });
  }

  /**
   * @param {string} src URL del script
   * @param {{module?: boolean}} [opts]
   * @returns {Promise<void>}
   */
  function load(src, opts = {}) {
    if (cache[src]) return cache[src];
    const task = queue.then(() => {
      const previous = window.__THREE__;
      try { delete window.__THREE__; } catch (e) { window.__THREE__ = undefined; }
      return inject(src, !!opts.module).finally(() => {
        if (previous && !window.__THREE__) window.__THREE__ = previous;
      });
    });
    // La cola continúa aunque una carga falle (p. ej. sin conexión)
    queue = task.catch(() => {});
    cache[src] = task.catch((err) => {
      delete cache[src]; // permite reintentar
      throw err;
    });
    return cache[src];
  }

  window.LibLoader = { load };
})();
