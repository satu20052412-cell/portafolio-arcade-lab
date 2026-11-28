/**
 * ====================================================================
 * JUEGO 1: CYBER PING-PONG 2D (ESTILO ATARI)
 * Partida al mejor de 3 sets (cada set a 5 puntos).
 * Cada set es un NIVEL: más velocidad, paleta más corta y
 * obstáculos móviles en el centro de la mesa.
 * ====================================================================
 */

class PongGame extends BaseGame {
  constructor(canvas, audio, callbacks = {}) {
    super(canvas, audio, callbacks);

    this.gameId = 'pong';
    this.pointsPerSet = 5;
    this.setsToWin = 2;

    // Configuración por nivel (set)
    this.levels = [
      { name: 'NIVEL 1', ball: 5.2, max: 12, paddle: 92, obstacle: null, hint: 'Calentamiento: mesa libre' },
      { name: 'NIVEL 2', ball: 6.2, max: 13.5, paddle: 78, obstacle: { h: 70, speed: 1.6 }, hint: 'Velocidad ↑ · Paleta ↓ · Obstáculo móvil' },
      { name: 'NIVEL 3', ball: 7.2, max: 15, paddle: 66, obstacle: { h: 96, speed: 2.7 }, hint: 'Set decisivo · Máxima velocidad' }
    ];

    // Calibración de la IA: velocidad relativa, error (px) y tiempo de reacción (s)
    this.aiProfiles = {
      easy: { speed: 0.56, error: 50, reaction: 0.3, predict: false },
      normal: { speed: 0.72, error: 32, reaction: 0.18, predict: true },
      hard: { speed: 0.86, error: 18, reaction: 0.1, predict: true }
    };

    this.paddleWidth = 14;
    this.paddleSpeed = 7.5;

    this.p1 = { x: 30, y: 0, h: 92, color: '#5dfaa9', name: 'JUGADOR 1', points: 0, sets: 0 };
    this.p2 = { x: this.width - 30 - this.paddleWidth, y: 0, h: 92, color: '#c3b1e1', name: 'CYBER-CPU', points: 0, sets: 0 };

    this.ball = { x: 400, y: 250, size: 11, vx: 0, vy: 0, speed: 5.2, trail: [] };
    this.obstacle = null;
    this.ai = { timer: 0, targetY: 250, errorOffset: 0, lastDir: 0 };

    this.resetMatchData();
  }

  configure(opts) {
    super.configure(opts);
    this.p1.name = this.mode === '1p' ? 'JUGADOR' : 'JUGADOR 1';
    this.p2.name = this.mode === '1p' ? 'CYBER-CPU' : 'JUGADOR 2';
  }

  resetMatchData() {
    this.level = 1;
    this.p1.points = this.p2.points = 0;
    this.p1.sets = this.p2.sets = 0;
    this.score = 0;
    this.rally = 0;
    this.bestRally = 0;
    this.pointsWon = 0;
    this.particles = [];
    this.applyLevel();
    this.centerPaddles();
    this.placeBall();
  }

  applyLevel() {
    const cfg = this.levels[this.level - 1];
    this.cfg = cfg;
    this.p1.h = cfg.paddle;
    this.p2.h = cfg.paddle;
    this.obstacle = cfg.obstacle
      ? { x: this.width / 2 - 7, y: this.height / 2 - cfg.obstacle.h / 2, w: 14, h: cfg.obstacle.h, vy: cfg.obstacle.speed }
      : null;
  }

  centerPaddles() {
    this.p1.y = this.height / 2 - this.p1.h / 2;
    this.p2.y = this.height / 2 - this.p2.h / 2;
  }

  placeBall() {
    this.ball.x = this.width / 2;
    this.ball.y = this.height / 2;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.trail = [];
    this.serveTimer = 0;
  }

  /** Arranca una partida nueva con la configuración actual */
  startMatch() {
    this.resetMatchData();
    this.audio.playWhistle();
    this.showBanner('SET 1', `Gana ${this.setsToWin} sets de ${this.pointsPerSet} puntos · ${this.cfg.hint}`, '#5dfaa9', 1.8, () => this.queueServe(Math.random() > 0.5 ? 1 : -1));
  }

