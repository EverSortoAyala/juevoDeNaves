/*
  Nivel 1 - Pirata Espacial
  Script de nivel: se registra en window.GameLevels y el motor (index.js) lo carga.
  Incluye asteroides (que se parten), satelites, gusanos, naves enemigas y el jefe
  en 2 fases: Barco Pirata -> Esqueleto con espada espacial montado en la luna.
  Tras vencerlo comienza la fase de fusion: oleadas densas llenan la barra Robot
  hasta 2000 y los enemigos se fusionan en el jefe final, el Titan Pirata Fusionado.
*/
(() => {
  'use strict';

  const registry = (window.GameLevels = window.GameLevels || { list: [], register(def) { this.list.push(def); } });

  const FUSION_MERGE_TIME = 1.8;       // animacion de convergencia antes del jefe fusionado
  const FUSION_BOSS_HP_MULT = 1.3;     // 1.3 * BOSS_MAX_HP = 2600
  const FUSION_BOSS_SCORE = 500;
  const FUSION_BOSS_CONTACT_DMG = 90;

  // Datos del nivel (se reinician en cada partida).
  function makeLevelState() {
    return {
      asteroids: [], satellites: [], worms: [], enemies: [],
      timers: { asteroid: 1.4, satellite: 2.2, worm: 4.0, enemy: 4.5 },
      // enemies -> boss -> fusion (oleadas) -> merging (animacion) -> finalBoss
      stage: 'enemies',
      bannerTimer: 0,
      mergeTimer: 0,
      fusionCore: null,
    };
  }
  let L = makeLevelState();

  function reset() {
    L = makeLevelState();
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
      maxPhase: 3,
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

  // --- Fase de fusion y jefe final ---
  // Al morir la fase 2 del jefe actual se entrega su recompensa y comienza la
  // recoleccion de enemigos. La barra Robot marca el progreso hasta 2000.
  function startFusionPhase(api) {
    const b = api.state.boss;
    const reward = b ? (b.score || 0) : 0;
    L.stage = 'fusion';
    api.state.boss = null;
    api.state.enemyBullets = [];
    L.bannerTimer = 3.2;
    L.mergeTimer = 0;
    L.fusionCore = null;

    // Aparicion inicial para que la fase arranque con accion.
    for (let i = 0; i < 3; i++) spawnAsteroid(api, 'big');
    for (let i = 0; i < 2; i++) spawnEnemyShip(api);
    spawnWorm(api);
    spawnSatellite(api);
    L.timers.asteroid = 0.8; L.timers.satellite = 1.2; L.timers.worm = 2.5; L.timers.enemy = 1.0;

    if (reward > 0) api.addScore(reward);
    api.spawnParticleBurst(api.W - 180, api.H / 2, '#ffd34d', 30);
    api.spawnParticleBurst(api.W - 180, api.H / 2, '#ff8f6b', 20);
  }

  // Los enemigos restantes son absorbidos por el nucleo de fusion.
  function beginMerging(api) {
    const cx = api.W - 180; const cy = api.H / 2;
    L.stage = 'merging';
    L.mergeTimer = FUSION_MERGE_TIME;
    L.bannerTimer = 0;
    L.fusionCore = { x: cx, y: cy };
    for (const a of L.asteroids) api.spawnParticleBurst(a.x, a.y, '#ffcc88', 8);
    for (const s of L.satellites) api.spawnParticleBurst(s.x, s.y, '#9ad0ff', 8);
    for (const g of L.worms) api.spawnParticleBurst(g.x, g.y, g.color || '#b6ff6b', 8);
    for (const e of L.enemies) api.spawnParticleBurst(e.x, e.y, '#ffb36b', 8);
    L.asteroids = []; L.satellites = []; L.worms = []; L.enemies = [];
    api.state.enemyBullets = [];
    api.spawnParticleBurst(cx, cy, '#ffd34d', 36);
    api.spawnParticleBurst(cx, cy, '#ff8f6b', 24);
  }

  function updateMerging(dt, api) {
    L.mergeTimer -= dt;
    if (L.mergeTimer > 0) return;
    L.mergeTimer = 0;
    L.fusionCore = null;
    L.stage = 'finalBoss';
    spawnFusionBoss(api);
  }

  function spawnFusionBoss(api) {
    const hp = Math.round(api.CONFIG.BOSS_MAX_HP * FUSION_BOSS_HP_MULT);
    const cx = api.W - 180; const cy = api.H / 2;
    api.state.boss = {
      type: 'pirateTitan', phase: 3, maxPhase: 3,
      name: 'Titán Pirata Fusionado',
      x: api.W + 170, y: cy, vx: -70, vy: 48, r: 74,
      hp, maxHp: hp, score: FUSION_BOSS_SCORE, contactDmg: FUSION_BOSS_CONTACT_DMG,
      barColor: '#ffb347', enter: true, fireCooldown: 1.2, ringCd: 2.8, lashCd: 4.4, t: 0,
    };
    api.spawnParticleBurst(cx, cy, '#ffd34d', 44);
    api.spawnParticleBurst(cx, cy, '#ff8f6b', 30);
    api.spawnParticleBurst(cx, cy, '#ffffff', 18);
  }

  // Oleadas normales: los topes y tiempos cambian segun la fase.
  function updateSpawns(dt, api, cfg) {
    L.timers.asteroid -= dt; L.timers.satellite -= dt; L.timers.worm -= dt; L.timers.enemy -= dt;
    if (L.timers.asteroid <= 0 && L.asteroids.length < cfg.maxA) { spawnAsteroid(api, 'big'); L.timers.asteroid = api.rand(cfg.asteroid[0], cfg.asteroid[1]); }
    if (L.timers.satellite <= 0 && L.satellites.length < cfg.maxS) { spawnSatellite(api); L.timers.satellite = api.rand(cfg.satellite[0], cfg.satellite[1]); }
    if (L.timers.worm <= 0 && L.worms.length < cfg.maxW) { spawnWorm(api); L.timers.worm = api.rand(cfg.worm[0], cfg.worm[1]); }
    if (L.timers.enemy <= 0 && L.enemies.length < cfg.maxE) { spawnEnemyShip(api); L.timers.enemy = api.rand(cfg.enemy[0], cfg.enemy[1]); }
  }

  const SPAWN_NORMAL = { maxA: 5, maxS: 2, maxW: 1, maxE: 3, asteroid: [1.3, 2.1], satellite: [2.2, 3.3], worm: [4.2, 6.4], enemy: [2.8, 4.4] };
  const SPAWN_FUSION = { maxA: 7, maxS: 3, maxW: 2, maxE: 4, asteroid: [0.8, 1.3], satellite: [1.4, 2.1], worm: [2.6, 3.8], enemy: [1.6, 2.5] };

  // --- Update ---
  function update(dt, api) {
    const state = api.state; const W = api.W; const H = api.H;
    if (L.bannerTimer > 0) L.bannerTimer = Math.max(0, L.bannerTimer - dt);

    if (L.stage === 'enemies') {
      updateSpawns(dt, api, SPAWN_NORMAL);
    } else if (L.stage === 'boss') {
      L.timers.asteroid -= dt;
      if (L.timers.asteroid <= 0 && L.asteroids.length < 2) { spawnAsteroid(api, 'small'); L.timers.asteroid = api.rand(2.0, 3.2); }
    } else if (L.stage === 'fusion') {
      if (state.player && state.player.robotCharge >= api.CONFIG.ROBOT_CHARGE_MAX) {
        beginMerging(api);
      } else {
        updateSpawns(dt, api, SPAWN_FUSION);
      }
    } else if (L.stage === 'merging') {
      updateMerging(dt, api);
    }
    // 'finalBoss': no salen enemigos normales; solo pelea el jefe fusionado.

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
      const enterX = b.phase === 3 ? W - 190 : W - 170;
      b.x += b.vx * bdt;
      if (b.x <= enterX) { b.x = enterX; b.enter = false; }
    } else if (b.phase === 3) {
      // El movimiento y los ataques del jefe fusionado se actualizan aparte.
      updateFusionTitan(b, bdt, api, doubleShot, cloneOrigins);
      return;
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

  // Jefe fusionado (fase 3): anillos de roca, andanada de canones y latigos espirales.
  function updateFusionTitan(b, bdt, api, doubleShot, cloneOrigins) {
    const W = api.W; const H = api.H; const p = api.state.player;
    const anchorX = W - 190;
    b.y += b.vy * bdt;
    if (b.y < b.r + 30 || b.y > H - b.r - 30) b.vy *= -1;
    b.y = api.clamp(b.y, b.r + 30, H - b.r - 30);
    b.x += (anchorX + Math.sin(b.t * 0.7) * 26 - b.x) * Math.min(1, bdt * 2);

    // Andanada de canones apuntada al jugador.
    b.fireCooldown -= bdt;
    if (b.fireCooldown <= 0) {
      const fan = doubleShot ? [-3, -2, -1, 0, 1, 2, 3] : [-2, -1, 0, 1, 2];
      const step = doubleShot ? 0.14 : 0.18;
      const muzzleX = b.x - b.r * 0.8;
      for (const oy of cloneOrigins) {
        const oyWorld = b.y + oy;
        const baseAng = Math.atan2(p.y - oyWorld, p.x - muzzleX);
        for (const i of fan) {
          const angle = baseAng + i * step;
          api.state.enemyBullets.push({ x: muzzleX, y: oyWorld, vx: Math.cos(angle) * 265, vy: Math.sin(angle) * 265, r: 5, dmg: 35, kind: 'cannon' });
        }
      }
      b.fireCooldown = 1.15;
    }

    // Anillo de proyectiles rocosos que gira con el jefe.
    b.ringCd -= bdt;
    if (b.ringCd <= 0) {
      const n = doubleShot ? 16 : 12;
      for (const oy of cloneOrigins) {
        for (let i = 0; i < n; i++) {
          const angle = (i / n) * Math.PI * 2 + b.t * 0.6;
          api.state.enemyBullets.push({ x: b.x, y: b.y + oy, vx: Math.cos(angle) * 145, vy: Math.sin(angle) * 145, r: 7, dmg: 25, kind: 'rock' });
        }
      }
      b.ringCd = 4.2;
    }

    // Latigazos espirales de gusano.
    b.lashCd -= bdt;
    if (b.lashCd <= 0) {
      const arms = doubleShot ? 4 : 3;
      const perArm = doubleShot ? 5 : 4;
      for (const oy of cloneOrigins) {
        for (let a = 0; a < arms; a++) {
          for (let s = 0; s < perArm; s++) {
            const angle = b.t * 0.8 + (a / arms) * Math.PI * 2 + s * 0.22;
            const spd = 135 + s * 38;
            api.state.enemyBullets.push({ x: b.x, y: b.y + oy, vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd, r: 6, dmg: 28, kind: 'lash' });
          }
        }
      }
      b.lashCd = 3.7;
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
  // Robot espacial del nivel 1. Coordenadas locales: centro (0,0) y frente hacia +X.
  // El motor ya aplica traslacion, giro y escala; el color indica la vida de la nave.
  function drawSpaceRobot(ctx, info) {
    const t = info.time || 0;
    const pulse = 0.5 + 0.5 * Math.sin(t * 7);
    ctx.save();
    // Piernas y botas.
    ctx.fillStyle = '#243247';
    ctx.fillRect(-17, -14, 12, 6); ctx.fillRect(-17, 8, 12, 6);
    ctx.fillStyle = '#41587a';
    ctx.fillRect(-21, -15, 5, 8); ctx.fillRect(-21, 7, 5, 8);
    // Mochila con dos propulsores.
    ctx.fillStyle = '#17263d';
    ctx.fillRect(-20, -8, 8, 16);
    ctx.fillStyle = `rgba(143,232,255,${0.6 + 0.4 * pulse})`;
    ctx.fillRect(-23, -6, 3, 4); ctx.fillRect(-23, 2, 3, 4);
    // Torso acorazado con el color de vida.
    ctx.fillStyle = info.color;
    ctx.beginPath();
    ctx.moveTo(-11, -11); ctx.lineTo(6, -11); ctx.lineTo(12, -6); ctx.lineTo(12, 6); ctx.lineTo(6, 11); ctx.lineTo(-11, 11); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#132033'; ctx.lineWidth = 2; ctx.stroke();
    // Panel pectoral y nucleo luminoso.
    ctx.fillStyle = '#1c2f48'; ctx.fillRect(-7, -5, 11, 10);
    ctx.fillStyle = '#9fe8ff'; ctx.beginPath(); ctx.arc(-1.5, 0, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-2.5, -1, 1.3, 0, Math.PI * 2); ctx.fill();
    // Hombreras.
    ctx.fillStyle = '#344b6b';
    ctx.beginPath(); ctx.arc(-1, -13, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-1, 13, 5.5, 0, Math.PI * 2); ctx.fill();
    // Brazos con canones.
    ctx.fillStyle = '#293c57';
    ctx.fillRect(0, -17, 15, 5); ctx.fillRect(0, 12, 15, 5);
    ctx.fillStyle = '#9fe8ff';
    ctx.fillRect(14, -17, 4, 5); ctx.fillRect(14, 12, 4, 5);
    // Cabeza y visor.
    ctx.fillStyle = '#e6f5ff'; ctx.fillRect(8, -7, 10, 14);
    ctx.fillStyle = '#55d9ff'; ctx.fillRect(14, -4, 4, 8);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(15, -3, 1.5, 3);
    // Antena.
    ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(10, -7); ctx.lineTo(7, -13); ctx.stroke();
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(7, -13, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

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
    drawFusionFx(ctx, api);
    drawFusionBanner(ctx, api);
  }

  // Jefe fusionado: nucleo de asteroide, casco pirata, anillo de satelites y gusanos.
  function drawFusionTitan(ctx, b) {
    const t = b.t || 0;
    const r = b.r || 74;
    ctx.save();
    // Tentaculos de gusano girando detras.
    for (let i = 0; i < 3; i++) {
      const base = t * 0.55 + (i / 3) * Math.PI * 2;
      const col = i % 2 === 0 ? '#7AD7FF' : '#C28BFF';
      ctx.strokeStyle = col; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath();
      for (let s = 0; s < 4; s++) {
        const ang = base + s * 0.18; const rad = r * 0.62 + s * 14;
        const px = Math.cos(ang) * rad; const py = Math.sin(ang) * rad;
        if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      const endAng = base + 3 * 0.18; const endRad = r * 0.62 + 3 * 14;
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(Math.cos(endAng) * endRad, Math.sin(endAng) * endRad, 7, 0, Math.PI * 2); ctx.fill();
    }
    // Anillo de satelites.
    ctx.strokeStyle = '#9ad0ff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const ang = t * 0.9 + (i / 6) * Math.PI * 2;
      ctx.save();
      ctx.translate(Math.cos(ang) * r * 0.92, Math.sin(ang) * r * 0.92); ctx.rotate(ang + Math.PI / 2);
      ctx.fillStyle = '#9ad0ff'; ctx.fillRect(-10, -4, 20, 8);
      ctx.fillStyle = '#d7efff'; ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    }
    // Nucleo de asteroide.
    ctx.fillStyle = '#6b5a48'; ctx.strokeStyle = '#d6c2a1'; ctx.lineWidth = 3;
    ctx.beginPath();
    const spikes = 10;
    for (let i = 0; i < spikes; i++) {
      const ang = (i / spikes) * Math.PI * 2;
      const rad = r * 0.72 * (0.78 + (i % 2) * 0.22);
      const px = Math.cos(ang) * rad; const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Casco pirata incrustado.
    ctx.fillStyle = '#7a4a2a'; ctx.strokeStyle = '#3d2414'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, -r * 0.28); ctx.lineTo(r * 0.3, -r * 0.28); ctx.lineTo(r * 0.42, 0); ctx.lineTo(r * 0.3, r * 0.28); ctx.lineTo(-r * 0.34, r * 0.28); ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Ojo luminoso.
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(r * 0.1, 0, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3b1d0a'; ctx.beginPath(); ctx.arc(r * 0.13, 0, 4, 0, Math.PI * 2); ctx.fill();
    // Canones frontales.
    ctx.fillStyle = '#2b2b36'; ctx.fillRect(-r * 0.95, -18, 26, 8); ctx.fillRect(-r * 0.95, 10, 26, 8);
    ctx.fillStyle = '#ffb347'; ctx.fillRect(-r * 0.95 - 3, -18, 4, 8); ctx.fillRect(-r * 0.95 - 3, 10, 4, 8);
    ctx.restore();
  }

  // Animacion de convergencia: los restos enemigos son absorbidos por el nucleo.
  function drawFusionFx(ctx, api) {
    if (L.stage !== 'merging' || !L.fusionCore) return;
    const core = L.fusionCore;
    const t = performance.now() / 1000;
    const prog = Math.max(0, Math.min(1, 1 - Math.max(0, L.mergeTimer) / FUSION_MERGE_TIME));
    ctx.save();
    ctx.translate(core.x, core.y);
    const radius = 22 + prog * 30;
    // Halo del nucleo.
    ctx.globalAlpha = 0.25 + prog * 0.35;
    ctx.fillStyle = '#ff8f6b';
    ctx.beginPath(); ctx.arc(0, 0, radius + 12, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    // Rayos y fragmentos que caen en espiral hacia el centro.
    for (let i = 0; i < 12; i++) {
      const ang = t * 2.2 + (i / 12) * Math.PI * 2;
      const dist = 50 + (1 - prog) * 260 + (i % 3) * 22;
      const px = Math.cos(ang) * dist; const py = Math.sin(ang) * dist;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,211,77,0.5)' : 'rgba(143,232,255,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px * 0.18, py * 0.18); ctx.stroke();
      ctx.fillStyle = i % 2 === 0 ? '#ffd34d' : '#9fe8ff';
      ctx.beginPath(); ctx.arc(px, py, 4 + (i % 3), 0, Math.PI * 2); ctx.fill();
    }
    // Nucleo solido con brillo creciente.
    ctx.fillStyle = '#6b5a48'; ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = `rgba(255,243,191,${0.45 + 0.55 * prog})`;
    ctx.beginPath(); ctx.arc(0, 0, radius * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Aviso central de la fase de fusion con el porcentaje de la barra Robot.
  function drawFusionBanner(ctx, api) {
    if (L.stage !== 'fusion' && L.stage !== 'merging') return;
    const p = api.state.player;
    const charge = p ? (p.robotCharge || 0) : 0;
    const pct = L.stage === 'merging' ? 100 : Math.min(100, Math.floor((charge / api.CONFIG.ROBOT_CHARGE_MAX) * 100));
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 22px Arial';
    ctx.fillStyle = L.stage === 'merging' ? '#ffd34d' : '#ffb36b';
    ctx.fillText(L.stage === 'merging' ? '¡FUSIÓN COMPLETA!' : `FUSIÓN DE ENEMIGOS: ${pct}%`, api.W / 2, 102);
    if (L.stage === 'fusion' && L.bannerTimer > 0) {
      ctx.font = '14px Arial'; ctx.fillStyle = '#ffe9a6';
      ctx.fillText('Destruye enemigos para llenar la fusión y la barra Robot', api.W / 2, 126);
    }
    ctx.restore();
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
    } else if (b.phase === 2) {
      // Fase 2: Esqueleto con espada espacial montado en la luna
      ctx.fillStyle = '#d8d2c8'; ctx.beginPath(); ctx.arc(0, 20, 48, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b9b2a7'; ctx.beginPath(); ctx.arc(-15, 10, 7, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(18, 28, 9, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(5, 40, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f3f0ea'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -20, 10, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, 15); ctx.moveTo(0, 0); ctx.lineTo(-15, -5); ctx.moveTo(0, 0); ctx.lineTo(15, -8); ctx.moveTo(0, 15); ctx.lineTo(-10, 30); ctx.moveTo(0, 15); ctx.lineTo(10, 30); ctx.stroke();
      ctx.strokeStyle = '#8ff3ff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(15, -8); ctx.lineTo(55, -45); ctx.stroke();
      ctx.strokeStyle = '#d9ffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(15, -8); ctx.lineTo(55, -45); ctx.stroke();
      ctx.fillStyle = '#8ff3ff'; ctx.fillRect(10, -12, 10, 4);
    } else {
      drawFusionTitan(ctx, b);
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
    drawRobot: drawSpaceRobot,
    // El jefe original solo aparece una vez, al alcanzar el puntaje configurado.
    onScore(api) {
      const state = api.state;
      if (L.stage === 'enemies' && !state.boss && !state.win && state.score >= api.CONFIG.BOSS_SCORE) {
        L.stage = 'boss';
        spawnBoss(api);
      }
    },
    nextBossPhase(api) {
      const b = api.state.boss;
      if (!b) return;
      if (b.phase === 1) transformBossToPhase2(api);
      else if (b.phase === 2) startFusionPhase(api);
    },
  });
})();
