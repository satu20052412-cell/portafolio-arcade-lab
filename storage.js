/**
 * ====================================================================
 * GESTOR DE PROGRESO (localStorage)
 * Guarda por juego: récord, nivel máximo, victorias, derrotas,
 * partidas jugadas y estadísticas extra. Tolerante a navegadores
 * sin almacenamiento (modo privado, cookies bloqueadas).
 * ====================================================================
 */

class ProgressStore {
  constructor(namespace = 'mjrm-arcade-v1') {
    this.namespace = namespace;
    this.memoryFallback = {};
    this.available = this.checkAvailability();
  }

  checkAvailability() {
    try {
      const k = `${this.namespace}__test`;
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  }

  defaults() {
    return {
      highScore: 0,
      maxLevel: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      played: 0,
      played2p: 0,
      extra: {},
      lastPlayed: null
    };
  }

  key(gameId) {
    return `${this.namespace}:${gameId}`;
  }

  get(gameId) {
    let raw = null;
    if (this.available) {
      try { raw = window.localStorage.getItem(this.key(gameId)); } catch (e) { raw = null; }
    } else {
      raw = this.memoryFallback[gameId] || null;
    }
    if (!raw) return this.defaults();
    try {
      const parsed = JSON.parse(raw);
      return Object.assign(this.defaults(), parsed, { extra: Object.assign({}, parsed.extra) });
    } catch (e) {
      return this.defaults();
    }
  }

  save(gameId, data) {
    const raw = JSON.stringify(data);
    if (this.available) {
      try { window.localStorage.setItem(this.key(gameId), raw); return; } catch (e) { /* cuota llena */ }
    }
    this.memoryFallback[gameId] = raw;
  }

  /**
   * Registra el resultado de una partida.
   * @param {string} gameId
   * @param {{score:number, level:number, outcome:'win'|'loss'|'draw'|'none', versus:'1p'|'2p', extraMax?:Object, extraSum?:Object}} r
   * @returns {{stats:Object, newRecord:boolean, newLevel:boolean}}
   */
  record(gameId, r) {
    const s = this.get(gameId);
    const prevHigh = s.highScore;
    const prevLevel = s.maxLevel;

    if (r.versus === '2p') {
      s.played2p += 1;
    } else {
      s.played += 1;
      if (r.outcome === 'win') s.wins += 1;
      else if (r.outcome === 'loss') s.losses += 1;
      else if (r.outcome === 'draw') s.draws += 1;
      s.highScore = Math.max(s.highScore, Math.round(r.score || 0));
    }
    s.maxLevel = Math.max(s.maxLevel, r.level || 0);

    if (r.extraMax) {
      Object.entries(r.extraMax).forEach(([k, v]) => {
        s.extra[k] = Math.max(s.extra[k] || 0, v);
      });
    }
    if (r.extraSum) {
      Object.entries(r.extraSum).forEach(([k, v]) => {
        s.extra[k] = (s.extra[k] || 0) + v;
      });
    }
    s.lastPlayed = new Date().toISOString();
    this.save(gameId, s);

    return {
      stats: s,
      newRecord: r.versus !== '2p' && s.highScore > prevHigh && prevHigh >= 0 && (r.score || 0) > 0,
      newLevel: s.maxLevel > prevLevel
    };
  }

  reset(gameId) {
    if (this.available) {
      try { window.localStorage.removeItem(this.key(gameId)); } catch (e) { /* noop */ }
    }
    delete this.memoryFallback[gameId];
  }
}

window.progressStore = new ProgressStore();
