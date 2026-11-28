/**
 * ====================================================================
 * AUDIO PROCEDURAL PARA VIDEOJUEGOS 2D - WEB AUDIO API
 * Generador de efectos de sonido sintetizados estilo retro / arcade
 * Sin dependencias de archivos de audio externos.
 * ====================================================================
 */

class RetroAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.initialized = false;
  }

  /**
   * Inicializa el AudioContext tras la primera interacción del usuario
   * para cumplir con las políticas de autoplay de navegadores modernos.
   */
  init() {
    if (this.initialized && this.ctx) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        this.ctx = new AudioContextClass();
        this.initialized = true;
      }
    } catch (e) {
      console.warn('Web Audio API no soportada en este entorno:', e);
    }
  }

  /**
   * Reanuda el contexto si está suspendido.
   */
  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  /**
   * Alterna el estado de silencio.
   * @returns {boolean} Nuevo estado de silenciado
   */
  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  /**
   * Sonido de impacto de pelota contra paleta (Pong)
   */
  playPaddleHit() {
    if (this.muted) return;
    this.init();
    this.resume();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    const now = this.ctx.currentTime;
    
    // Tono descendente rápido estilo 8-bit
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.08);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.08);
  }

  /**
   * Sonido de rebote contra pared / banda
   */
  playWallHit() {
    if (this.muted) return;
    this.init();
    this.resume();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    const now = this.ctx.currentTime;

    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.06);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.06);
  }

  /**
   * Sonido de punto anotado (Pong)
   */
  playScore() {
    if (this.muted) return;
    this.init();
    this.resume();
    if (!this.ctx) return;

    const notes = [440, 554.37, 659.25, 880]; // A4, C#5, E5, A5
    const now = this.ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      const noteTime = now + idx * 0.07;

      osc.frequency.setValueAtTime(freq, noteTime);

      gain.gain.setValueAtTime(0.22, noteTime);
      gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.12);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(noteTime);
      osc.stop(noteTime + 0.12);
    });
  }

  /**
   * Sonido de patada de balón (Fútbol 2D)
   */
  playKick() {
    if (this.muted) return;
    this.init();
    this.resume();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    const now = this.ctx.currentTime;

    // Golpe bajo con caída de frecuencia
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.1);

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.1);
  }

  /**
   * Sonido de silbato del árbitro (Inicio / Gol / Fin de partido en Fútbol)
   */
  playWhistle() {
    if (this.muted) return;
    this.init();
    this.resume();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';

    // Frecuencias dobles para recrear el trino de un silbato metálico
    osc1.frequency.setValueAtTime(2400, now);
    osc2.frequency.setValueAtTime(2650, now);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.setValueAtTime(0.2, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.25);
    osc2.stop(now + 0.25);
  }

  /**
   * Sonido triunfal de ¡GOL! (Fútbol 2D)
   */
  playGoal() {
    if (this.muted) return;
    this.playWhistle();

    setTimeout(() => {
      if (this.muted || !this.ctx) return;
      const notes = [392, 523.25, 659.25, 783.99, 1046.5]; // G4, C5, E5, G5, C6
      const now = this.ctx.currentTime;

      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        const noteTime = now + idx * 0.08;

        osc.frequency.setValueAtTime(freq, noteTime);

        gain.gain.setValueAtTime(0.25, noteTime);
        gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.22);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(noteTime);
        osc.stop(noteTime + 0.22);
      });
    }, 150);
  }

  /**
   * Sonido de fin de juego / Victoria
   */
  playVictory() {
    if (this.muted) return;
    this.init();
    this.resume();
    if (!this.ctx) return;

    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    const now = this.ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      const noteTime = now + idx * 0.1;

      osc.frequency.setValueAtTime(freq, noteTime);

      gain.gain.setValueAtTime(0.22, noteTime);
      gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.3);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(noteTime);
      osc.stop(noteTime + 0.3);
    });
  }

  /**
   * Tono genérico reutilizable (base para efectos nuevos)
   */
  tone(freq, endFreq, dur = 0.15, type = 'square', vol = 0.15, delay = 0) {
    if (this.muted) return;
    this.init();
    this.resume();
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Subida de nivel / nuevo set */
  playLevelUp() {
    [440, 554.37, 659.25, 880].forEach((f, i) => this.tone(f, null, 0.14, 'square', 0.12, i * 0.07));
  }

  /** Derrota / Game Over */
  playDefeat() {
    [392, 329.63, 261.63, 196].forEach((f, i) => this.tone(f, f * 0.97, 0.22, 'triangle', 0.2, i * 0.14));
  }

  /** Inicio de escaneo de anomalía (WebAR) */
  playScan() {
    this.tone(300, 1200, 1.1, 'sine', 0.06);
  }

  /** Captura de anomalía (WebAR) */
  playCapture() {
    this.tone(880, 1760, 0.12, 'square', 0.12);
    this.tone(1318.5, 2637, 0.18, 'triangle', 0.12, 0.08);
  }

  /** Teletransporte de anomalía evasiva (WebAR) */
  playTeleport() {
    this.tone(1400, 180, 0.25, 'sawtooth', 0.08);
  }
}

// Instancia global exportable
window.retroAudio = new RetroAudio();