  queueServe(direction) {
    this.placeBall();
    this.serveDirection = direction;
    this.serveTimer = 0.8; // breve pausa antes del saque
  }

  serve(direction) {
    const angle = BaseGame.rand(-0.4, 0.4);
    this.ball.speed = this.cfg.ball;
    this.ball.vx = direction * this.ball.speed * Math.cos(angle);
    this.ball.vy = this.ball.speed * Math.sin(angle);
    this.rally = 0;
  }

  onKeyPress(code) {
    if (code === 'Space' || code === 'KeyP' || code === 'Escape') this.togglePause();
  }

  /* ---------------- Lógica ---------------- */

  update(dt) {
    const k = dt * 60;

    // Saque pendiente
    if (this.serveTimer > 0) {
      this.serveTimer -= dt;
      if (this.serveTimer <= 0) this.serve(this.serveDirection);
    }

    this.movePaddles(dt, k);
    this.moveObstacle(k);
    this.moveBall(k);
  }

  movePaddles(dt, k) {
    const speed = this.paddleSpeed * k;
    const p1Up = this.pressed('KeyW') || this.virtual.up || (this.mode === '1p' && this.pressed('ArrowUp'));
    const p1Down = this.pressed('KeyS') || this.virtual.down || (this.mode === '1p' && this.pressed('ArrowDown'));
    if (p1Up) this.p1.y -= speed;
    if (p1Down) this.p1.y += speed;

    // Táctil: arrastrar en la mitad izquierda (P1) o derecha (P2 en modo 2P)
    this.pointers.forEach((pt) => {
      const target = this.mode === '2p' && pt.x > this.width / 2 ? this.p2 : this.p1;
      const diff = pt.y - (target.y + target.h / 2);
      target.y += Math.sign(diff) * Math.min(Math.abs(diff), speed * 1.4);
    });

    if (this.mode === '2p') {
      if (this.pressed('ArrowUp')) this.p2.y -= speed;
      if (this.pressed('ArrowDown')) this.p2.y += speed;
    } else {
      this.updateAI(dt, k);
    }

    [this.p1, this.p2].forEach((p) => {
      p.y = Math.max(8, Math.min(this.height - p.h - 8, p.y));
    });
  }

  /**
   * IA con tiempo de reacción, predicción de rebotes y error humano.
   * El error se re-sortea en cada ataque: retadora pero vencible.
   */
  updateAI(dt, k) {
    const prof = this.aiProfiles[this.difficulty] || this.aiProfiles.normal;
    const lvl = this.level - 1;
    const speedFactor = Math.min(0.95, prof.speed + 0.03 * lvl);
    const error = prof.error * (1 - 0.1 * lvl);

    const dir = Math.sign(this.ball.vx);
    if (dir !== this.ai.lastDir) {
      this.ai.lastDir = dir;
      this.ai.errorOffset = BaseGame.rand(-error, error);
    }

    this.ai.timer -= dt;
    if (this.ai.timer <= 0) {
      this.ai.timer = prof.reaction;
      if (this.ball.vx > 0) {
        const y = prof.predict ? this.predictY(this.p2.x) : this.ball.y;
        this.ai.targetY = y + this.ai.errorOffset;
      } else {
        this.ai.targetY = this.height / 2 + this.ai.errorOffset * 0.5;
      }
    }

    const center = this.p2.y + this.p2.h / 2;
    const diff = this.ai.targetY - center;
    if (Math.abs(diff) > 6) {
      this.p2.y += Math.sign(diff) * Math.min(Math.abs(diff), this.paddleSpeed * speedFactor * k);
    }
  }

  /** Predice la altura de la pelota al llegar a X (reflejando techo/suelo) */
  predictY(targetX) {
    if (this.ball.vx <= 0) return this.ball.y;
    const t = (targetX - this.ball.x) / this.ball.vx;
    const minY = 5 + this.ball.size / 2;
    const maxY = this.height - 5 - this.ball.size / 2;
    const range = maxY - minY;
    let y = this.ball.y + this.ball.vy * t - minY;
    y = ((y % (2 * range)) + 2 * range) % (2 * range);
    if (y > range) y = 2 * range - y;
    return y + minY;
  }

