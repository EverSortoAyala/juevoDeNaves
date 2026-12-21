/*
  Nivel 1 - Pirata Espacial
  Script de nivel: se registra en window.GameLevels y el motor (index.js) lo carga.
  El nivel tiene 3 fases con escenario propio:
    Fase 1 (zone 1): espacio pirata con asteroides, satelites, gusanos y naves.
    Fase 2 (zone 2): Gran Carrera Espacial; la nave se mueve en 4 direcciones,
      dispara y esquiva puertas, rocas y minas que suben/bajan, y naves rivales.
    Fase 3 (zone 3): guarida del jefe: Barco Pirata -> Esqueleto Lunar -> fusion
      (barra Robot de 8000) -> Titan Pirata Fusionado.
*/
(() => {
  'use strict';

  const registry = (window.GameLevels = window.GameLevels || { list: [], register(def) { this.list.push(def); } });

  const FUSION_MERGE_TIME = 1.8;       // animacion de convergencia antes del jefe fusionado
  const FUSION_BOSS_HP_MULT = 1.3;     // 1.3 * BOSS_MAX_HP = 2600
  const FUSION_BOSS_SCORE = 500;
  const FUSION_BOSS_CONTACT_DMG = 90;

  // --- Carrera espacial (Fase 2) ---
  const RACE_TARGET = 18000;           // distancia total; dura unos 40-45 s
  const RACE_SCROLL_BASE = 340;        // velocidad base de la pista en px/s
  const RACE_SPEED_RAMP = 0.6;         // +60% de velocidad al llegar a la meta
  const RACE_LANE_FRACS = [0.17, 0.335, 0.5, 0.665, 0.83]; // 5 carriles verticales
  const RACE_COUNTDOWN = 3.2;          // cuenta atras al entrar en la carrera
  const RACE_FINISH_TIME = 2.2;        // pausa breve antes de aparecer el jefe
  const RACE_TOPIC = 'FASE 2 - GRAN CARRERA ESPACIAL';

  function makeRaceState() {
    return {
      active: false,
      countdown: 0,
      distance: 0,
      progress: 0,
      speed: 1,
      scroll: 0,
      elapsed: 0,
      hazards: [],
      racers: [],
      timers: { wave: 0.8, racer: 2.2 },
      wave: 0,
      lastGapLane: 2,
      finishing: false,
      finishTimer: 0,
    };
  }

  // Datos del nivel (se reinician en cada partida).
  function makeLevelState() {
    return {
      asteroids: [], satellites: [], worms: [], enemies: [],
      timers: { asteroid: 1.4, satellite: 2.2, worm: 4.0, enemy: 4.5 },
      // Fases del nivel: 1 = combate, 2 = carrera, 3 = jefe/fusion.
      zone: 1,
      t: 0,
      // enemies -> boss -> fusion (oleadas) -> merging (animacion) -> finalBoss
      stage: 'enemies',
      // La carrera se inicia al comienzo del siguiente update para no vaciar
      // los arreglos del nivel en medio de un bucle de colisiones.
      pendingRace: false,
      // Avisos centrales de cambio de fase y meta.
      bannerTimer: 0,
      bannerTitle: '',
      bannerSub: '',
      race: makeRaceState(),
      mergeTimer: 0,
      fusionCore: null,
    };
  }
  let L = makeLevelState();

  function reset() {
    L = makeLevelState();
  }

  function showBanner(title, sub, time = 3.0) {
    L.bannerTitle = title;
    L.bannerSub = sub || '';
    L.bannerTimer = time;
  }

  function raceLaneY(api, lane) {
    return api.H * RACE_LANE_FRACS[Math.max(0, Math.min(RACE_LANE_FRACS.length - 1, lane))];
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

  // --- Fase 2: Gran Carrera Espacial ---
  // La nave conserva el disparo automatico y se mueve en 4 direcciones dentro
  // de la pista. Los obstaculos llegan de frente y muchos oscilan en vertical.
  function enterRace(api) {
    const p = api.state.player;
    L.zone = 2;
    L.stage = 'race';
    L.asteroids = []; L.satellites = []; L.worms = []; L.enemies = [];
    api.state.enemyBullets = [];
    L.race = makeRaceState();
    L.race.active = true;
    L.race.countdown = RACE_COUNTDOWN;
    L.race.timers.wave = 1.0;
    L.race.timers.racer = 2.2;
    if (p) {
      p.x = api.W * 0.24;
      p.y = api.H * 0.5;
      p.slowTimer = 0; p.slowFactor = 1;
      p.invuln = Math.max(p.invuln || 0, RACE_COUNTDOWN + 0.8);
    }
    showBanner(RACE_TOPIC, 'Muevete, dispara y esquiva hasta la meta', 3.2);
  }

  function startBossZone(api) {
    const p = api.state.player;
    L.zone = 3;
    L.race.active = false;
    L.race.hazards = []; L.race.racers = [];
    api.state.enemyBullets = [];
    L.stage = 'boss';
    if (p) p.invuln = Math.max(p.invuln || 0, 1.8);
    showBanner('FASE 3 - GUARIDA DEL TITAN', 'Derrota al jefe pirata', 2.8);
    spawnBoss(api);
  }

  function spawnRaceRock(api, lane, offsetX) {
    const y = raceLaneY(api, lane);
    L.race.hazards.push({
      kind: 'rock', x: api.W + 70 + offsetX, baseY: y, y, r: api.rand(21, 26),
      amp: api.rand(28, 42), freq: api.rand(1.3, 2.1), phase: api.rand(0, Math.PI * 2),
      t: 0, rot: api.rand(0, Math.PI * 2), vr: api.rand(-2.2, 2.2),
      contactDmg: 28, destructible: false,
    });
  }

  function spawnRaceMine(api, y, offsetX) {
    L.race.hazards.push({
      kind: 'mine', x: api.W + 70 + offsetX, baseY: y, y, r: 15,
      amp: 52, freq: api.rand(1.8, 2.5), phase: api.rand(0, Math.PI * 2),
      t: 0, rot: 0, vr: 1.8, hp: 40, contactDmg: 24,
      destructible: true, score: 0,
    });
  }

  function spawnRaceWave(api) {
    const R = L.race;
    const lanes = RACE_LANE_FRACS.length;
    R.wave++;
    // El hueco de la puerta cambia como maximo un carril por oleada para que
    // siempre sea alcanzable con el movimiento vertical de la nave.
    const step = Math.floor(api.rand(0, 3)) - 1;
    const gapLane = api.clamp(R.lastGapLane + step, 0, lanes - 1);
    R.lastGapLane = gapLane;
    const gapY = raceLaneY(api, gapLane);
    R.hazards.push({
      kind: 'gate', x: api.W + 70, baseY: gapY, gapY, gapH: 200, w: 26,
      amp: api.rand(22, 34), freq: api.rand(1.0, 1.5), phase: api.rand(0, Math.PI * 2),
      t: 0, contactDmg: 34,
    });
    // Rocas en carriles alejados del hueco (nunca bloquean la ruta segura).
    const farLanes = [];
    for (let l = 0; l < lanes; l++) if (Math.abs(l - gapLane) >= 2) farLanes.push(l);
    if (farLanes.length) {
      const first = farLanes[Math.floor(api.rand(0, farLanes.length))];
      spawnRaceRock(api, first, 190);
      if (farLanes.length > 1 && Math.random() < 0.65) {
        const rest = farLanes.filter((l) => l !== first);
        spawnRaceRock(api, rest[Math.floor(api.rand(0, rest.length))], 260);
      }
    }
    // Mina destructible dentro del hueco: se puede disparar o esquivar.
    if (R.wave % 2 === 0) {
      spawnRaceMine(api, gapY + api.rand(-18, 18), 320);
    }
    // Naves rivales extra: disparan y sueltan puntos al destruirlas.
    if (R.wave % 3 === 0 && R.racers.length < 3) spawnRaceRacer(api);
  }

  function spawnRaceRacer(api) {
    const mul = api.enemySpeedMul();
    const y = api.rand(api.H * 0.14, api.H * 0.86);
    L.race.racers.push({
      kind: 'racer', x: api.W + 90, baseY: y, y, r: 20,
      hp: 50, maxHp: 50, score: 5, contactDmg: 30,
      amp: api.rand(35, 70), freq: api.rand(1.2, 2.0), phase: api.rand(0, Math.PI * 2),
      t: 0, fireCooldown: api.rand(0.9, 1.6), speedBonus: 24 * mul,
    });
  }

  function getRaceTrack(api) {
    return { top: api.H * 0.085, bottom: api.H * 0.915 };
  }

  function finishRace(api) {
    const R = L.race;
    const p = api.state.player;
    R.finishing = true;
    R.finishTimer = RACE_FINISH_TIME;
    R.distance = RACE_TARGET;
    R.progress = 1;
    R.hazards = []; R.racers = [];
    api.state.enemyBullets = [];
    if (p) p.invuln = Math.max(p.invuln || 0, RACE_FINISH_TIME + 1.6);
    showBanner('¡META!', 'La guarida del jefe esta al frente', RACE_FINISH_TIME);
    api.spawnParticleBurst(api.W * 0.62, api.H * 0.5, '#ffd34d', 30);
    api.spawnParticleBurst(api.W * 0.62, api.H * 0.5, '#7fe8ff', 22);
  }

  function updateRace(dt, api) {
    const R = L.race;
    const W = api.W;
    const track = getRaceTrack(api);
    if (!R.active) return;

    if (R.finishing) {
      R.finishTimer -= dt;
      R.scroll += 380 * dt;
      if (R.finishTimer <= 0) startBossZone(api);
      return;
    }
    if (R.countdown > 0) {
      R.countdown = Math.max(0, R.countdown - dt);
      R.scroll += 90 * dt; // la pista ya avanza suavemente durante la cuenta atras
      return;
    }

    R.elapsed += dt;
    R.speed = 1 + RACE_SPEED_RAMP * R.progress;
    const worldSpeed = RACE_SCROLL_BASE * R.speed;
    R.scroll += worldSpeed * dt;
    R.distance = Math.min(RACE_TARGET, R.distance + worldSpeed * dt);
    R.progress = Math.min(1, R.distance / RACE_TARGET);
    if (R.distance >= RACE_TARGET) { finishRace(api); return; }

    // Oleadas de obstaculos: cada vez mas seguidas a medida que sube la velocidad.
    R.timers.wave -= dt;
    if (R.timers.wave <= 0 && R.hazards.length < 24) {
      spawnRaceWave(api);
      R.timers.wave = Math.max(0.7, api.rand(0.98, 1.18) - 0.22 * R.progress);
    }
    R.timers.racer -= dt;
    if (R.timers.racer <= 0 && R.racers.length < 3) {
      spawnRaceRacer(api);
      R.timers.racer = Math.max(1.5, api.rand(2.3, 3.3) - 0.5 * R.progress);
    }

    // Obstaculos: avanzan hacia la izquierda y oscilan arriba/abajo.
    for (const h of R.hazards) {
      h.t += dt;
      h.x -= worldSpeed * dt;
      const offset = Math.sin(h.t * h.freq + h.phase) * h.amp;
      if (h.kind === 'gate') h.gapY = h.baseY + offset;
      else {
        h.y = api.clamp(h.baseY + offset, track.top + 12, track.bottom - 12);
        h.rot = (h.rot || 0) + (h.vr || 0) * dt;
      }
    }
    R.hazards = R.hazards.filter((h) => h.x > -140 && !h.dead);

    // Naves rivales: se acercan mas rapido que la pista, ondulan y disparan.
    for (const r of R.racers) {
      r.t += dt;
      r.x -= (worldSpeed + r.speedBonus) * dt;
      r.y = api.clamp(r.baseY + Math.sin(r.t * r.freq + r.phase) * r.amp, track.top + 20, track.bottom - 20);
      r.fireCooldown -= dt;
      if (r.fireCooldown <= 0 && r.x < W - 20 && r.x > W * 0.5) {
        api.shootEnemy(r, 200, 12);
        r.fireCooldown = api.rand(1.3, 2.1);
      }
    }
    R.racers = R.racers.filter((r) => r.x > -100 && !r.dead);
  }

  // Colision circulo-rectangulo (puertas) y utilidades de la carrera.
  function circleRectHit(px, py, pr, rx, ry, rw, rh) {
    const nx = Math.max(rx, Math.min(px, rx + rw));
    const ny = Math.max(ry, Math.min(py, ry + rh));
    const dx = px - nx; const dy = py - ny;
    return dx * dx + dy * dy < pr * pr;
  }

  function hazardHitsPlayer(api, h, p) {
    if (h.kind === 'gate') {
      const top = h.gapY - h.gapH / 2;
      const bottom = h.gapY + h.gapH / 2;
      return circleRectHit(p.x, p.y, p.r, h.x - h.w / 2, -40, h.w, top + 40) ||
        circleRectHit(p.x, p.y, p.r, h.x - h.w / 2, bottom, h.w, api.H - bottom + 40);
    }
    return api.dist(p, h) < p.r + (h.r || 18);
  }

  function hazardHitsBullet(api, h, b) {
    if (h.kind === 'gate') {
      const top = h.gapY - h.gapH / 2;
      const bottom = h.gapY + h.gapH / 2;
      return circleRectHit(b.x, b.y, b.r, h.x - h.w / 2, -40, h.w, top + 40) ||
        circleRectHit(b.x, b.y, b.r, h.x - h.w / 2, bottom, h.w, api.H - bottom + 40);
    }
    return api.dist(h, b) < (h.r || 18) + b.r;
  }

  function raceCollisions(api) {
    const state = api.state;
    const p = state.player;
    const R = L.race;
    if (!p || p.exploding > 0 || !R.active || R.finishing) return;

    // Balas del jugador vs obstaculos (las puertas y rocas bloquean el disparo;
    // las minas y naves rivales reciben dano).
    for (let i = R.hazards.length - 1; i >= 0; i--) {
      const h = R.hazards[i];
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        if (!hazardHitsBullet(api, h, b)) continue;
        state.bullets.splice(j, 1);
        api.spawnParticleBurst(b.x, b.y, h.kind === 'gate' ? '#ff7b9c' : '#ffd0d0', 4);
        if (h.destructible) {
          h.hp -= b.dmg;
          if (h.hp <= 0) {
            api.spawnParticleBurst(h.x, h.y, '#ff8fb3', 16);
            if (h.score) { api.addScore(h.score); api.maybeDrop(h.x, h.y); }
            R.hazards.splice(i, 1);
          }
        }
        break;
      }
    }

    // Balas del jugador vs naves rivales.
    for (let i = R.racers.length - 1; i >= 0; i--) {
      const r = R.racers[i];
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        if (api.dist(r, b) >= r.r + b.r) continue;
        state.bullets.splice(j, 1);
        r.hp -= b.dmg;
        api.spawnParticleBurst(b.x, b.y, '#ffb36b', 5);
        if (r.hp <= 0) {
          api.spawnParticleBurst(r.x, r.y, '#ffb36b', 18);
          api.addScore(r.score);
          api.maybeDrop(r.x, r.y);
          R.racers.splice(i, 1);
        }
        break;
      }
    }

    // Contacto de la nave con obstaculos: el obstaculo se rompe y aplica dano.
    for (let i = R.hazards.length - 1; i >= 0; i--) {
      const h = R.hazards[i];
      if (!hazardHitsPlayer(api, h, p)) continue;
      api.spawnParticleBurst(h.x, h.y, h.kind === 'mine' ? '#ff8fb3' : '#ffcc88', 14);
      api.damagePlayer(h.contactDmg || 25);
      R.hazards.splice(i, 1);
    }

    // Contacto con naves rivales.
    for (let i = R.racers.length - 1; i >= 0; i--) {
      const r = R.racers[i];
      if (api.dist(p, r) >= p.r + r.r) continue;
      api.spawnParticleBurst(r.x, r.y, '#ffb36b', 16);
      api.damagePlayer(r.contactDmg || 30);
      R.racers.splice(i, 1);
    }
  }

  // Reglas de movimiento durante la carrera: sin envolvimiento, limites de
  // pista y nave orientada hacia la meta. Fuera de la Fase 2 se usa el motor normal.
  function getPlayerRules(api) {
    if (L.zone !== 2) return null;
    return {
      wrap: false,
      bounds: {
        minX: 46, maxX: api.W * 0.54,
        minY: api.H * 0.085, maxY: api.H * 0.915,
      },
      faceAngle: 0,
    };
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
  // recoleccion de enemigos. La barra Robot marca el progreso hasta 8000.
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
    for (let i = 0; i < 4; i++) spawnAsteroid(api, 'big');
    for (let i = 0; i < 3; i++) spawnEnemyShip(api);
    for (let i = 0; i < 2; i++) spawnWorm(api);
    for (let i = 0; i < 2; i++) spawnSatellite(api);
    L.timers.asteroid = 0.7; L.timers.satellite = 1.0; L.timers.worm = 2.2; L.timers.enemy = 0.9;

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

  // Densidades aumentadas: mas enemigos en Fase 1, escoltas en el jefe y oleadas
  // mucho mas densas en la fusion para llenar la barra Robot de 8000.
  const SPAWN_NORMAL = { maxA: 9, maxS: 4, maxW: 2, maxE: 5, asteroid: [0.8, 1.3], satellite: [1.3, 2.0], worm: [2.4, 3.7], enemy: [1.5, 2.4] };
  const SPAWN_BOSS = { maxA: 4, maxS: 1, maxW: 0, maxE: 2, asteroid: [1.4, 2.1], satellite: [3.0, 4.2], worm: [99, 99], enemy: [3.2, 4.6] };
  const SPAWN_FUSION = { maxA: 12, maxS: 6, maxW: 3, maxE: 7, asteroid: [0.55, 0.9], satellite: [0.9, 1.4], worm: [1.7, 2.6], enemy: [1.0, 1.6] };

  // --- Update ---
  function update(dt, api) {
    const state = api.state; const W = api.W; const H = api.H;
    L.t += dt;
    if (L.bannerTimer > 0) L.bannerTimer = Math.max(0, L.bannerTimer - dt);

    // Transicion diferida a la carrera: se aplica con el estado del nivel estable.
    if (L.pendingRace) { L.pendingRace = false; enterRace(api); }

    // Fase 2: la carrera tiene su propio update y no usa los spawns normales.
    if (L.zone === 2) {
      updateRace(dt, api);
      return;
    }

    if (L.zone === 1) {
      // Fase 1: combate espacial actual con mas enemigos.
      updateSpawns(dt, api, SPAWN_NORMAL);
    } else if (L.stage === 'boss') {
      // Fase 3: durante el jefe tambien salen escoltas para llenar la barra Robot.
      updateSpawns(dt, api, SPAWN_BOSS);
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

    // Fase 2: colisiones propias de la carrera (obstaculos y naves rivales).
    if (L.zone === 2) { raceCollisions(api); return; }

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

  // --- Golpes cuerpo a cuerpo del robot humanoide (rango 3) ---
  // El motor ya comprobo al jefe; aqui se aplican a los enemigos del nivel.
  function melee(api, strike) {
    const p = api.state.player;
    if (!p || p.exploding > 0) return 0;
    const hits = api.meleeHits;
    // Cuenta enemigos alcanzados y muestra el numero de daño sobre cada uno.
    let totalHits = 0;
    const hitFx = (x, y, dmg, color) => {
      totalHits++;
      // El láser pinta sus números con su propio color para distinguirlos.
      api.spawnDamageText(x, y, dmg, { color: strike.kind === 'laser' ? '#ffb3c2' : color, finisher: strike.finisher });
    };

    // Fase 2: carrera (minas destructibles y naves rivales).
    if (L.zone === 2) {
      const R = L.race;
      if (!R || !R.active || R.finishing) return 0;
      for (let i = R.hazards.length - 1; i >= 0; i--) {
        const h = R.hazards[i];
        if (!h.destructible || !hits(strike, h.x, h.y, h.r || 18)) continue;
        h.hp -= strike.dmg;
        hitFx(h.x, h.y, strike.dmg, '#ffd0d0');
        api.spawnParticleBurst(h.x, h.y, '#ffd0d0', 8);
        if (h.hp <= 0) {
          api.spawnParticleBurst(h.x, h.y, '#ff8fb3', 16);
          if (h.score) { api.addScore(h.score); api.maybeDrop(h.x, h.y); }
          R.hazards.splice(i, 1);
        }
      }
      for (let i = R.racers.length - 1; i >= 0; i--) {
        const r = R.racers[i];
        if (!hits(strike, r.x, r.y, r.r || 20)) continue;
        r.hp -= strike.dmg;
        hitFx(r.x, r.y, strike.dmg, '#ffb36b');
        r.x += Math.cos(strike.angle) * strike.knockback * 0.3; // empuje
        api.spawnParticleBurst(r.x, r.y, '#ffb36b', 8);
        if (r.hp <= 0) {
          api.spawnParticleBurst(r.x, r.y, '#ffb36b', 18);
          api.addScore(r.score); api.maybeDrop(r.x, r.y);
          R.racers.splice(i, 1);
        }
      }
      return totalHits;
    }

    // Asteroides.
    for (let i = L.asteroids.length - 1; i >= 0; i--) {
      const a = L.asteroids[i];
      if (!hits(strike, a.x, a.y, a.r)) continue;
      a.hp -= strike.dmg;
      hitFx(a.x, a.y, strike.dmg, '#ffcc88');
      api.spawnParticleBurst(a.x, a.y, '#ffcc88', 6);
      if (a.hp <= 0) destroyAsteroid(api, a, i);
    }
    // Satellites.
    for (let i = L.satellites.length - 1; i >= 0; i--) {
      const s = L.satellites[i];
      if (!hits(strike, s.x, s.y, s.r)) continue;
      s.hp -= strike.dmg;
      hitFx(s.x, s.y, strike.dmg, '#9ad0ff');
      api.spawnParticleBurst(s.x, s.y, '#9ad0ff', 6);
      if (s.hp <= 0) { api.spawnParticleBurst(s.x, s.y, '#9ad0ff', 12); api.maybeDrop(s.x, s.y); L.satellites.splice(i, 1); }
    }
    // Gusanos: el golpe puede dañar varios segmentos a la vez.
    for (let i = L.worms.length - 1; i >= 0; i--) {
      const g = L.worms[i];
      const pos = getWormSegmentPositions(g);
      let any = false;
      for (let k = 0; k < g.segments.length; k++) {
        const seg = g.segments[k]; if (!seg.alive) continue;
        const sp = pos[k];
        if (!hits(strike, sp.x, sp.y, sp.r)) continue;
        seg.hp -= strike.dmg; any = true;
        hitFx(sp.x, sp.y, strike.dmg, g.color);
        api.spawnParticleBurst(sp.x, sp.y, g.color, 8);
        if (seg.hp <= 0) { seg.alive = false; api.spawnParticleBurst(sp.x, sp.y, g.color, 10); }
      }
      if (any && g.segments.every((s) => !s.alive)) { api.addScore(g.score); api.maybeDrop(g.x, g.y); L.worms.splice(i, 1); }
    }
    // Naves enemigas.
    for (let i = L.enemies.length - 1; i >= 0; i--) {
      const e = L.enemies[i];
      if (!hits(strike, e.x, e.y, e.r)) continue;
      e.hp -= strike.dmg;
      hitFx(e.x, e.y, strike.dmg, '#ffb36b');
      e.x += Math.cos(strike.angle) * strike.knockback * 0.3;
      api.spawnParticleBurst(e.x, e.y, '#ffb36b', 8);
      if (e.hp <= 0) { api.spawnParticleBurst(e.x, e.y, '#ffb36b', 16); api.addScore(e.score); api.maybeDrop(e.x, e.y); L.enemies.splice(i, 1); }
    }
    return totalHits;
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

  // --- Fondos por fase ---
  // Fase 1: campo de estrellas original (aspecto actual del nivel).
  function drawSpaceBackdrop(ctx, api) {
    const W = api.W; const H = api.H;
    ctx.fillStyle = '#04060d';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 70; i++) {
      const x = (i * 97) % W;
      const y = (i * 53) % H;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Fase 2: circuito espacial con parallax, carriles, balizas y lineas de velocidad.
  function drawRaceBackdrop(ctx, api) {
    const W = api.W; const H = api.H;
    const R = L.race;
    const t = L.t;
    const top = H * 0.085; const bottom = H * 0.915;
    ctx.clearRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#08122e');
    grad.addColorStop(0.5, '#151042');
    grad.addColorStop(1, '#1d0b36');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Nebulosas lejanas.
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#5b3cff';
    ctx.beginPath(); ctx.ellipse(W * 0.72, H * 0.28, 240, 90, -0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#00b7ff';
    ctx.beginPath(); ctx.ellipse(W * 0.24, H * 0.76, 260, 80, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Planeta lejano con anillo.
    const planetX = W * 0.8 + Math.sin(R.scroll * 0.0006) * 24;
    const planetY = H * 0.3;
    ctx.save();
    ctx.fillStyle = 'rgba(255,154,77,0.2)';
    ctx.beginPath(); ctx.arc(planetX, planetY, 86, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,150,0.35)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(planetX, planetY, 130, 26, -0.28, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // Estrellas con parallax (las capas mas cercanas se mueven mas rapido).
    for (let i = 0; i < 90; i++) {
      const depth = 0.08 + (i % 5) * 0.035;
      const span = W + 60;
      let x = (i * 137 - R.scroll * depth) % span;
      if (x < 0) x += span;
      const y = (i * 67 + (i % 3) * 19) % H;
      const size = 1 + (i % 3) * 0.6;
      ctx.fillStyle = `rgba(220,236,255,${0.35 + (i % 4) * 0.14})`;
      ctx.fillRect(x - 30, y, size, size);
    }

    // Pista: zona interior, lineas de carril discontinuas y guias.
    ctx.fillStyle = 'rgba(12,18,46,0.55)';
    ctx.fillRect(0, top, W, bottom - top);
    ctx.save();
    ctx.strokeStyle = 'rgba(127,215,255,0.18)';
    ctx.lineWidth = 2;
    ctx.setLineDash([30, 36]);
    ctx.lineDashOffset = -R.scroll;
    for (let i = 1; i < RACE_LANE_FRACS.length - 1; i++) {
      const y = H * RACE_LANE_FRACS[i];
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.setLineDash([]);
    // Flechas de pista que avanzan hacia la izquierda.
    const arrowGap = 260;
    const arrowShift = R.scroll % arrowGap;
    ctx.strokeStyle = 'rgba(255,211,77,0.16)';
    ctx.lineWidth = 3;
    for (let x = W + arrowGap - arrowShift; x > -80; x -= arrowGap) {
      for (let i = 0; i < RACE_LANE_FRACS.length; i++) {
        const y = H * RACE_LANE_FRACS[i] + 50;
        if (y > bottom - 18) continue;
        ctx.beginPath();
        ctx.moveTo(x + 20, y - 10); ctx.lineTo(x, y); ctx.lineTo(x + 20, y + 10);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Balizas luminosas en los bordes superior e inferior de la pista.
    const postGap = 190;
    const postShift = R.scroll % postGap;
    for (let x = postGap - postShift; x > -postGap; x -= postGap) {
      ctx.save();
      ctx.fillStyle = 'rgba(57,216,255,0.65)';
      ctx.fillRect(x - 3, top - 9, 6, 14);
      ctx.fillRect(x - 3, bottom - 5, 6, 14);
      ctx.fillStyle = 'rgba(255,95,200,0.5)';
      ctx.fillRect(x - 12, top - 2, 24, 3);
      ctx.fillRect(x - 12, bottom - 1, 24, 3);
      ctx.restore();
    }
    // Raíles neón.
    ctx.save();
    ctx.strokeStyle = '#39d8ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(W, top); ctx.stroke();
    ctx.strokeStyle = '#ff5fc8';
    ctx.beginPath(); ctx.moveTo(0, bottom); ctx.lineTo(W, bottom); ctx.stroke();
    ctx.restore();

    // Lineas de velocidad: mas largas y visibles cuanto mas rapida va la nave.
    if (R.countdown <= 0 && !R.finishing) {
      ctx.save();
      ctx.strokeStyle = 'rgba(210,240,255,0.22)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 18; i++) {
        const span = W + 300;
        let x = (i * 173 - R.scroll * (1.25 + (i % 3) * 0.25)) % span;
        if (x < 0) x += span;
        const y = 40 + (i * 89 + t * 20) % (H - 80);
        const len = 24 + R.speed * 34 + (i % 4) * 10;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len, y); ctx.stroke();
      }
      ctx.restore();
    }

    // Meta: bandas de cuadros mientras se cruza la linea de llegada.
    if (R.finishing) {
      ctx.save();
      const band = 26;
      for (let x = -((t * 260) % (band * 2)); x < W; x += band) {
        const parity = Math.floor((x + t * 260) / band) % 2;
        ctx.fillStyle = parity ? 'rgba(255,255,255,0.85)' : 'rgba(20,20,35,0.85)';
        ctx.fillRect(x, top - 14, band, 14);
        ctx.fillRect(x, bottom, band, 14);
      }
      ctx.restore();
    }
  }

  // Fase 3: guarida del jefe con nebulosa roja, luna y restos de naves piratas.
  function drawBossBackdrop(ctx, api) {
    const W = api.W; const H = api.H; const t = L.t;
    ctx.clearRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#12051f');
    grad.addColorStop(0.55, '#2a0a20');
    grad.addColorStop(1, '#12060f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Luna gigante de fondo.
    const moonX = W * 0.78; const moonY = H * 0.34;
    const moonGrad = ctx.createRadialGradient(moonX - 30, moonY - 30, 10, moonX, moonY, 150);
    moonGrad.addColorStop(0, 'rgba(255,205,165,0.28)');
    moonGrad.addColorStop(0.6, 'rgba(190,110,120,0.14)');
    moonGrad.addColorStop(1, 'rgba(60,20,50,0)');
    ctx.fillStyle = moonGrad;
    ctx.beginPath(); ctx.arc(moonX, moonY, 150, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,190,0.08)';
    ctx.beginPath(); ctx.arc(moonX, moonY, 95, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(moonX - 50 + i * 25, moonY - 20 + (i % 2) * 38, 9 + (i % 3) * 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Estrellas tenues.
    ctx.fillStyle = 'rgba(255,220,235,0.45)';
    for (let i = 0; i < 55; i++) {
      const x = (i * 113) % W;
      const y = (i * 71) % H;
      ctx.fillRect(x, y, 2, 2);
    }
    // Brasas ascendentes.
    for (let i = 0; i < 28; i++) {
      const bx = (i * 149 + Math.sin(t * 0.4 + i) * 22 + W) % W;
      const by = H - ((i * 67 + t * (14 + (i % 5) * 4)) % (H + 40)) + 20;
      ctx.fillStyle = `rgba(255,${120 + (i % 4) * 25},70,${0.25 + (i % 3) * 0.12})`;
      ctx.beginPath(); ctx.arc(bx, by, 1.5 + (i % 3) * 0.8, 0, Math.PI * 2); ctx.fill();
    }

    // Siluetas de restos de naves y mastiles en el borde inferior.
    ctx.fillStyle = 'rgba(8,3,12,0.85)';
    ctx.beginPath();
    ctx.moveTo(0, H); ctx.lineTo(0, H - 46); ctx.lineTo(90, H - 34); ctx.lineTo(160, H - 58);
    ctx.lineTo(220, H - 36); ctx.lineTo(300, H - 28); ctx.lineTo(360, H); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(W, H); ctx.lineTo(W, H - 54); ctx.lineTo(W - 110, H - 38); ctx.lineTo(W - 190, H - 66);
    ctx.lineTo(W - 280, H - 34); ctx.lineTo(W - 340, H); ctx.closePath(); ctx.fill();
    // Mastil inclinado.
    ctx.strokeStyle = 'rgba(8,3,12,0.9)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(118, H - 44); ctx.lineTo(146, H - 128); ctx.lineTo(184, H - 100); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(W - 150, H - 42); ctx.lineTo(W - 122, H - 132); ctx.lineTo(W - 76, H - 108); ctx.stroke();
  }

  function background(ctx, api) {
    if (L.zone === 2) drawRaceBackdrop(ctx, api);
    else if (L.zone === 3) drawBossBackdrop(ctx, api);
    else drawSpaceBackdrop(ctx, api);
  }

  // --- Dibujo de la carrera ---
  function drawRaceGate(ctx, api, h) {
    const top = h.gapY - h.gapH / 2;
    const bottom = h.gapY + h.gapH / 2;
    const left = h.x - h.w / 2;
    const y0 = 34; const y1 = api.H - 34;
    ctx.save();
    const sections = [[y0, top], [bottom, y1]];
    for (const [from, to] of sections) {
      if (to <= from) continue;
      const g = ctx.createLinearGradient(left, 0, left + h.w, 0);
      g.addColorStop(0, 'rgba(255,70,120,0.25)');
      g.addColorStop(0.5, 'rgba(255,123,156,0.62)');
      g.addColorStop(1, 'rgba(255,70,120,0.25)');
      ctx.fillStyle = g;
      ctx.fillRect(left, from, h.w, to - from);
      ctx.strokeStyle = 'rgba(255,196,214,0.85)'; ctx.lineWidth = 2;
      ctx.strokeRect(left, from, h.w, to - from);
      // Franjas de peligro diagonales.
      ctx.save();
      ctx.beginPath(); ctx.rect(left, from, h.w, to - from); ctx.clip();
      ctx.strokeStyle = 'rgba(40,8,30,0.4)'; ctx.lineWidth = 5;
      for (let y = from - h.w; y < to + h.w; y += 18) {
        ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(left + h.w, y + h.w); ctx.stroke();
      }
      ctx.restore();
    }
    // Bordes luminosos que enmarcan el hueco seguro.
    ctx.fillStyle = '#ffe1ea';
    ctx.fillRect(left - 5, top - 3, h.w + 10, 4);
    ctx.fillRect(left - 5, bottom - 1, h.w + 10, 4);
    ctx.fillStyle = 'rgba(127,232,255,0.85)';
    for (let i = 0; i < 3; i++) {
      const cy = top + 24 + i * 22;
      if (cy > bottom - 24) break;
      ctx.beginPath();
      ctx.moveTo(h.x + 7, cy - 6); ctx.lineTo(h.x - 5, cy); ctx.lineTo(h.x + 7, cy + 6);
      ctx.strokeStyle = 'rgba(127,232,255,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
  }

  function drawRaceHazard(ctx, api, h) {
    if (h.kind === 'gate') { drawRaceGate(ctx, api, h); return; }
    if (h.kind === 'rock') {
      ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.rot || 0);
      ctx.strokeStyle = '#e7d2b2'; ctx.fillStyle = '#806d5c'; ctx.lineWidth = 2;
      ctx.beginPath();
      const spikes = 8;
      for (let i = 0; i < spikes; i++) {
        const ang = (i / spikes) * Math.PI * 2;
        const rad = h.r * (0.78 + (i % 2) * 0.24);
        const px = Math.cos(ang) * rad; const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(50,38,30,0.5)';
      ctx.beginPath(); ctx.arc(-h.r * 0.25, -h.r * 0.2, h.r * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(h.r * 0.3, h.r * 0.15, h.r * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }
    // Mina espacial destructible con pulso luminoso.
    const pulse = 0.5 + 0.5 * Math.sin(L.t * 12 + h.phase);
    ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.rot || 0);
    ctx.strokeStyle = `rgba(255,110,170,${0.45 + pulse * 0.4})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, h.r + 8 + pulse * 3, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ff5f9e';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * h.r * 0.7, Math.sin(a) * h.r * 0.7);
      ctx.lineTo(Math.cos(a) * (h.r + 7), Math.sin(a) * (h.r + 7));
      ctx.lineTo(Math.cos(a + 0.35) * h.r * 0.7, Math.sin(a + 0.35) * h.r * 0.7);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#7b1740'; ctx.beginPath(); ctx.arc(0, 0, h.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd0e2'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = pulse > 0.5 ? '#fff0f6' : '#ff8fbd';
    ctx.beginPath(); ctx.arc(0, 0, h.r * 0.32, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawRaceRacer(ctx, r) {
    ctx.save(); ctx.translate(r.x, r.y);
    // Llama del propulsor (mira hacia la izquierda, avanza hacia la nave).
    const flame = 7 + Math.sin(L.t * 24 + r.phase) * 3;
    ctx.fillStyle = 'rgba(255,170,80,0.8)';
    ctx.beginPath(); ctx.moveTo(r.r * 0.6, -5); ctx.lineTo(r.r + flame, 0); ctx.lineTo(r.r * 0.6, 5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff8f6b';
    ctx.beginPath();
    ctx.moveTo(-r.r - 7, 0); ctx.lineTo(r.r, -r.r * 0.85); ctx.lineTo(r.r * 0.35, 0); ctx.lineTo(r.r, r.r * 0.85);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd2c2'; ctx.fillRect(-2, -4, 11, 8);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(-r.r * 0.42, 0, 4, 0, Math.PI * 2); ctx.stroke();
    // Vida de la nave rival si ya recibio dano.
    if (r.hp < r.maxHp) {
      const w = 32;
      ctx.fillStyle = 'rgba(15,10,25,0.8)'; ctx.fillRect(-w / 2, -r.r - 14, w, 4);
      ctx.fillStyle = '#ffd34d'; ctx.fillRect(-w / 2, -r.r - 14, w * Math.max(0, r.hp / r.maxHp), 4);
    }
    ctx.restore();
  }

  function drawRace(ctx, api) {
    const R = L.race;
    for (const h of R.hazards) drawRaceHazard(ctx, api, h);
    for (const r of R.racers) drawRaceRacer(ctx, r);

    // Cuenta atras centrada al empezar la carrera.
    if (R.countdown > 0 && R.active) {
      const n = Math.max(1, Math.ceil(R.countdown - 0.2));
      const frac = R.countdown - Math.floor(R.countdown);
      const scale = 1 + frac * 0.25;
      ctx.save();
      ctx.translate(api.W / 2, api.H * 0.42);
      ctx.scale(scale, scale);
      ctx.textAlign = 'center';
      ctx.font = 'bold 72px Arial';
      ctx.fillStyle = '#7fe8ff';
      ctx.fillText(String(Math.min(3, n)), 0, 0);
      ctx.font = '16px Arial'; ctx.fillStyle = '#d7efff';
      ctx.fillText('Preparate: muevete con W/A/S/D o el mouse', 0, 38);
      ctx.restore();
    }

    if (R.active) {
      const W = api.W;
      const x = W - 276; const y = 22; const barW = 248; const barH = 12;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.font = 'bold 13px Arial'; ctx.fillStyle = '#7fe8ff';
      ctx.fillText('FASE 2/3 · CARRERA ESPACIAL', x, y);
      ctx.fillStyle = 'rgba(10,16,36,0.8)'; ctx.fillRect(x, y + 8, barW, barH);
      ctx.fillStyle = '#7fe8ff';
      ctx.fillRect(x, y + 8, barW * Math.max(0, Math.min(1, R.progress)), barH);
      ctx.strokeStyle = '#bdefff'; ctx.lineWidth = 1; ctx.strokeRect(x, y + 8, barW, barH);
      ctx.font = '13px Arial'; ctx.fillStyle = '#e8eefc';
      ctx.fillText(`Meta: ${Math.floor(R.progress * 100)}%`, x, y + 40);
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(300 * R.speed)} km/h`, x + barW, y + 40);
      ctx.restore();
    }
  }

  // Cartel central de cambio de fase / meta (se desvanece al final).
  function drawPhaseBanner(ctx, api) {
    if (L.bannerTimer <= 0 || !L.bannerTitle) return;
    const fade = Math.min(1, L.bannerTimer / 0.45);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.textAlign = 'center';
    ctx.font = 'bold 28px Arial';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(L.bannerTitle, api.W / 2, api.H * 0.31);
    if (L.bannerSub) {
      ctx.font = '16px Arial';
      ctx.fillStyle = '#ffe9a6';
      ctx.fillText(L.bannerSub, api.W / 2, api.H * 0.31 + 30);
    }
    ctx.restore();
  }

  // Indicador fijo de la fase del nivel (arriba a la derecha).
  function drawPhaseTag(ctx, api) {
    const labels = {
      1: 'FASE 1/3 · CINTURON PIRATA',
      2: 'FASE 2/3 · GRAN CARRERA ESPACIAL',
      3: 'FASE 3/3 · GUARIDA DEL TITAN',
    };
    ctx.save();
    ctx.textAlign = 'right';
    ctx.font = 'bold 13px Arial';
    ctx.fillStyle = L.zone === 3 ? 'rgba(255,190,170,0.85)' : 'rgba(127,232,255,0.85)';
    ctx.fillText(labels[L.zone] || '', api.W - 16, 28);
    ctx.restore();
  }

  function draw(ctx, api) {
    const W = api.W; const H = api.H;

    // Fase 2: solo se dibujan los elementos de la carrera y su HUD.
    if (L.zone === 2) {
      drawRace(ctx, api);
      drawPhaseBanner(ctx, api);
      return;
    }
    drawPhaseTag(ctx, api);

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
    drawPhaseBanner(ctx, api);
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
    melee,
    draw,
    background,
    drawRobot: drawSpaceRobot,
    getPlayerRules,
    // Al llegar al puntaje configurado se entra en la Fase 2 (la carrera).
    // El jefe (Fase 3) aparece al cruzar la meta, no por puntaje.
    onScore(api) {
      const state = api.state;
      if (L.zone === 1 && !L.pendingRace && !state.boss && !state.win && state.score >= api.CONFIG.BOSS_SCORE) {
        // No se cambia de fase aqui: addScore puede ejecutarse dentro de las
        // colisiones, y enterRace vacia asteroides/satelites/gusanos/naves.
        // El update lo procesa al inicio del siguiente frame.
        L.pendingRace = true;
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
