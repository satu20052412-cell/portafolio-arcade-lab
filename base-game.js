/**
 * ====================================================================
 * CLASE BASE PARA VIDEOJUEGOS 2D (CANVAS)
 * Centraliza: bucle con delta-time (misma velocidad a 60/120/144 Hz),
 * estados, teclado sin interferir con el scroll, entrada táctil,
 * partículas, banners y utilidades de dibujo.
 *
 * Estados: 'idle' | 'playing' | 'paused' | 'transition' | 'over'
 * ====================================================================
 */

class BaseGame {
  constructor(canvas, audio, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.callbacks = callbacks;

    // Resolución lógica fija: el CSS escala el lienzo manteniendo 16:10
    this.width = 800;
    this.height = 500;
    this.canvas.width = this.width;
    this.canvas.height = this.height;

    this.mode = '1p';
    this.difficulty = 'normal';
    this.state = 'idle';
    this.level = 1;

    this.keys = {};
    this.virtual = { up: false, down: false, left: false, right: false };
    this.pointers = new Map(); // pointerId -> {x, y}
    this.particles = [];
    this.banner = null; // {title, subtitle, color, time, duration, onDone}

    this.animationId = null;
    this.lastTime = 0;

    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundBlur = () => this.clearInput();
    this.boundPointerDown = this.handlePointer.bind(this);
    this.boundPointerMove = this.handlePointer.bind(this);
    this.boundPointerUp = this.handlePointerUp.bind(this);
    this.boundLoop = this.loop.bind(this);
  }

  /* ---------------- Ciclo de vida ---------------- */

  mount() {
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    this.canvas.addEventListener('pointerdown', this.boundPointerDown);
    this.canvas.addEventListener('pointermove', this.boundPointerMove);
    this.canvas.addEventListener('pointerup', this.boundPointerUp);
    this.canvas.addEventListener('pointercancel', this.boundPointerUp);
    this.canvas.addEventListener('pointerleave', this.boundPointerUp);
    this.lastTime = performance.now();
    this.animationId = requestAnimationFrame(this.boundLoop);
  }

  destroy() {
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    this.canvas.removeEventListener('pointerdown', this.boundPointerDown);
    this.canvas.removeEventListener('pointermove', this.boundPointerMove);
    this.canvas.removeEventListener('pointerup', this.boundPointerUp);
    this.canvas.removeEventListener('pointercancel', this.boundPointerUp);
    this.canvas.removeEventListener('pointerleave', this.boundPointerUp);
    if (this.animationId) cancelAnimationFrame(this.animationId);
    this.animationId = null;
    this.clearInput();
  }

  configure({ mode = '1p', difficulty = 'normal' } = {}) {
    this.mode = mode;
    this.difficulty = difficulty;
  }

  /** Partida en curso: solo en estos estados el juego captura teclado */
  isActive() {
    return this.state === 'playing' || this.state === 'paused' || this.state === 'transition';
  }

  setState(state) {
    this.state = state;
    if (state !== 'playing') this.clearInput(true);
    if (this.callbacks.onStateChange) this.callbacks.onStateChange(state);
  }

  pause() {
    if (this.state === 'playing' || this.state === 'transition') {
      this.stateBeforePause = this.state;
      this.setState('paused');
    }
  }

  resume() {
    if (this.state === 'paused') {
      this.lastTime = performance.now();
      this.setState(this.stateBeforePause || 'playing');
    }
  }

  togglePause() {
    if (this.state === 'paused') this.resume();
    else this.pause();
  }

  /** Termina la partida y entrega el resumen al gestor */
  finish(result) {
    this.setState('over');
    if (this.callbacks.onMatchEnd) this.callbacks.onMatchEnd(result);
  }

  /* ---------------- Entrada ---------------- */

  clearInput(keepPointers = false) {
    this.keys = {};
    this.virtual = { up: false, down: false, left: false, right: false };
    if (!keepPointers) this.pointers.clear();
  }

  isTypingTarget(e) {
    const t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }

