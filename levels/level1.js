/*
  Nivel 1 - Pirata Espacial
  Script de nivel: se registra en window.GameLevels y el motor (index.js) lo carga.
  Incluye asteroides (que se parten), satelites, gusanos, naves enemigas y el jefe
  en 2 fases: Barco Pirata -> Esqueleto con espada espacial montado en la luna.
*/
(() => {
  'use strict';

  const registry = (window.GameLevels = window.GameLevels || { list: [], register(def) { this.list.push(def); } });

  // Datos del nivel (se reinician en cada partida).
  let L = { asteroids: [], satellites: [], worms: [], enemies: [], timers: { asteroid: 1.4, satellite: 2.2, worm: 4.0, enemy: 4.5 } };

  function reset() {
    L = { asteroids: [], satellites: [], worms: [], enemies: [], timers: { asteroid: 1.4, satellite: 2.2, worm: 4.0, enemy: 4.5 } };
  }

  // --- Spawns ---
  function spawnAsteroid(api, size = 'big', x = api.W + 60, y = api.rand(60, api.H - 60), vx = null, vy = null) {
    const sizes = {
      big: { r: 34, score: 20, next: 'med', hp: 60 },
      med: { r: 22, score: 10, next: 'small', hp: 40 },
      small: { r: 12, score: 10, next: null, hp: 20 },
    };
    const def = sizes[size];
    const mul = api.enemySpeedMul();
    L.asteroids.push({
      x, y, vx: vx ?? api.rand(-70, -40) * mul, vy: vy ?? api.rand(-20, 20) * mul,
      r: def.r, size, score: def.score, next: def.next,
      rot: api.rand(0, Math.PI * 2), vr: api.rand(-1.2, 1.2), hp: def.hp, contactDmg: 25,
    });
  }

  function spawnSatellite(api) {
    const speed = api.CONFIG.SATELLITE_BASE_SPEED + api.state.levelSpeedBonus;
    const fromLeft = Math.random() < 0.5;
    L.satellites.push({ x: fromLeft ? -40 : api.W + 40, y: api.rand(50, api.H - 50), vx: fromLeft ? speed : -speed, vy: 0, r: 16, hp: 40, score: 0, contactDmg: 20 });
  }

  function spawnWorm(api) {
    const W = api.W; const H = api.H;
    const corners = [
      { x: -30, y: -30, tx: W + 30, ty: H + 30 },
      { x: W + 30, y: -30, tx: -30, ty: H + 30 },
      { x: -30, y: H + 30, tx: W + 30, ty: -30 },
      { x: W + 30, y: H + 30, tx: -30, ty: -30 },
    ];
    const c = corners[Math.floor(api.rand(0, corners.length))];
    const colors = ['#7CFF6B', '#FF7AD9', '#7AD7FF', '#FFD36A', '#C28BFF'];
    const dx = c.tx - c.x; const dy = c.ty - c.y;
    const len = Math.hypot(dx, dy) || 1;
    const speed = api.rand(55, 85) * api.enemySpeedMul();
    L.worms.push({
      x: c.x, y: c.y, baseVx: (dx / len) * speed, baseVy: (dy / len) * speed,
      t: api.rand(0, Math.PI * 2), amp: api.rand(30, 60), freq: api.rand(2.5, 4), r: 14,
      color: colors[Math.floor(api.rand(0, colors.length))], score: 10, contactDmg: 20,
      segments: [{ hp: 20, alive: true }, { hp: 20, alive: true }, { hp: 20, alive: true }],
    });
  }

  function getWormSegmentPositions(g) {
    const nx = -g.baseVy; const ny = g.baseVx;
    const nlen = Math.hypot(nx, ny) || 1;
    const ux = nx / nlen; const uy = ny / nlen;
    const backX = -g.baseVx * 0.012; const backY = -g.baseVy * 0.012;
    const positions = [];
    for (let i = 0; i < g.segments.length; i++) {
      const phase = g.t - i * 0.9;
      const wave = Math.sin(phase) * g.amp * 0.06;
      positions.push({ x: g.x + backX * i * 18 + ux * wave * 10, y: g.y + backY * i * 18 + uy * wave * 10, r: g.r - i * 1.2 });
    }
    return positions;
  }

  function spawnEnemyShip(api) {
    const mul = api.enemySpeedMul();
    L.enemies.push({ x: api.W + 40, y: api.rand(60, api.H - 60), vx: api.rand(-70, -45) * mul, vy: api.rand(-25, 25) * mul, r: 18, hp: 60, fireCooldown: api.rand(1.0, 1.8), score: 5, contactDmg: 30 });
  }

  // --- Jefe Nivel 1: Fase 1 Barco Pirata, Fase 2 Esqueleto en la Luna ---
  function spawnBoss(api) {
    api.state.boss = {
      type: 'pirate',
      phase: 1,
      maxPhase: 2,
      name: 'Barco Pirata',
      x: api.W + 140,
      y: api.H / 2,
      vx: -45,
      vy: 50,
      r: 56,
      hp: api.CONFIG.BOSS_MAX_HP,
      maxHp: api.CONFIG.BOSS_MAX_HP,
      fireCooldown: 1.0,
      enter: true,
      score: 200,
      contactDmg: 80,
      barColor: '#ff9a4d',
      t: 0,
    };
  }

  function transformBossToPhase2(api) {
    const b = api.state.boss;
    if (!b) return;
    b.phase = 2;
    b.type = 'skeletonMoon';
    b.name = 'Esqueleto en la Luna';
    b.x = api.W - 160;
    b.y = api.H / 2;
    b.vx = -35;
    b.vy = 65;
    b.r = 62;
    b.maxHp = Math.round(api.CONFIG.BOSS_MAX_HP * 0.9);
    b.hp = b.maxHp;
    b.fireCooldown = 0.9;
    b.enter = false;
    b.contactDmg = 100;
    b.barColor = '#b88cff';
    b.t = 0;
    api.spawnParticleBurst(b.x, b.y, '#d8c7ff', 40);
    api.spawnParticleBurst(b.x, b.y, '#ffffff', 20);
  }

  // --- Update ---
  function update(dt, api) {
    const state = api.state; const W = api.W; const H = api.H;
    const maxA = 4, maxS = 2, maxW = 1, maxE = 2;

    if (!state.boss) {
      L.timers.asteroid -= dt; L.timers.satellite -= dt; L.timers.worm -= dt; L.timers.enemy -= dt;
      if (L.timers.asteroid <= 0 && L.asteroids.length < maxA) { spawnAsteroid(api, 'big'); L.timers.asteroid = api.rand(1.6, 2.6); }
      if (L.timers.satellite <= 0 && L.satellites.length < maxS) { spawnSatellite(api); L.timers.satellite = api.rand(2.4, 3.6); }
      if (L.timers.worm <= 0 && L.worms.length < maxW) { spawnWorm(api); L.timers.worm = api.rand(4.5, 7.0); }
      if (L.timers.enemy <= 0 && L.enemies.length < maxE) { spawnEnemyShip(api); L.timers.enemy = api.rand(3.5, 5.5); }
    } else {
      L.timers.asteroid -= dt;
      if (L.timers.asteroid <= 0 && L.asteroids.length < 2) { spawnAsteroid(api, 'small'); L.timers.asteroid = api.rand(2.0, 3.2); }
    }

    for (const a of L.asteroids) { a.x += a.vx * dt; a.y += a.vy * dt; a.rot += a.vr * dt; if (a.y < -80) a.y = H + 80; if (a.y > H + 80) a.y = -80; }
    L.asteroids = L.asteroids.filter((a) => a.x > -120 && a.x < W + 120);
    for (const s of L.satellites) { s.x += s.vx * dt; s.y += s.vy * dt; }
    L.satellites = L.satellites.filter((s) => s.x > -100 && s.x < W + 100);

    for (const g of L.worms) {
      g.t += dt * g.freq;
      const nx = -g.baseVy; const ny = g.baseVx; const nlen = Math.hypot(nx, ny) || 1;
      const wave = Math.sin(g.t) * g.amp * dt;
      g.x += g.baseVx * dt + (nx / nlen) * wave;
      g.y += g.baseVy * dt + (ny / nlen) * wave;
    }
    L.worms = L.worms.filter((g) => g.x > -140 && g.x < W + 140 && g.y > -140 && g.y < H + 140);

    for (const e of L.enemies) {
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (e.y < e.r + 20 || e.y > H - e.r - 20) e.vy *= -1;
      e.fireCooldown -= dt;
      if (e.fireCooldown <= 0) { api.shootEnemy(e, 180 * api.enemySpeedMul(), 15); e.fireCooldown = api.rand(1.2, 2.0); }
    }
    L.enemies = L.enemies.filter((e) => e.x > -100);

    updateBoss(dt, api);
  }

  function updateBoss(dt, api) {
    const b = api.state.boss;
    if (!b) return;
    const W = api.W; const H = api.H;
    // Habilidad "Velocidad" del jefe: acelera movimiento y cadencia de disparo.
    const spd = api.bossSpeedMul ? api.bossSpeedMul(b) : 1;
    const bdt = dt * spd;
    const doubleShot = api.bossAbilityActive ? api.bossAbilityActive(b, 'disparos') : false;
    const cloneOrigins = [0].concat(api.bossCloneOffsets ? api.bossCloneOffsets(b) : []);
    b.t += dt;
    if (b.enter) {
      b.x += b.vx * bdt;
      if (b.x <= W - 170) { b.x = W - 170; b.enter = false; }
    } else {
      b.y += b.vy * bdt;
      if (b.y < b.r + 30 || b.y > H - b.r - 30) b.vy *= -1;
      b.x += Math.sin(b.t * 0.8) * 10 * bdt;
      b.x = api.clamp(b.x, W - 260, W - 120);
    }

    b.fireCooldown -= bdt;
    if (b.fireCooldown <= 0 && !b.enter) {
      const p = api.state.player;
      if (b.phase === 1) {
        // Fase 1: Barco pirata - cañonazos en abanico (mas amplio con "Disparos").
        const fan = doubleShot ? [-3, -2, -1, 0, 1, 2, 3] : [-1, 0, 1];
        const step = doubleShot ? 0.16 : 0.22;
        for (const oy of cloneOrigins) {
          const oyWorld = b.y + oy;
          const baseAng = Math.atan2(p.y - oyWorld, p.x - (b.x - b.r));
          for (const i of fan) {
            const angle = baseAng + i * step;
            api.state.enemyBullets.push({ x: b.x - b.r, y: oyWorld + i * 10, vx: Math.cos(angle) * 220, vy: Math.sin(angle) * 220, r: 6, dmg: 35 });
          }
        }
        b.fireCooldown = 1.2;
      } else {
        // Fase 2: Esqueleto en la luna - espada espacial (cortes) + disparos
        for (const oy of cloneOrigins) {
          const oyWorld = b.y + oy;
          const baseAng = Math.atan2(p.y - oyWorld, p.x - (b.x - b.r));
          const fan = doubleShot ? [-3, -2, -1, 0, 1, 2, 3] : [-2, -1, 0, 1, 2];
          const step = doubleShot ? 0.13 : 0.16;
          for (const i of fan) {
            const angle = baseAng + i * step;
            api.state.enemyBullets.push({ x: b.x - b.r, y: oyWorld, vx: Math.cos(angle) * 260, vy: Math.sin(angle) * 260, r: 5, dmg: 45 });
          }
          // "corte" de espada (proyectil grande lento)
          const angle = Math.atan2(p.y - oyWorld, p.x - (b.x - 30));
          api.state.enemyBullets.push({ x: b.x - 30, y: oyWorld - 10, vx: Math.cos(angle) * 160, vy: Math.sin(angle) * 160, r: 10, dmg: 70, sword: true });
        }
        b.fireCooldown = 1.0;
      }
    }
  }

  // --- Colisiones ---
  function destroyAsteroid(api, a, index) {
    api.spawnParticleBurst(a.x, a.y, '#ffcc88', a.size === 'big' ? 24 : 14);
    api.addScore(a.score);
    api.maybeDrop(a.x, a.y);
    if (a.next) {
      const next = a.next;
      for (let i = 0; i < 2; i++) spawnAsteroid(api, next, a.x, a.y, api.rand(-100, 100), api.rand(-90, 90));
    }
    L.asteroids.splice(index, 1);
  }

  function collisions(api) {
    const state = api.state;
    const p = state.player;
    const dist = api.dist;
    if (!p || p.exploding > 0) return;

    // Balas jugador vs asteroides
    for (let i = L.asteroids.length - 1; i >= 0; i--) {
      const a = L.asteroids[i];
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        if (dist(a, b) < a.r + b.r) {
          state.bullets.splice(j, 1); a.hp -= b.dmg;
          if (a.hp <= 0) destroyAsteroid(api, a, i);
          break;
        }
      }
    }

    // Balas jugador vs satelites
    for (let i = L.satellites.length - 1; i >= 0; i--) {
      const s = L.satellites[i];
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        if (dist(s, b) < s.r + b.r) {
          state.bullets.splice(j, 1); s.hp -= b.dmg;
          if (s.hp <= 0) { api.spawnParticleBurst(s.x, s.y, '#9ad0ff', 12); api.maybeDrop(s.x, s.y); L.satellites.splice(i, 1); }
          break;
        }
      }
    }

    // Balas jugador vs gusanos (3 segmentos)
    for (let i = L.worms.length - 1; i >= 0; i--) {
      const g = L.worms[i];
      const pos = getWormSegmentPositions(g);
      let hit = false;
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        for (let k = 0; k < g.segments.length; k++) {
          const seg = g.segments[k]; if (!seg.alive) continue;
          const sp = pos[k];
          if (dist(sp, b) < sp.r + b.r) {
            state.bullets.splice(j, 1); seg.hp -= b.dmg; api.spawnParticleBurst(sp.x, sp.y, g.color, 6);
            if (seg.hp <= 0) { seg.alive = false; api.spawnParticleBurst(sp.x, sp.y, g.color, 10); }
            hit = true; break;
          }
        }
        if (hit) break;
      }
      if (hit && g.segments.every((s) => !s.alive)) { api.addScore(g.score); api.maybeDrop(g.x, g.y); L.worms.splice(i, 1); }
    }

    // Balas jugador vs naves enemigas
    for (let i = L.enemies.length - 1; i >= 0; i--) {
      const e = L.enemies[i];
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        if (dist(e, b) < e.r + b.r) {
          state.bullets.splice(j, 1); e.hp -= b.dmg;
          if (e.hp <= 0) { api.spawnParticleBurst(e.x, e.y, '#ffb36b', 16); api.addScore(e.score); api.maybeDrop(e.x, e.y); L.enemies.splice(i, 1); }
          break;
        }
      }
    }

    // Contacto
    for (let i = L.asteroids.length - 1; i >= 0; i--) {
      const a = L.asteroids[i];
      if (dist(p, a) < p.r + a.r) { const dmg = a.contactDmg || 25; destroyAsteroid(api, a, i); api.damagePlayer(dmg); }
    }
    for (let i = L.satellites.length - 1; i >= 0; i--) {
      const s = L.satellites[i];
      if (dist(p, s) < p.r + s.r) { api.spawnParticleBurst(s.x, s.y, '#9ad0ff', 12); L.satellites.splice(i, 1); api.damagePlayer(s.contactDmg || 20); }
    }
    for (let i = L.worms.length - 1; i >= 0; i--) {
      const g = L.worms[i];
      const pos = getWormSegmentPositions(g);
      let touched = false;
      for (let k = 0; k < g.segments.length; k++) {
        const seg = g.segments[k]; if (!seg.alive) continue;
        const sp = pos[k];
        if (dist(p, sp) < p.r + sp.r) { seg.alive = false; api.spawnParticleBurst(sp.x, sp.y, g.color, 10); touched = true; break; }
      }
      if (touched) {
        api.damagePlayer(g.contactDmg || 20);
        if (g.segments.every((s) => !s.alive)) { api.addScore(g.score); api.maybeDrop(g.x, g.y); L.worms.splice(i, 1); }
      }
    }
    for (let i = L.enemies.length - 1; i >= 0; i--) {
      const e = L.enemies[i];
      if (dist(p, e) < p.r + e.r) { api.spawnParticleBurst(e.x, e.y, '#ffb36b', 12); L.enemies.splice(i, 1); api.damagePlayer(e.contactDmg || 30); }
    }
  }

  // --- Dibujo ---
  function draw(ctx, api) {
    const W = api.W; const H = api.H;

    for (const a of L.asteroids) {
      ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.rot);
      ctx.strokeStyle = '#d6c2a1'; ctx.fillStyle = '#7a6a58'; ctx.lineWidth = 2;
      ctx.beginPath();
      const spikes = 8;
      for (let i = 0; i < spikes; i++) { const ang = (i / spikes) * Math.PI * 2; const rad = a.r * (0.75 + (i % 2) * 0.25); const px = Math.cos(ang) * rad; const py = Math.sin(ang) * rad; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }

    for (const s of L.satellites) {
      ctx.save(); ctx.translate(s.x, s.y); ctx.fillStyle = '#9ad0ff'; ctx.fillRect(-s.r, -6, s.r * 2, 12); ctx.fillStyle = '#d7efff'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#d7efff'; ctx.strokeRect(-s.r - 10, -10, 10, 20); ctx.strokeRect(s.r, -10, 10, 20); ctx.restore();
    }

    for (const g of L.worms) {
      const pos = getWormSegmentPositions(g);
      ctx.save(); ctx.fillStyle = g.color;
      for (let i = 0; i < g.segments.length; i++) { if (!g.segments[i].alive) continue; const pt = pos[i]; ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }

    for (const e of L.enemies) {
      ctx.save(); ctx.translate(e.x, e.y); ctx.fillStyle = '#ff8f6b'; ctx.beginPath(); ctx.moveTo(-e.r - 6, 0); ctx.lineTo(e.r, -e.r * 0.8); ctx.lineTo(e.r * 0.4, 0); ctx.lineTo(e.r, e.r * 0.8); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ffd2c2'; ctx.fillRect(-6, -4, 10, 8); ctx.restore();
    }

    drawBoss(ctx, api);
  }

  // Dibuja la forma del jefe en el origen actual del canvas.
  function drawBossShape(ctx, b) {
    if (b.phase === 1) {
      // Fase 1: Barco pirata
      ctx.fillStyle = '#7a4a2a';
      ctx.beginPath(); ctx.moveTo(-60, 10); ctx.lineTo(60, 10); ctx.lineTo(40, 35); ctx.lineTo(-40, 35); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5a331b'; ctx.fillRect(-8, -45, 10, 55); // mastil
      ctx.fillStyle = '#f2e6cf'; ctx.beginPath(); ctx.moveTo(2, -42); ctx.lineTo(45, -10); ctx.lineTo(2, -5); ctx.closePath(); ctx.fill(); // vela
      ctx.fillStyle = '#222'; ctx.fillRect(42, -5, 14, 8); // canon
      ctx.fillStyle = '#ffdddd'; ctx.font = '16px Arial'; ctx.textAlign = 'center'; ctx.fillText('☠', -20, -10);
    } else {
      // Fase 2: Esqueleto con espada espacial montado en la luna
      ctx.fillStyle = '#d8d2c8'; ctx.beginPath(); ctx.arc(0, 20, 48, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b9b2a7'; ctx.beginPath(); ctx.arc(-15, 10, 7, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(18, 28, 9, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(5, 40, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f3f0ea'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -20, 10, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, 15); ctx.moveTo(0, 0); ctx.lineTo(-15, -5); ctx.moveTo(0, 0); ctx.lineTo(15, -8); ctx.moveTo(0, 15); ctx.lineTo(-10, 30); ctx.moveTo(0, 15); ctx.lineTo(10, 30); ctx.stroke();
      ctx.strokeStyle = '#8ff3ff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(15, -8); ctx.lineTo(55, -45); ctx.stroke();
      ctx.strokeStyle = '#d9ffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(15, -8); ctx.lineTo(55, -45); ctx.stroke();
      ctx.fillStyle = '#8ff3ff'; ctx.fillRect(10, -12, 10, 4);
    }
  }

  function drawBoss(ctx, api) {
    const b = api.state.boss;
    if (!b) return;
    // Habilidad "Nave ×3" del jefe: dos clones translucidos que tambien disparan.
    const cloneOffsets = api.bossCloneOffsets ? api.bossCloneOffsets(b) : [];
    for (const off of cloneOffsets) {
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.translate(b.x, b.y + off);
      ctx.scale(0.9, 0.9);
      drawBossShape(ctx, b);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(b.x, b.y);
    drawBossShape(ctx, b);
    ctx.restore();
  }

  registry.register({
    id: 1,
    name: 'Nivel 1 - Pirata Espacial',
    unlocked: true,
    reset,
    update,
    collisions,
    draw,
    // El jefe aparece al alcanzar el puntaje configurado.
    onScore(api) {
      const state = api.state;
      if (!state.boss && !state.win && state.score >= api.CONFIG.BOSS_SCORE) spawnBoss(api);
    },
    nextBossPhase(api) { transformBossToPhase2(api); },
  });
})();
