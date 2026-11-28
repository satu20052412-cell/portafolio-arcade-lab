/**
 * ====================================================================
 * JUEGO 2: FÚTBOL ARCADE 2D — COPA CYBER
 * 1P: torneo de 3 fases (Cuartos → Semifinal → Final). Cada partido
 *     dura 60 s o termina al llegar a 3 goles. Empate = Gol de Oro.
 *     Cada fase sube la IA y agrega postes/obstáculos en la cancha.
 * 2P: partido local único (W/A/S/D + ESPACIO vs Flechas + ENTER).
 * ====================================================================
 */

class SoccerGame extends BaseGame {
  constructor(canvas, audio, callbacks = {}) {
    super(canvas, audio, callbacks);

    this.gameId = 'soccer';
    this.matchTime = 60;
    this.goalsToWin = 3;

    this.pitch = { x: 45, y: 35, w: 710, h: 430, goalY1: 190, goalY2: 310, goalDepth: 25 };

    this.levels = [
      { name: 'CUARTOS DE FINAL', bumpers: [], hint: 'Cancha libre · Primer rival' },
      {
        name: 'SEMIFINAL',
        bumpers: [{ x: 400, y: 135, r: 14 }, { x: 400, y: 365, r: 14 }],
        hint: 'Postes en el medio campo · IA más rápida'
      },
      {
        name: 'GRAN FINAL',
        bumpers: [{ x: 270, y: 160, r: 14 }, { x: 530, y: 340, r: 14 }, { x: 400, y: 250, r: 17, moving: true, range: 120, speed: 1.4 }],
        hint: 'Obstáculo móvil central · IA en modo final'
      }
    ];

    this.aiProfiles = {
      easy: { speed: 0.7, reaction: 0.34, error: 40, kick: 0.45, aim: 0.38 },
      normal: { speed: 0.84, reaction: 0.22, error: 26, kick: 0.7, aim: 0.24 },
      hard: { speed: 0.94, reaction: 0.13, error: 14, kick: 0.92, aim: 0.13 }
    };

    this.ball = { x: 400, y: 250, vx: 0, vy: 0, radius: 8.5, friction: 0.984, trail: [], rotation: 0 };
    this.p1 = { x: 220, y: 250, vx: 0, vy: 0, speed: 4.8, radius: 14, color: '#5dfaa9', angle: 0, number: '10', kickCd: 0 };
    this.p2 = { x: 580, y: 250, vx: 0, vy: 0, speed: 4.6, radius: 14, color: '#c3b1e1', angle: Math.PI, number: '9', kickCd: 0 };
    this.ai = { timer: 0, tx: 580, ty: 250, err: { x: 0, y: 0 } };

    this.team1Name = 'MJRM FC';
    this.team2Name = 'CYBER BOT';
    this.resetTournament();
  }

  configure(opts) {
    super.configure(opts);
    this.team2Name = this.mode === '1p' ? 'CYBER BOT' : 'JUGADOR 2';
  }

  resetTournament() {
    this.level = 1;
    this.score = 0;
    this.totalGoalsFor = 0;
    this.totalGoalsAgainst = 0;
    this.roundsWon = 0;
    this.resetRound();
  }

  resetRound() {
    this.scoreP1 = 0;
    this.scoreP2 = 0;
    this.timeRemaining = this.matchTime;
    this.goldenGoal = false;
    this.particles = [];
    this.bumpers = this.levels[this.level - 1].bumpers.map((b) => Object.assign({ baseY: b.y, t: 0 }, b));
    this.resetPositions();
  }

  resetPositions() {
    Object.assign(this.ball, { x: this.width / 2, y: this.height / 2, vx: 0, vy: 0, trail: [] });
    Object.assign(this.p1, { x: 220, y: this.height / 2, vx: 0, vy: 0, angle: 0, kickCd: 0 });
    Object.assign(this.p2, { x: 580, y: this.height / 2, vx: 0, vy: 0, angle: Math.PI, kickCd: 0 });
  }

  phaseName() {
    return this.mode === '1p' ? this.levels[this.level - 1].name : 'PARTIDO AMISTOSO';
  }

  startMatch() {
    this.resetTournament();
    this.startRound();
  }

