/**
 * ====================================================================
 * GESTOR DEL ARCADE 2D (ARCADE MANAGER)
 * - Tarjetas de juegos con estadísticas persistentes (localStorage)
 * - Pantalla de inicio con reglas, selector de modo (1P vs IA / 2P)
 *   y dificultad; pantalla de resultados con récord y revancha
 * - Controles de cabina, táctiles y pausa automática al salir de vista
 * ====================================================================
 */

(function () {
  'use strict';

  /** Información de cada juego para la pantalla de inicio y la leyenda */
  const GAME_INFO = {
    pong: {
      kicker: 'ARCADE 2D · ESTILO ATARI',
      title: 'Cyber Ping-Pong',
      goal: 'Objetivo: gana <strong>2 sets</strong>. Cada set se gana llegando a <strong>5 puntos</strong>.',
      rules: [
        'Set 1 → 3: la pelota acelera, las paletas se acortan y aparece un obstáculo móvil.',
        'Cada golpe acelera la pelota; el ángulo depende de dónde impacte en la paleta.',
        'Puntaje (1P): golpes + puntos + sets ganados, multiplicados por el nivel.'
      ],
      note2p: 'Modo local en el mismo teclado. En pantallas táctiles: mitad izquierda J1, mitad derecha J2.'
    },
    soccer: {
      kicker: 'ARCADE 2D · TORNEO',
      title: 'Copa Cyber Fútbol',
      goal: 'Objetivo: supera <strong>3 fases</strong> (cuartos, semifinal y final). Gana cada partido de <strong>60 s</strong> o llega antes a <strong>3 goles</strong>.',
      rules: [
        'Empate al final del tiempo: Gol de Oro, el siguiente gol decide.',
        'Cada fase la IA reacciona más rápido y aparecen postes y obstáculos móviles.',
        'Si pierdes un partido quedas eliminado: ¡Game Over!'
      ],
      note2p: 'Partido único en el mismo teclado. El modo 2P requiere teclado físico.'
    }
  };

  const DIFF_LABEL = { easy: 'FÁCIL', normal: 'NORMAL', hard: 'DIFÍCIL' };
  const PREFS_KEY = 'mjrm-arcade-v1:prefs';

  function loadPrefs() {
    try {
      return Object.assign({ pong: { mode: '1p', difficulty: 'normal' }, soccer: { mode: '1p', difficulty: 'normal' } },
        JSON.parse(window.localStorage.getItem(PREFS_KEY) || '{}'));
    } catch (e) {
      return { pong: { mode: '1p', difficulty: 'normal' }, soccer: { mode: '1p', difficulty: 'normal' } };
    }
  }

  function savePrefs(prefs) {
    try { window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) { /* sin almacenamiento */ }
  }

  const fmt = (n) => Number(n || 0).toLocaleString('es-CO');
  const $ = (id) => document.getElementById(id);

  /* ---------------- Utilidades compartidas (también las usa ar-game.js) ---------------- */

  /** Actualiza las estadísticas de todas las tarjetas de juego */
  function refreshCards() {
    const store = window.progressStore;
    if (!store) return;
    document.querySelectorAll('.game-card[data-game]').forEach((card) => {
      const s = store.get(card.dataset.game);
      card.querySelectorAll('[data-stat]').forEach((el) => {
        const key = el.dataset.stat;
        el.textContent = key === 'highScore' ? fmt(s[key]) : String(s[key] || 0);
      });
    });
  }

  /** Pantalla completa con fallback CSS (iOS Safari no la soporta en elementos) */
  function toggleFullscreen(el) {
    const doc = document;
    const isNative = doc.fullscreenElement || doc.webkitFullscreenElement;
    if (isNative) {
      (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
      return;
    }
    if (el.classList.contains('is-pseudo-fullscreen')) {
      el.classList.remove('is-pseudo-fullscreen');
      document.body.classList.remove('no-scroll');
      window.dispatchEvent(new Event('resize'));
      return;
    }
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req) {
      Promise.resolve(req.call(el)).catch(() => {
        el.classList.add('is-pseudo-fullscreen');
        document.body.classList.add('no-scroll');
      });
    } else {
      el.classList.add('is-pseudo-fullscreen');
      document.body.classList.add('no-scroll');
      window.dispatchEvent(new Event('resize'));
    }
  }

  function isFullscreen(el) {
    return document.fullscreenElement === el || document.webkitFullscreenElement === el || el.classList.contains('is-pseudo-fullscreen');
  }

  /** Grupo de botones tipo radio (accesible) */
  function setActiveOption(buttons, matchFn) {
    buttons.forEach((b) => {
      const on = matchFn(b);
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }

  window.ArcadeUI = { refreshCards, toggleFullscreen, isFullscreen, setActiveOption, fmt };

  /* ---------------- Gestor principal ---------------- */

  document.addEventListener('DOMContentLoaded', () => {
    refreshCards();

    // Menú móvil: se cierra al elegir un enlace
    const navToggle = $('nav-toggle');
    document.querySelectorAll('.nav-links a').forEach((a) => a.addEventListener('click', () => {
      if (navToggle) navToggle.checked = false;
    }));

    // Botones de sonido (compartidos por todas las cabinas)
    const muteButtons = document.querySelectorAll('.js-mute');
    const renderMute = () => {
      const muted = window.retroAudio && window.retroAudio.muted;
      muteButtons.forEach((b) => {
        b.innerHTML = muted ? '<span>🔇 SONIDO: OFF</span>' : '<span>🔊 SONIDO: ON</span>';
        b.classList.toggle('muted', !!muted);
      });
    };
    muteButtons.forEach((b) => b.addEventListener('click', () => {
      window.retroAudio.toggleMute();
      renderMute();
    }));

    // Botones "JUGAR" de las tarjetas
    document.querySelectorAll('[data-play]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.play;
        if (id === 'ar') {
          const ar = $('arCabinet');
          if (ar) ar.scrollIntoView({ behavior: 'smooth', block: 'start' });
          document.dispatchEvent(new CustomEvent('ar:request-load'));
          return;
        }
        if (manager) {
          manager.select(id);
          manager.showMenu();
          $('arcadeCabinet').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });

    const canvas = $('arcadeCanvas');
    const manager = canvas ? createManager(canvas, renderMute) : null;
  });

  function createManager(canvas) {
    const audio = window.retroAudio;
    const store = window.progressStore;
    const prefs = loadPrefs();

    const cabinet = $('arcadeCabinet');
    const screen = $('arcadeScreen');
    const menu = $('arcadeMenu');
    const results = $('arcadeResults');
    const status = $('arcadeHudStatus');
    const legend = $('controlsLegend');
    const btnPlay = $('btnPlayPause');
    const btnFull = $('btnFullscreen');
    const modeBtns = menu.querySelectorAll('[data-mode]');
    const diffBtns = menu.querySelectorAll('[data-diff]');
    const tabs = cabinet.querySelectorAll('.arcade-tab-btn');
    const touch = {
      up: $('touchUp'), down: $('touchDown'), left: $('touchLeft'), right: $('touchRight'), action: $('touchAction')
    };

    let gameId = 'pong';
    let game = null;

    const callbacks = {
      onStateChange: renderState,
      onMatchEnd: showResults
    };

    /* ----- Selección de juego ----- */

    function select(id) {
      if (game && gameId === id) return;
      if (game) game.destroy();
      gameId = id;
      game = id === 'pong' ? new PongGame(canvas, audio, callbacks) : new SoccerGame(canvas, audio, callbacks);
      game.configure(prefs[id]);
      game.mount();
      tabs.forEach((t) => {
        const on = t.dataset.game === id;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      showMenu();
    }

    /* ----- Overlays ----- */

    function hideOverlays() {
      menu.classList.add('is-hidden');
      results.classList.add('is-hidden');
    }

    function showMenu() {
      if (game && game.isActive()) game.setState('idle');
      const info = GAME_INFO[gameId];
      const p = prefs[gameId];
      $('menuKicker').textContent = info.kicker;
      $('menuTitle').textContent = info.title;
      $('menuGoal').innerHTML = info.goal;
      $('menuRules').innerHTML = info.rules.map((r) => `<li>${r}</li>`).join('');
      setActiveOption(modeBtns, (b) => b.dataset.mode === p.mode);
      setActiveOption(diffBtns, (b) => b.dataset.diff === p.difficulty);
      $('difficultyRow').classList.toggle('is-disabled', p.mode === '2p');
      $('menuNote').textContent = p.mode === '2p' ? info.note2p : 'La IA tiene reacción y error humano: retadora pero vencible.';
      const s = store.get(gameId);
      $('menuRecord').innerHTML = `RÉCORD <strong>${fmt(s.highScore)}</strong> · NIVEL MÁX. <strong>${s.maxLevel}</strong> · VICTORIAS <strong>${s.wins}</strong> · PARTIDAS <strong>${s.played + s.played2p}</strong>`;
      results.classList.add('is-hidden');
      menu.classList.remove('is-hidden');
      updateLegend();
      renderState('idle');
    }

    function showResults(r) {
      const rec = store.record(r.gameId, r);
      refreshCards();

      $('resultTitle').textContent = r.title;
      $('resultTitle').className = `overlay-title ${r.outcome === 'loss' ? 'is-loss' : 'is-win'}`;
      $('resultSubtitle').textContent = r.subtitle;
      $('resultLines').innerHTML = r.lines.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
      $('resultRecord').classList.toggle('is-hidden', !rec.newRecord);
      const s = rec.stats;
      $('resultStats').innerHTML = r.versus === '1p'
        ? `RÉCORD <strong>${fmt(s.highScore)}</strong> · VICTORIAS <strong>${s.wins}</strong> / ${s.played} · DIFICULTAD ${DIFF_LABEL[prefs[gameId].difficulty]}`
        : `PARTIDAS LOCALES 2P <strong>${s.played2p}</strong>`;

      menu.classList.add('is-hidden');
      results.classList.remove('is-hidden');
      const rematch = $('btnRematch');
      if (rematch && cabinetVisible) rematch.focus({ preventScroll: true });
    }

    function startMatch() {
      if (!game) return;
      if (game.isActive()) game.setState('idle');
      game.configure(prefs[gameId]);
      hideOverlays();
      updateLegend();
      game.startMatch();
    }

    /* ----- Estado de la cabina ----- */

    function renderState(state) {
      const map = {
        idle: ['▶ INICIAR', 'SYS.STATUS // STANDBY'],
        playing: ['⏸ PAUSAR', 'SYS.STATUS // RUNNING'],
        transition: ['⏸ PAUSAR', 'SYS.STATUS // RUNNING'],
        paused: ['▶ REANUDAR', 'SYS.STATUS // PAUSED'],
        over: ['🔄 JUGAR DE NUEVO', 'SYS.STATUS // MATCH OVER']
      };
      const [label, text] = map[state] || map.idle;
      btnPlay.innerHTML = `<span>${label}</span>`;
      btnPlay.classList.toggle('active', state === 'playing' || state === 'transition');
      status.textContent = text;
      cabinet.classList.toggle('is-playing', state === 'playing' || state === 'transition' || state === 'paused');
      if (touch.action) {
        let label = gameId === 'soccer' ? 'PATEAR' : 'PAUSA';
        if (state === 'paused') label = 'SEGUIR';
        if (state === 'idle' || state === 'over') label = 'JUGAR';
        touch.action.textContent = label;
      }
    }

    function updateLegend() {
      const mode = prefs[gameId].mode;
      const k = (...keys) => `<span class="key-badge">${keys.map((x) => `<kbd>${x}</kbd>`).join('')}</span>`;
      let html = '';
      if (gameId === 'pong') {
        html = mode === '1p'
          ? `<div class="legend-group"><span class="legend-role">JUGADOR:</span>${k('W', 'S')} o ${k('▲', '▼')} mover · arrastra en la pantalla</div>`
          : `<div class="legend-group"><span class="legend-role">J1:</span>${k('W', 'S')}</div><div class="legend-group"><span class="legend-role">J2:</span>${k('▲', '▼')}</div>`;
        html += `<div class="legend-group"><span class="legend-role">SISTEMA:</span>${k('ESPACIO')} / ${k('P')} pausa · ${k('R')} reiniciar</div>`;
      } else {
        html = mode === '1p'
          ? `<div class="legend-group"><span class="legend-role">JUGADOR:</span>${k('W', 'A', 'S', 'D')} o ${k('▲', '◄', '▼', '►')} mover · ${k('ESPACIO')} patear</div>`
          : `<div class="legend-group"><span class="legend-role">J1 MJRM FC:</span>${k('W', 'A', 'S', 'D')} + ${k('ESPACIO')} patear</div><div class="legend-group"><span class="legend-role">J2 CYBER:</span>${k('▲', '◄', '▼', '►')} + ${k('ENTER')} patear</div>`;
        html += `<div class="legend-group"><span class="legend-role">SISTEMA:</span>${k('P')} / ${k('ESC')} pausa · ${k('R')} reiniciar</div>`;
      }
      legend.innerHTML = html;
      const showLR = gameId === 'soccer';
      touch.left.classList.toggle('is-hidden', !showLR);
      touch.right.classList.toggle('is-hidden', !showLR);
    }

    /* ----- Eventos de interfaz ----- */

    tabs.forEach((t) => t.addEventListener('click', () => select(t.dataset.game)));

    modeBtns.forEach((b) => b.addEventListener('click', () => {
      prefs[gameId].mode = b.dataset.mode;
      savePrefs(prefs);
      showMenu();
    }));

    diffBtns.forEach((b) => b.addEventListener('click', () => {
      prefs[gameId].difficulty = b.dataset.diff;
      savePrefs(prefs);
      showMenu();
    }));

    $('btnStartMatch').addEventListener('click', startMatch);
    $('btnRematch').addEventListener('click', startMatch);
    $('btnBackMenu').addEventListener('click', showMenu);
    $('btnMenu').addEventListener('click', showMenu);
    $('btnReset').addEventListener('click', startMatch);

    btnPlay.addEventListener('click', () => {
      if (!game) return;
      if (game.state === 'idle' || game.state === 'over') startMatch();
      else game.togglePause();
    });

    // Atajo R para reiniciar (solo con partida activa, sin afectar la página)
    window.addEventListener('keydown', (e) => {
      if (!game || !game.isActive() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyR' && !e.repeat) startMatch();
    });

    btnFull.addEventListener('click', () => toggleFullscreen(cabinet));
    const syncFull = () => {
      btnFull.innerHTML = isFullscreen(cabinet) ? '<span>⤓ SALIR</span>' : '<span>⛶ PANTALLA COMPLETA</span>';
    };
    document.addEventListener('fullscreenchange', syncFull);
    document.addEventListener('webkitfullscreenchange', syncFull);
    btnFull.addEventListener('click', () => setTimeout(syncFull, 60));

    /* ----- Táctil ----- */

    const bindHold = (el, dir) => {
      if (!el) return;
      const on = (e) => { e.preventDefault(); if (game) game.setVirtual(dir, true); };
      const off = (e) => { e.preventDefault(); if (game) game.setVirtual(dir, false); };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointercancel', off);
      el.addEventListener('pointerleave', off);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    bindHold(touch.up, 'up');
    bindHold(touch.down, 'down');
    bindHold(touch.left, 'left');
    bindHold(touch.right, 'right');

    touch.action.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!game) return;
      if (game.state === 'idle' || game.state === 'over') { startMatch(); return; }
      if (game.state === 'paused') { game.resume(); return; }
      if (gameId === 'soccer') game.triggerTouchKick();
      else game.pause();
    });

    /* ----- Pausa automática ----- */

    let cabinetVisible = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          cabinetVisible = en.isIntersecting;
          if (!en.isIntersecting && game && (game.state === 'playing' || game.state === 'transition') && !isFullscreen(cabinet)) game.pause();
        });
      }, { threshold: 0.25 }).observe(screen);
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && game && (game.state === 'playing' || game.state === 'transition')) game.pause();
    });

    select('pong');
    const api = { select, showMenu, startMatch, get game() { return game; } };
    window.ArcadeManager = api; // útil para depurar desde la consola
    return api;
  }
})();