  moveObstacle(k) {
    const o = this.obstacle;
    if (!o) return;
    o.y += o.vy * k;
    if (o.y < 40) { o.y = 40; o.vy = Math.abs(o.vy); }
    if (o.y + o.h > this.height - 40) { o.y = this.height - 40 - o.h; o.vy = -Math.abs(o.vy); }
  }

  moveBall(k) {
    const b = this.ball;
    if (b.vx === 0 && b.vy === 0) return;
    const half = b.size / 2;

    b.trail.push({ x: b.x, y: b.y });
    if (b.trail.length > 10) b.trail.shift();

    b.x += b.vx * k;
    b.y += b.vy * k;

    // Techo y suelo
    if (b.y - half <= 5) {
      b.y = 5 + half;
      b.vy = Math.abs(b.vy);
      this.audio.playWallHit();
      this.createSparks(b.x, b.y, '#a8e6cf', 8);
    } else if (b.y + half >= this.height - 5) {
      b.y = this.height - 5 - half;
      b.vy = -Math.abs(b.vy);
      this.audio.playWallHit();
      this.createSparks(b.x, b.y, '#a8e6cf', 8);
    }

    // Obstáculo central
    const o = this.obstacle;
    if (o && b.x + half > o.x && b.x - half < o.x + o.w && b.y + half > o.y && b.y - half < o.y + o.h) {
      b.vx = -b.vx;
      b.x = b.vx > 0 ? o.x + o.w + half : o.x - half;
      b.vy += o.vy * 0.3;
      this.audio.playWallHit();
      this.createSparks(b.x, b.y, '#a072e0', 12);
    }

    // Paletas
    if (b.vx < 0) this.checkPaddle(this.p1, 1);
    else this.checkPaddle(this.p2, -1);

    // Puntos
    if (b.x + half < 0) this.pointScored(this.p2, 1);
    else if (b.x - half > this.width) this.pointScored(this.p1, -1);
  }

  checkPaddle(p, outDir) {
    const b = this.ball;
    const half = b.size / 2;
    const hitX = outDir === 1
      ? b.x - half <= p.x + this.paddleWidth && b.x + half >= p.x
      : b.x + half >= p.x && b.x - half <= p.x + this.paddleWidth;
    if (!hitX || b.y < p.y - 4 || b.y > p.y + p.h + 4) return;

    b.x = outDir === 1 ? p.x + this.paddleWidth + half : p.x - half;
    const offset = (b.y - (p.y + p.h / 2)) / (p.h / 2);
    const angle = Math.max(-1, Math.min(1, offset)) * (Math.PI / 3);
    b.speed = Math.min(this.cfg.max, b.speed + 0.35);
    b.vx = outDir * b.speed * Math.cos(angle);
    b.vy = b.speed * Math.sin(angle);

    this.rally += 1;
    this.bestRally = Math.max(this.bestRally, this.rally);
    if (p === this.p1) this.score += 10 * this.level;

    this.audio.playPaddleHit();
    this.createSparks(b.x, b.y, p.color, 14);
  }

  pointScored(winner, serveDir) {
    winner.points += 1;
    if (winner === this.p1) {
      this.pointsWon += 1;
      this.score += 100 * this.level;
    }
    this.audio.playScore();
    this.createSparks(winner === this.p1 ? this.width - 30 : 30, this.ball.y, winner.color, 25);
    this.placeBall();

    if (winner.points >= this.pointsPerSet) {
      this.endSet(winner);
    } else {
      this.queueServe(serveDir);
    }
  }

  endSet(winner) {
    winner.sets += 1;
    if (winner === this.p1) this.score += 500 * this.level;

    if (winner.sets >= this.setsToWin) {
      this.endMatch(winner);
      return;
    }

    this.level = Math.min(this.levels.length, this.level + 1);
    this.p1.points = this.p2.points = 0;
    this.applyLevel();
    this.centerPaddles();
    this.audio.playLevelUp();
    this.showBanner(
      `SET ${this.p1.sets + this.p2.sets + 1}`,
      `${winner.name} gana el set · ${this.cfg.hint}`,
      '#c3b1e1',
      2.2,
      () => this.queueServe(winner === this.p1 ? 1 : -1)
    );
  }