  startRound() {
    this.resetRound();
    this.audio.playWhistle();
    const hint = this.mode === '1p'
      ? this.levels[this.level - 1].hint
      : `Primero en ${this.goalsToWin} goles o más goles en ${this.matchTime}s`;
    this.showBanner(this.phaseName(), hint, '#5dfaa9', 1.9);
  }

  onKeyPress(code) {
    if (code === 'KeyP' || code === 'Escape') { this.togglePause(); return; }
    if (this.state !== 'playing') return;
    if (code === 'Space') this.kickBall(this.p1);
    if (this.mode === '2p' && (code === 'Enter' || code === 'NumpadEnter')) this.kickBall(this.p2);
  }

  triggerTouchKick() {
    if (this.state === 'playing') this.kickBall(this.p1);
  }

  /* ---------------- Lógica ---------------- */

  update(dt) {
    const k = dt * 60;

    if (!this.goldenGoal) {
      this.timeRemaining -= dt;
      if (this.timeRemaining <= 0) {
        this.timeRemaining = 0;
        this.onTimeUp();
        return;
      }
    }

    this.p1.kickCd = Math.max(0, this.p1.kickCd - dt);
    this.p2.kickCd = Math.max(0, this.p2.kickCd - dt);

    // Jugador 1: WASD (+ flechas en modo 1P) + D-pad táctil
    const up = this.pressed('KeyW') || this.virtual.up || (this.mode === '1p' && this.pressed('ArrowUp'));
    const down = this.pressed('KeyS') || this.virtual.down || (this.mode === '1p' && this.pressed('ArrowDown'));
    const left = this.pressed('KeyA') || this.virtual.left || (this.mode === '1p' && this.pressed('ArrowLeft'));
    const right = this.pressed('KeyD') || this.virtual.right || (this.mode === '1p' && this.pressed('ArrowRight'));
    this.applyMovement(this.p1, (right ? 1 : 0) - (left ? 1 : 0), (down ? 1 : 0) - (up ? 1 : 0), k);

    if (this.mode === '2p') {
      const mx = (this.pressed('ArrowRight') ? 1 : 0) - (this.pressed('ArrowLeft') ? 1 : 0);
      const my = (this.pressed('ArrowDown') ? 1 : 0) - (this.pressed('ArrowUp') ? 1 : 0);
      this.applyMovement(this.p2, mx, my, k);
    } else {
      this.updateAI(dt, k);
    }

    [this.p1, this.p2].forEach((p) => {
      p.x += p.vx * k;
      p.y += p.vy * k;
      this.clampPlayer(p);
    });

    this.updateBumpers(k);
    this.updateBall(k);

    this.handlePlayerBall(this.p1);
    this.handlePlayerBall(this.p2);
    this.separatePlayers();
    this.bumpers.forEach((b) => {
      this.bounceBallOff(b);
      [this.p1, this.p2].forEach((p) => this.pushOut(p, b));
    });

    this.handleBoundaries();
  }