  handleKeyDown(e) {
    if (this.isTypingTarget(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    // Fuera de partida no se toca nada: la página hace scroll con normalidad
    if (!this.isActive()) return;

    if (BaseGame.SCROLL_KEYS.includes(e.code)) e.preventDefault();
    this.keys[e.code] = true;
    if (!e.repeat) this.onKeyPress(e.code);
  }

  handleKeyUp(e) {
    if (this.isActive() && BaseGame.SCROLL_KEYS.includes(e.code)) e.preventDefault();
    this.keys[e.code] = false;
  }

  /** ¿Alguna de estas teclas está presionada? */
  pressed(...codes) {
    return codes.some((c) => this.keys[c]);
  }

  /** Hook para pulsaciones puntuales (sin auto-repetición) */
  onKeyPress(code) {
    if (code === 'KeyP' || code === 'Escape') this.togglePause();
  }

  toLogical(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * this.width,
      y: ((e.clientY - rect.top) / rect.height) * this.height
    };
  }

  handlePointer(e) {
    if (this.state !== 'playing') return;
    if (e.type === 'pointermove' && !this.pointers.has(e.pointerId) && e.pointerType === 'mouse' && e.buttons === 0) return;
    if (e.type === 'pointerdown' && this.canvas.setPointerCapture) {
      try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    }
    this.pointers.set(e.pointerId, this.toLogical(e));
  }

  handlePointerUp(e) {
    this.pointers.delete(e.pointerId);
  }

  /** Controles virtuales (D-pad en pantalla) */
  setVirtual(dir, active) {
    if (dir in this.virtual) this.virtual[dir] = active;
  }

  /* ---------------- Bucle ---------------- */

  loop(now) {
    // dt en segundos, acotado para evitar saltos tras cambiar de pestaña
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.state === 'playing') this.update(dt);
    if (this.state === 'transition' && this.banner) this.updateBanner(dt);
    if (this.state !== 'paused') this.updateParticles(dt);

    this.draw();
    if (this.state === 'transition' && this.banner) this.drawBanner();
    if (this.state === 'paused') this.drawPaused();

    this.animationId = requestAnimationFrame(this.boundLoop);
  }

  update() {}
  draw() {}

  /* ---------------- Banners de transición ---------------- */

  showBanner(title, subtitle, color, duration, onDone) {
    this.banner = { title, subtitle, color, time: 0, duration, onDone };
    this.setState('transition');
  }

  updateBanner(dt) {
    this.banner.time += dt;
    if (this.banner.time >= this.banner.duration) {
      const done = this.banner.onDone;
      this.banner = null;
      this.lastTime = performance.now();
      this.setState('playing');
      if (done) done();
    }
  }

  drawBanner() {
    const ctx = this.ctx;
    const b = this.banner;
    const t = Math.min(1, b.time / 0.25);
    ctx.save();
    ctx.fillStyle = `rgba(7, 9, 19, ${0.72 * t})`;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.globalAlpha = t;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 44px "Orbitron", monospace';
    ctx.fillStyle = b.color;
    ctx.shadowColor = b.color;
    ctx.shadowBlur = 22;
    ctx.fillText(b.title, this.width / 2, this.height / 2 - 22);
    ctx.shadowBlur = 0;
    ctx.font = '600 15px "Orbitron", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(b.subtitle, this.width / 2, this.height / 2 + 30);
    ctx.restore();
  }

  drawPaused() {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(7, 9, 19, 0.75)';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 34px "Orbitron", monospace';
    ctx.fillStyle = '#c3b1e1';
    ctx.shadowColor = '#c3b1e1';
    ctx.shadowBlur = 14;
    ctx.fillText('PAUSA', this.width / 2, this.height / 2 - 16);
    ctx.shadowBlur = 0;
    ctx.font = '400 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('Pulsa [P] / [ESC] o el botón ▶ para continuar', this.width / 2, this.height / 2 + 26);
    ctx.restore();
  }

  /* ---------------- Partículas ---------------- */

  createSparks(x, y, color, count = 12, speedMul = 1) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (Math.random() * 3.5 + 1) * speedMul;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color,
        size: Math.random() * 3 + 1.5,
        alpha: 1,
        life: 0.03 + Math.random() * 0.03
      });
    }
    if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400);
  }

  updateParticles(dt) {
    const k = dt * 60;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * k;
      p.y += p.vy * k;
      p.alpha -= p.life * k;
      if (p.alpha <= 0) this.particles.splice(i, 1);
    }
  }

  drawParticles() {
    const ctx = this.ctx;
    this.particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  /* ---------------- Utilidades ---------------- */

  roundRect(ctx, x, y, w, h, r, fill = true, stroke = false) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    if (fill) ctx.fill();
    if (stroke) ctx.stroke();
  }

  static rand(min, max) {
    return min + Math.random() * (max - min);
  }
}

// Teclas que provocan scroll: solo se bloquean durante una partida activa
BaseGame.SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

window.BaseGame = BaseGame;