  endMatch(winner) {
    const p1Won = winner === this.p1;
    if (p1Won) this.score += 1000;
    if (p1Won || this.mode === '2p') this.audio.playVictory();
    else this.audio.playDefeat();

    const versus = this.mode;
    let outcome = 'none';
    let title;
    if (versus === '1p') {
      outcome = p1Won ? 'win' : 'loss';
      title = p1Won ? '¡VICTORIA!' : 'GAME OVER';
    } else {
      title = `¡GANA ${winner.name}!`;
    }

    this.finish({
      gameId: this.gameId,
      versus,
      outcome,
      title,
      subtitle: versus === '1p'
        ? (p1Won ? 'Derrotaste a la CYBER-CPU' : 'La CYBER-CPU se llevó la partida')
        : 'Partida local 2 jugadores',
      score: this.score,
      level: this.level,
      lines: [
        ['Sets', `${this.p1.sets} - ${this.p2.sets}`],
        ['Nivel alcanzado', `${this.level} / ${this.levels.length}`],
        ['Mejor peloteo', `${this.bestRally} golpes`],
        ...(versus === '1p' ? [['Puntaje', this.score.toLocaleString('es-CO')]] : [])
      ],
      extraMax: { bestRally: this.bestRally },
      extraSum: versus === '1p' ? { pointsWon: this.pointsWon } : {}
    });
  }

  /* ---------------- Render ---------------- */

  draw() {
    const ctx = this.ctx;
    ctx.fillStyle = '#070913';
    ctx.fillRect(0, 0, this.width, this.height);

    // Rejilla
    ctx.strokeStyle = 'rgba(195, 177, 225, 0.04)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= this.width; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, this.height); }
    for (let y = 0; y <= this.height; y += 40) { ctx.moveTo(0, y); ctx.lineTo(this.width, y); }
    ctx.stroke();

    // Línea central y círculo
    ctx.strokeStyle = 'rgba(168, 230, 207, 0.25)';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 12]);
    ctx.beginPath();
    ctx.moveTo(this.width / 2, 0);
    ctx.lineTo(this.width / 2, this.height);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(168, 230, 207, 0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.width / 2, this.height / 2, 60, 0, Math.PI * 2);
    ctx.stroke();

    this.drawHUD(ctx);

    // Obstáculo
    if (this.obstacle) {
      const o = this.obstacle;
      ctx.shadowColor = '#a072e0';
      ctx.shadowBlur = 16;
      ctx.fillStyle = 'rgba(160, 114, 224, 0.85)';
      this.roundRect(ctx, o.x, o.y, o.w, o.h, 5);
      ctx.shadowBlur = 0;
    }

    // Paletas
    [this.p1, this.p2].forEach((p) => {
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 15;
      ctx.fillStyle = p.color;
      this.roundRect(ctx, p.x, p.y, this.paddleWidth, p.h, 4);
    });
    ctx.shadowBlur = 0;

    // Estela y pelota
    const b = this.ball;
    b.trail.forEach((pos, i) => {
      const r = i / b.trail.length;
      ctx.fillStyle = `rgba(93, 250, 169, ${r * 0.45})`;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, (b.size * r) / 2, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    this.drawParticles();
  }

  drawHUD(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '800 48px "Orbitron", monospace';
    ctx.fillStyle = 'rgba(93, 250, 169, 0.85)';
    ctx.shadowColor = '#5dfaa9';
    ctx.shadowBlur = 12;
    ctx.fillText(this.p1.points, this.width / 2 - 80, 58);
    ctx.fillStyle = 'rgba(195, 177, 225, 0.85)';
    ctx.shadowColor = '#c3b1e1';
    ctx.fillText(this.p2.points, this.width / 2 + 80, 58);
    ctx.shadowBlur = 0;

    ctx.font = '600 11px "Orbitron", sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillText(`${this.p1.name} · SETS ${this.p1.sets}`, this.width / 4, 26);
    ctx.fillText(`${this.p2.name} · SETS ${this.p2.sets}`, (this.width / 4) * 3, 26);

    ctx.fillStyle = '#a8e6cf';
    ctx.fillText(`${this.cfg.name}  ·  META ${this.pointsPerSet} PTS`, this.width / 2, this.height - 18);
    if (this.mode === '1p') {
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillText(`PUNTAJE ${this.score}`, this.width - 20, this.height - 18);
    }
    ctx.restore();
  }
}

window.PongGame = PongGame;
