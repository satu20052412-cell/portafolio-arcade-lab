/**
 * ====================================================================
 * MINIJUEGO WEBAR / A-FRAME: "CAZADOR DE ANOMALÍAS DIMENSIONALES"
 *
 * - A-Frame 1.6.0 se carga bajo demanda (cuando la sección se acerca
 *   a la vista) para no penalizar la carga inicial del portafolio.
 * - Componentes: starfield, anomaly-manager, anomaly, anomaly-halo,
 *   anomaly-burst, scanner-cursor, hud-layout, key-look.
 * - Progreso guardado con window.progressStore (gameId: 'ar').
 * ====================================================================
 */

(function () {
  'use strict';

  const GAME_ID = 'ar';
  const TARGET = 10;
  const FUSE_MS = 1200;
  const BASE_OPACITY = 0.12;

  const DIFFICULTY = {
    easy: { label: 'EXPLORADOR', time: 75, simultaneous: 4, evade: 0.35, drift: 0.05 },
    normal: { label: 'AGENTE', time: 60, simultaneous: 3, evade: 0.55, drift: 0.08 },
    hard: { label: 'ELITE', time: 45, simultaneous: 3, evade: 0.75, drift: 0.12 }
  };

  const SHAPES = ['dodecahedron', 'icosahedron', 'octahedron', 'tetrahedron'];
  const COLORS = ['#5dfaa9', '#c3b1e1', '#a8e6cf', '#a072e0', '#7fd8ff'];
  const PREF_KEY = 'mjrm-arcade-v1:ar-diff';

  const $ = (id) => document.getElementById(id);
  const rand = (a, b) => a + Math.random() * (b - a);
  const audio = () => window.retroAudio;

  /* =================================================================
     CONTROLADOR DOM (overlays, carga diferida, pausa, fullscreen)
     ================================================================= */

  const ui = {
    status: 'loading', // loading | menu | playing | paused | over | error
    difficulty: 'normal',
    scene: null,
    manager: null,
    loadPromise: null
  };

  function readDifficulty() {
    try {
      const v = window.localStorage.getItem(PREF_KEY);
      if (v && DIFFICULTY[v]) return v;
    } catch (e) { /* noop */ }
    return 'normal';
  }

  function saveDifficulty(v) {
    try { window.localStorage.setItem(PREF_KEY, v); } catch (e) { /* noop */ }
  }

  function setStatus(text) {
    const el = $('arStatus');
    if (el) el.textContent = `AR.STATUS // ${text}`;
  }

  function show(id) { const el = $(id); if (el) el.classList.remove('is-hidden'); }
  function hide(id) { const el = $(id); if (el) el.classList.add('is-hidden'); }

  function renderRecord() {
    const store = window.progressStore;
    const el = $('arRecord');
    if (!store || !el) return;
    const s = store.get(GAME_ID);
    const fmt = window.ArcadeUI ? window.ArcadeUI.fmt : String;
    el.innerHTML = `RÉCORD <strong>${fmt(s.highScore)}</strong> · NIVEL MÁX. <strong>${s.maxLevel}</strong> · MISIONES <strong>${s.wins}</strong> / ${s.played}` +
      (s.extra.bestTime ? ` · MEJOR TIEMPO <strong>${s.extra.bestTime.toFixed(1)} s</strong>` : '');
  }

  function renderDifficulty() {
    const btns = document.querySelectorAll('[data-ardiff]');
    btns.forEach((b) => {
      const on = b.dataset.ardiff === ui.difficulty;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }

  function setStartButton(text, enabled) {
    const btn = $('arStart');
    if (!btn) return;
    btn.innerHTML = `<span>${text}</span>`;
    btn.disabled = !enabled;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
      document.head.appendChild(s);
    });
  }

  /** Carga A-Frame, registra componentes e inserta la escena (una sola vez) */
  function ensureLoaded() {
    if (ui.loadPromise) return ui.loadPromise;
    const host = $('arSceneHost');
    const src = host.dataset.aframeSrc;
    setStatus('CARGANDO MOTOR 3D');

    ui.loadPromise = (window.AFRAME ? Promise.resolve() : (window.LibLoader ? window.LibLoader.load(src) : loadScript(src)))
      .then(() => {
        registerComponents(window.AFRAME);
        host.innerHTML = sceneMarkup();
        const scene = host.querySelector('a-scene');
        ui.scene = scene;
        return new Promise((resolve) => {
          if (scene.hasLoaded) resolve(scene);
          else scene.addEventListener('loaded', () => resolve(scene), { once: true });
        });
      })
      .then((scene) => {
        ui.manager = scene.components['anomaly-manager'];
        ui.status = 'menu';
        setStatus('LISTO');
        setStartButton('▶ INICIAR MISIÓN', true);
        observeVisibility();
      })
      .catch((err) => {
        ui.status = 'error';
        setStatus('SIN CONEXIÓN');
        setStartButton('NO SE PUDO CARGAR A-FRAME · REINTENTAR', true);
        ui.loadPromise = null;
        if (window.console) console.warn('[WebAR]', err.message);
      });
    return ui.loadPromise;
  }

  function sceneMarkup() {
    return `
      <a-scene embedded
        xr-mode-ui="enabled: false"
        loading-screen="enabled: false"
        renderer="antialias: true; colorManagement: true; physicallyCorrectLights: true; maxCanvasWidth: 1920; maxCanvasHeight: 1920"
        starfield="count: 1600"
        anomaly-manager>
        <a-sky color="#04050d"></a-sky>
        <a-entity id="arRig">
          <a-camera id="arCamera" position="0 1.6 0" fov="80"
            look-controls="pointerLockEnabled: false; magicWindowTrackingEnabled: true; touchEnabled: true"
            wasd-controls-enabled="false"
            key-look>
            <a-cursor id="arCursor"
              raycaster="objects: .anomalia; far: 40; enabled: false"
              fuse="true" fuse-timeout="${FUSE_MS}"
              position="0 0 -0.8"
              geometry="primitive: ring; radiusInner: 0.012; radiusOuter: 0.018"
              material="color: #a8e6cf; shader: flat; opacity: 0.95"
              scanner-cursor
              animation__fusing="property: scale; startEvents: fusing; easing: easeInCubic; dur: ${FUSE_MS}; from: 1 1 1; to: 2.3 2.3 2.3"
              animation__leave="property: scale; startEvents: mouseleave; easing: easeOutCubic; dur: 220; to: 1 1 1"
              animation__click="property: scale; startEvents: click; easing: easeOutCubic; dur: 220; to: 1 1 1">
              <a-entity id="arScanRing"
                geometry="primitive: ring; radiusInner: 0.024; radiusOuter: 0.03; thetaStart: 90; thetaLength: 0.01"
                material="color: #5dfaa9; shader: flat; side: double; transparent: true; opacity: 0.95"></a-entity>
            </a-cursor>
            <a-entity id="arHud" hud-layout>
              <a-text id="hudCaptured" value="CAPTURADAS 0/${TARGET}" align="left" anchor="left" baseline="top" color="#5dfaa9" width="0.9" position="-0.5 0.4 -1"></a-text>
              <a-text id="hudTime" value="TIEMPO 60" align="right" anchor="right" baseline="top" color="#ffffff" width="0.9" position="0.5 0.4 -1"></a-text>
              <a-text id="hudLevel" value="NIVEL 1" align="center" anchor="center" baseline="bottom" color="#c3b1e1" width="0.8" position="0 -0.42 -1"></a-text>
              <a-text id="hudAlert" value="" align="center" anchor="center" color="#ffd166" width="1.1" position="0 0.22 -1" visible="false"></a-text>
            </a-entity>
          </a-camera>
        </a-entity>
      </a-scene>`;
  }

  function startMission() {
    if (ui.status === 'error' || ui.status === 'loading') {
      ensureLoaded();
      return;
    }
    if (!ui.manager) return;
    audio().init();
    hide('arMenu');
    hide('arResults');
    hide('arPaused');
    ui.status = 'playing';
    setStatus(`MISIÓN EN CURSO · ${DIFFICULTY[ui.difficulty].label}`);
    $('arBtnPause').disabled = false;
    $('arCabinet').classList.add('is-playing');
    ui.manager.startGame(ui.difficulty);
  }

  function pauseMission() {
    if (ui.status !== 'playing' || !ui.manager) return;
    ui.status = 'paused';
    ui.manager.setPaused(true);
    show('arPaused');
    setStatus('PAUSA');
    $('arBtnPause').innerHTML = '<span>▶ CONTINUAR</span>';
  }

  function resumeMission() {
    if (ui.status !== 'paused' || !ui.manager) return;
    ui.status = 'playing';
    ui.manager.setPaused(false);
    hide('arPaused');
    setStatus(`MISIÓN EN CURSO · ${DIFFICULTY[ui.difficulty].label}`);
    $('arBtnPause').innerHTML = '<span>⏸ PAUSAR</span>';
  }

  function backToMenu() {
    if (ui.manager) ui.manager.stopGame();
    ui.status = 'menu';
    hide('arResults');
    hide('arPaused');
    show('arMenu');
    renderRecord();
    setStatus('LISTO');
    $('arBtnPause').disabled = true;
    $('arBtnPause').innerHTML = '<span>⏸ PAUSAR</span>';
    $('arCabinet').classList.remove('is-playing');
  }

  /** Llamado por el anomaly-manager al terminar la misión */
  function onMissionEnd(r) {
    ui.status = 'over';
    $('arBtnPause').disabled = true;
    $('arCabinet').classList.remove('is-playing');
    const store = window.progressStore;
    const rec = store.record(GAME_ID, {
      score: r.score,
      level: r.level,
      outcome: r.won ? 'win' : 'loss',
      versus: '1p',
      extraMax: { captures: r.captured },
      extraSum: { totalCaptures: r.captured }
    });
    // Mejor tiempo (menor es mejor) solo en misiones completadas
    if (r.won) {
      const s = store.get(GAME_ID);
      if (!s.extra.bestTime || r.elapsed < s.extra.bestTime) {
        s.extra.bestTime = Math.round(r.elapsed * 10) / 10;
        store.save(GAME_ID, s);
      }
    }
    if (window.ArcadeUI) window.ArcadeUI.refreshCards();

    const title = $('arResultTitle');
    title.textContent = r.won ? '¡MISIÓN CUMPLIDA!' : 'TIEMPO AGOTADO';
    title.className = `overlay-title ${r.won ? 'is-win' : 'is-loss'}`;
    $('arResultSubtitle').textContent = r.won
      ? `Capturaste las ${TARGET} anomalías en ${r.elapsed.toFixed(1)} s`
      : `Capturaste ${r.captured} de ${TARGET} anomalías`;
    $('arResultRecord').classList.toggle('is-hidden', !rec.newRecord);
    const fmt = window.ArcadeUI ? window.ArcadeUI.fmt : String;
    const lines = [
      ['Capturadas', `${r.captured} / ${TARGET}`],
      ['Tiempo de misión', `${r.elapsed.toFixed(1)} s`],
      ['Nivel alcanzado', `${r.level} / 3`],
      ['Precisión de escaneo', `${r.accuracy}%`],
      ['Bonus de tiempo', fmt(r.timeBonus)],
      ['Puntaje', fmt(r.score)]
    ];
    $('arResultLines').innerHTML = lines.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const s = rec.stats;
    $('arResultStats').innerHTML = `RÉCORD <strong>${fmt(s.highScore)}</strong> · MISIONES <strong>${s.wins}</strong> / ${s.played} · DIFICULTAD ${DIFFICULTY[ui.difficulty].label}`;
    show('arResults');
    setStatus(r.won ? 'MISIÓN CUMPLIDA' : 'MISIÓN FALLIDA');
  }

  /** Pausa al salir de vista y detiene el render WebGL cuando no se ve */
  function observeVisibility() {
    const stage = $('arStage');
    if (!('IntersectionObserver' in window)) return;
    new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        const fs = window.ArcadeUI && window.ArcadeUI.isFullscreen($('arCabinet'));
        if (!en.isIntersecting && !fs) {
          pauseMission();
          setRendering(false);
        } else if (en.isIntersecting) {
          setRendering(true);
        }
      });
    }, { threshold: 0.2 }).observe(stage);
  }

  function setRendering(on) {
    const scene = ui.scene;
    if (!scene || !scene.renderer || !scene.renderStarted) return;
    try {
      scene.renderer.setAnimationLoop(on ? scene.render : null);
    } catch (e) { /* noop */ }
  }

  function initDom() {
    const cabinet = $('arCabinet');
    if (!cabinet) return;

    ui.difficulty = readDifficulty();
    renderDifficulty();
    renderRecord();

    document.querySelectorAll('[data-ardiff]').forEach((b) => b.addEventListener('click', () => {
      ui.difficulty = b.dataset.ardiff;
      saveDifficulty(ui.difficulty);
      renderDifficulty();
    }));

    $('arStart').addEventListener('click', startMission);
    $('arRestart').addEventListener('click', startMission);
    $('arBackMenu').addEventListener('click', backToMenu);
    $('arResume').addEventListener('click', resumeMission);
    $('arBtnPause').addEventListener('click', () => (ui.status === 'paused' ? resumeMission() : pauseMission()));
    $('arBtnRecenter').addEventListener('click', () => {
      const cam = $('arCamera');
      const lc = cam && cam.components['look-controls'];
      if (lc && lc.yawObject && lc.pitchObject) {
        lc.yawObject.rotation.y = 0;
        lc.pitchObject.rotation.x = 0;
      }
    });

    const btnFull = $('arBtnFullscreen');
    const syncFull = () => {
      const on = window.ArcadeUI && window.ArcadeUI.isFullscreen(cabinet);
      btnFull.innerHTML = on ? '<span>⤓ SALIR</span>' : '<span>⛶ PANTALLA COMPLETA</span>';
      // A-Frame recalcula el tamaño del canvas embebido con el evento resize
      setTimeout(() => window.dispatchEvent(new Event('resize')), 80);
    };
    btnFull.addEventListener('click', () => {
      if (window.ArcadeUI) window.ArcadeUI.toggleFullscreen(cabinet);
      setTimeout(syncFull, 60);
    });
    document.addEventListener('fullscreenchange', syncFull);
    document.addEventListener('webkitfullscreenchange', syncFull);

    // Tecla P: pausa (solo con misión activa)
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.code === 'KeyP' && (ui.status === 'playing' || ui.status === 'paused')) {
        e.preventDefault();
        if (ui.status === 'playing') pauseMission();
        else resumeMission();
      }
    });

    document.addEventListener('visibilitychange', () => { if (document.hidden) pauseMission(); });
    document.addEventListener('ar:request-load', ensureLoaded);

    // Carga diferida: A-Frame se descarga cuando la cabina está cerca de la vista
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((en) => en.isIntersecting)) {
          ensureLoaded();
          io.disconnect();
        }
      }, { rootMargin: '600px 0px' });
      io.observe(cabinet);
    } else {
      ensureLoaded();
    }
  }

  window.ARGameUI = { onMissionEnd, isPlaying: () => ui.status === 'playing' };

  /* =================================================================
     COMPONENTES A-FRAME
     ================================================================= */

  function registerComponents(AFRAME) {
    if (AFRAME.components['anomaly-manager']) return;
    const THREE = AFRAME.THREE;

    /** Campo estelar procedural (un único THREE.Points: barato en móviles) */
    AFRAME.registerComponent('starfield', {
      schema: { count: { default: 1500 }, radius: { default: 80 } },
      init() {
        const n = this.data.count;
        const pos = new Float32Array(n * 3);
        const col = new Float32Array(n * 3);
        const palette = [new THREE.Color('#ffffff'), new THREE.Color('#a8e6cf'), new THREE.Color('#c3b1e1'), new THREE.Color('#7fd8ff')];
        for (let i = 0; i < n; i++) {
          const u = Math.random() * 2 - 1;
          const th = Math.random() * Math.PI * 2;
          const r = this.data.radius * (0.7 + Math.random() * 0.3);
          const s = Math.sqrt(1 - u * u);
          pos[i * 3] = r * s * Math.cos(th);
          pos[i * 3 + 1] = r * u;
          pos[i * 3 + 2] = r * s * Math.sin(th);
          const c = palette[Math.random() < 0.7 ? 0 : 1 + Math.floor(Math.random() * 3)];
          const b = 0.5 + Math.random() * 0.5;
          col[i * 3] = c.r * b;
          col[i * 3 + 1] = c.g * b;
          col[i * 3 + 2] = c.b * b;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const mat = new THREE.PointsMaterial({ size: 0.35, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false });
        this.points = new THREE.Points(geo, mat);
        this.el.object3D.add(this.points);
      },
      tick(t, dt) {
        this.points.rotation.y += (dt / 1000) * 0.004;
      },
      remove() {
        this.el.object3D.remove(this.points);
        this.points.geometry.dispose();
        this.points.material.dispose();
      }
    });

    /** Halo de partículas guía alrededor de cada anomalía */
    AFRAME.registerComponent('anomaly-halo', {
      schema: { color: { type: 'color', default: '#5dfaa9' }, count: { default: 46 }, radius: { default: 1.0 } },
      init() {
        const n = this.data.count;
        const pos = new Float32Array(n * 3);
        this.seeds = [];
        for (let i = 0; i < n; i++) {
          this.seeds.push({ a: Math.random() * Math.PI * 2, tilt: rand(-1, 1), r: this.data.radius * rand(0.8, 1.35), s: rand(0.4, 1.2) });
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        this.mat = new THREE.PointsMaterial({ color: this.data.color, size: 0.07, transparent: true, opacity: 0.85, depthWrite: false });
        this.points = new THREE.Points(geo, this.mat);
        this.el.object3D.add(this.points);
        this.time = 0;
      },
      tick(t, dt) {
        this.time += dt / 1000;
        const attr = this.points.geometry.attributes.position;
        const arr = attr.array;
        this.seeds.forEach((sd, i) => {
          const a = sd.a + this.time * sd.s;
          arr[i * 3] = Math.cos(a) * sd.r;
          arr[i * 3 + 1] = Math.sin(a * 1.3) * sd.r * 0.35 * sd.tilt;
          arr[i * 3 + 2] = Math.sin(a) * sd.r;
        });
        attr.needsUpdate = true;
        this.mat.opacity = 0.55 + Math.sin(this.time * 3) * 0.25;
      },
      remove() {
        this.el.object3D.remove(this.points);
        this.points.geometry.dispose();
        this.mat.dispose();
      }
    });

    /** Explosión de partículas al capturar o teletransportar */
    AFRAME.registerComponent('anomaly-burst', {
      schema: { color: { type: 'color', default: '#5dfaa9' }, count: { default: 70 }, duration: { default: 700 } },
      init() {
        const n = this.data.count;
        this.vel = [];
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        for (let i = 0; i < n; i++) {
          const v = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(1.5, 4));
          this.vel.push(v);
        }
        this.mat = new THREE.PointsMaterial({ color: this.data.color, size: 0.12, transparent: true, opacity: 1, depthWrite: false });
        this.points = new THREE.Points(geo, this.mat);
        this.el.object3D.add(this.points);
        this.elapsed = 0;
      },
      tick(t, dt) {
        this.elapsed += dt;
        const k = this.elapsed / 1000;
        const arr = this.points.geometry.attributes.position.array;
        this.vel.forEach((v, i) => {
          arr[i * 3] = v.x * k;
          arr[i * 3 + 1] = v.y * k;
          arr[i * 3 + 2] = v.z * k;
        });
        this.points.geometry.attributes.position.needsUpdate = true;
        this.mat.opacity = Math.max(0, 1 - this.elapsed / this.data.duration);
        if (this.elapsed >= this.data.duration && this.el.parentNode) {
          this.el.parentNode.removeChild(this.el);
        }
      },
      remove() {
        this.el.object3D.remove(this.points);
        this.points.geometry.dispose();
        this.mat.dispose();
      }
    });

    /**
     * Anomalía (núcleo raycasteable con clase .anomalia).
     * Se materializa mientras el cursor la escanea; si se pierde el
     * foco antes de 1,2 s vuelve a ocultarse.
     */
    AFRAME.registerComponent('anomaly', {
      init() {
        this.hovering = false;
        this.progress = 0;
        this.hoverStart = 0;
        this.captured = false;
        this.spin = new THREE.Vector3(rand(0.3, 0.9), rand(0.3, 0.9), rand(0.1, 0.4));
        this.onEnter = this.onEnter.bind(this);
        this.onLeave = this.onLeave.bind(this);
        this.onClick = this.onClick.bind(this);
        this.el.addEventListener('mouseenter', this.onEnter);
        this.el.addEventListener('mouseleave', this.onLeave);
        this.el.addEventListener('click', this.onClick);
      },
      remove() {
        this.el.removeEventListener('mouseenter', this.onEnter);
        this.el.removeEventListener('mouseleave', this.onLeave);
        this.el.removeEventListener('click', this.onClick);
      },
      manager() {
        return this.el.sceneEl.components['anomaly-manager'];
      },
      onEnter() {
        const m = this.manager();
        if (!m || !m.isRunning() || this.captured) return;
        this.hovering = true;
        this.hoverStart = performance.now();
        m.onScanStart(this);
      },
      onLeave() {
        if (!this.hovering) return;
        this.hovering = false;
        const m = this.manager();
        if (m && !this.captured) m.onScanLost(this);
      },
      onClick() {
        const m = this.manager();
        if (!m || !m.isRunning() || this.captured || !this.hovering) return;
        // Exige el escaneo completo: evita capturas con un simple clic
        if (performance.now() - this.hoverStart < FUSE_MS - 100) return;
        this.captured = true;
        m.capture(this);
      },
      tick(t, dt) {
        const m = this.manager();
        if (m && m.paused) return;
        const s = dt / 1000;
        const o = this.el.object3D;
        o.rotation.x += this.spin.x * s;
        o.rotation.y += this.spin.y * s;
        o.rotation.z += this.spin.z * s;

        if (this.hovering) this.progress = Math.min(1, this.progress + dt / FUSE_MS);
        else this.progress = Math.max(0, this.progress - dt / 350);

        const opacity = BASE_OPACITY + (1 - BASE_OPACITY) * this.progress;
        o.traverse((node) => {
          if (node.isMesh && node.material) node.material.opacity = node.material.wireframe ? opacity * 0.7 : opacity;
        });
        const sc = 1 + this.progress * 0.3;
        o.scale.set(sc, sc, sc);
      }
    });

    /** Cursor escáner: color dinámico y anillo de progreso del fuse */
    AFRAME.registerComponent('scanner-cursor', {
      init() {
        this.fusing = false;
        this.t = 0;
        this.ring = null;
        this.el.addEventListener('mouseenter', () => this.setLocked(true));
        this.el.addEventListener('mouseleave', () => this.setLocked(false));
        this.el.addEventListener('fusing', () => { this.fusing = true; this.t = 0; });
        this.el.addEventListener('click', () => this.reset());
      },
      setLocked(on) {
        this.el.setAttribute('material', 'color', on ? '#ffd166' : '#a8e6cf');
        if (!on) this.reset();
      },
      reset() {
        this.fusing = false;
        this.t = 0;
        this.setRing(0.01);
      },
      setRing(deg) {
        if (!this.ring) this.ring = this.el.querySelector('#arScanRing');
        if (this.ring) this.ring.setAttribute('geometry', 'thetaLength', deg);
      },
      tick(t, dt) {
        if (!this.fusing) return;
        this.t += dt;
        this.setRing(Math.min(360, (this.t / FUSE_MS) * 360));
      }
    });

    /** Ajusta el HUD anclado a la cámara según la relación de aspecto */
    AFRAME.registerComponent('hud-layout', {
      init() {
        this.layout = this.layout.bind(this);
        this.el.sceneEl.addEventListener('rendererresize', this.layout);
        window.addEventListener('resize', this.layout);
        setTimeout(this.layout, 0);
      },
      remove() {
        window.removeEventListener('resize', this.layout);
      },
      layout() {
        const canvas = this.el.sceneEl.canvas;
        if (!canvas || !canvas.clientHeight) return;
        const aspect = canvas.clientWidth / canvas.clientHeight;
        const cam = this.el.sceneEl.camera;
        const fov = cam && cam.fov ? cam.fov : 80;
        const halfH = Math.tan(THREE.MathUtils.degToRad(fov / 2));
        const halfW = halfH * aspect;
        const marginX = Math.min(0.08, halfW * 0.1);
        const width = Math.max(0.55, Math.min(0.95, halfW * 0.9));
        const set = (id, x, y) => {
          const el = this.el.querySelector(id);
          if (!el) return;
          el.object3D.position.set(x, y, -1);
          el.setAttribute('width', width);
        };
        set('#hudCaptured', -halfW + marginX, halfH - 0.06);
        set('#hudTime', halfW - marginX, halfH - 0.06);
        set('#hudLevel', 0, -halfH + 0.06);
        set('#hudAlert', 0, halfH * 0.45);
      }
    });

    /** Mirar con teclado (WASD / flechas) solo durante la misión */
    AFRAME.registerComponent('key-look', {
      init() {
        this.keys = {};
        this.down = (e) => {
          if (!window.ARGameUI.isPlaying() || e.ctrlKey || e.metaKey || e.altKey) return;
          if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
          this.keys[e.code] = true;
        };
        this.up = (e) => { this.keys[e.code] = false; };
        this.blur = () => { this.keys = {}; };
        window.addEventListener('keydown', this.down);
        window.addEventListener('keyup', this.up);
        window.addEventListener('blur', this.blur);
      },
      remove() {
        window.removeEventListener('keydown', this.down);
        window.removeEventListener('keyup', this.up);
        window.removeEventListener('blur', this.blur);
      },
      tick(t, dt) {
        if (!window.ARGameUI.isPlaying()) { this.keys = {}; return; }
        const lc = this.el.components['look-controls'];
        if (!lc || !lc.yawObject) return;
        const k = this.keys;
        const s = (dt / 1000) * 1.6;
        if (k.ArrowLeft || k.KeyA) lc.yawObject.rotation.y += s;
        if (k.ArrowRight || k.KeyD) lc.yawObject.rotation.y -= s;
        if (k.ArrowUp || k.KeyW) lc.pitchObject.rotation.x += s;
        if (k.ArrowDown || k.KeyS) lc.pitchObject.rotation.x -= s;
        lc.pitchObject.rotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, lc.pitchObject.rotation.x));
      }
    });

    /**
     * ANOMALY-MANAGER (componente de escena)
     * Genera anomalías en coordenadas esféricas aleatorias alrededor
     * del jugador, controla tiempo, nivel, puntaje y HUD.
     */
    AFRAME.registerComponent('anomaly-manager', {
      init() {
        this.running = false;
        this.paused = false;
        this.anomalies = [];
        this.nextId = 0;
        this.hudCache = {};
      },

      isRunning() {
        return this.running && !this.paused;
      },

      cursor() {
        return this.el.querySelector('#arCursor');
      },

      setCursorEnabled(on) {
        const c = this.cursor();
        if (c) c.setAttribute('raycaster', 'enabled', on);
      },

      startGame(difficulty) {
        this.stopGame();
        this.cfg = DIFFICULTY[difficulty] || DIFFICULTY.normal;
        this.timeLeft = this.cfg.time;
        this.elapsed = 0;
        this.captured = 0;
        this.level = 1;
        this.score = 0;
        this.scans = 0;
        this.streak = 0;
        this.alertTimer = 0;
        this.running = true;
        this.paused = false;
        for (let i = 0; i < this.cfg.simultaneous; i++) this.spawn(i === 0);
        this.setCursorEnabled(true);
        this.updateHud(true);
        this.flash('RASTREA LOS HALOS DE ENERGIA');
      },

      stopGame() {
        this.running = false;
        this.paused = false;
        this.setCursorEnabled(false);
        this.anomalies.forEach((a) => a.wrap.parentNode && a.wrap.parentNode.removeChild(a.wrap));
        this.anomalies = [];
      },

      setPaused(p) {
        this.paused = p;
        this.setCursorEnabled(!p && this.running);
      },

      /** Coordenadas esféricas → cartesianas (altura de ojos 1.6 m) */
      sphericalToPos(az, el, r) {
        return {
          x: r * Math.cos(el) * Math.sin(az),
          y: 1.6 + r * Math.sin(el),
          z: -r * Math.cos(el) * Math.cos(az)
        };
      },

      randomCoords(avoidAz) {
        let az = rand(0, Math.PI * 2);
        if (typeof avoidAz === 'number') {
          // Teletransporte: otro cuadrante (entre 90° y 270° de distancia)
          az = avoidAz + rand(Math.PI / 2, Math.PI * 1.5);
        }
        return { az, el: THREE.MathUtils.degToRad(rand(-12, 28)), r: rand(7, 10) };
      },

      spawn(nearFront) {
        const id = this.nextId++;
        const coords = nearFront
          ? { az: rand(-0.5, 0.5), el: THREE.MathUtils.degToRad(rand(-5, 12)), r: 8 }
          : this.randomCoords();
        const color = COLORS[id % COLORS.length];
        const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];

        const wrap = document.createElement('a-entity');
        const core = document.createElement('a-entity');
        core.classList.add('anomalia');
        core.setAttribute('geometry', { primitive: shape, radius: 0.6 });
        core.setAttribute('material', { shader: 'flat', color, transparent: true, opacity: BASE_OPACITY, depthWrite: false });
        core.setAttribute('anomaly', '');

        const wire = document.createElement('a-entity');
        wire.setAttribute('geometry', { primitive: shape, radius: 0.68 });
        wire.setAttribute('material', { shader: 'flat', color: '#ffffff', wireframe: true, transparent: true, opacity: BASE_OPACITY });
        core.appendChild(wire);

        const halo = document.createElement('a-entity');
        halo.setAttribute('anomaly-halo', { color });

        wrap.appendChild(core);
        wrap.appendChild(halo);

        const item = { id, wrap, core, coords, color, driftDir: Math.random() < 0.5 ? -1 : 1 };
        this.placeItem(item);
        this.el.appendChild(wrap);

        this.anomalies.push(item);
        return item;
      },

      placeItem(item) {
        const p = this.sphericalToPos(item.coords.az, item.coords.el, item.coords.r);
        item.wrap.object3D.position.set(p.x, p.y, p.z);
      },

      findItem(comp) {
        return this.anomalies.find((a) => a.core === comp.el);
      },

      burst(pos, color) {
        const b = document.createElement('a-entity');
        b.setAttribute('anomaly-burst', { color });
        b.object3D.position.copy(pos);
        this.el.appendChild(b);
      },

      onScanStart() {
        this.scans += 1;
        audio().playScan();
      },

      /** Foco perdido a mitad del escaneo: se oculta y (nivel 2+) puede huir */
      onScanLost(comp) {
        this.streak = 0;
        const item = this.findItem(comp);
        if (!item || !this.isRunning()) return;
        if (this.level >= 2 && Math.random() < this.cfg.evade) {
          this.burst(item.wrap.object3D.position, '#a072e0');
          item.coords = this.randomCoords(item.coords.az);
          this.placeItem(item);
          comp.progress = 0;
          audio().playTeleport();
          this.flash('¡ANOMALIA EVASIVA! CAMBIO DE CUADRANTE');
        }
      },

      capture(comp) {
        const item = this.findItem(comp);
        if (!item) return;
        this.streak += 1;
        this.captured += 1;
        this.timeLeft += 2;
        this.score += 100 * this.level + (this.streak - 1) * 25;
        audio().playCapture();
        this.burst(item.wrap.object3D.position, item.color);
        this.anomalies = this.anomalies.filter((a) => a !== item);
        // Se elimina en el siguiente frame para no cortar el evento del cursor
        setTimeout(() => item.wrap.parentNode && item.wrap.parentNode.removeChild(item.wrap), 0);

        if (this.captured >= TARGET) {
          this.endGame(true);
          return;
        }

        const newLevel = this.captured >= 8 ? 3 : this.captured >= 5 ? 2 : 1;
        if (newLevel !== this.level) {
          this.level = newLevel;
          audio().playLevelUp();
          this.flash(newLevel === 2 ? 'NIVEL 2 · ANOMALIAS EVASIVAS' : 'NIVEL 3 · ANOMALIAS EN MOVIMIENTO');
        } else {
          this.flash('+2 s · CAPTURA CONFIRMADA');
        }
        this.spawn(false);
        this.updateHud(true);
      },

      endGame(won) {
        const timeBonus = won ? Math.round(this.timeLeft * 20) : 0;
        this.score += timeBonus;
        const result = {
          won,
          captured: this.captured,
          level: this.level,
          score: this.score,
          timeBonus,
          elapsed: this.elapsed,
          accuracy: this.scans ? Math.round((this.captured / this.scans) * 100) : 0
        };
        this.stopGame();
        this.updateHud(true);
        if (won) audio().playVictory();
        else audio().playDefeat();
        window.ARGameUI.onMissionEnd(result);
      },

      flash(text) {
        const el = this.el.querySelector('#hudAlert');
        if (!el) return;
        el.setAttribute('value', text);
        el.setAttribute('visible', true);
        this.alertTimer = 1.8;
      },

      updateHud(force) {
        const set = (id, val) => {
          if (!force && this.hudCache[id] === val) return;
          this.hudCache[id] = val;
          const el = this.el.querySelector(id);
          if (el) el.setAttribute('value', val);
        };
        const t = Math.max(0, Math.ceil(this.timeLeft || 0));
        set('#hudCaptured', `CAPTURADAS ${this.captured || 0}/${TARGET}`);
        set('#hudTime', `TIEMPO ${t}s`);
        set('#hudLevel', `NIVEL ${this.level || 1}`);
        const timeEl = this.el.querySelector('#hudTime');
        if (timeEl) {
          const col = t <= 10 ? '#ff7b9c' : '#ffffff';
          if (this.hudCache.timeColor !== col) {
            this.hudCache.timeColor = col;
            timeEl.setAttribute('color', col);
          }
        }
      },

      tick(t, dt) {
        if (this.alertTimer > 0 && !this.paused) {
          this.alertTimer -= dt / 1000;
          if (this.alertTimer <= 0) {
            const el = this.el.querySelector('#hudAlert');
            if (el) el.setAttribute('visible', false);
          }
        }
        if (!this.running || this.paused) return;
        const s = Math.min(dt, 100) / 1000;
        this.timeLeft -= s;
        this.elapsed += s;

        // Nivel 3: deriva lenta sobre la esfera (excepto la que se escanea)
        if (this.level >= 3) {
          this.anomalies.forEach((a) => {
            const comp = a.core.components.anomaly;
            if (comp && comp.hovering) return;
            a.coords.az += a.driftDir * this.cfg.drift * s * 3;
            this.placeItem(a);
          });
        }

        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          this.endGame(false);
          return;
        }
        this.updateHud(false);
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDom);
  else initDom();
})();
