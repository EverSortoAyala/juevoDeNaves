/*
  Nivel 2 - Marino Espacial
  Script de nivel registrado en window.GameLevels.
  El nivel tiene 3 fases con escenario propio:
    Fase 1 (zone 1): arrecife marino con tiburones, peces espada, pulpos, orcas,
      peces con canon y muchas medusas (explotan al tocarlas o a tiros).
    Fase 2 (zone 2): Corriente Abisal; carrera submarina de esquiva con corriente
      que empuja la nave, arrecifes con huecos, minas, medusas y morenas rivales.
    Fase 3 (zone 3): fosa del Leviatan con el jefe en 2 formas, fusion (barra Robot
      de 8000), jefe fusionado y submarinos que lanzan misiles.
  Adorno de la Fase 1: nave hundida en el fondo marino.
*/
(() => {
  'use strict';

  const registry = (window.GameLevels = window.GameLevels || { list: [], register(def) { this.list.push(def); } });

  // Ajustes del nivel (valores faciles de afinar).
  const GRAB_DURATION = 3.0;      // segundos que dura el agarre/ralentizacion del pulpo
  const GRAB_SLOW_FACTOR = 0.5;   // velocidad del jugador mientras esta agarrado
  const SHARK_CHARGE_SPEED = 520;
  const SHARK_TELEGRAPH = 0.55;
  const SHARK_CHARGE_TIME = 0.68;
  // Pez espada: embestida mas rapida y larga que la del tiburon.
  const SWORD_HP = 65;
  const SWORD_SCORE = 25;
  const SWORD_CONTACT_DMG = 35;
  const SWORD_CHARGE_SPEED = 620;
  const SWORD_TELEGRAPH = 0.45;
  const SWORD_CHARGE_TIME = 0.85;
  const ORCA_BASE_SPEED = 100;
  const ORCA_MAX_SPEED = 240;
  // Medusas espaciales: muchas a la vez; explotan al tocarlas o al recibir disparos.
  // Topes aumentados para llenar antes la barra Robot de 8000.
  const JELLY_MAX = 16;
  const JELLY_MAX_FUSION = 20;
  const JELLY_MAX_BOSS = 7;
  const JELLY_HP = 20;
  const JELLY_SCORE = 5;
  const JELLY_CONTACT_DMG = 35;
  const JELLY_BLAST_RADIUS = 75;
  const JELLY_BLAST_TIME = 0.35;
  // Pez con canon en la espalda: esquiva balas cercanas y contraataca.
  const FISH_HP = 70;
  const FISH_SCORE = 20;
  const FISH_CONTACT_DMG = 25;
  const FISH_DODGE_RADIUS = 130;
  const FISH_DODGE_SPEED = 330;
  const FISH_DODGE_COOLDOWN = 0.8;
  // Submarino que acompana a cada fase del jefe y lanza misiles.
  const SUB_HP = 140;
  const SUB_SCORE = 40;
  const SUB_CONTACT_DMG = 40;
  const SUB_MISSILE_INTERVAL = 3.0;
  const MISSILE_SPEED = 230;
  const MISSILE_DMG = 45;
  const MISSILE_LIFE = 5.5;
  // Fase de fusion y jefe final del nivel.
  const FUSION_MERGE_TIME = 1.8;
  const FUSION_BOSS_HP_MULT = 1.4;    // 1.4 * BOSS_MAX_HP = 2800
  const FUSION_BOSS_SCORE = 600;
  const FUSION_BOSS_CONTACT_DMG = 85;

  // --- Corriente Abisal (Fase 2) ---
  const ABYSS_TARGET = 17500;          // distancia total; dura unos 40-45 s
  const ABYSS_SCROLL_BASE = 325;
  const ABYSS_SPEED_RAMP = 0.65;       // +65% de velocidad al llegar a la meta
  const ABYSS_LANE_FRACS = [0.17, 0.335, 0.5, 0.665, 0.83];
  const ABYSS_COUNTDOWN = 3.2;
  const ABYSS_FINISH_TIME = 2.2;
  const ABYSS_CURRENT_FORCE = 82;      // empuje vertical de la corriente (px/s)
  const ABYSS_TOPIC = 'FASE 2 - CORRIENTE ABISAL';

  function makeAbyssRaceState() {
    return {
      active: false,
      countdown: 0,
      distance: 0,
      progress: 0,
      speed: 1,
      scroll: 0,
      elapsed: 0,
      current: 0,
      hazards: [],
      racers: [],
      timers: { wave: 0.8, racer: 2.4 },
      wave: 0,
      lastGapLane: 2,
      finishing: false,
      finishTimer: 0,
    };
  }

  // Estado interno del nivel (se reinicia en cada partida).
  let L = null;

  function reset() {
    L = {
      mobs: [],
      tentacles: [],
      missiles: [],
      blasts: [],
      timers: { shark: 2.0, sword: 4.5, octopus: 4.0, orca: 6.0, jelly: 0.6, fish: 5.0 },
      grab: null,
      t: 0,
      // Fases del nivel: 1 = arrecife, 2 = Corriente Abisal, 3 = jefe/fusion.
      zone: 1,
      // enemies -> boss -> fusion (oleadas) -> merging (animacion) -> finalBoss
      stage: 'enemies',
      // La carrera se inicia al comienzo del siguiente update para no vaciar
      // los arreglos del nivel en medio de un bucle de colisiones.
      pendingRace: false,
      bannerTimer: 0,
      phaseBannerTimer: 0,
      phaseBannerTitle: '',
      phaseBannerSub: '',
      race: makeAbyssRaceState(),
      mergeTimer: 0,
      fusionCore: null,
    };
  }

  function showPhaseBanner(title, sub, time = 3.0) {
    L.phaseBannerTitle = title;
    L.phaseBannerSub = sub || '';
    L.phaseBannerTimer = time;
  }

  function abyssLaneY(api, lane) {
    const n = ABYSS_LANE_FRACS.length;
    return api.H * ABYSS_LANE_FRACS[Math.max(0, Math.min(n - 1, lane))];
  }

  const countKind = (kind) => L.mobs.reduce((n, m) => n + (m.kind === kind ? 1 : 0), 0);

  // --- Spawns de animales marinos ---
  function spawnShark(api) {
    const mul = api.enemySpeedMul();
    L.mobs.push({
      kind: 'shark', x: api.W + 60, y: api.rand(70, api.H - 70),
      vx: -90 * mul, vy: api.rand(-20, 20), angle: Math.PI,
      r: 26, hp: 50, score: 15, contactDmg: 32, contactCd: 0,
      mode: 'approach', modeT: 0, cooldown: api.rand(1.2, 2.2), hitColor: '#bfe9ff',
    });
  }

  function spawnSwordfish(api) {
    const mul = api.enemySpeedMul();
    L.mobs.push({
      kind: 'swordfish', x: api.W + 70, y: api.rand(70, api.H - 70),
      vx: -100 * mul, vy: api.rand(-20, 20), angle: Math.PI,
      r: 28, hp: SWORD_HP, score: SWORD_SCORE, contactDmg: SWORD_CONTACT_DMG, contactCd: 0,
      mode: 'approach', modeT: 0, cooldown: api.rand(1.0, 2.0), hitColor: '#9fe6ff',
    });
  }

  function spawnOctopus(api) {
    const y = api.rand(110, api.H - 110);
    L.mobs.push({
      kind: 'octopus', x: api.W + 50, y, baseY: y,
      anchorX: api.W - 140, bob: api.rand(0, Math.PI * 2),
      r: 24, hp: 60, score: 15, contactDmg: 20, contactCd: 0,
      tentacleCd: api.rand(1.2, 2.0), hitColor: '#d7a8ff',
    });
  }

  function spawnOrca(api) {
    const mul = api.enemySpeedMul();
    L.mobs.push({
      kind: 'orca', x: api.W + 70, y: api.rand(90, api.H - 90),
      vx: -ORCA_BASE_SPEED * mul, vy: 0, angle: Math.PI,
      r: 32, hp: 90, score: 20, contactDmg: 40, contactCd: 0,
      t: 0, hitColor: '#a9c7e8',
    });
  }

  function spawnJelly(api) {
    const mul = api.enemySpeedMul();
    const y = api.rand(60, api.H - 60);
    L.mobs.push({
      kind: 'jelly', x: api.W + 40, y, baseY: y,
      vx: -api.rand(38, 62) * mul, vy: 0,
      r: 20, hp: JELLY_HP, score: JELLY_SCORE, contactDmg: JELLY_CONTACT_DMG, contactCd: 0,
      bob: api.rand(0, Math.PI * 2), hitColor: '#ffb3f0',
    });
  }

  function spawnFish(api) {
    const mul = api.enemySpeedMul();
    const y = api.rand(90, api.H - 90);
    L.mobs.push({
      kind: 'fish', x: api.W + 60, y, baseY: y,
      vx: -80 * mul, vy: 0,
      r: 24, hp: FISH_HP, score: FISH_SCORE, contactDmg: FISH_CONTACT_DMG, contactCd: 0,
      t: api.rand(0, Math.PI * 2), fireCooldown: api.rand(1.6, 2.4),
      dodgeCd: 0, hitColor: '#ffd08a',
    });
  }

  // Submarino aliado del jefe: aparece con cada fase y dispara misiles.
  function spawnSubmarine(api) {
    const mul = api.enemySpeedMul();
    L.mobs.push({
      kind: 'submarine', x: 150, y: api.H - 120,
      vx: 28 * mul, vy: 0, r: 44,
      hp: SUB_HP, maxHp: SUB_HP, score: SUB_SCORE, contactDmg: SUB_CONTACT_DMG, contactCd: 0,
      t: 0, missileCd: 1.6, hitColor: '#ffcf7a',
    });
  }

  // --- Fase 2: Corriente Abisal ---
  // Carrera submarina con identidad propia: la corriente empuja la nave hacia
  // arriba/abajo, hay arrecifes con huecos, erizos, medusas y morenas rivales.
  function enterAbyssRace(api) {
    const p = api.state.player;
    L.zone = 2;
    L.stage = 'race';
    releaseGrab(api);
    L.mobs = []; L.tentacles = []; L.missiles = []; L.blasts = [];
    if (p) p.slowTimer = 0; p.slowFactor = 1;
    api.state.enemyBullets = [];
    L.race = makeAbyssRaceState();
    L.race.active = true;
    L.race.countdown = ABYSS_COUNTDOWN;
    L.race.timers.wave = 1.0;
    L.race.timers.racer = 2.6;
    if (p) {
      p.x = api.W * 0.24;
      p.y = api.H * 0.5;
      p.invuln = Math.max(p.invuln || 0, ABYSS_COUNTDOWN + 0.8);
    }
    showPhaseBanner(ABYSS_TOPIC, 'La corriente empuja: muevete, dispara y llega a la meta', 3.2);
  }

  function startAbyssBossZone(api) {
    const p = api.state.player;
    L.zone = 3;
    L.race.active = false;
    L.race.hazards = []; L.race.racers = [];
    api.state.enemyBullets = [];
    L.stage = 'boss';
    if (p) p.invuln = Math.max(p.invuln || 0, 1.8);
    showPhaseBanner('FASE 3 - FOSA DEL LEVIATAN', 'Derrota al guardian marino', 2.8);
    spawnBoss(api);
  }

  function spawnAbyssUrchin(api, lane, offsetX) {
    const y = abyssLaneY(api, lane);
    L.race.hazards.push({
      kind: 'urchin', x: api.W + 70 + offsetX, baseY: y, y, r: api.rand(20, 24),
      amp: api.rand(28, 42), freq: api.rand(1.3, 2.1), phase: api.rand(0, Math.PI * 2),
      t: 0, rot: 0, vr: api.rand(-2.0, 2.0), contactDmg: 27, destructible: false,
    });
  }

  function spawnAbyssJelly(api, y, offsetX, extraAmp = 0) {
    L.race.hazards.push({
      kind: 'jelly', x: api.W + 70 + offsetX, baseY: y, y, r: 18,
      amp: 46 + extraAmp, freq: api.rand(1.7, 2.3), phase: api.rand(0, Math.PI * 2),
      t: 0, rot: 0, vr: 0, hp: 20, maxHp: 20, contactDmg: 26, score: 5,
      destructible: true, drop: true,
    });
  }

  function spawnAbyssMoray(api) {
    const mul = api.enemySpeedMul();
    const y = api.rand(api.H * 0.14, api.H * 0.86);
    L.race.racers.push({
      kind: 'moray', x: api.W + 95, baseY: y, y, r: 22,
      hp: 55, maxHp: 55, score: 10, contactDmg: 32,
      amp: api.rand(32, 62), freq: api.rand(1.3, 2.0), phase: api.rand(0, Math.PI * 2),
      t: 0, fireCooldown: api.rand(1.0, 1.7), speedBonus: 20 * mul,
    });
  }

  function spawnAbyssWave(api) {
    const R = L.race;
    const lanes = ABYSS_LANE_FRACS.length;
    R.wave++;
    // El hueco del arrecife se mueve como maximo un carril por oleada.
    const step = Math.floor(api.rand(0, 3)) - 1;
    const gapLane = api.clamp(R.lastGapLane + step, 0, lanes - 1);
    R.lastGapLane = gapLane;
    const gapY = abyssLaneY(api, gapLane);
    R.hazards.push({
      kind: 'reef', x: api.W + 70, baseY: gapY, gapY, gapH: 200, w: 30,
      amp: api.rand(22, 34), freq: api.rand(1.0, 1.5), phase: api.rand(0, Math.PI * 2),
      t: 0, contactDmg: 32,
    });
    // Erizos marinos en carriles alejados del hueco seguro.
    const farLanes = [];
    for (let l = 0; l < lanes; l++) if (Math.abs(l - gapLane) >= 2) farLanes.push(l);
    if (farLanes.length) {
      const first = farLanes[Math.floor(api.rand(0, farLanes.length))];
      spawnAbyssUrchin(api, first, 185);
      if (farLanes.length > 1 && Math.random() < 0.7) {
        const rest = farLanes.filter((l) => l !== first);
        spawnAbyssUrchin(api, rest[Math.floor(api.rand(0, rest.length))], 255);
      }
    }
    // Medusa dentro del hueco: se destruye de un disparo o se esquiva.
    spawnAbyssJelly(api, gapY + api.rand(-16, 16), 315);
    // Medusa extra oscilante fuera del hueco.
    if (R.wave % 2 === 0) {
      const otherLanes = [];
      for (let l = 0; l < lanes; l++) if (l !== gapLane) otherLanes.push(l);
      const l = otherLanes[Math.floor(api.rand(0, otherLanes.length))];
      spawnAbyssJelly(api, abyssLaneY(api, l), 380, 18);
    }
    // Morenas rivales: nadan contra la corriente, disparan y dan puntos.
    if (R.wave % 3 === 0 && R.racers.length < 3) spawnAbyssMoray(api);
  }

  function getAbyssTrack(api) {
    return { top: api.H * 0.085, bottom: api.H * 0.915 };
  }

  function finishAbyssRace(api) {
    const R = L.race;
    const p = api.state.player;
    R.finishing = true;
    R.finishTimer = ABYSS_FINISH_TIME;
    R.distance = ABYSS_TARGET;
    R.progress = 1;
    R.current = 0;
    R.hazards = []; R.racers = [];
    api.state.enemyBullets = [];
    if (p) p.invuln = Math.max(p.invuln || 0, ABYSS_FINISH_TIME + 1.6);
    showPhaseBanner('¡META!', 'La fosa del Leviatan esta al frente', ABYSS_FINISH_TIME);
    api.spawnParticleBurst(api.W * 0.62, api.H * 0.5, '#7fffe0', 30);
    api.spawnParticleBurst(api.W * 0.62, api.H * 0.5, '#ff8fe0', 22);
  }

  function updateAbyssRace(dt, api) {
    const R = L.race;
    const W = api.W;
    const track = getAbyssTrack(api);
    const p = api.state.player;
    if (!R.active) return;

    if (R.finishing) {
      R.finishTimer -= dt;
      R.scroll += 360 * dt;
      if (R.finishTimer <= 0) startAbyssBossZone(api);
      return;
    }
    if (R.countdown > 0) {
      R.countdown = Math.max(0, R.countdown - dt);
      R.scroll += 80 * dt;
      R.current = 0;
      return;
    }

    R.elapsed += dt;
    R.speed = 1 + ABYSS_SPEED_RAMP * R.progress;
    const worldSpeed = ABYSS_SCROLL_BASE * R.speed;
    R.scroll += worldSpeed * dt;
    R.distance = Math.min(ABYSS_TARGET, R.distance + worldSpeed * dt);
    R.progress = Math.min(1, R.distance / ABYSS_TARGET);
    if (R.distance >= ABYSS_TARGET) { finishAbyssRace(api); return; }

    // Corriente abisal: empuje vertical que cambia de sentido y crece con la velocidad.
    R.current = Math.sin(R.elapsed * 0.85) * ABYSS_CURRENT_FORCE * (0.55 + 0.45 * R.progress);
    if (p && p.exploding <= 0) {
      p.y = api.clamp(p.y + R.current * dt, track.top, track.bottom);
    }

    // Oleadas de obstaculos cada vez mas seguidas.
    R.timers.wave -= dt;
    if (R.timers.wave <= 0 && R.hazards.length < 24) {
      spawnAbyssWave(api);
      R.timers.wave = Math.max(0.7, api.rand(0.98, 1.18) - 0.22 * R.progress);
    }
    R.timers.racer -= dt;
    if (R.timers.racer <= 0 && R.racers.length < 3) {
      spawnAbyssMoray(api);
      R.timers.racer = Math.max(1.6, api.rand(2.4, 3.4) - 0.5 * R.progress);
    }

    for (const h of R.hazards) {
      h.t += dt;
      h.x -= worldSpeed * dt;
      const offset = Math.sin(h.t * h.freq + h.phase) * h.amp;
      if (h.kind === 'reef') h.gapY = h.baseY + offset;
      else {
        h.y = api.clamp(h.baseY + offset, track.top + 12, track.bottom - 12);
        h.rot = (h.rot || 0) + (h.vr || 0) * dt;
      }
    }
    R.hazards = R.hazards.filter((h) => h.x > -140 && !h.dead);

    for (const r of R.racers) {
      r.t += dt;
      r.x -= (worldSpeed + r.speedBonus) * dt;
      r.y = api.clamp(r.baseY + Math.sin(r.t * r.freq + r.phase) * r.amp, track.top + 20, track.bottom - 20);
      r.fireCooldown -= dt;
      if (r.fireCooldown <= 0 && r.x < W - 20 && r.x > W * 0.5) {
        api.shootEnemy(r, 190, 14);
        r.fireCooldown = api.rand(1.4, 2.2);
      }
    }
    R.racers = R.racers.filter((r) => r.x > -100 && !r.dead);
  }

  function abyssCircleRectHit(px, py, pr, rx, ry, rw, rh) {
    const nx = Math.max(rx, Math.min(px, rx + rw));
    const ny = Math.max(ry, Math.min(py, ry + rh));
    const dx = px - nx; const dy = py - ny;
    return dx * dx + dy * dy < pr * pr;
  }

  function abyssHazardHitsPlayer(api, h, p) {
    if (h.kind === 'reef') {
      const top = h.gapY - h.gapH / 2;
      const bottom = h.gapY + h.gapH / 2;
      return abyssCircleRectHit(p.x, p.y, p.r, h.x - h.w / 2, -40, h.w, top + 40) ||
        abyssCircleRectHit(p.x, p.y, p.r, h.x - h.w / 2, bottom, h.w, api.H - bottom + 40);
    }
    return api.dist(p, h) < p.r + (h.r || 18);
  }

  function abyssHazardHitsBullet(api, h, b) {
    if (h.kind === 'reef') {
      const top = h.gapY - h.gapH / 2;
      const bottom = h.gapY + h.gapH / 2;
      return abyssCircleRectHit(b.x, b.y, b.r, h.x - h.w / 2, -40, h.w, top + 40) ||
        abyssCircleRectHit(b.x, b.y, b.r, h.x - h.w / 2, bottom, h.w, api.H - bottom + 40);
    }
    return api.dist(h, b) < (h.r || 18) + b.r;
  }

  function abyssHazardColor(h) {
    if (h.kind === 'reef') return '#ff9f7a';
    if (h.kind === 'urchin') return '#b18cff';
    return '#ff8fe0';
  }

  function abyssRaceCollisions(api) {
    const state = api.state;
    const p = state.player;
    const R = L.race;
    if (!p || p.exploding > 0 || !R.active || R.finishing) return;

    // Balas del jugador vs obstaculos: arrecifes y erizos bloquean el disparo;
    // las medusas reciben dano y sueltan puntos/poderes.
    for (let i = R.hazards.length - 1; i >= 0; i--) {
      const h = R.hazards[i];
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        if (!abyssHazardHitsBullet(api, h, b)) continue;
        state.bullets.splice(j, 1);
        api.spawnParticleBurst(b.x, b.y, abyssHazardColor(h), 4);
        if (h.destructible) {
          h.hp -= b.dmg;
          if (h.hp <= 0) {
            api.spawnParticleBurst(h.x, h.y, abyssHazardColor(h), 16);
            if (h.score) { api.addScore(h.score); api.maybeDrop(h.x, h.y); }
            R.hazards.splice(i, 1);
          }
        }
        break;
      }
    }

    // Balas del jugador vs morenas rivales.
    for (let i = R.racers.length - 1; i >= 0; i--) {
      const r = R.racers[i];
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        if (api.dist(r, b) >= r.r + b.r) continue;
        state.bullets.splice(j, 1);
        r.hp -= b.dmg;
        api.spawnParticleBurst(b.x, b.y, '#9ff0d0', 5);
        if (r.hp <= 0) {
          api.spawnParticleBurst(r.x, r.y, '#7fffe0', 18);
          api.addScore(r.score);
          api.maybeDrop(r.x, r.y);
          R.racers.splice(i, 1);
        }
        break;
      }
    }

    // Contacto de la nave con obstaculos.
    for (let i = R.hazards.length - 1; i >= 0; i--) {
      const h = R.hazards[i];
      if (!abyssHazardHitsPlayer(api, h, p)) continue;
      api.spawnParticleBurst(h.x, h.y, abyssHazardColor(h), 14);
      api.damagePlayer(h.contactDmg || 26);
      R.hazards.splice(i, 1);
    }

    // Contacto con morenas rivales.
    for (let i = R.racers.length - 1; i >= 0; i--) {
      const r = R.racers[i];
      if (api.dist(p, r) >= p.r + r.r) continue;
      api.spawnParticleBurst(r.x, r.y, '#7fffe0', 16);
      api.damagePlayer(r.contactDmg || 32);
      R.racers.splice(i, 1);
    }
  }

  // Reglas de movimiento de la carrera: sin envolvimiento, limites de pista
  // y nave mirando hacia la meta. En las demas fases manda el motor normal.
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

  // --- Jefe Nivel 2 ---
  function spawnBoss(api) {
    const W = api.W; const H = api.H;
    api.state.boss = {
      type: 'penguin', phase: 1, maxPhase: 3,
      name: 'Pingüino con Parche y Bigote',
      x: W + 130, y: H / 2, vx: -60, vy: 52, r: 52,
      hp: api.CONFIG.BOSS_MAX_HP, maxHp: api.CONFIG.BOSS_MAX_HP,
      score: 250, contactDmg: 70, barColor: '#ffd34d',
      enter: true, fireCooldown: 1.2, t: 0,
      ai: { mode: 'normal', modeT: 0, slideCd: 4.5 },
    };
    // Junto al pinguino aparece un submarino que lanza misiles.
    spawnSubmarine(api);
  }

  // Fase 2: el pinguino se transforma en caballito de mar con 2 canones de agua.
  function transformBossToPhase2(api) {
    const b = api.state.boss;
    if (!b) return;
    b.phase = 2;
    b.type = 'seahorse';
    b.name = 'Caballito de Mar con 2 Cañones de Agua';
    b.x = api.W - 160;
    b.y = api.H / 2;
    b.vx = -35;
    b.vy = 62;
    b.r = 48;
    b.maxHp = Math.round(api.CONFIG.BOSS_MAX_HP * 0.9);
    b.hp = b.maxHp;
    b.score = 300;
    b.contactDmg = 80;
    b.barColor = '#4fd6ff';
    b.fireCooldown = 0.9;
    b.bubbleCd = 3.6;
    b.enter = false;
    b.ai = { mode: 'normal', modeT: 0 };
    b.t = 0;
    api.spawnParticleBurst(b.x, b.y, '#7fe8ff', 40);
    api.spawnParticleBurst(b.x, b.y, '#ffffff', 20);
    // Al salir el caballito de mar aparece un submarino nuevo.
    spawnSubmarine(api);
  }

  // --- Fase de fusion y jefe final ---
  // Al caer la forma 2 del jefe se entrega su recompensa y empiezan oleadas
  // densas que llenan la barra Robot. Al llegar a 8000 los enemigos se fusionan.
  function startFusionPhase(api) {
    const b = api.state.boss;
    const reward = b ? (b.score || 0) : 0;
    L.stage = 'fusion';
    api.state.boss = null;
    releaseGrab(api);
    L.tentacles = []; L.missiles = []; L.blasts = [];
    api.state.enemyBullets = [];
    L.bannerTimer = 3.2;
    L.mergeTimer = 0;
    L.fusionCore = null;

    // Aparicion inicial para que la fase arranque con accion.
    spawnShark(api); spawnShark(api); spawnSwordfish(api); spawnFish(api); spawnFish(api); spawnOrca(api);
    for (let i = 0; i < 5; i++) spawnJelly(api);
    L.timers.shark = 0.8; L.timers.sword = 1.2; L.timers.octopus = 1.8;
    L.timers.orca = 2.4; L.timers.jelly = 0.6; L.timers.fish = 1.1;

    if (reward > 0) api.addScore(reward);
    api.spawnParticleBurst(api.W - 180, api.H / 2, '#7fe8ff', 30);
    api.spawnParticleBurst(api.W - 180, api.H / 2, '#ff8fe0', 20);
  }

  // Los enemigos restantes son absorbidos por el nucleo de fusion.
  function beginMerging(api) {
    const cx = api.W - 180; const cy = api.H / 2;
    releaseGrab(api);
    L.stage = 'merging';
    L.mergeTimer = FUSION_MERGE_TIME;
    L.bannerTimer = 0;
    L.fusionCore = { x: cx, y: cy };
    for (const m of L.mobs) {
      const colors = { shark: '#8fd3ff', swordfish: '#9fe6ff', octopus: '#c88bff', orca: '#d9ecff', jelly: '#ff8fe0', fish: '#ffd08a', submarine: '#ffcf7a' };
      api.spawnParticleBurst(m.x, m.y, colors[m.kind] || '#d9ecff', 8);
    }
    L.mobs = []; L.tentacles = []; L.missiles = []; L.blasts = [];
    api.state.enemyBullets = [];
    api.spawnParticleBurst(cx, cy, '#7fe8ff', 36);
    api.spawnParticleBurst(cx, cy, '#ff8fe0', 24);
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
      type: 'abyssLeviathan', phase: 3, maxPhase: 3,
      name: 'Leviatán Marino Fusionado',
      x: api.W + 170, y: cy, vx: -65, vy: 50, r: 70,
      hp, maxHp: hp, score: FUSION_BOSS_SCORE, contactDmg: FUSION_BOSS_CONTACT_DMG,
      barColor: '#7fffe0', enter: true, fireCooldown: 1.2, bubbleCd: 3.2, tentacleCd: 4.2, missileCd: 5.0, t: 0,
      ai: { mode: 'final', modeT: 0 },
    };
    api.spawnParticleBurst(cx, cy, '#7fe8ff', 44);
    api.spawnParticleBurst(cx, cy, '#ff8fe0', 30);
    api.spawnParticleBurst(cx, cy, '#ffffff', 18);
  }

  // --- Update de mobs ---
  function updateShark(m, dt, api, p) {
    const mul = api.enemySpeedMul();
    m.modeT += dt;
    if (m.mode === 'approach') {
      m.cooldown -= dt;
      const ang = Math.atan2(p.y - m.y, p.x - m.x);
      const spd = 115 * mul;
      const k = Math.min(1, dt * 3);
      m.vx += (Math.cos(ang) * spd - m.vx) * k;
      m.vy += (Math.sin(ang) * spd - m.vy) * k;
      m.x += m.vx * dt; m.y += m.vy * dt;
      // Solo embiste cuando ya esta dentro del escenario.
      if (m.cooldown <= 0 && m.x < api.W - 50 && api.dist(m, p) < 360) {
        m.mode = 'telegraph'; m.modeT = 0; m.vx = 0; m.vy = 0;
      }
    } else if (m.mode === 'telegraph') {
      // Aviso antes de embestir: se queda quieto y apunta al jugador.
      if (m.modeT >= SHARK_TELEGRAPH) {
        const ang = Math.atan2(p.y - m.y, p.x - m.x);
        const spd = SHARK_CHARGE_SPEED * mul;
        m.vx = Math.cos(ang) * spd; m.vy = Math.sin(ang) * spd;
        m.mode = 'charge'; m.modeT = 0;
      }
    } else if (m.mode === 'charge') {
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.modeT >= SHARK_CHARGE_TIME) {
        m.mode = 'recover'; m.modeT = 0; m.vx *= 0.1; m.vy *= 0.1;
        m.cooldown = api.rand(1.8, 2.8);
      }
    } else { // recover
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.modeT >= 0.85) { m.mode = 'approach'; m.modeT = 0; }
    }
    if (Math.hypot(m.vx, m.vy) > 4) m.angle = Math.atan2(m.vy, m.vx);
    // Si una embestida fallida lo saca del escenario, se elimina.
    if (m.x < -160 || m.x > api.W + 160 || m.y < -160 || m.y > api.H + 160) m.remove = true;
  }

  function updateSwordfish(m, dt, api, p) {
    const mul = api.enemySpeedMul();
    m.modeT += dt;
    if (m.mode === 'approach') {
      m.cooldown -= dt;
      const ang = Math.atan2(p.y - m.y, p.x - m.x);
      const spd = 105 * mul;
      const k = Math.min(1, dt * 3);
      m.vx += (Math.cos(ang) * spd - m.vx) * k;
      m.vy += (Math.sin(ang) * spd - m.vy) * k;
      m.x += m.vx * dt; m.y += m.vy * dt;
      // Solo embiste cuando ya esta dentro del escenario.
      if (m.cooldown <= 0 && m.x < api.W - 50 && api.dist(m, p) < 420) {
        m.mode = 'telegraph'; m.modeT = 0; m.vx = 0; m.vy = 0;
      }
    } else if (m.mode === 'telegraph') {
      // Aviso antes de embestir: se queda quieto y apunta al jugador.
      if (m.modeT >= SWORD_TELEGRAPH) {
        const ang = Math.atan2(p.y - m.y, p.x - m.x);
        const spd = SWORD_CHARGE_SPEED * mul;
        m.vx = Math.cos(ang) * spd; m.vy = Math.sin(ang) * spd;
        m.mode = 'charge'; m.modeT = 0;
      }
    } else if (m.mode === 'charge') {
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.modeT >= SWORD_CHARGE_TIME) {
        m.mode = 'recover'; m.modeT = 0; m.vx *= 0.1; m.vy *= 0.1;
        m.cooldown = api.rand(2.2, 3.2);
      }
    } else { // recover
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.modeT >= 0.8) { m.mode = 'approach'; m.modeT = 0; }
    }
    if (Math.hypot(m.vx, m.vy) > 4) m.angle = Math.atan2(m.vy, m.vx);
    // Si una embestida fallida lo saca del escenario, se elimina.
    if (m.x < -180 || m.x > api.W + 180 || m.y < -180 || m.y > api.H + 180) m.remove = true;
  }

  function updateOctopus(m, dt, api, p) {
    m.bob += dt * 2;
    m.x += (m.anchorX - m.x) * Math.min(1, dt * 1.4);
    m.y = m.baseY + Math.sin(m.bob) * 34;
    m.tentacleCd -= dt;
    if (m.tentacleCd <= 0) {
      if (L.grab) { m.tentacleCd = 0.7; return; }
      if (p.exploding > 0) { m.tentacleCd = 0.5; return; }
      // Lanza un tentaculo apuntado al jugador.
      const ang = Math.atan2(p.y - m.y, p.x - m.x);
      L.tentacles.push({
        x: m.x - m.r * 0.6, y: m.y, vx: Math.cos(ang) * 235, vy: Math.sin(ang) * 235,
        r: 9, dmg: 10, octopus: m, t: 0,
      });
      m.tentacleCd = api.rand(2.6, 3.6);
    }
  }

  function updateOrca(m, dt, api, p) {
    const mul = api.enemySpeedMul();
    m.t += dt;
    // Persigue con giro suave y acelera poco a poco hasta un maximo.
    const speed = Math.min(ORCA_MAX_SPEED * mul, ORCA_BASE_SPEED * mul + m.t * 16);
    const desired = Math.atan2(p.y - m.y, p.x - m.x);
    let diff = desired - m.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    m.angle += api.clamp(diff, -1.5 * dt, 1.5 * dt);
    m.vx = Math.cos(m.angle) * speed;
    m.vy = Math.sin(m.angle) * speed;
    m.x += m.vx * dt; m.y += m.vy * dt;
    // Se mantiene dentro del escenario para no desaparecer.
    m.x = api.clamp(m.x, m.r, api.W - m.r);
    m.y = api.clamp(m.y, m.r, api.H - m.r);
  }

  function updateJelly(m, dt, api) {
    m.bob += dt * 1.6;
    m.x += m.vx * dt;
    m.y = m.baseY + Math.sin(m.bob) * 22;
    if (m.x < -60) m.remove = true;
  }

  function updateFish(m, dt, api, p) {
    m.t += dt;
    m.dodgeCd = Math.max(0, m.dodgeCd - dt);

    // Patrulla por el escenario (se queda en la zona central/derecha).
    const targetX = api.W * 0.62 + Math.sin(m.t * 0.7) * 90;
    const targetY = api.H * 0.5 + Math.sin(m.t * 1.1 + 1) * (api.H * 0.32);
    const desiredVx = api.clamp((targetX - m.x) * 0.9, -120, 120);
    const desiredVy = api.clamp((targetY - m.y) * 1.2, -110, 110);
    const k = Math.min(1, dt * 2.5);
    m.vx += (desiredVx - m.vx) * k;
    m.vy += (desiredVy - m.vy) * k;

    // Esquiva: busca balas del jugador que vayan a impactar y se aparta de golpe.
    if (m.dodgeCd <= 0) {
      for (const b of api.state.bullets) {
        const bs = Math.hypot(b.vx, b.vy);
        if (bs < 1) continue;
        const rx = m.x - b.x; const ry = m.y - b.y;
        const tc = (rx * b.vx + ry * b.vy) / (bs * bs);
        if (tc < 0 || tc > 0.5) continue;
        const ox = rx - b.vx * tc; const oy = ry - b.vy * tc;
        const closest = Math.hypot(ox, oy);
        if (closest > m.r + b.r + 22) continue;
        // Direccion: alejarse del punto de maximo acercamiento (o perpendicular).
        let dx = ox; let dy = oy;
        const dl = Math.hypot(dx, dy);
        if (dl < 0.01) { dx = -b.vy; dy = b.vx; } else { dx /= dl; dy /= dl; }
        m.vx = dx * FISH_DODGE_SPEED;
        m.vy = dy * FISH_DODGE_SPEED;
        m.dodgeCd = FISH_DODGE_COOLDOWN;
        break;
      }
    }

    m.x += m.vx * dt; m.y += m.vy * dt;
    m.x = api.clamp(m.x, m.r, api.W - m.r);
    m.y = api.clamp(m.y, m.r, api.H - m.r);

    // Canon en la espalda: dispara al jugador cada cierto tiempo.
    m.fireCooldown -= dt;
    if (m.fireCooldown <= 0 && p.exploding <= 0) {
      const ang = Math.atan2(p.y - (m.y - 18), p.x - m.x);
      api.state.enemyBullets.push({
        x: m.x + Math.cos(ang) * 18, y: m.y - 18 + Math.sin(ang) * 18,
        vx: Math.cos(ang) * 240, vy: Math.sin(ang) * 240,
        r: 5, dmg: 20, kind: 'cannon',
      });
      m.fireCooldown = api.rand(1.9, 2.8);
    }
    // Si el empuje de la esquiva lo saca del borde, vuelve suavemente.
    if (m.x < m.r + 1) m.vx = Math.abs(m.vx);
    if (m.y < m.r + 1) m.vy = Math.abs(m.vy);
    if (m.y > api.H - m.r - 1) m.vy = -Math.abs(m.vy);
  }

  function updateSubmarine(m, dt, api, p) {
    m.t += dt;
    m.x += m.vx * dt;
    if (m.x > 260 || m.x < 110) m.vx *= -1;
    m.y = api.H - 120 + Math.sin(m.t * 1.4) * 18;

    m.missileCd -= dt;
    if (m.missileCd <= 0 && p.exploding <= 0) {
      // Misil apuntado al jugador (esquivable) desde la escotilla.
      const mx = m.x + 6; const my = m.y - 30;
      const ang = Math.atan2(p.y - my, p.x - mx);
      L.missiles.push({
        x: mx + Math.cos(ang) * 14, y: my + Math.sin(ang) * 14,
        vx: Math.cos(ang) * MISSILE_SPEED, vy: Math.sin(ang) * MISSILE_SPEED,
        r: 8, dmg: MISSILE_DMG, t: 0,
      });
      m.missileCd = SUB_MISSILE_INTERVAL;
    }
  }

  function releaseGrab(api) {
    L.grab = null;
    api.clearSlow();
  }

  // Jefe fusionado (fase 3): chorros de agua, anillo de burbujas, tentaculos y misiles.
  function updateFusionLeviathan(b, bdt, api, doubleShot, cloneOrigins) {
    const W = api.W; const H = api.H; const p = api.state.player;
    const anchorX = W - 190;
    b.y += b.vy * bdt;
    if (b.y < b.r + 30 || b.y > H - b.r - 30) b.vy *= -1;
    b.y = api.clamp(b.y, b.r + 30, H - b.r - 30);
    b.x += (anchorX + Math.sin(b.t * 0.75) * 24 - b.x) * Math.min(1, bdt * 2);

    // Canones de agua apuntados (con "Disparos" salen 3 proyectiles por canon).
    b.fireCooldown -= bdt;
    if (b.fireCooldown <= 0) {
      const extraAngles = doubleShot ? [-0.12, 0, 0.12] : [0];
      for (const oy of cloneOrigins) {
        const oyWorld = b.y + oy;
        const muzzles = [{ x: b.x - 52, y: oyWorld - 18 }, { x: b.x - 52, y: oyWorld + 20 }];
        for (let i = 0; i < muzzles.length; i++) {
          const mz = muzzles[i];
          const base = Math.atan2(p.y - mz.y, p.x - mz.x) + (i === 0 ? 0.05 : -0.05);
          for (const da of extraAngles) {
            const ang = base + da;
            api.state.enemyBullets.push({ x: mz.x, y: mz.y, vx: Math.cos(ang) * 295, vy: Math.sin(ang) * 295, r: 6, dmg: 28, kind: 'water' });
          }
        }
      }
      b.fireCooldown = 1.2;
    }

    // Anillo de burbujas.
    b.bubbleCd -= bdt;
    if (b.bubbleCd <= 0) {
      const n = doubleShot ? 18 : 12;
      for (const oy of cloneOrigins) {
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * Math.PI * 2 + b.t;
          api.state.enemyBullets.push({ x: b.x, y: b.y + oy, vx: Math.cos(ang) * 140, vy: Math.sin(ang) * 140, r: 7, dmg: 20, kind: 'bubble' });
        }
      }
      b.bubbleCd = 4.4;
    }

    // Tentaculos abisales en espiral.
    b.tentacleCd -= bdt;
    if (b.tentacleCd <= 0) {
      const arms = doubleShot ? 4 : 3;
      const perArm = doubleShot ? 4 : 3;
      for (const oy of cloneOrigins) {
        for (let a = 0; a < arms; a++) {
          for (let s = 0; s < perArm; s++) {
            const ang = b.t * 0.9 + (a / arms) * Math.PI * 2 + s * 0.25;
            const spd = 150 + s * 35;
            api.state.enemyBullets.push({ x: b.x, y: b.y + oy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 6, dmg: 28, kind: 'abyss' });
          }
        }
      }
      b.tentacleCd = 4.6;
    }

    // Salva de misiles del submarino fusionado.
    b.missileCd -= bdt;
    if (b.missileCd <= 0) {
      const count = doubleShot ? 3 : 2;
      for (const oy of cloneOrigins) {
        const oyWorld = b.y + oy;
        for (let i = 0; i < count; i++) {
          const base = Math.atan2(p.y - oyWorld, p.x - (b.x - b.r * 0.6)) + (i - (count - 1) / 2) * 0.16;
          api.state.enemyBullets.push({
            x: b.x - b.r * 0.6, y: oyWorld + (i % 2 === 0 ? -18 : 18),
            vx: Math.cos(base) * 225, vy: Math.sin(base) * 225, r: 8, dmg: 40, kind: 'missile',
          });
        }
      }
      b.missileCd = 5.4;
    }
  }

  function updateBoss(dt, api) {
    const b = api.state.boss;
    if (!b) return;
    const W = api.W; const H = api.H; const p = api.state.player;
    // Habilidad "Velocidad" del jefe: acelera movimiento, tiempos y cadencia.
    const spd = api.bossSpeedMul ? api.bossSpeedMul(b) : 1;
    const bdt = dt * spd;
    const doubleShot = api.bossAbilityActive ? api.bossAbilityActive(b, 'disparos') : false;
    const cloneOrigins = [0].concat(api.bossCloneOffsets ? api.bossCloneOffsets(b) : []);
    b.t += dt;
    b.ai.modeT += bdt;

    if (b.enter) {
      const enterX = b.phase === 3 ? W - 190 : W - 170;
      b.x += b.vx * bdt;
      if (b.x <= enterX) { b.x = enterX; b.enter = false; }
    } else if (b.phase === 1) {
      // --- Fase 1: Pinguino ---
      const anchorX = W - 170;
      if (b.ai.mode === 'normal') {
        b.y += b.vy * bdt;
        if (b.y < b.r + 30 || b.y > H - b.r - 30) b.vy *= -1;
        b.x += (anchorX - b.x) * Math.min(1, bdt * 2);
        b.ai.slideCd -= bdt;
        if (b.ai.slideCd <= 0) { b.ai.mode = 'slidePrep'; b.ai.modeT = 0; }
      } else if (b.ai.mode === 'slidePrep') {
        // Se prepara para deslizarse/embestir.
        if (b.ai.modeT >= 0.6) {
          const ang = Math.atan2(p.y - b.y, p.x - b.x);
          b.vx = Math.cos(ang) * 470; b.vy = Math.sin(ang) * 470;
          b.ai.mode = 'slide'; b.ai.modeT = 0;
        }
      } else if (b.ai.mode === 'slide') {
        b.x += b.vx * bdt; b.y += b.vy * bdt;
        b.x = api.clamp(b.x, b.r + 10, W - b.r - 10);
        b.y = api.clamp(b.y, b.r + 30, H - b.r - 30);
        if (b.ai.modeT >= 0.6) { b.ai.mode = 'return'; b.ai.modeT = 0; b.vx = 0; b.vy = 0; }
      } else { // return: vuelve a su posicion
        const dx = anchorX - b.x; const dy = api.clamp(b.y, 100, H - 100) - b.y;
        const d = Math.hypot(dx, dy);
        if (d < 14 || b.ai.modeT > 2.0) {
          b.ai.mode = 'normal'; b.ai.modeT = 0; b.vy = (Math.random() < 0.5 ? -1 : 1) * 52;
          b.ai.slideCd = api.rand(4.0, 5.5);
        } else {
          b.x += (dx / d) * 170 * bdt; b.y += (dy / d) * 170 * bdt;
        }
      }

      b.fireCooldown -= bdt;
      if (b.fireCooldown <= 0 && !b.enter && b.ai.mode !== 'slidePrep') {
        // Abanico de proyectiles de hielo desde el pico (mas amplio con "Disparos").
        const fan = doubleShot ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
        const step = doubleShot ? 0.15 : 0.2;
        for (const oy of cloneOrigins) {
          const oyWorld = b.y + oy;
          const baseAng = Math.atan2(p.y - oyWorld, p.x - b.x);
          for (const i of fan) {
            const ang = baseAng + i * step;
            api.state.enemyBullets.push({
              x: b.x - 30, y: oyWorld - 24, vx: Math.cos(ang) * 240, vy: Math.sin(ang) * 240,
              r: 6, dmg: 30, kind: 'ice',
            });
          }
        }
        b.fireCooldown = 1.15;
      }
    } else if (b.phase === 2) {
      // --- Fase 2: Caballito de mar con 2 canones de agua ---
      const anchorX = W - 170;
      b.y += b.vy * bdt;
      if (b.y < b.r + 30 || b.y > H - b.r - 30) b.vy *= -1;
      b.x += (anchorX + Math.sin(b.t * 0.9) * 24 - b.x) * Math.min(1, bdt * 2);

      b.fireCooldown -= bdt;
      if (b.fireCooldown <= 0 && !b.enter) {
        // Disparo doble: chorro desde cada canon (con "Disparos" salen 3 por canon).
        const extraAngles = doubleShot ? [-0.14, 0, 0.14] : [0];
        for (const oy of cloneOrigins) {
          const oyWorld = b.y + oy;
          const muzzles = [{ x: b.x - 54, y: oyWorld - 12 }, { x: b.x - 54, y: oyWorld + 16 }];
          for (let i = 0; i < muzzles.length; i++) {
            const mz = muzzles[i];
            const base = Math.atan2(p.y - mz.y, p.x - mz.x) + (i === 0 ? 0.06 : -0.06);
            for (const da of extraAngles) {
              const ang = base + da;
              api.state.enemyBullets.push({
                x: mz.x, y: mz.y, vx: Math.cos(ang) * 310, vy: Math.sin(ang) * 310,
                r: 6, dmg: 30, kind: 'water',
              });
            }
          }
        }
        b.fireCooldown = 1.0;
      }

      b.bubbleCd -= bdt;
      if (b.bubbleCd <= 0 && !b.enter) {
        // Rafaga de burbujas en anillo (mas densa con "Disparos").
        const n = doubleShot ? 18 : 12;
        for (const oy of cloneOrigins) {
          for (let i = 0; i < n; i++) {
            const ang = (i / n) * Math.PI * 2 + b.t;
            api.state.enemyBullets.push({
              x: b.x, y: b.y + oy, vx: Math.cos(ang) * 140, vy: Math.sin(ang) * 140,
              r: 7, dmg: 20, kind: 'bubble',
            });
          }
        }
        b.bubbleCd = 4.6;
      }
    } else {
      // --- Fase 3: Leviatan Marino Fusionado ---
      updateFusionLeviathan(b, bdt, api, doubleShot, cloneOrigins);
    }
  }

  // --- Update principal ---
  function update(dt, api) {
    const state = api.state; const p = state.player;
    L.t += dt;
    if (L.bannerTimer > 0) L.bannerTimer = Math.max(0, L.bannerTimer - dt);
    if (L.phaseBannerTimer > 0) L.phaseBannerTimer = Math.max(0, L.phaseBannerTimer - dt);

    // Transicion diferida a la carrera: se aplica con el estado del nivel estable.
    if (L.pendingRace) { L.pendingRace = false; enterAbyssRace(api); }

    // Fase 2: la Corriente Abisal usa su propio update (sin mobs normales).
    if (L.zone === 2) {
      updateAbyssRace(dt, api);
      return;
    }

    // Spawns: solo antes del jefe, durante el jefe original o en la fase de fusion.
    // Durante el jefe fusionado y la animacion de convergencia no salen enemigos.
    // Topes y tiempos aumentados respecto a la version anterior: el Nivel 2 es
    // mas denso que el Nivel 1 y acelera el llenado de la barra Robot de 8000.
    if (L.stage === 'enemies' || L.stage === 'boss' || L.stage === 'fusion') {
      const bossActive = L.stage === 'boss';
      const fusion = L.stage === 'fusion';
      const maxHunters = bossActive ? 5 : (fusion ? 10 : 9);
      const capShark = bossActive ? 2 : (fusion ? 5 : 4);
      const capSword = bossActive ? 1 : (fusion ? 4 : 3);
      const capOctopus = bossActive ? 1 : (fusion ? 3 : 2);
      const capOrca = bossActive ? 1 : (fusion ? 2 : 2);
      const capFish = bossActive ? 1 : (fusion ? 3 : 3);
      const rate = bossActive
        ? { shark: [3.0, 4.2], sword: [3.8, 5.0], octopus: [4.8, 6.4], orca: [6.4, 8.2], fish: [4.8, 6.6], jelly: [1.1, 1.9] }
        : (fusion
          ? { shark: [0.8, 1.3], sword: [1.6, 2.4], octopus: [1.9, 2.8], orca: [2.8, 4.0], fish: [1.6, 2.4], jelly: [0.22, 0.48] }
          : { shark: [1.2, 1.9], sword: [2.6, 3.8], octopus: [2.8, 4.2], orca: [4.0, 5.6], fish: [2.6, 3.8], jelly: [0.3, 0.62] });

      L.timers.shark -= dt; L.timers.sword -= dt; L.timers.octopus -= dt; L.timers.orca -= dt;
      L.timers.jelly -= dt; L.timers.fish -= dt;
      let hunters = L.mobs.reduce((n, m) => n + (m.kind === 'shark' || m.kind === 'swordfish' || m.kind === 'octopus' || m.kind === 'orca' || m.kind === 'fish' ? 1 : 0), 0);
      if (L.timers.shark <= 0 && countKind('shark') < capShark && hunters < maxHunters) {
        spawnShark(api); hunters++; L.timers.shark = api.rand(rate.shark[0], rate.shark[1]);
      }
      if (L.timers.sword <= 0 && countKind('swordfish') < capSword && hunters < maxHunters) {
        spawnSwordfish(api); hunters++; L.timers.sword = api.rand(rate.sword[0], rate.sword[1]);
      }
      if (L.timers.octopus <= 0 && countKind('octopus') < capOctopus && hunters < maxHunters) {
        spawnOctopus(api); hunters++; L.timers.octopus = api.rand(rate.octopus[0], rate.octopus[1]);
      }
      if (L.timers.orca <= 0 && countKind('orca') < capOrca && hunters < maxHunters) {
        spawnOrca(api); hunters++; L.timers.orca = api.rand(rate.orca[0], rate.orca[1]);
      }
      if (L.timers.fish <= 0 && countKind('fish') < capFish && hunters < maxHunters) {
        spawnFish(api); hunters++; L.timers.fish = api.rand(rate.fish[0], rate.fish[1]);
      }
      // Medusas: muchas durante el juego normal/fusion y algunas durante el jefe.
      const jellyCap = bossActive ? JELLY_MAX_BOSS : (fusion ? JELLY_MAX_FUSION : JELLY_MAX);
      if (L.timers.jelly <= 0 && countKind('jelly') < jellyCap) {
        spawnJelly(api);
        L.timers.jelly = api.rand(rate.jelly[0], rate.jelly[1]);
      }
    }

    for (const m of L.mobs) {
      m.contactCd = Math.max(0, (m.contactCd || 0) - dt);
      if (m.kind === 'shark') updateShark(m, dt, api, p);
      else if (m.kind === 'swordfish') updateSwordfish(m, dt, api, p);
      else if (m.kind === 'octopus') updateOctopus(m, dt, api, p);
      else if (m.kind === 'orca') updateOrca(m, dt, api, p);
      else if (m.kind === 'jelly') updateJelly(m, dt, api);
      else if (m.kind === 'fish') updateFish(m, dt, api, p);
      else updateSubmarine(m, dt, api, p);
    }
    L.mobs = L.mobs.filter((m) => !m.remove);

    // Misiles del submarino y ondas expansivas de las medusas.
    for (const mi of L.missiles) { mi.t += dt; mi.x += mi.vx * dt; mi.y += mi.vy * dt; }
    L.missiles = L.missiles.filter((mi) => mi.t < MISSILE_LIFE && mi.x > -80 && mi.x < api.W + 80 && mi.y > -80 && mi.y < api.H + 80);
    for (const bl of L.blasts) bl.t += dt;
    L.blasts = L.blasts.filter((bl) => bl.t < JELLY_BLAST_TIME);

    // Tentaculos en vuelo.
    for (const t of L.tentacles) { t.t += dt; t.x += t.vx * dt; t.y += t.vy * dt; }
    L.tentacles = L.tentacles.filter((t) => t.x > -60 && t.x < api.W + 60 && t.y > -60 && t.y < api.H + 60);

    // Agarrado: dura GRAB_DURATION o hasta que el pulpo muera / el jugador caiga.
    if (L.grab) {
      L.grab.remaining -= dt;
      const o = L.grab.octopus;
      if (L.grab.remaining <= 0 || p.exploding > 0 || p.slowTimer <= 0 || !L.mobs.includes(o)) releaseGrab(api);
    }

    // Al llenarse la barra Robot (8000) los enemigos empiezan a fusionarse.
    if (L.stage === 'fusion' && p && p.robotCharge >= api.CONFIG.ROBOT_CHARGE_MAX) beginMerging(api);
    if (L.stage === 'merging') updateMerging(dt, api);

    updateBoss(dt, api);
  }

  // --- Colisiones ---
  // Explosion de medusa: particulas, onda expansiva y dano en area al jugador.
  // Si la mata un golpe cuerpo a cuerpo no daña al jugador (hurtPlayer = false).
  function jellyExplosion(api, m, hurtPlayer = true) {
    const p = api.state.player;
    api.spawnParticleBurst(m.x, m.y, '#ff8fe0', 26);
    api.spawnParticleBurst(m.x, m.y, '#ffe3fb', 14);
    L.blasts.push({ x: m.x, y: m.y, t: 0 });
    if (hurtPlayer && p && p.exploding <= 0 && api.dist(p, m) <= JELLY_BLAST_RADIUS + p.r) {
      api.damagePlayer(m.contactDmg || JELLY_CONTACT_DMG);
    }
  }

  function killMob(api, m, index, meleeKill = false) {
    const colors = { shark: '#8fd3ff', swordfish: '#9fe6ff', octopus: '#c88bff', orca: '#d9ecff', jelly: '#ff8fe0', fish: '#ffd08a', submarine: '#ffcf7a' };
    if (m.kind === 'jelly') jellyExplosion(api, m, !meleeKill);
    else api.spawnParticleBurst(m.x, m.y, colors[m.kind] || '#d9ecff', 18);
    api.addScore(m.score);
    // Las medusas son muchas y debiles: sueltan poderes con la mitad de probabilidad.
    api.maybeDrop(m.x, m.y, m.kind === 'jelly' ? 0.5 : 1);
    if (m.kind === 'octopus' && L.grab && L.grab.octopus === m) releaseGrab(api);
    L.mobs.splice(index, 1);
  }

  function collisions(api) {
    const state = api.state; const p = state.player; const dist = api.dist;
    if (!p || p.exploding > 0) return;

    // Fase 2: colisiones propias de la Corriente Abisal.
    if (L.zone === 2) { abyssRaceCollisions(api); return; }

    // Balas jugador vs animales
    for (let i = L.mobs.length - 1; i >= 0; i--) {
      const m = L.mobs[i];
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        if (dist(m, b) < m.r + b.r) {
          state.bullets.splice(j, 1);
          m.hp -= b.dmg;
          api.spawnParticleBurst(b.x, b.y, m.hitColor || '#bfe9ff', 4);
          if (m.hp <= 0) killMob(api, m, i);
          break;
        }
      }
    }

    // Tentaculos vs jugador: si engancha, ralentiza.
    for (let i = L.tentacles.length - 1; i >= 0; i--) {
      const t = L.tentacles[i];
      if (dist(p, t) < p.r + t.r) {
        L.tentacles.splice(i, 1);
        if (!L.grab && p.invuln <= 0 && p.exploding <= 0 && !api.isPlayerShielded()) {
          L.grab = { octopus: t.octopus, remaining: GRAB_DURATION };
          api.spawnParticleBurst(p.x, p.y, '#c88bff', 10);
          api.damagePlayer(t.dmg);
          api.slowPlayer(GRAB_SLOW_FACTOR, GRAB_DURATION);
        } else {
          api.spawnParticleBurst(p.x, p.y, '#c88bff', 8);
        }
      }
    }

    // Misiles del submarino vs jugador.
    for (let i = L.missiles.length - 1; i >= 0; i--) {
      const mi = L.missiles[i];
      if (dist(p, mi) < p.r + mi.r) {
        L.missiles.splice(i, 1);
        api.spawnParticleBurst(mi.x, mi.y, '#ffb36b', 16);
        api.spawnParticleBurst(mi.x, mi.y, '#ffffff', 8);
        api.damagePlayer(mi.dmg);
      }
    }

    // Contacto con animales (con pequena espera para no drenar vida por frame).
    for (const m of L.mobs) {
      if ((m.contactCd || 0) > 0) continue;
      if (dist(p, m) < p.r + m.r) {
        if (m.kind === 'jelly') {
          // La medusa explota al tocarla (no da puntaje por contacto).
          jellyExplosion(api, m);
          m.remove = true;
          continue;
        }
        m.contactCd = 0.9;
        api.damagePlayer(m.contactDmg || 30);
        api.spawnParticleBurst(p.x, p.y, '#ffb0b0', 8);
        if ((m.kind === 'shark' || m.kind === 'swordfish') && m.mode === 'charge') {
          m.mode = 'recover'; m.modeT = 0; m.vx *= 0.1; m.vy *= 0.1; m.cooldown = api.rand(1.8, 2.8);
        }
      }
    }
    L.mobs = L.mobs.filter((m) => !m.remove);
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

    // Fase 2: Corriente Abisal (medusas destructibles y morenas rivales).
    if (L.zone === 2) {
      const R = L.race;
      if (!R || !R.active || R.finishing) return 0;
      for (let i = R.hazards.length - 1; i >= 0; i--) {
        const h = R.hazards[i];
        if (!h.destructible || !hits(strike, h.x, h.y, h.r || 18)) continue;
        h.hp -= strike.dmg;
        hitFx(h.x, h.y, strike.dmg, abyssHazardColor(h));
        api.spawnParticleBurst(h.x, h.y, abyssHazardColor(h), 8);
        if (h.hp <= 0) {
          api.spawnParticleBurst(h.x, h.y, abyssHazardColor(h), 16);
          if (h.score) { api.addScore(h.score); api.maybeDrop(h.x, h.y); }
          R.hazards.splice(i, 1);
        }
      }
      for (let i = R.racers.length - 1; i >= 0; i--) {
        const r = R.racers[i];
        if (!hits(strike, r.x, r.y, r.r || 22)) continue;
        r.hp -= strike.dmg;
        hitFx(r.x, r.y, strike.dmg, '#9ff0d0');
        api.spawnParticleBurst(r.x, r.y, '#9ff0d0', 8);
        if (r.hp <= 0) {
          api.spawnParticleBurst(r.x, r.y, '#7fffe0', 18);
          api.addScore(r.score); api.maybeDrop(r.x, r.y);
          R.racers.splice(i, 1);
        }
      }
      return totalHits;
    }

    // Animales marinos (incluido el submarino): reutiliza killMob (puntaje, drops).
    for (let i = L.mobs.length - 1; i >= 0; i--) {
      const m = L.mobs[i];
      if (!hits(strike, m.x, m.y, m.r)) continue;
      m.hp -= strike.dmg;
      hitFx(m.x, m.y, strike.dmg, m.hitColor || '#bfe9ff');
      api.spawnParticleBurst(m.x, m.y, m.hitColor || '#bfe9ff', 8);
      if (m.hp <= 0) killMob(api, m, i, true);
    }
    // Misiles del submarino: el golpe los destruye.
    for (let i = L.missiles.length - 1; i >= 0; i--) {
      const mi = L.missiles[i];
      if (!hits(strike, mi.x, mi.y, mi.r || 6)) continue;
      totalHits++;
      api.spawnParticleBurst(mi.x, mi.y, '#ffb36b', 12);
      L.missiles.splice(i, 1);
    }
    // Tentaculos en vuelo: el golpe los corta.
    for (let i = L.tentacles.length - 1; i >= 0; i--) {
      const t = L.tentacles[i];
      if (!hits(strike, t.x, t.y, t.r || 9)) continue;
      totalHits++;
      api.spawnParticleBurst(t.x, t.y, '#c88bff', 10);
      L.tentacles.splice(i, 1);
    }
    return totalHits;
  }

  // --- Dibujo ---
  // Fase 1: arrecife marino original (fondo actual del nivel).
  function drawReefBackdrop(ctx, api) {
    const W = api.W; const H = api.H; const t = L ? L.t : 0;
    ctx.clearRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#041a33');
    grad.addColorStop(0.55, '#06284a');
    grad.addColorStop(1, '#0a3a5e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Rayos de luz tenues.
    ctx.save();
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = '#8fe8ff';
    for (let i = 0; i < 4; i++) {
      const x = 110 + i * 230 + Math.sin(t * 0.3 + i) * 30;
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x + 80, 0);
      ctx.lineTo(x + 20 + i * 10, H); ctx.lineTo(x - 60 + i * 10, H);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Burbujas flotando hacia arriba.
    ctx.strokeStyle = 'rgba(160,230,255,0.35)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 26; i++) {
      const bx = (i * 137 + Math.sin(t * 0.5 + i) * 18) % W;
      const by = (H - ((i * 83 + t * (18 + (i % 5) * 6)) % (H + 40)) + 20);
      ctx.beginPath(); ctx.arc(bx, by, 2 + (i % 4), 0, Math.PI * 2); ctx.stroke();
    }

    // Fondo marino y siluetas de algas en las esquinas.
    ctx.fillStyle = 'rgba(3,15,29,0.88)';
    ctx.beginPath();
    ctx.moveTo(0, H); ctx.lineTo(0, H - 26);
    for (let x = 0; x <= W; x += 40) ctx.lineTo(x, H - 26 - Math.sin(x * 0.02) * 8 - ((x % 120) === 0 ? 12 : 0));
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();

    // Nave hundida (solo adorno): pecio apoyado en el lecho marino.
    ctx.save();
    ctx.translate(170, H - 34);
    ctx.rotate(-0.1);
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = '#0c2438';
    ctx.beginPath();
    ctx.moveTo(-92, -22); ctx.lineTo(92, -22); ctx.lineTo(74, 10); ctx.lineTo(-70, 10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#173a52'; ctx.lineWidth = 2; ctx.stroke();
    // proa rota
    ctx.fillStyle = '#0c2438';
    ctx.beginPath(); ctx.moveTo(92, -22); ctx.lineTo(120, -30); ctx.lineTo(104, -8); ctx.lineTo(74, 10); ctx.closePath(); ctx.fill();
    // cubierta y mastil partido
    ctx.fillStyle = '#102e45'; ctx.fillRect(-58, -30, 96, 8);
    ctx.strokeStyle = '#102e45'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-10, -30); ctx.lineTo(-18, -76); ctx.lineTo(10, -58); ctx.stroke();
    // chimenea
    ctx.fillStyle = '#0c2438'; ctx.fillRect(18, -44, 16, 16);
    // grieta del casco
    ctx.strokeStyle = '#1c4663'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(30, -20); ctx.lineTo(44, -8); ctx.lineTo(34, 2); ctx.lineTo(48, 8); ctx.stroke();
    // ventanillas con brillo tenue
    ctx.fillStyle = 'rgba(255,210,122,0.35)';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-52 + i * 28, -8, 4.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    // burbujas subiendo del pecio
    ctx.strokeStyle = 'rgba(160,230,255,0.4)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      const bt = (t * 0.35 + i * 0.22) % 1;
      const bx = 132 + Math.sin(t + i * 1.7) * 10 + i * 6;
      const by = H - 70 - bt * 150;
      ctx.globalAlpha = 0.6 * (1 - bt);
      ctx.beginPath(); ctx.arc(bx, by, 2 + (i % 3), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = 'rgba(20,70,90,0.8)';
    ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const bx = 30 + i * 18 + (i % 2) * 8;
      const sway = Math.sin(t * 1.2 + i) * 14;
      ctx.beginPath();
      ctx.moveTo(bx, H - 22);
      ctx.quadraticCurveTo(bx - 12 + sway, H - 80, bx + sway, H - 130 - (i % 3) * 18);
      ctx.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const bx = W - 30 - i * 18 - (i % 2) * 8;
      const sway = Math.sin(t * 1.1 + i + 2) * 14;
      ctx.beginPath();
      ctx.moveTo(bx, H - 22);
      ctx.quadraticCurveTo(bx + 12 + sway, H - 80, bx + sway, H - 130 - (i % 3) * 18);
      ctx.stroke();
    }
  }

  // Fase 2: cañon abisal a toda velocidad, con corales, fuentes termales y
  // flechas de corriente que indican hacia donde empuja.
  function drawAbyssBackdrop(ctx, api) {
    const W = api.W; const H = api.H;
    const R = L.race;
    const t = L.t;
    const top = H * 0.085; const bottom = H * 0.915;
    ctx.clearRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#03253a');
    grad.addColorStop(0.5, '#06414c');
    grad.addColorStop(1, '#031a2c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Rayos de luz que entran desde arriba.
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#9fffe6';
    for (let i = 0; i < 5; i++) {
      const x = 70 + i * 210 + Math.sin(t * 0.4 + i) * 34;
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x + 90, 0);
      ctx.lineTo(x + 30 + i * 12, H); ctx.lineTo(x - 70 + i * 12, H);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Siluetas de corales lejanas con parallax lento.
    ctx.save();
    ctx.fillStyle = 'rgba(4,36,48,0.65)';
    for (let i = 0; i < 9; i++) {
      const span = W + 260;
      let x = (i * 210 - R.scroll * 0.16) % span;
      if (x < 0) x += span;
      x -= 80;
      const baseY = i % 2 === 0 ? top : bottom;
      const dir = i % 2 === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(x - 42, baseY);
      ctx.quadraticCurveTo(x - 20, baseY + dir * 46, x - 8, baseY + dir * 16);
      ctx.quadraticCurveTo(x + 8, baseY + dir * 58, x + 22, baseY + dir * 22);
      ctx.quadraticCurveTo(x + 42, baseY + dir * 40, x + 52, baseY);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Pista submarina.
    ctx.fillStyle = 'rgba(3,22,38,0.42)';
    ctx.fillRect(0, top, W, bottom - top);
    ctx.save();
    ctx.strokeStyle = 'rgba(127,255,224,0.2)';
    ctx.lineWidth = 2;
    ctx.setLineDash([28, 34]);
    ctx.lineDashOffset = -R.scroll;
    for (let i = 1; i < ABYSS_LANE_FRACS.length - 1; i++) {
      const y = H * ABYSS_LANE_FRACS[i];
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    // Bordes de coral luminoso.
    ctx.save();
    ctx.strokeStyle = '#4fffe0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(W, top); ctx.stroke();
    ctx.strokeStyle = '#ff9f7a';
    ctx.beginPath(); ctx.moveTo(0, bottom); ctx.lineTo(W, bottom); ctx.stroke();
    const postGap = 185;
    const postShift = R.scroll % postGap;
    for (let x = postGap - postShift; x > -postGap; x -= postGap) {
      ctx.fillStyle = 'rgba(127,255,224,0.6)';
      ctx.beginPath(); ctx.arc(x, top, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,159,122,0.6)';
      ctx.beginPath(); ctx.arc(x + 40, bottom, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Burbujas y corrientes de agua que viajan hacia la izquierda.
    for (let i = 0; i < 34; i++) {
      const span = W + 80;
      let x = (i * 149 - R.scroll * (0.45 + (i % 4) * 0.12)) % span;
      if (x < 0) x += span;
      const y = (i * 83 + Math.sin(t * 1.4 + i) * 16) % H;
      ctx.strokeStyle = `rgba(170,245,255,${0.22 + (i % 3) * 0.1})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(x - 40, y, 1.8 + (i % 4), 0, Math.PI * 2); ctx.stroke();
    }

    // Flechas de corriente: muestran la direccion e intensidad del empuje real.
    const strength = Math.min(1, Math.abs(R.current) / ABYSS_CURRENT_FORCE);
    if (R.countdown <= 0 && !R.finishing && strength > 0.08) {
      const dir = R.current >= 0 ? 1 : -1; // +1: empuja hacia abajo
      ctx.save();
      ctx.strokeStyle = `rgba(127,255,224,${0.14 + strength * 0.3})`;
      ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      for (let i = 0; i < 13; i++) {
        const span = W + 220;
        let x = (i * 163 - R.scroll * (1.05 + (i % 3) * 0.22)) % span;
        if (x < 0) x += span;
        x -= 110;
        const y = top + 40 + ((i * 97) % Math.max(1, bottom - top - 80));
        for (let k = -1; k <= 1; k++) {
          const yy = y + k * 10 + dir * Math.sin(t * 4 + i) * 4;
          ctx.beginPath();
          ctx.moveTo(x - 9, yy - dir * 6);
          ctx.lineTo(x, yy + dir * 4);
          ctx.lineTo(x + 9, yy - dir * 6);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Estelas de velocidad submarinas.
    if (R.countdown <= 0 && !R.finishing) {
      ctx.save();
      ctx.strokeStyle = 'rgba(190,255,250,0.18)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const span = W + 300;
        let x = (i * 179 - R.scroll * (1.3 + (i % 3) * 0.25)) % span;
        if (x < 0) x += span;
        const y = 44 + (i * 97 + t * 18) % (H - 88);
        const len = 26 + R.speed * 32 + (i % 4) * 9;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len, y); ctx.stroke();
      }
      ctx.restore();
    }

    // Fuentes termales en el borde inferior.
    ctx.save();
    for (let i = 0; i < 5; i++) {
      const span = W + 260;
      let x = (i * 270 + 120 - R.scroll * 0.5) % span;
      if (x < 0) x += span;
      const glow = ctx.createRadialGradient(x, bottom, 2, x, bottom, 56);
      glow.addColorStop(0, 'rgba(255,170,110,0.28)');
      glow.addColorStop(1, 'rgba(255,170,110,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, bottom, 56, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Bandas de meta.
    if (R.finishing) {
      const band = 26;
      const shift = (t * 260) % (band * 2);
      for (let x = -shift; x < W; x += band) {
        const parity = Math.floor((x + shift) / band) % 2;
        ctx.fillStyle = parity ? 'rgba(235,255,250,0.85)' : 'rgba(8,30,44,0.85)';
        ctx.fillRect(x, top - 14, band, 14);
        ctx.fillRect(x, bottom, band, 14);
      }
    }
  }

  // Fase 3: fosa del Leviatan, con costillas gigantes, pecio y plancton luminoso.
  function drawTrenchBackdrop(ctx, api) {
    const W = api.W; const H = api.H; const t = L.t;
    ctx.clearRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#020814');
    grad.addColorStop(0.55, '#041b2c');
    grad.addColorStop(1, '#031019');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Resplandor abisal en el fondo.
    const glow = ctx.createRadialGradient(W * 0.5, H, 30, W * 0.5, H, 360);
    glow.addColorStop(0, 'rgba(60,220,210,0.18)');
    glow.addColorStop(1, 'rgba(20,80,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Remolinos tenues.
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const cx = W * (0.25 + i * 0.28) + Math.sin(t * 0.25 + i) * 24;
      const cy = H * (0.3 + (i % 2) * 0.38);
      ctx.strokeStyle = 'rgba(127,255,224,0.07)';
      ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, 50 + k * 26, 22 + k * 11, t * 0.15 + i + k * 0.4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Costillas gigantes del Leviatan en el fondo.
    ctx.save();
    ctx.strokeStyle = 'rgba(150,190,200,0.16)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const x = W * 0.58 + i * 46;
      const h = 120 - Math.abs(i - 3) * 18;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(x, H);
      ctx.quadraticCurveTo(x + 26, H - h * 0.65, x - 6, H - h);
      ctx.stroke();
    }
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(W * 0.5, H - 12);
    ctx.quadraticCurveTo(W * 0.74, H - 52, W * 0.95, H - 14);
    ctx.stroke();
    ctx.restore();

    // Silueta de pecio hundido a la izquierda.
    ctx.save();
    ctx.translate(120, H - 40); ctx.rotate(0.12);
    ctx.fillStyle = 'rgba(5,18,28,0.9)';
    ctx.beginPath(); ctx.moveTo(-88, -18); ctx.lineTo(84, -18); ctx.lineTo(62, 12); ctx.lineTo(-68, 12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(7,24,36,0.95)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, -18); ctx.lineTo(-18, -74); ctx.lineTo(14, -52); ctx.stroke();
    ctx.restore();

    // Plancton bioluminiscente flotando.
    for (let i = 0; i < 42; i++) {
      const bx = (i * 137 + Math.sin(t * 0.5 + i) * 26 + W) % W;
      const by = H - ((i * 71 + t * (10 + (i % 5) * 4)) % (H + 40)) + 20;
      const col = i % 3 === 0 ? '255,159,224' : (i % 3 === 1 ? '127,255,224' : '150,210,255');
      ctx.fillStyle = `rgba(${col},${0.2 + (i % 4) * 0.1})`;
      ctx.beginPath(); ctx.arc(bx, by, 1.4 + (i % 3) * 0.8, 0, Math.PI * 2); ctx.fill();
    }
  }

  function background(ctx, api) {
    if (L && L.zone === 2) drawAbyssBackdrop(ctx, api);
    else if (L && L.zone === 3) drawTrenchBackdrop(ctx, api);
    else drawReefBackdrop(ctx, api);
  }

  function drawShark(ctx, m) {
    ctx.save();
    if (m.mode === 'telegraph') {
      ctx.strokeStyle = `rgba(255,90,90,${0.45 + 0.35 * Math.sin(m.modeT * 30)})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r + 12, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);
    if (m.mode === 'telegraph') { ctx.fillStyle = 'rgba(255,90,90,0.3)'; ctx.beginPath(); ctx.arc(0, 0, m.r + 8, 0, Math.PI * 2); ctx.fill(); }
    // cola
    ctx.fillStyle = '#4d6a82';
    ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(-44, -14); ctx.lineTo(-37, 0); ctx.lineTo(-44, 14); ctx.closePath(); ctx.fill();
    // aleta dorsal
    ctx.beginPath(); ctx.moveTo(-6, -12); ctx.lineTo(3, -30); ctx.lineTo(12, -11); ctx.closePath(); ctx.fill();
    // cuerpo
    ctx.fillStyle = '#62839c';
    ctx.beginPath(); ctx.ellipse(0, 0, 31, 14, 0, 0, Math.PI * 2); ctx.fill();
    // vientre
    ctx.fillStyle = '#d9e8f2';
    ctx.beginPath(); ctx.ellipse(2, 7, 23, 6, 0, 0, Math.PI * 2); ctx.fill();
    // aleta pectoral
    ctx.fillStyle = '#4d6a82';
    ctx.beginPath(); ctx.moveTo(2, 6); ctx.lineTo(-8, 20); ctx.lineTo(10, 11); ctx.closePath(); ctx.fill();
    // ojo
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(15, -4, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#101820'; ctx.beginPath(); ctx.arc(16, -4, 1.7, 0, Math.PI * 2); ctx.fill();
    // dientes
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(24, 3); ctx.lineTo(30, 6); ctx.lineTo(25, 7); ctx.lineTo(30, 10); ctx.lineTo(22, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawSwordfish(ctx, m) {
    ctx.save();
    if (m.mode === 'telegraph') {
      ctx.strokeStyle = `rgba(255,90,90,${0.45 + 0.35 * Math.sin(m.modeT * 30)})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r + 14, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);
    if (m.mode === 'telegraph') { ctx.fillStyle = 'rgba(255,90,90,0.3)'; ctx.beginPath(); ctx.arc(0, 0, m.r + 8, 0, Math.PI * 2); ctx.fill(); }
    // Cola en forma de media luna.
    ctx.fillStyle = '#2f6f99';
    ctx.beginPath(); ctx.moveTo(-28, 0); ctx.lineTo(-48, -16); ctx.lineTo(-39, 0); ctx.lineTo(-48, 16); ctx.closePath(); ctx.fill();
    // Aleta dorsal alta y afilada.
    ctx.beginPath(); ctx.moveTo(-10, -12); ctx.lineTo(2, -34); ctx.lineTo(14, -11); ctx.closePath(); ctx.fill();
    // Cuerpo alargado azul.
    ctx.fillStyle = '#3d8fc4';
    ctx.beginPath(); ctx.ellipse(0, 0, 33, 13, 0, 0, Math.PI * 2); ctx.fill();
    // Vientre claro.
    ctx.fillStyle = '#d6f3ff';
    ctx.beginPath(); ctx.ellipse(2, 6.5, 24, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    // Espada larga y puntiaguda.
    ctx.fillStyle = '#bfe9ff';
    ctx.beginPath(); ctx.moveTo(27, -4); ctx.lineTo(64, 0); ctx.lineTo(27, 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 1; ctx.stroke();
    // Aleta pectoral.
    ctx.fillStyle = '#2f6f99';
    ctx.beginPath(); ctx.moveTo(2, 6); ctx.lineTo(-10, 20); ctx.lineTo(10, 11); ctx.closePath(); ctx.fill();
    // Ojo.
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(17, -4, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#101820'; ctx.beginPath(); ctx.arc(18, -4, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawOctopus(ctx, m, grabbing) {
    const t = m.bob;
    ctx.save();
    ctx.translate(m.x, m.y);
    // tentaculos ondulantes
    ctx.strokeStyle = '#9b5de5'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      const bx = i * 8;
      const sway = Math.sin(t * 2 + i * 1.1) * 9;
      ctx.beginPath();
      ctx.moveTo(bx, 10);
      ctx.quadraticCurveTo(bx + sway, 26, bx + sway * 1.4 + i * 3, 38 + Math.abs(i) * -2);
      ctx.stroke();
    }
    // cabeza
    ctx.fillStyle = grabbing ? '#d06cff' : '#b06cf0';
    ctx.beginPath(); ctx.ellipse(0, -2, 22, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.ellipse(-7, -10, 8, 5, -0.4, 0, Math.PI * 2); ctx.fill();
    // ojos
    for (const ex of [-8, 8]) {
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex, -4, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = grabbing ? '#c0392b' : '#14121f'; ctx.beginPath(); ctx.arc(ex - 1, -3, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawOrca(ctx, m) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);
    // cola
    ctx.fillStyle = '#16202b';
    ctx.beginPath(); ctx.moveTo(-32, 0); ctx.lineTo(-50, -15); ctx.lineTo(-42, 0); ctx.lineTo(-50, 15); ctx.closePath(); ctx.fill();
    // aleta dorsal
    ctx.beginPath(); ctx.moveTo(-4, -14); ctx.lineTo(4, -36); ctx.lineTo(14, -14); ctx.closePath(); ctx.fill();
    // cuerpo
    ctx.beginPath(); ctx.ellipse(0, 0, 36, 17, 0, 0, Math.PI * 2); ctx.fill();
    // vientre blanco
    ctx.fillStyle = '#eef6ff';
    ctx.beginPath(); ctx.ellipse(4, 8, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
    // mancha blanca del ojo
    ctx.beginPath(); ctx.ellipse(17, -6, 8, 4.5, 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0b1016'; ctx.beginPath(); ctx.arc(19, -6, 2, 0, Math.PI * 2); ctx.fill();
    // aleta pectoral
    ctx.fillStyle = '#16202b';
    ctx.beginPath(); ctx.moveTo(4, 9); ctx.lineTo(-8, 25); ctx.lineTo(12, 13); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawJelly(ctx, m) {
    const t = m.bob;
    const pulse = 1 + Math.sin(t * 3) * 0.08;
    ctx.save();
    ctx.translate(m.x, m.y);
    // brillo
    ctx.fillStyle = 'rgba(255,140,225,0.18)';
    ctx.beginPath(); ctx.arc(0, 0, m.r + 12, 0, Math.PI * 2); ctx.fill();
    // tentaculos
    ctx.strokeStyle = 'rgba(255,170,235,0.85)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      const bx = i * 6;
      const sway = Math.sin(t * 3.5 + i) * 7;
      ctx.beginPath();
      ctx.moveTo(bx, 4);
      ctx.quadraticCurveTo(bx + sway, 20, bx + sway * 1.5, 32 - Math.abs(i) * 2);
      ctx.stroke();
    }
    // campana
    ctx.fillStyle = 'rgba(255,120,215,0.85)';
    ctx.beginPath();
    ctx.ellipse(0, -2, 19 * pulse, 16 / pulse, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(19 * pulse, 5); ctx.lineTo(-19 * pulse, 5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd0f2'; ctx.lineWidth = 1.5; ctx.stroke();
    // nucleo y ojos
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-5, -6, 6, 4, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3b0a33';
    ctx.beginPath(); ctx.arc(-6, 0, 2, 0, Math.PI * 2); ctx.arc(6, 0, 2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawFish(ctx, m, p) {
    const facing = m.vx < 0 ? -1 : 1;
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.scale(facing, 1);
    // cola
    ctx.fillStyle = '#e07a2e';
    ctx.beginPath(); ctx.moveTo(-24, 0); ctx.lineTo(-42, -14); ctx.lineTo(-36, 0); ctx.lineTo(-42, 14); ctx.closePath(); ctx.fill();
    // cuerpo
    ctx.fillStyle = '#ff9f43';
    ctx.beginPath(); ctx.ellipse(0, 0, 28, 17, 0, 0, Math.PI * 2); ctx.fill();
    // vientre
    ctx.fillStyle = '#ffe0a8';
    ctx.beginPath(); ctx.ellipse(0, 7, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
    // aleta lateral
    ctx.fillStyle = '#e07a2e';
    ctx.beginPath(); ctx.moveTo(2, 4); ctx.lineTo(-8, 20); ctx.lineTo(10, 10); ctx.closePath(); ctx.fill();
    // ojo
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(14, -4, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#14121f'; ctx.beginPath(); ctx.arc(15, -4, 2, 0, Math.PI * 2); ctx.fill();
    // canon en la espalda (torreta que apunta al jugador)
    let ang = 0;
    if (p) ang = Math.atan2(p.y - m.y, (p.x - m.x) * facing);
    ctx.fillStyle = '#5c6f82';
    ctx.beginPath(); ctx.ellipse(-2, -16, 11, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(-2, -20);
    ctx.rotate(ang);
    ctx.fillStyle = '#8397ab'; ctx.fillRect(0, -4, 22, 8);
    ctx.strokeStyle = '#2c3d50'; ctx.lineWidth = 2; ctx.strokeRect(0, -4, 22, 8);
    ctx.fillStyle = '#ffd34d'; ctx.fillRect(18, -5, 6, 10);
    ctx.restore();
    ctx.restore();
  }

  function drawSubmarine(ctx, m) {
    ctx.save();
    ctx.translate(m.x, m.y);
    // helice
    ctx.fillStyle = '#3b4a5c';
    ctx.beginPath(); ctx.ellipse(-58, 0, 6, 14, 0, 0, Math.PI * 2); ctx.fill();
    // casco
    ctx.fillStyle = '#375a6e';
    ctx.beginPath(); ctx.ellipse(0, 0, 56, 24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7fd7ff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.ellipse(-6, -10, 36, 6, 0, 0, Math.PI * 2); ctx.fill();
    // torre
    ctx.fillStyle = '#2c4759'; ctx.fillRect(-10, -38, 30, 18);
    ctx.strokeStyle = '#7fd7ff'; ctx.lineWidth = 1.5; ctx.strokeRect(-10, -36, 30, 16);
    // periscopio
    ctx.strokeStyle = '#8397ab'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(12, -38); ctx.lineTo(12, -52); ctx.lineTo(22, -52); ctx.stroke();
    // escotilla de misiles (brilla al recargar)
    const load = 1 - Math.max(0, Math.min(1, m.missileCd / SUB_MISSILE_INTERVAL));
    ctx.fillStyle = `rgba(255,180,90,${0.35 + load * 0.65})`;
    ctx.beginPath(); ctx.arc(6, -30, 5, 0, Math.PI * 2); ctx.fill();
    // ventanillas
    ctx.fillStyle = '#9fe8ff';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-32 + i * 20, 2, 5, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    // barra de vida encima
    if (m.maxHp) {
      const bw = 60; const x = m.x - bw / 2; const y = m.y - 68;
      ctx.fillStyle = '#1b2a44'; ctx.fillRect(x, y, bw, 6);
      ctx.fillStyle = '#ffb347'; ctx.fillRect(x, y, bw * Math.max(0, m.hp / m.maxHp), 6);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.strokeRect(x, y, bw, 6);
    }
  }

  function drawMissiles(ctx) {
    for (const mi of L.missiles) {
      const ang = Math.atan2(mi.vy, mi.vx);
      // estela de humo
      for (let i = 1; i <= 5; i++) {
        const f = i * 0.035;
        ctx.fillStyle = `rgba(255,200,140,${0.35 - i * 0.06})`;
        ctx.beginPath(); ctx.arc(mi.x - mi.vx * f, mi.y - mi.vy * f, 8 - i, 0, Math.PI * 2); ctx.fill();
      }
      ctx.save();
      ctx.translate(mi.x, mi.y);
      ctx.rotate(ang);
      // llama
      ctx.fillStyle = '#ffcf66';
      ctx.beginPath(); ctx.moveTo(-8, -4); ctx.lineTo(-18 - Math.random() * 4, 0); ctx.lineTo(-8, 4); ctx.closePath(); ctx.fill();
      // cuerpo
      ctx.fillStyle = '#ff7b5c';
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -5); ctx.lineTo(-8, 0); ctx.lineTo(-6, 5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe1d6'; ctx.fillRect(-3, -1.5, 6, 3);
      ctx.restore();
    }
  }

  function drawBlasts(ctx) {
    for (const bl of L.blasts) {
      const k = bl.t / JELLY_BLAST_TIME;
      const r = 8 + (JELLY_BLAST_RADIUS - 8) * k;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.strokeStyle = '#ff9fe6'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(bl.x, bl.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(bl.x, bl.y, r * 0.72, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  function drawTentacles(ctx, api, p) {
    // Tentaculos en vuelo.
    for (const t of L.tentacles) {
      const tailX = t.x - t.vx * 0.14;
      const tailY = t.y - t.vy * 0.14;
      const wig = Math.sin(t.t * 18) * 10;
      const nx = -t.vy; const ny = t.vx;
      const nl = Math.hypot(nx, ny) || 1;
      ctx.strokeStyle = '#c88bff'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.quadraticCurveTo((tailX + t.x) / 2 + (nx / nl) * wig, (tailY + t.y) / 2 + (ny / nl) * wig, t.x, t.y);
      ctx.stroke();
      ctx.fillStyle = '#e3c2ff';
      ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8f4fd0';
      ctx.beginPath(); ctx.arc(t.x - 2, t.y - 2, 3, 0, Math.PI * 2); ctx.fill();
    }
    // Tentaculo enganchado al jugador.
    if (L.grab && L.grab.octopus) {
      const o = L.grab.octopus;
      const mx = (o.x + p.x) / 2; const my = (o.y + p.y) / 2;
      const nx = -(p.y - o.y); const ny = p.x - o.x;
      const nl = Math.hypot(nx, ny) || 1;
      const wig = Math.sin(L.t * 10) * 20;
      ctx.strokeStyle = '#d06cff'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(o.x, o.y);
      ctx.quadraticCurveTo(mx + (nx / nl) * wig, my + (ny / nl) * wig, p.x, p.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(o.x, o.y);
      ctx.quadraticCurveTo(mx + (nx / nl) * wig, my + (ny / nl) * wig, p.x, p.y);
      ctx.stroke();
    }
  }

  function drawPenguin(ctx, b, yOffset = 0) {
    const bob = Math.sin(b.t * 4) * 3;
    ctx.save();
    ctx.translate(b.x, b.y + yOffset + bob);
    if (b.ai.mode === 'slidePrep') {
      ctx.strokeStyle = `rgba(255,90,90,${0.45 + 0.35 * Math.sin(b.t * 28)})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, b.r + 14, 0, Math.PI * 2); ctx.stroke();
    }
    if (b.ai.mode === 'slide') {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.ellipse(30, 30, 46, 14, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Patas naranjas
    ctx.fillStyle = '#ff9a3d';
    ctx.beginPath(); ctx.ellipse(-16, 46, 12, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(16, 46, 12, 6, 0, 0, Math.PI * 2); ctx.fill();
    // Aletas
    ctx.fillStyle = '#161b26';
    ctx.beginPath(); ctx.ellipse(-41, 6, 10, 25, -0.28, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(41, 6, 10, 25, 0.28, 0, Math.PI * 2); ctx.fill();
    // Cuerpo
    ctx.fillStyle = '#1b2230';
    ctx.beginPath(); ctx.ellipse(0, 2, 38, 45, 0, 0, Math.PI * 2); ctx.fill();
    // Panza blanca
    ctx.fillStyle = '#f4f8ff';
    ctx.beginPath(); ctx.ellipse(-6, 8, 25, 34, 0, 0, Math.PI * 2); ctx.fill();
    // Cabeza
    ctx.fillStyle = '#1b2230';
    ctx.beginPath(); ctx.arc(0, -32, 27, 0, Math.PI * 2); ctx.fill();
    // Cara blanca
    ctx.fillStyle = '#f4f8ff';
    ctx.beginPath(); ctx.ellipse(-2, -30, 20, 17, 0, 0, Math.PI * 2); ctx.fill();
    // Pico hacia la izquierda (mira al jugador)
    ctx.fillStyle = '#ff9a3d';
    ctx.beginPath(); ctx.moveTo(-16, -31); ctx.lineTo(-47, -25); ctx.lineTo(-16, -19); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d97a22';
    ctx.beginPath(); ctx.moveTo(-16, -25); ctx.lineTo(-40, -25); ctx.lineTo(-16, -22); ctx.closePath(); ctx.fill();

    // Parche en su ojo derecho: al mirar de frente, su ojo derecho queda a la
    // izquierda del espectador. La correa cruza la frente.
    ctx.strokeStyle = '#0b0e14'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-27, -48); ctx.lineTo(27, -42); ctx.stroke();
    ctx.fillStyle = '#0b0e14';
    ctx.beginPath(); ctx.arc(-10, -37, 9.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a4660'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(-10, -37, 9.5, 0, Math.PI * 2); ctx.stroke();
    // Ojo bueno (su ojo izquierdo, a la derecha del espectador)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(11, -37, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#101318';
    ctx.beginPath(); ctx.arc(12, -36, 3, 0, Math.PI * 2); ctx.fill();

    // Bigote rizado bajo el pico
    ctx.strokeStyle = '#3a2415'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-20, -16); ctx.quadraticCurveTo(-38, -12, -41, -26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-20, -16); ctx.quadraticCurveTo(-2, -12, 1, -26); ctx.stroke();
    ctx.fillStyle = '#3a2415';
    ctx.beginPath(); ctx.arc(-20, -16, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawCannon(ctx, y) {
    // Canon de agua mirando hacia la izquierda (lado del jugador).
    ctx.fillStyle = '#8397ab';
    ctx.fillRect(-26, y - 6, 28, 12);
    ctx.strokeStyle = '#2c3d50'; ctx.lineWidth = 2;
    ctx.strokeRect(-26, y - 6, 28, 12);
    ctx.fillStyle = '#4fd6ff';
    ctx.fillRect(-32, y - 4, 7, 8);
    ctx.fillStyle = '#bff4ff';
    ctx.fillRect(-34, y - 2, 5, 4);
  }

  function drawSeahorse(ctx, b, yOffset = 0) {
    const bob = Math.sin(b.t * 3) * 3;
    ctx.save();
    ctx.translate(b.x, b.y + yOffset + bob);

    // Cola rizada en espiral
    ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 30; i++) {
      const a = (i / 30) * Math.PI * 1.8 + Math.PI * 0.5;
      const rr = 18 - i * 0.45;
      const px = 2 + Math.cos(a) * rr;
      const py = 40 + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Aleta dorsal cian
    ctx.fillStyle = '#5fe0ff';
    ctx.beginPath();
    ctx.moveTo(18, -4); ctx.lineTo(40, 2); ctx.lineTo(22, 10); ctx.lineTo(36, 18); ctx.lineTo(16, 20);
    ctx.closePath(); ctx.fill();

    // Cuerpo
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.ellipse(0, 8, 21, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe0a3';
    ctx.beginPath(); ctx.ellipse(-5, 12, 12, 20, 0, 0, Math.PI * 2); ctx.fill();

    // Cuello y cabeza
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.arc(-6, -22, 16, 0, Math.PI * 2); ctx.fill();
    // Hocico largo hacia la izquierda
    ctx.beginPath(); ctx.ellipse(-36, -18, 21, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d98a22';
    ctx.beginPath(); ctx.ellipse(-54, -18, 4, 3, 0, 0, Math.PI * 2); ctx.fill();

    // Corona
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath(); ctx.moveTo(-14, -36); ctx.lineTo(-10, -52); ctx.lineTo(-4, -36); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-2, -36); ctx.lineTo(5, -50); ctx.lineTo(9, -34); ctx.closePath(); ctx.fill();

    // Ojo
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-12, -25, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#14121f'; ctx.beginPath(); ctx.arc(-13, -24, 2.8, 0, Math.PI * 2); ctx.fill();

    // 2 canones de agua (uno superior y otro inferior, apuntando al jugador)
    drawCannon(ctx, -12);
    drawCannon(ctx, 16);
    ctx.fillStyle = '#bff4ff';
    ctx.beginPath(); ctx.arc(-36, -12, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-36, 16, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Robot marino del nivel 2. Coordenadas locales: centro (0,0) y frente hacia +X.
  // El motor ya aplica traslacion, giro y escala; el color indica la vida de la nave.
  function drawMarineRobot(ctx, info) {
    const t = info.time || 0;
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    ctx.save();
    // Cola trasera.
    ctx.fillStyle = 'rgba(79,214,255,0.55)';
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-25, -11); ctx.lineTo(-20, 0); ctx.lineTo(-25, 11); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7fe8ff'; ctx.lineWidth = 1.5; ctx.stroke();
    // Piernas y aletas.
    ctx.fillStyle = '#15324a';
    ctx.fillRect(-16, -14, 10, 6); ctx.fillRect(-16, 8, 10, 6);
    ctx.fillStyle = info.color;
    ctx.beginPath(); ctx.ellipse(-20, -14, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-20, 14, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
    // Torso acorazado con el color de vida.
    ctx.fillStyle = info.color;
    ctx.beginPath();
    ctx.moveTo(-10, -10); ctx.lineTo(5, -10); ctx.lineTo(11, -6); ctx.lineTo(12, 0); ctx.lineTo(11, 6); ctx.lineTo(5, 10); ctx.lineTo(-10, 10); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0d2238'; ctx.lineWidth = 2; ctx.stroke();
    // Arnés y burbuja central.
    ctx.fillStyle = '#12314b'; ctx.fillRect(-8, -5, 11, 10);
    ctx.fillStyle = '#9ff0ff'; ctx.beginPath(); ctx.arc(-2.5, 0, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-3.5, -1, 1.3, 0, Math.PI * 2); ctx.fill();
    // Aletas laterales.
    ctx.fillStyle = '#1d4766';
    ctx.beginPath(); ctx.moveTo(-8, -11); ctx.lineTo(3, -18); ctx.lineTo(1, -11); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-8, 11); ctx.lineTo(3, 18); ctx.lineTo(1, 11); ctx.closePath(); ctx.fill();
    // Canones de agua.
    ctx.fillStyle = '#14344f';
    ctx.fillRect(1, -17, 16, 5); ctx.fillRect(1, 12, 16, 5);
    ctx.fillStyle = '#4fd6ff';
    ctx.fillRect(15, -17, 4, 5); ctx.fillRect(15, 12, 4, 5);
    // Casco/domo con visor.
    ctx.fillStyle = '#d6f8ff'; ctx.beginPath(); ctx.arc(11, 0, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0d2238'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#46c9f2'; ctx.beginPath(); ctx.arc(12, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(13.5, -2, 1.6, 0, Math.PI * 2); ctx.fill();
    // Burbujas animadas alrededor del robot.
    ctx.fillStyle = `rgba(159,240,255,${0.35 + 0.35 * pulse})`;
    for (let i = 0; i < 3; i++) {
      const bx = -23 + Math.sin(t * 3 + i * 2) * 3;
      const by = -10 + i * 9;
      ctx.beginPath(); ctx.arc(bx, by, 1.5 + i * 0.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Jefe fusionado: cuerpo de tiburon/submarino, domo de medusa, tentaculos y canones.
  function drawFusionLeviathan(ctx, b, yOffset = 0) {
    const t = b.t || 0;
    const r = b.r || 70;
    const bob = Math.sin(t * 3) * 4;
    ctx.save();
    ctx.translate(b.x, b.y + yOffset + bob);

    // Tentaculos abisales por detras.
    for (let i = 0; i < 4; i++) {
      const baseY = (i - 1.5) * 24;
      const sway = Math.sin(t * 3 + i * 1.7) * 12;
      const col = i % 2 === 0 ? '#c88bff' : '#9b6bff';
      ctx.strokeStyle = col; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, baseY * 0.6);
      ctx.quadraticCurveTo(-r - 10, baseY + sway, -r - 30, baseY + sway * 1.3);
      ctx.stroke();
      ctx.fillStyle = '#ffb3ff';
      ctx.beginPath(); ctx.arc(-r - 26, baseY + sway * 1.25, 3, 0, Math.PI * 2); ctx.fill();
    }

    // Aleta trasera.
    ctx.fillStyle = '#1d5f7c';
    ctx.beginPath();
    ctx.moveTo(r * 0.7, 0); ctx.lineTo(r * 1.25, -26); ctx.lineTo(r * 1.15, 0); ctx.lineTo(r * 1.25, 26); ctx.closePath();
    ctx.fill();

    // Cuerpo principal de tiburon/submarino.
    ctx.fillStyle = '#1b4f6b'; ctx.strokeStyle = '#0d2238'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.95, r * 0.64, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2a7f9e';
    ctx.beginPath(); ctx.ellipse(-6, 10, r * 0.7, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();

    // Mandibula con dientes mirando al jugador (izquierda).
    ctx.fillStyle = '#d6f8ff';
    for (let i = 0; i < 5; i++) {
      const y = -20 + i * 10;
      ctx.beginPath(); ctx.moveTo(-r * 0.78, y - 5); ctx.lineTo(-r * 1.02, y); ctx.lineTo(-r * 0.78, y + 5); ctx.closePath(); ctx.fill();
    }
    // Ojo luminoso.
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(-r * 0.32, -16, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3b1d0a'; ctx.beginPath(); ctx.arc(-r * 0.35, -16, 4, 0, Math.PI * 2); ctx.fill();

    // Domo de medusa sobre el lomo.
    ctx.fillStyle = 'rgba(255,143,224,0.62)'; ctx.strokeStyle = '#ffd0f4'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(8, -r * 0.45, r * 0.4, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ff9fe8'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const hx = -4 + i * 8;
      ctx.beginPath(); ctx.moveTo(hx, -r * 0.45); ctx.lineTo(hx + Math.sin(t * 4 + i) * 4, -r * 0.45 + 18); ctx.stroke();
    }

    // Canon de agua delantero.
    ctx.fillStyle = '#14344f'; ctx.fillRect(-18, r * 0.22, 46, 9);
    ctx.fillStyle = '#4fd6ff'; ctx.fillRect(-23, r * 0.22, 5, 9);

    // Burbujas alrededor.
    ctx.fillStyle = 'rgba(159,240,255,0.65)';
    for (let i = 0; i < 5; i++) {
      const bx = Math.sin(t * 2 + i * 1.5) * r * 0.95;
      const by = Math.cos(t * 1.5 + i * 2) * r * 0.5;
      ctx.beginPath(); ctx.arc(bx, by, 2 + (i % 3), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Animacion de convergencia: los restos marinos son absorbidos por el nucleo.
  function drawFusionFx(ctx, api) {
    if (L.stage !== 'merging' || !L.fusionCore) return;
    const core = L.fusionCore;
    const t = performance.now() / 1000;
    const prog = Math.max(0, Math.min(1, 1 - Math.max(0, L.mergeTimer) / FUSION_MERGE_TIME));
    ctx.save();
    ctx.translate(core.x, core.y);
    const radius = 22 + prog * 30;
    ctx.globalAlpha = 0.25 + prog * 0.35;
    ctx.fillStyle = '#7fe8ff';
    ctx.beginPath(); ctx.arc(0, 0, radius + 12, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    for (let i = 0; i < 12; i++) {
      const ang = t * 2.2 + (i / 12) * Math.PI * 2;
      const dist = 50 + (1 - prog) * 260 + (i % 3) * 22;
      const px = Math.cos(ang) * dist; const py = Math.sin(ang) * dist;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(127,232,255,0.5)' : 'rgba(255,143,224,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px * 0.18, py * 0.18); ctx.stroke();
      ctx.fillStyle = i % 2 === 0 ? '#7fe8ff' : '#ff8fe0';
      ctx.beginPath(); ctx.arc(px, py, 4 + (i % 3), 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#14344f'; ctx.strokeStyle = '#7fe8ff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = `rgba(214,248,255,${0.45 + 0.55 * prog})`;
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
    ctx.fillStyle = L.stage === 'merging' ? '#7fe8ff' : '#ff9fe8';
    ctx.fillText(L.stage === 'merging' ? '¡FUSIÓN COMPLETA!' : `FUSIÓN DE ENEMIGOS: ${pct}%`, api.W / 2, 102);
    if (L.stage === 'fusion' && L.bannerTimer > 0) {
      ctx.font = '14px Arial'; ctx.fillStyle = '#d6f8ff';
      ctx.fillText('Destruye enemigos para llenar la fusión y la barra Robot', api.W / 2, 126);
    }
    ctx.restore();
  }

  // --- Dibujo de la Corriente Abisal ---
  function drawAbyssReef(ctx, api, h) {
    const top = h.gapY - h.gapH / 2;
    const bottom = h.gapY + h.gapH / 2;
    const left = h.x - h.w / 2;
    const y0 = 34; const y1 = api.H - 34;
    ctx.save();
    for (const [from, to, isTop] of [[y0, top, true], [bottom, y1, false]]) {
      if (to <= from) continue;
      const g = ctx.createLinearGradient(left, 0, left + h.w, 0);
      g.addColorStop(0, 'rgba(20,90,96,0.55)');
      g.addColorStop(0.5, 'rgba(70,190,170,0.75)');
      g.addColorStop(1, 'rgba(20,90,96,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(left, from, h.w, to - from);
      ctx.strokeStyle = 'rgba(190,255,235,0.8)'; ctx.lineWidth = 2;
      ctx.strokeRect(left, from, h.w, to - from);
      // Motas y poros de coral.
      ctx.fillStyle = 'rgba(8,48,58,0.4)';
      for (let y = from + 14; y < to - 10; y += 34) {
        ctx.beginPath();
        ctx.arc(left + 7 + ((y / 34) % 2) * 12, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Rama de coral en el borde del hueco.
      const edge = isTop ? to : from;
      const dir = isTop ? -1 : 1;
      ctx.strokeStyle = 'rgba(255,159,122,0.8)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(h.x - 8, edge); ctx.quadraticCurveTo(h.x - 20, edge + dir * 16, h.x - 12, edge + dir * 28);
      ctx.moveTo(h.x + 8, edge); ctx.quadraticCurveTo(h.x + 20, edge + dir * 14, h.x + 14, edge + dir * 24);
      ctx.stroke();
    }
    // Bordes luminosos del hueco seguro.
    ctx.fillStyle = '#d6fff4';
    ctx.fillRect(left - 5, top - 3, h.w + 10, 4);
    ctx.fillRect(left - 5, bottom - 1, h.w + 10, 4);
    // Flechas que indican el hueco.
    for (let i = 0; i < 3; i++) {
      const cy = top + 24 + i * 22;
      if (cy > bottom - 24) break;
      ctx.strokeStyle = 'rgba(127,255,224,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(h.x + 7, cy - 6); ctx.lineTo(h.x - 5, cy); ctx.lineTo(h.x + 7, cy + 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawAbyssUrchin(ctx, h) {
    ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.rot || 0);
    const pulse = 0.5 + 0.5 * Math.sin(L.t * 6 + h.phase);
    ctx.strokeStyle = `rgba(177,140,255,${0.45 + pulse * 0.3})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, h.r + 9 + pulse * 3, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#c9a8ff';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const long = i % 2 === 0 ? h.r + 13 : h.r + 7;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.14) * h.r * 0.7, Math.sin(a - 0.14) * h.r * 0.7);
      ctx.lineTo(Math.cos(a) * long, Math.sin(a) * long);
      ctx.lineTo(Math.cos(a + 0.14) * h.r * 0.7, Math.sin(a + 0.14) * h.r * 0.7);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#4b2a86'; ctx.beginPath(); ctx.arc(0, 0, h.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e6d4ff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath(); ctx.arc(-h.r * 0.3, -h.r * 0.15, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(h.r * 0.3, -h.r * 0.15, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawAbyssJellyRace(ctx, h) {
    const pulse = 0.5 + 0.5 * Math.sin(L.t * 7 + h.phase);
    const r = h.r || 18;
    ctx.save(); ctx.translate(h.x, h.y);
    // Resplandor y campana.
    ctx.fillStyle = `rgba(255,143,224,${0.14 + pulse * 0.1})`;
    ctx.beginPath(); ctx.arc(0, 0, r + 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff8fe0';
    ctx.beginPath(); ctx.arc(0, -2, r, Math.PI, Math.PI * 2); ctx.quadraticCurveTo(r, 4, 0, 8); ctx.quadraticCurveTo(-r, 4, -r, -2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd6f5'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, -2, r, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffe6fa';
    ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.35, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.3, -r * 0.35, 2.5, 0, Math.PI * 2); ctx.fill();
    // Tentaculos ondeando.
    ctx.strokeStyle = 'rgba(255,180,240,0.85)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      const tx = i * r * 0.32;
      const sway = Math.sin(L.t * 9 + i + h.phase) * 4;
      ctx.beginPath();
      ctx.moveTo(tx, 7);
      ctx.quadraticCurveTo(tx + sway, 16, tx + sway * 1.4, 25);
      ctx.stroke();
    }
    if (h.hp < h.maxHp) {
      const w = 30;
      ctx.fillStyle = 'rgba(8,20,32,0.8)'; ctx.fillRect(-w / 2, -r - 14, w, 4);
      ctx.fillStyle = '#7fffe0'; ctx.fillRect(-w / 2, -r - 14, w * Math.max(0, h.hp / h.maxHp), 4);
    }
    ctx.restore();
  }

  function drawAbyssMoray(ctx, r) {
    ctx.save(); ctx.translate(r.x, r.y);
    // Cuerpo serpenteante hacia la derecha (avanza hacia la izquierda).
    const segs = 7;
    ctx.lineCap = 'round';
    for (let i = segs - 1; i >= 0; i--) {
      const sx = i * 11;
      const sy = Math.sin(L.t * 6 + r.phase - i * 0.7) * (4 + i * 1.1);
      const rr = r.r * (1 - i * 0.09);
      ctx.fillStyle = i % 2 === 0 ? '#1f7f78' : '#2aa695';
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(5, rr), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(127,255,224,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    // Cabeza con boca abierta y ojo luminoso.
    ctx.fillStyle = '#2fb8a2';
    ctx.beginPath(); ctx.ellipse(0, 0, r.r * 1.05, r.r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#042a30';
    ctx.beginPath(); ctx.moveTo(-r.r * 1.05, -2); ctx.lineTo(r.r * 0.1, -r.r * 0.4); ctx.lineTo(r.r * 0.1, r.r * 0.4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(-r.r * 0.9, i * 6); ctx.lineTo(-r.r * 0.62, i * 6 - 3); ctx.lineTo(-r.r * 0.62, i * 6 + 3); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ffe36b';
    ctx.beginPath(); ctx.arc(-r.r * 0.15, -r.r * 0.25, 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a1a1a';
    ctx.beginPath(); ctx.arc(-r.r * 0.18, -r.r * 0.25, 1.8, 0, Math.PI * 2); ctx.fill();
    // Aleta dorsal.
    ctx.fillStyle = 'rgba(255,159,122,0.85)';
    ctx.beginPath(); ctx.moveTo(r.r * 0.2, -r.r * 0.65); ctx.lineTo(r.r * 0.65, -r.r * 1.15); ctx.lineTo(r.r * 0.85, -r.r * 0.5); ctx.closePath(); ctx.fill();
    if (r.hp < r.maxHp) {
      const w = 36;
      ctx.fillStyle = 'rgba(4,14,24,0.8)'; ctx.fillRect(-w / 2, -r.r - 16, w, 4);
      ctx.fillStyle = '#ffd34d'; ctx.fillRect(-w / 2, -r.r - 16, w * Math.max(0, r.hp / r.maxHp), 4);
    }
    ctx.restore();
  }

  function drawAbyssRace(ctx, api) {
    const R = L.race;
    for (const h of R.hazards) {
      if (h.kind === 'reef') drawAbyssReef(ctx, api, h);
      else if (h.kind === 'urchin') drawAbyssUrchin(ctx, h);
      else drawAbyssJellyRace(ctx, h);
    }
    for (const r of R.racers) drawAbyssMoray(ctx, r);

    // Cuenta atras.
    if (R.countdown > 0 && R.active) {
      const n = Math.max(1, Math.ceil(R.countdown - 0.2));
      const frac = R.countdown - Math.floor(R.countdown);
      const scale = 1 + frac * 0.25;
      ctx.save();
      ctx.translate(api.W / 2, api.H * 0.42);
      ctx.scale(scale, scale);
      ctx.textAlign = 'center';
      ctx.font = 'bold 72px Arial';
      ctx.fillStyle = '#7fffe0';
      ctx.fillText(String(Math.min(3, n)), 0, 0);
      ctx.font = '16px Arial'; ctx.fillStyle = '#d6f8ff';
      ctx.fillText('Preparate: la corriente empujara la nave', 0, 38);
      ctx.restore();
    }

    if (R.active) {
      const W = api.W;
      const x = W - 276; const y = 22; const barW = 248; const barH = 12;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.font = 'bold 13px Arial'; ctx.fillStyle = '#7fffe0';
      ctx.fillText('FASE 2/3 · CORRIENTE ABISAL', x, y);
      ctx.fillStyle = 'rgba(4,20,34,0.82)'; ctx.fillRect(x, y + 8, barW, barH);
      ctx.fillStyle = '#7fffe0';
      ctx.fillRect(x, y + 8, barW * Math.max(0, Math.min(1, R.progress)), barH);
      ctx.strokeStyle = '#c9fff2'; ctx.lineWidth = 1; ctx.strokeRect(x, y + 8, barW, barH);
      ctx.font = '13px Arial'; ctx.fillStyle = '#e8f8ff';
      ctx.fillText(`Meta: ${Math.floor(R.progress * 100)}%`, x, y + 40);
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(300 * R.speed)} km/h`, x + barW, y + 40);
      // Indicador de la corriente vertical actual.
      const cur = R.current || 0;
      ctx.textAlign = 'left';
      ctx.fillStyle = Math.abs(cur) < 6 ? '#9fb8c8' : '#7fffe0';
      const arrow = cur > 6 ? '↓' : (cur < -6 ? '↑' : '•');
      ctx.fillText(`Corriente ${arrow}`, x, y + 60);
      ctx.restore();
    }
  }

  function drawPhaseBanner(ctx, api) {
    if (L.phaseBannerTimer <= 0 || !L.phaseBannerTitle) return;
    const fade = Math.min(1, L.phaseBannerTimer / 0.45);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.textAlign = 'center';
    ctx.font = 'bold 28px Arial';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(L.phaseBannerTitle, api.W / 2, api.H * 0.31);
    if (L.phaseBannerSub) {
      ctx.font = '16px Arial';
      ctx.fillStyle = '#ffe9a6';
      ctx.fillText(L.phaseBannerSub, api.W / 2, api.H * 0.31 + 30);
    }
    ctx.restore();
  }

  function drawPhaseTag(ctx, api) {
    const labels = {
      1: 'FASE 1/3 · ARRECIFE MARINO',
      2: 'FASE 2/3 · CORRIENTE ABISAL',
      3: 'FASE 3/3 · FOSA DEL LEVIATAN',
    };
    ctx.save();
    ctx.textAlign = 'right';
    ctx.font = 'bold 13px Arial';
    ctx.fillStyle = L.zone === 3 ? 'rgba(160,255,230,0.85)' : 'rgba(127,255,224,0.85)';
    ctx.fillText(labels[L.zone] || '', api.W - 16, 28);
    ctx.restore();
  }

  function draw(ctx, api) {
    const p = api.state.player;

    // Fase 2: solo elementos de la Corriente Abisal y su HUD.
    if (L.zone === 2) {
      drawAbyssRace(ctx, api);
      drawPhaseBanner(ctx, api);
      return;
    }
    drawPhaseTag(ctx, api);

    for (const m of L.mobs) {
      if (m.kind === 'shark') drawShark(ctx, m);
      else if (m.kind === 'swordfish') drawSwordfish(ctx, m);
      else if (m.kind === 'octopus') drawOctopus(ctx, m, !!(L.grab && L.grab.octopus === m));
      else if (m.kind === 'orca') drawOrca(ctx, m);
      else if (m.kind === 'jelly') drawJelly(ctx, m);
      else if (m.kind === 'fish') drawFish(ctx, m, p);
      else drawSubmarine(ctx, m);
    }
    drawTentacles(ctx, api, p);
    drawMissiles(ctx);
    drawBlasts(ctx);

    const b = api.state.boss;
    if (b) {
      // Habilidad "Nave ×3" del jefe: dos clones translucidos que tambien disparan.
      const cloneOffsets = api.bossCloneOffsets ? api.bossCloneOffsets(b) : [];
      for (const off of cloneOffsets) {
        ctx.save();
        ctx.globalAlpha = 0.42;
        if (b.phase === 1) drawPenguin(ctx, b, off);
        else if (b.phase === 2) drawSeahorse(ctx, b, off);
        else drawFusionLeviathan(ctx, b, off);
        ctx.restore();
      }
      if (b.phase === 1) drawPenguin(ctx, b);
      else if (b.phase === 2) drawSeahorse(ctx, b);
      else drawFusionLeviathan(ctx, b);
    }
    drawFusionFx(ctx, api);
    drawFusionBanner(ctx, api);
    drawPhaseBanner(ctx, api);
  }

  registry.register({
    id: 2,
    name: 'Nivel 2 - Marino Espacial',
    unlocked: true,
    reset,
    update,
    collisions,
    melee,
    draw,
    drawRobot: drawMarineRobot,
    background,
    getPlayerRules,
    // Al llegar al puntaje configurado se entra en la Fase 2 (Corriente Abisal).
    // El jefe (Fase 3) aparece al cruzar la meta, no por puntaje.
    onScore(api) {
      const state = api.state;
      if (L.zone === 1 && !L.pendingRace && !state.boss && !state.win && state.score >= api.CONFIG.BOSS_SCORE) {
        // No se cambia de fase aqui: addScore puede ejecutarse dentro de las
        // colisiones, y enterAbyssRace vacia L.mobs/tentacles/misiles/blasts.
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