  applyMovement(p, mx, my, k) {
    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      p.vx = (mx / len) * p.speed;
      p.vy = (my / len) * p.speed;
      p.angle = Math.atan2(p.vy, p.vx);
    } else {
      const damp = Math.pow(0.7, k);
      p.vx *= damp;
      p.vy *= damp;
    }
  }

  clampPlayer(p) {
    const f = this.pitch;
    p.x = Math.max(f.x + p.radius, Math.min(f.x + f.w - p.radius, p.x));
    p.y = Math.max(f.y + p.radius, Math.min(f.y + f.h - p.radius, p.y));
  }

  /**
   * IA: se coloca detrás del balón en línea con la portería rival,
   * reacciona con retraso, comete errores de posición y apunta con
   * imprecisión. Parámetros según dificultad y fase del torneo.
   */
  updateAI(dt, k) {
    const prof = this.aiProfiles[this.difficulty] || this.aiProfiles.normal;
    const lvl = this.level - 1;
    const ai = this.p2;
    const b = this.ball;
    const goal = { x: this.pitch.x, y: this.height / 2 };
    const ownGoal = { x: this.pitch.x + this.pitch.w, y: this.height / 2 };

    this.ai.timer -= dt;
    if (this.ai.timer <= 0) {
      this.ai.timer = prof.reaction * Math.pow(0.85, lvl);
      const err = prof.error * (1 - 0.15 * lvl);
      this.ai.err = { x: BaseGame.rand(-err, err), y: BaseGame.rand(-err, err) };

      if (b.vx > 2 && b.x > this.width * 0.55 && this.p1.x > ai.x - 60) {
        // Defensa: interponerse entre balón y portería propia
        this.ai.tx = b.x + (ownGoal.x - b.x) * 0.4;
        this.ai.ty = b.y + (ownGoal.y - b.y) * 0.3;
      } else if (b.x > ai.x - 4) {
        // Balón a su espalda: rodearlo
        this.ai.tx = b.x + 32;
        this.ai.ty = b.y + (ai.y < b.y ? -28 : 28);
      } else {
        // Ataque: colocarse detrás del balón mirando a la portería rival
        const dx = b.x - goal.x;
        const dy = b.y - goal.y;
        const d = Math.hypot(dx, dy) || 1;
        const off = ai.radius + b.radius - 2;
        this.ai.tx = b.x + (dx / d) * off;
        this.ai.ty = b.y + (dy / d) * off;
      }

      // Decisión de disparo
      const dist = Math.hypot(b.x - ai.x, b.y - ai.y);
      if (dist < ai.radius + b.radius + 16 && b.x < ai.x && Math.random() < prof.kick) {
        const aim = Math.atan2(goal.y + BaseGame.rand(-50, 50) - b.y, goal.x - b.x) + BaseGame.rand(-prof.aim, prof.aim);
        this.kickBall(ai, aim);
      }
    }

    const tx = this.ai.tx + this.ai.err.x;
    const ty = this.ai.ty + this.ai.err.y;
    const dx = tx - ai.x;
    const dy = ty - ai.y;
    const dist = Math.hypot(dx, dy);
    const speed = ai.speed * Math.min(0.98, prof.speed + 0.04 * lvl);
    if (dist > 6) {
      const s = Math.min(speed, dist / k);
      ai.vx = (dx / dist) * s;
      ai.vy = (dy / dist) * s;
      ai.angle = Math.atan2(ai.vy, ai.vx);
    } else {
      ai.vx *= 0.5;
      ai.vy *= 0.5;
    }
  }

  kickBall(player, forcedAngle) {
    if (player.kickCd > 0) return;
    const dx = this.ball.x - player.x;
    const dy = this.ball.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > player.radius + this.ball.radius + 18) return;

    const angle = typeof forcedAngle === 'number' ? forcedAngle : Math.atan2(dy, dx);
    const power = 9.8;
    this.ball.vx = Math.cos(angle) * power;
    this.ball.vy = Math.sin(angle) * power;
    player.kickCd = 0.3;
    this.audio.playKick();
    this.createSparks(this.ball.x, this.ball.y, player.color, 12);
  }

  updateBumpers(k) {
    this.bumpers.forEach((b) => {
      if (!b.moving) return;
      b.t += 0.02 * b.speed * k;
      b.y = b.baseY + Math.sin(b.t) * b.range;
    });
  }

  updateBall(k) {
    const b = this.ball;
    b.trail.push({ x: b.x, y: b.y });
    if (b.trail.length > 8) b.trail.shift();
    const f = Math.pow(b.friction, k);
    b.vx *= f;
    b.vy *= f;
    b.x += b.vx * k;
    b.y += b.vy * k;
    b.rotation += (b.vx + b.vy) * 0.05 * k;
  }

  handlePlayerBall(p) {
    const b = this.ball;
    const dx = b.x - p.x;
    const dy = b.y - p.y;
    const dist = Math.hypot(dx, dy);
    const min = p.radius + b.radius;
    if (dist >= min || dist === 0) return;
    const nx = dx / dist;
    const ny = dy / dist;
    b.x += nx * (min - dist);
    b.y += ny * (min - dist);
    const push = Math.max(Math.hypot(p.vx, p.vy) * 1.25, 2.2);
    b.vx = nx * push + p.vx * 0.5;
    b.vy = ny * push + p.vy * 0.5;
    this.audio.playWallHit();
    this.createSparks(b.x, b.y, '#a8e6cf', 4);
  }

  separatePlayers() {
    const a = this.p1;
    const c = this.p2;
    const d = Math.hypot(a.x - c.x, a.y - c.y);
    const min = a.radius + c.radius;
    if (d >= min || d === 0) return;
    const o = (min - d) / 2;
    const nx = (a.x - c.x) / d;
    const ny = (a.y - c.y) / d;
    a.x += nx * o; a.y += ny * o;
    c.x -= nx * o; c.y -= ny * o;
  }

  bounceBallOff(o) {
    const b = this.ball;
    const dx = b.x - o.x;
    const dy = b.y - o.y;
    const d = Math.hypot(dx, dy);
    const min = o.r + b.radius;
    if (d >= min || d === 0) return;
    const nx = dx / d;
    const ny = dy / d;
    b.x = o.x + nx * min;
    b.y = o.y + ny * min;
    const dot = b.vx * nx + b.vy * ny;
    if (dot < 0) {
      b.vx = (b.vx - 2 * dot * nx) * 0.9;
      b.vy = (b.vy - 2 * dot * ny) * 0.9;
    }
    this.audio.playWallHit();
    this.createSparks(b.x, b.y, '#a072e0', 6);
  }

  pushOut(p, o) {
    const dx = p.x - o.x;
    const dy = p.y - o.y;
    const d = Math.hypot(dx, dy);
    const min = o.r + p.radius;
    if (d >= min || d === 0) return;
    p.x = o.x + (dx / d) * min;
    p.y = o.y + (dy / d) * min;
  }

  handleBoundaries() {
    const b = this.ball;
    const p = this.pitch;
    const inGoalMouth = b.y >= p.goalY1 && b.y <= p.goalY2;

    if (b.y - b.radius <= p.y) { b.y = p.y + b.radius; b.vy = Math.abs(b.vy) * 0.8; this.audio.playWallHit(); }
    else if (b.y + b.radius >= p.y + p.h) { b.y = p.y + p.h - b.radius; b.vy = -Math.abs(b.vy) * 0.8; this.audio.playWallHit(); }

    if (b.x - b.radius <= p.x) {
      if (inGoalMouth) {
        if (b.x <= p.x - p.goalDepth + 5) { this.goal(2); return; }
        if (b.x - b.radius < p.x - p.goalDepth) { b.x = p.x - p.goalDepth + b.radius; b.vx = Math.abs(b.vx) * 0.5; }
      } else {
        b.x = p.x + b.radius; b.vx = Math.abs(b.vx) * 0.8; this.audio.playWallHit();
      }
    }
    if (b.x + b.radius >= p.x + p.w) {
      if (inGoalMouth) {
        if (b.x >= p.x + p.w + p.goalDepth - 5) { this.goal(1); return; }
      } else {
        b.x = p.x + p.w - b.radius; b.vx = -Math.abs(b.vx) * 0.8; this.audio.playWallHit();
      }
    }
  }

  goal(team) {
    if (team === 1) {
      this.scoreP1 += 1;
      if (this.mode === '1p') { this.score += 150 * this.level; this.totalGoalsFor += 1; }
    } else {
      this.scoreP2 += 1;
      if (this.mode === '1p') { this.score = Math.max(0, this.score - 50); this.totalGoalsAgainst += 1; }
    }
    this.audio.playGoal();
    const gx = team === 1 ? this.pitch.x + this.pitch.w : this.pitch.x;
    this.createSparks(gx, this.height / 2, team === 1 ? '#5dfaa9' : '#c3b1e1', 50, 2);

    const scorer = team === 1 ? this.team1Name : this.team2Name;
    const decided = this.goldenGoal || this.scoreP1 >= this.goalsToWin || this.scoreP2 >= this.goalsToWin;
    this.showBanner('¡¡GOOOL!!', `ANOTACIÓN: ${scorer}  ·  ${this.scoreP1} - ${this.scoreP2}`, team === 1 ? '#5dfaa9' : '#c3b1e1', 2.0, () => {
      if (decided) this.endRound(this.scoreP1 > this.scoreP2 ? 1 : 2);
      else this.resetPositions();
    });
  }

  onTimeUp() {
    if (this.scoreP1 === this.scoreP2) {
      this.goldenGoal = true;
      this.audio.playWhistle();
      this.resetPositions();
      this.showBanner('¡GOL DE ORO!', 'Empate al final: el próximo gol gana el partido', '#a8e6cf', 2.0);
    } else {
      this.audio.playWhistle();
      this.endRound(this.scoreP1 > this.scoreP2 ? 1 : 2);
    }
  }

  endRound(winnerTeam) {
    const p1Won = winnerTeam === 1;

    if (this.mode === '2p') {
      this.audio.playVictory();
      const name = p1Won ? 'JUGADOR 1' : 'JUGADOR 2';
      this.finish({
        gameId: this.gameId,
        versus: '2p',
        outcome: 'none',
        title: `¡GANA ${name}!`,
        subtitle: this.goldenGoal ? 'Definido por Gol de Oro' : 'Partido local 2 jugadores',
        score: 0,
        level: 1,
        lines: [['Marcador final', `${this.scoreP1} - ${this.scoreP2}`], ['Tiempo restante', `${Math.ceil(this.timeRemaining)} s`]]
      });
      return;
    }

    if (p1Won) {
      this.roundsWon += 1;
      this.score += 600 * this.level + Math.ceil(this.timeRemaining) * 10;
      if (this.level < this.levels.length) {
        this.level += 1;
        this.audio.playLevelUp();
        this.showBanner('¡CLASIFICADO!', `${this.scoreP1} - ${this.scoreP2} · Siguiente: ${this.levels[this.level - 1].name}`, '#a8e6cf', 2.4, () => this.startRound());
        return;
      }
      this.score += 2000;
      this.audio.playVictory();
      this.finishTournament('win', '¡CAMPEÓN DE LA COPA!', 'Ganaste las 3 fases del torneo');
    } else {
      this.audio.playDefeat();
      this.finishTournament('loss', 'ELIMINADO', `CYBER BOT te venció en ${this.levels[this.level - 1].name}`);
    }
  }

  finishTournament(outcome, title, subtitle) {
    this.finish({
      gameId: this.gameId,
      versus: '1p',
      outcome,
      title,
      subtitle,
      score: this.score,
      level: this.level,
      lines: [
        ['Fase alcanzada', `${this.levels[this.level - 1].name} (${this.level}/3)`],
        ['Último marcador', `${this.scoreP1} - ${this.scoreP2}`],
        ['Goles del torneo', `${this.totalGoalsFor} a favor · ${this.totalGoalsAgainst} en contra`],
        ['Puntaje', this.score.toLocaleString('es-CO')]
      ],
      extraMax: { bestGoals: this.totalGoalsFor },
      extraSum: { goalsFor: this.totalGoalsFor, titles: outcome === 'win' ? 1 : 0 }
    });
  }

  /* ---------------- Render ---------------- */

  draw() {
    const ctx = this.ctx;
    const p = this.pitch;

    ctx.fillStyle = '#070913';
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.fillStyle = '#0b1622';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = 'rgba(168, 230, 207, 0.025)';
    for (let x = p.x; x < p.x + p.w; x += 100) ctx.fillRect(x, p.y, Math.min(50, p.x + p.w - x), p.h);

    ctx.strokeStyle = 'rgba(168, 230, 207, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
    ctx.beginPath();
    ctx.moveTo(this.width / 2, p.y);
    ctx.lineTo(this.width / 2, p.y + p.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(this.width / 2, this.height / 2, 65, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(p.x, p.y + 85, 110, p.h - 170);
    ctx.strokeRect(p.x, p.y + 140, 45, p.h - 280);
    ctx.strokeRect(p.x + p.w - 110, p.y + 85, 110, p.h - 170);
    ctx.strokeRect(p.x + p.w - 45, p.y + 140, 45, p.h - 280);

    ctx.fillStyle = '#5dfaa9';
    [[this.width / 2, 4], [p.x + 85, 3.5], [p.x + p.w - 85, 3.5]].forEach(([x, r]) => {
      ctx.beginPath();
      ctx.arc(x, this.height / 2, r, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.strokeRect(p.x - p.goalDepth, p.goalY1, p.goalDepth, p.goalY2 - p.goalY1);
    this.drawGoalNet(ctx, p.x - p.goalDepth, p.goalY1, p.goalDepth, p.goalY2 - p.goalY1);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.strokeRect(p.x + p.w, p.goalY1, p.goalDepth, p.goalY2 - p.goalY1);
    this.drawGoalNet(ctx, p.x + p.w, p.goalY1, p.goalDepth, p.goalY2 - p.goalY1);

    // Obstáculos (postes)
    this.bumpers.forEach((o) => {
      ctx.shadowColor = '#a072e0';
      ctx.shadowBlur = 14;
      ctx.fillStyle = o.moving ? 'rgba(160, 114, 224, 0.9)' : 'rgba(195, 177, 225, 0.75)';
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#070913';
      ctx.lineWidth = 2;
      ctx.stroke();
    });

    // Estela + balón
    const b = this.ball;
    b.trail.forEach((pos, i) => {
      ctx.fillStyle = `rgba(255, 255, 255, ${(i / b.trail.length) * 0.35})`;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, b.radius * 0.7, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rotation);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#070913';
    ctx.beginPath();
    ctx.arc(b.radius * 0.25, 0, b.radius * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    this.drawPlayer(ctx, this.p1);
    this.drawPlayer(ctx, this.p2);
    this.drawParticles();
    this.drawHUD(ctx);
  }

  drawGoalNet(ctx, x, y, w, h) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let ny = y + 10; ny < y + h; ny += 10) { ctx.moveTo(x, ny); ctx.lineTo(x + w, ny); }
    for (let nx = x + 5; nx < x + w; nx += 6) { ctx.moveTo(nx, y); ctx.lineTo(nx, y + h); }
    ctx.stroke();
    ctx.restore();
  }

  drawPlayer(ctx, pl) {
    ctx.save();
    ctx.translate(pl.x, pl.y);
    ctx.shadowColor = pl.color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = pl.color;
    ctx.beginPath();
    ctx.arc(0, 0, pl.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#070913';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.rotate(pl.angle);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pl.radius - 3, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(-pl.angle);
    ctx.fillStyle = '#070913';
    ctx.font = '800 10px "Orbitron", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pl.number, 0, 1);
    ctx.restore();
  }

  drawHUD(ctx) {
    ctx.save();
    const w = 380;
    const h = 30;
    const x = this.width / 2 - w / 2;
    const y = 3;
    ctx.fillStyle = 'rgba(16, 20, 38, 0.92)';
    ctx.strokeStyle = 'rgba(195, 177, 225, 0.25)';
    ctx.lineWidth = 1;
    this.roundRect(ctx, x, y, w, h, 8, true, true);

    ctx.textBaseline = 'middle';
    ctx.font = '700 13px "Orbitron", monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5dfaa9';
    ctx.fillText(this.team1Name, x + 120, y + h / 2);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#c3b1e1';
    ctx.fillText(this.team2Name, x + w - 120, y + h / 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 16px "Orbitron", monospace';
    ctx.fillText(`${this.scoreP1} - ${this.scoreP2}`, this.width / 2, y + h / 2);

    // Línea inferior: fase, tiempo y puntaje
    ctx.font = '600 11px "Orbitron", monospace';
    ctx.fillStyle = '#a8e6cf';
    ctx.textAlign = 'left';
    ctx.fillText(`${this.phaseName()}${this.mode === '1p' ? ` · NIVEL ${this.level}/3` : ''}`, this.pitch.x, this.height - 16);
    ctx.textAlign = 'center';
    const total = Math.ceil(this.timeRemaining);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    const time = this.goldenGoal ? '⚡ GOL DE ORO' : `⏱ ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    ctx.fillStyle = this.goldenGoal || this.timeRemaining < 10 ? '#ffd166' : '#ffffff';
    ctx.fillText(time, this.width / 2, this.height - 16);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText(this.mode === '1p' ? `PUNTAJE ${this.score}` : `META ${this.goalsToWin} GOLES`, this.pitch.x + this.pitch.w, this.height - 16);
    ctx.restore();
  }
}

window.SoccerGame = SoccerGame;
