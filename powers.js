/*
  Powers module (archivo separado)
  - Poderes que caen en bolitas y se activan al tocarlos.
  - Cada poder tiene una forma, color y palpitacion propias.
  - Probabilidades al soltar: salud 8%, escudo 20%, disparos 13%, velocidad 13%,
    nave x3 13%, laser 20%, robot 9%, melodia 4%.
  - Probabilidad base de soltar un poder: 18%, con cooldown interno de 1 s entre
    drops (los enemigos debiles pueden pasar un multiplicador, p. ej. 0.5).
  - Escudo, disparos, velocidad, nave x3, laser, robot y melodia son temporales;
    su tiempo se muestra en el marco del juego.
  - El orden de TYPES define los 8 casilleros fijos de habilidad del HUD.
  - Poder Melodía: hace salir naves musicales a tiempo (una por nota de un hook
    original); al destruirlas suena su nota y aparece un glifo musical.
*/
(() => {
  'use strict';

  const PULSE_SPEED = 5.2;

  // --- Configuración del poder Melodía ---
  // Hook original de 16 notas (La menor / Do mayor) a 120 BPM. Se repite dos
  // veces: por cada nota sale una nave y al destruirla se toca esa nota.
  const MELODY_BPM = 120;
  const MELODY_NOTE_SECONDS = 60 / MELODY_BPM; // 0,5 s entre salidas
  const MELODY_LEAD_IN = 0.6;                  // espera antes de la primera nave
  const MELODY_TAIL = 0.4;                     // margen tras la última salida
  const MELODY_HOOK = [
    { name: 'A4', midi: 69 }, { name: 'C5', midi: 72 }, { name: 'E5', midi: 76 }, { name: 'A5', midi: 81 },
    { name: 'G5', midi: 79 }, { name: 'E5', midi: 76 }, { name: 'C5', midi: 72 }, { name: 'D5', midi: 74 },
    { name: 'E5', midi: 76 }, { name: 'G5', midi: 79 }, { name: 'A5', midi: 81 }, { name: 'G5', midi: 79 },
    { name: 'E5', midi: 76 }, { name: 'D5', midi: 74 }, { name: 'C5', midi: 72 }, { name: 'E5', midi: 76 },
  ];
  const MELODY_LOOPS = 2;
  const MELODY_TOTAL_NOTES = MELODY_HOOK.length * MELODY_LOOPS;
  const MELODY_DURATION = MELODY_LEAD_IN + MELODY_TOTAL_NOTES * MELODY_NOTE_SECONDS + MELODY_TAIL; // 17 s
  const MELODY_SHIP_SPEED = 155; // px/s hacia la izquierda
  const MELODY_SHIP_RADIUS = 15;
  const MELODY_MIN_MIDI = 69;
  const MELODY_MAX_MIDI = 81;
  // Color de cada nota según su nombre (naves, glifos y partículas).
  const MELODY_NOTE_STYLES = {
    C: { color: '#7fe8ff', glow: '#e2fbff' },
    D: { color: '#8fa8ff', glow: '#e5ebff' },
    E: { color: '#c59bff', glow: '#f3e8ff' },
    G: { color: '#ffd166', glow: '#fff6d6' },
    A: { color: '#ffb45e', glow: '#fff0cf' },
  };

  // Formas: cross (cruz), shield (escudo), double (doble disparo), bolt (rayo), trio (tres naves), beam (haz laser), robot (robot), note (nota musical).
  // El orden de esta lista es el orden de los 8 casilleros fijos del HUD.
  const TYPES = [
    { type: 'salud',       chance: 8,  color: '#35f28f', glow: '#b5ffd6', shape: 'cross',  label: '+',  name: 'Salud' },
    { type: 'escudo',      chance: 20, color: '#35c8ff', glow: '#b8ecff', shape: 'shield', label: 'E',  name: 'Escudo' },
    { type: 'disparos',    chance: 13, color: '#ffc233', glow: '#ffe9a6', shape: 'double', label: 'D',  name: 'Disparos' },
    { type: 'velocidad',   chance: 13, color: '#ff5fc8', glow: '#ffb9e8', shape: 'bolt',   label: 'V',  name: 'Velocidad' },
    { type: 'multiplicar', chance: 13, color: '#a970ff', glow: '#e0ccff', shape: 'trio',   label: '×3', name: 'Nave ×3' },
    { type: 'laser',       chance: 20, color: '#ff4d6d', glow: '#ffd6e0', shape: 'beam',   label: 'LZ', name: 'Láser' },
    { type: 'robot',       chance: 9,  color: '#9fe8ff', glow: '#ffffff', shape: 'robot',  label: 'RB', name: 'Robot' },
    { type: 'melodia',     chance: 4,  color: '#ffd166', glow: '#fff6d6', shape: 'note',   label: '♪',  name: 'Melodía' },
  ];
  const TYPE_BY_ID = {};
  for (const t of TYPES) TYPE_BY_ID[t.type] = t;

  // Duración de cada poder temporal (el marco del juego usa estos valores).
  const TIMED_EFFECTS = [
    { key: 'shield', type: 'escudo', duration: 6 },
    { key: 'shots', type: 'disparos', duration: 8 },
    { key: 'speed', type: 'velocidad', duration: 8 },
    { key: 'tripleShips', type: 'multiplicar', duration: 8 },
    { key: 'laser', type: 'laser', duration: 2 },
    { key: 'robot', type: 'robot', duration: 30 },
    { key: 'melody', type: 'melodia', duration: MELODY_DURATION },
  ];

  const state = {
    items: [],
    effects: {
      shield: 0,
      speed: 0,
      shots: 0,
      tripleShips: 0,
      laser: 0,
      robot: 0,
      melody: 0,
    },
    // Sesión activa del poder Melodía: naves, glifos y chispas.
    melody: makeMelodyState(),
    dropChance: 0.18,    // probabilidad base de soltar un poder al eliminar enemigo
    dropCooldown: 1.0,   // segundos minimos entre dos drops
    dropCd: 0,           // cooldown restante
  };

  function reset() {
    state.items = [];
    state.dropCd = 0;
    state.effects.shield = 0;
    state.effects.speed = 0;
    state.effects.shots = 0;
    state.effects.tripleShips = 0;
    state.effects.laser = 0;
    state.effects.robot = 0;
    state.effects.melody = 0;
    state.melody = makeMelodyState();
  }

  // Selecciona tipo por probabilidad (8/20/13/13/13/20/9/4).
  function pickType() {
    const roll = Math.random() * 100;
    let acc = 0;
    for (const t of TYPES) {
      acc += t.chance;
      if (roll <= acc) return t;
    }
    return TYPES[TYPES.length - 1];
  }

  // Suelta un poder si pasa la probabilidad y el cooldown interno. `chanceMul`
  // reduce la probabilidad en enemigos debiles (0.5 para las medusas).
  function maybeDrop(x, y, chanceMul = 1) {
    if (state.dropCd > 0) return false;
    const chance = state.dropChance * Math.max(0, chanceMul);
    if (Math.random() > chance) return false;
    const def = pickType();
    state.items.push({
      x,
      y,
      vy: 70,
      r: 14,
      type: def.type,
      color: def.color,
      label: def.label,
      name: def.name,
      wobble: Math.random() * Math.PI * 2,
      phase: Math.random() * Math.PI * 2, // desfase para que no todos pulsen a la vez
    });
    state.dropCd = state.dropCooldown;
    return true;
  }

  function makeMelodyState() {
    return {
      active: false,
      elapsed: 0,       // tiempo transcurrido desde la activación
      nextSpawnAt: 0,   // instante (s) de la próxima salida
      noteIndex: 0,     // notas ya programadas (0..MELODY_TOTAL_NOTES-1)
      ships: [],
      glyphs: [],       // notas musicales que aparecen al destruir una nave
      sparks: [],
    };
  }

  function applyEffect(type, game) {
    const p = game.player;
    if (!p) return;
    if (type === 'salud') {
      // Salud: recupera el 10% de HP sin pasar el máximo.
      p.hp = Math.min(p.maxHp, p.hp + Math.max(1, Math.round(p.maxHp * 0.1)));
    } else if (type === 'melodia') {
      // Melodía: si ya estaba activa, se reinicia desde la primera nota.
      startMelody();
    } else {
      const timed = TIMED_EFFECTS.find((e) => e.type === type);
      if (timed) state.effects[timed.key] = Math.max(state.effects[timed.key], timed.duration);
    }
  }

  function update(dt, game) {
    // Cooldown interno entre drops de poderes.
    state.dropCd = Math.max(0, state.dropCd - dt);
    // Actualiza timers de efectos.
    for (const k of Object.keys(state.effects)) {
      state.effects[k] = Math.max(0, state.effects[k] - dt);
    }

    const p = game.player;
    const H = game.height;

    for (const item of state.items) {
      item.wobble += dt * 4;
      item.y += item.vy * dt;
      item.x += Math.sin(item.wobble) * 18 * dt;
    }

    // Colisión con jugador: se guarda automáticamente en slot de habilidad.
    if (p && !game.gameOver && !game.win) {
      for (let i = state.items.length - 1; i >= 0; i--) {
        const item = state.items[i];
        const dx = p.x - item.x;
        const dy = p.y - item.y;
        const rr = p.r + item.r;
        if (dx * dx + dy * dy <= rr * rr) {
          const ability = { type: item.type, name: item.name, color: item.color, label: item.label };
          if (typeof game.addAbility === 'function') {
            game.addAbility(ability);
          } else {
            applyEffect(item.type, game); // fallback
          }
          state.items.splice(i, 1);
        }
      }
    }

    state.items = state.items.filter((it) => it.y < H + 260);

    // Poder Melodía: programa las salidas, mueve las naves y resuelve impactos.
    if (state.melody.active) {
      if (state.effects.melody <= 0) stopMelody();
      else updateMelody(dt, game);
    }
  }

  // --- Poder Melodía ---
  // Arranca una sesión nueva: las naves anteriores desaparecen sin sonar.
  function startMelody() {
    state.effects.melody = MELODY_DURATION;
    state.melody = makeMelodyState();
    state.melody.active = true;
    state.melody.nextSpawnAt = MELODY_LEAD_IN;
    ensureAudio(); // se llama dentro del gesto del jugador (tecla/clic)
  }

  // Fin de la sesión (timer agotado o reinicio de partida).
  function stopMelody() {
    state.melody = makeMelodyState();
    state.effects.melody = 0;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // Altura del carril según la nota: las agudas salen más arriba.
  function melodyLaneY(midi, H) {
    const span = MELODY_MAX_MIDI - MELODY_MIN_MIDI || 1;
    const ratio = Math.max(0, Math.min(1, (midi - MELODY_MIN_MIDI) / span));
    const bottom = H - 96;
    const top = 94;
    return bottom - ratio * Math.max(120, bottom - top);
  }

  function spawnMelodyShip(noteIndex, game) {
    const note = MELODY_HOOK[noteIndex % MELODY_HOOK.length];
    const style = MELODY_NOTE_STYLES[note.name[0]] || { color: '#ffd166', glow: '#fff6d6' };
    const W = game.width || 960;
    const H = game.height || 600;
    const baseY = melodyLaneY(note.midi, H);
    state.melody.ships.push({
      x: W + 34,
      y: baseY,
      baseY,
      r: MELODY_SHIP_RADIUS,
      midi: note.midi,
      noteName: note.name,
      color: style.color,
      glow: style.glow,
      glyph: noteIndex % 2 === 0 ? '♪' : '♫',
      phase: (noteIndex % 5) * 0.9, // desfase del vaivén vertical
      age: 0,
    });
  }

  // Al destruir una nave: suena su nota y se coloca el glifo musical.
  function destroyMelodyShip(index) {
    const m = state.melody;
    const ship = m.ships[index];
    if (!ship) return;
    m.ships.splice(index, 1);

    playMelodyNote(ship.midi);

    m.glyphs.push({
      x: ship.x,
      y: ship.y,
      vx: (Math.random() - 0.5) * 14,
      vy: -54,
      age: 0,
      life: 0.95,
      glyph: ship.glyph,
      color: ship.color,
      glow: ship.glow,
      size: 26 + (ship.midi - MELODY_MIN_MIDI) * 0.45,
    });
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.5;
      const spd = 60 + Math.random() * 130;
      const life = 0.35 + Math.random() * 0.3;
      m.sparks.push({
        x: ship.x, y: ship.y,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        life, maxLife: life, r: 2 + Math.random() * 2, color: ship.color,
      });
    }
  }

  function updateMelody(dt, game) {
    const m = state.melody;
    m.elapsed += dt;

    // Una nave por nota, con el tiempo de salida marcado por MELODY_NOTE_SECONDS.
    while (m.noteIndex < MELODY_TOTAL_NOTES && m.elapsed >= m.nextSpawnAt) {
      spawnMelodyShip(m.noteIndex, game);
      m.noteIndex++;
      m.nextSpawnAt += MELODY_NOTE_SECONDS;
    }

    // Las naves musicales avanzan de derecha a izquierda con un vaivén suave.
    for (const ship of m.ships) {
      ship.age += dt;
      ship.x -= MELODY_SHIP_SPEED * dt;
      ship.y = ship.baseY + Math.sin(ship.phase + ship.age * 2.2) * 5;
    }
    m.ships = m.ships.filter((ship) => ship.x + ship.r > -30);

    // Balas del jugador contra naves musicales: un impacto las destruye, pero
    // la bala NO se consume (sigue su trayectoria hacia enemigos y jefes).
    // Cada bala puede destruir como mucho una nave musical por frame.
    const bullets = game.bullets;
    if (Array.isArray(bullets) && bullets.length && m.ships.length) {
      const usedBullets = new Set();
      for (let si = m.ships.length - 1; si >= 0; si--) {
        const ship = m.ships[si];
        let hitBullet = -1;
        for (let bi = bullets.length - 1; bi >= 0; bi--) {
          if (usedBullets.has(bi)) continue;
          const b = bullets[bi];
          const dx = b.x - ship.x;
          const dy = b.y - ship.y;
          const rr = ship.r + (b.r || 4) + 2;
          if (dx * dx + dy * dy <= rr * rr) { hitBullet = bi; break; }
        }
        if (hitBullet >= 0) {
          usedBullets.add(hitBullet);
          destroyMelodyShip(si);
        }
      }
    }

    // Glifos musicales y chispas.
    for (const g of m.glyphs) {
      g.age += dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.vy *= 0.985;
    }
    m.glyphs = m.glyphs.filter((g) => g.age < g.life);
    for (const s of m.sparks) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.94;
      s.vy *= 0.94;
    }
    m.sparks = m.sparks.filter((s) => s.life > 0);
  }

  // --- Audio sintetizado del poder Melodía (Web Audio API) ---
  let audioCtx = null;
  let audioMaster = null;
  let audioDelay = null;

  // Crea el contexto de audio la primera vez y lo reanuda si el navegador lo exige.
  function ensureAudio() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      if (!audioCtx) {
        audioCtx = new Ctx();
        audioMaster = audioCtx.createGain();
        audioMaster.gain.value = 0.2;
        audioMaster.connect(audioCtx.destination);

        // Eco corto (semicorchea) para reforzar el carácter pegajoso.
        audioDelay = audioCtx.createDelay(0.5);
        audioDelay.delayTime.value = MELODY_NOTE_SECONDS * 0.75;
        const feedback = audioCtx.createGain();
        feedback.gain.value = 0.22;
        const wet = audioCtx.createGain();
        wet.gain.value = 0.26;
        audioDelay.connect(feedback);
        feedback.connect(audioDelay);
        audioDelay.connect(wet);
        wet.connect(audioMaster);
      }
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        const resumed = audioCtx.resume();
        if (resumed && typeof resumed.catch === 'function') resumed.catch(() => {});
      }
      return audioCtx;
    } catch (_) {
      // Sin audio disponible: la habilidad sigue funcionando en silencio.
      audioCtx = null;
      audioMaster = null;
      audioDelay = null;
      return null;
    }
  }

  // Toca una nota con envolvente de "pluck": triángulo principal, brillo una
  // octava arriba y un eco corto. Sin archivos ni librerías externas.
  function playMelodyNote(midi) {
    const ctx = ensureAudio();
    if (!ctx || !audioMaster) return;
    const t0 = ctx.currentTime + 0.006;
    const freq = midiToFreq(midi);

    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, t0);
    envelope.gain.exponentialRampToValueAtTime(0.85, t0 + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.32, t0 + 0.10);
    envelope.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.46);
    envelope.connect(audioMaster);
    if (audioDelay) envelope.connect(audioDelay);

    const main = ctx.createOscillator();
    main.type = 'triangle';
    main.frequency.setValueAtTime(freq, t0);
    main.connect(envelope);

    const shineGain = ctx.createGain();
    shineGain.gain.setValueAtTime(0.22, t0);
    shineGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);
    shineGain.connect(envelope);
    const shine = ctx.createOscillator();
    shine.type = 'sine';
    shine.frequency.setValueAtTime(freq * 2, t0);
    shine.connect(shineGain);

    main.start(t0);
    shine.start(t0);
    main.stop(t0 + 0.5);
    shine.stop(t0 + 0.34);
  }

  // --- Dibujo de iconos (compartido por items que caen y slots del HUD) ---
  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function mixColor(from, to, amount) {
    const a = hexToRgb(from);
    const b = hexToRgb(to);
    const t = Math.max(0, Math.min(1, amount));
    return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)}, ${Math.round(a[1] + (b[1] - a[1]) * t)}, ${Math.round(a[2] + (b[2] - a[2]) * t)})`;
  }

  function traceShape(ctx, shape, r) {
    ctx.beginPath();
    if (shape === 'cross') {
      // Cruz de salud.
      const arm = r * 0.48;
      const len = r * 0.95;
      ctx.moveTo(-arm, -len);
      ctx.lineTo(arm, -len);
      ctx.lineTo(arm, -arm);
      ctx.lineTo(len, -arm);
      ctx.lineTo(len, arm);
      ctx.lineTo(arm, arm);
      ctx.lineTo(arm, len);
      ctx.lineTo(-arm, len);
      ctx.lineTo(-arm, arm);
      ctx.lineTo(-len, arm);
      ctx.lineTo(-len, -arm);
      ctx.lineTo(-arm, -arm);
      ctx.closePath();
    } else if (shape === 'shield') {
      // Escudo.
      ctx.moveTo(0, -1.02 * r);
      ctx.lineTo(0.82 * r, -0.66 * r);
      ctx.lineTo(0.82 * r, 0.08 * r);
      ctx.quadraticCurveTo(0.78 * r, 0.72 * r, 0, 1.08 * r);
      ctx.quadraticCurveTo(-0.78 * r, 0.72 * r, -0.82 * r, 0.08 * r);
      ctx.lineTo(-0.82 * r, -0.66 * r);
      ctx.closePath();
    } else if (shape === 'double') {
      // Doble disparo: dos proyectiles en punta.
      for (const cx of [-0.48 * r, 0.48 * r]) {
        ctx.moveTo(cx + 0.42 * r, 0);
        ctx.lineTo(cx - 0.38 * r, -0.68 * r);
        ctx.lineTo(cx - 0.12 * r, 0);
        ctx.lineTo(cx - 0.38 * r, 0.68 * r);
        ctx.closePath();
      }
    } else if (shape === 'bolt') {
      // Rayo de velocidad.
      ctx.moveTo(0.22 * r, -1.05 * r);
      ctx.lineTo(-0.68 * r, 0.10 * r);
      ctx.lineTo(-0.10 * r, 0.10 * r);
      ctx.lineTo(-0.26 * r, 1.05 * r);
      ctx.lineTo(0.68 * r, -0.18 * r);
      ctx.lineTo(0.10 * r, -0.18 * r);
      ctx.closePath();
    } else if (shape === 'trio') {
      // Tres naves en formacion (poder Nave x3).
      const addShip = (cx, cy, s) => {
        ctx.moveTo(cx, cy - s);
        ctx.lineTo(cx + s * 0.8, cy + s * 0.85);
        ctx.lineTo(cx, cy + s * 0.38);
        ctx.lineTo(cx - s * 0.8, cy + s * 0.85);
        ctx.closePath();
      };
      addShip(0, -0.48 * r, 0.5 * r);
      addShip(-0.48 * r, 0.48 * r, 0.5 * r);
      addShip(0.48 * r, 0.48 * r, 0.5 * r);
    } else if (shape === 'beam') {
      // Haz laser: barra diagonal con punta de flecha.
      ctx.moveTo(-0.47 * r, 0.73 * r);
      ctx.lineTo(0.63 * r, -0.37 * r);
      ctx.lineTo(0.37 * r, -0.63 * r);
      ctx.lineTo(-0.73 * r, 0.47 * r);
      ctx.closePath();
      ctx.moveTo(0.63 * r, -0.37 * r);
      ctx.lineTo(0.95 * r, -0.95 * r);
      ctx.lineTo(0.37 * r, -0.63 * r);
      ctx.closePath();
    } else if (shape === 'robot') {
      // Robot: cabeza, antena, torso, brazos y piernas.
      ctx.rect(-0.4 * r, -1.36 * r, 0.8 * r, 0.68 * r);
      // Antena.
      ctx.rect(-0.07 * r, -1.72 * r, 0.14 * r, 0.36 * r);
      // Torso.
      ctx.rect(-0.44 * r, 0.02 * r, 0.88 * r, 0.62 * r);
      // Brazos.
      ctx.rect(-0.74 * r, 0.08 * r, 0.22 * r, 0.5 * r);
      ctx.rect(0.52 * r, 0.08 * r, 0.22 * r, 0.5 * r);
      // Piernas.
      ctx.rect(-0.36 * r, 0.68 * r, 0.26 * r, 0.34 * r);
      ctx.rect(0.1 * r, 0.68 * r, 0.26 * r, 0.34 * r);
    } else if (shape === 'note') {
      // Nota musical: cabeza inclinada, asta y banderín.
      ctx.ellipse(-0.2 * r, 0.52 * r, 0.44 * r, 0.31 * r, -0.38, 0, Math.PI * 2);
      ctx.rect(0.05 * r, -0.98 * r, 0.17 * r, 1.5 * r);
      ctx.moveTo(0.22 * r, -0.98 * r);
      ctx.quadraticCurveTo(0.86 * r, -0.74 * r, 0.68 * r, -0.12 * r);
      ctx.quadraticCurveTo(0.66 * r, -0.52 * r, 0.22 * r, -0.58 * r);
      ctx.closePath();
    }
  }

  // Dibuja el icono de un poder con su forma, color y palpitacion.
  function drawIcon(ctx, type, x, y, r, timeSec, phase = 0, strength = 1) {
    const def = TYPE_BY_ID[type];
    if (!def) return;
    const pulse = 0.5 + 0.5 * Math.sin((timeSec || 0) * PULSE_SPEED + (phase || 0));
    const power = Math.max(0, Math.min(1, strength));

    // Halo que crece y se desvanece: sensacion de palpitacion.
    ctx.save();
    ctx.globalAlpha = (0.16 + 0.24 * pulse) * power;
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(x, y, r * (1.5 + 0.4 * pulse), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = (0.35 + 0.3 * pulse) * power;
    ctx.strokeStyle = def.glow;
    ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.beginPath();
    ctx.arc(x, y, r * (1.1 + 0.14 * pulse), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Forma: escala y aclara el color con cada latido.
    // `strength` tambien atenua el icono (los casilleros vacios del HUD se ven apagados).
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = Math.max(0.2, Math.min(1, 0.2 + 0.8 * power));
    ctx.scale(1 + pulse * 0.09, 1 + pulse * 0.09);
    ctx.shadowColor = def.color;
    ctx.shadowBlur = r * (0.35 + 0.75 * pulse) * power;
    ctx.fillStyle = mixColor(def.color, def.glow, 0.1 + 0.5 * pulse);
    ctx.strokeStyle = 'rgba(8, 17, 31, 0.8)';
    ctx.lineWidth = Math.max(1.2, r * 0.14);
    ctx.lineJoin = 'round';
    traceShape(ctx, def.shape, r);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Nave musical: pequeño caza que apunta a la izquierda, con su nota visible.
  function drawMelodyShip(ctx, ship, time) {
    const r = ship.r;
    const pulse = 0.5 + 0.5 * Math.sin(time * 6 + ship.phase);
    ctx.save();
    ctx.translate(ship.x, ship.y);

    ctx.globalAlpha = 0.16 + 0.14 * pulse;
    ctx.fillStyle = ship.color;
    ctx.beginPath();
    ctx.arc(0, 0, r * (1.55 + 0.2 * pulse), 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.shadowColor = ship.color;
    ctx.shadowBlur = 10 + 8 * pulse;
    ctx.fillStyle = ship.color;
    ctx.strokeStyle = 'rgba(8, 17, 31, 0.85)';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 1.05, 0);
    ctx.lineTo(-r * 0.1, -r * 0.86);
    ctx.lineTo(r * 0.18, -r * 0.34);
    ctx.lineTo(r * 1.0, 0);
    ctx.lineTo(r * 0.18, r * 0.34);
    ctx.lineTo(-r * 0.1, r * 0.86);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Disco central oscuro para que la nota resalte.
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#08111f';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ship.glow;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px "Segoe UI Symbol", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ship.glyph, 0, 1);

    ctx.fillStyle = ship.glow;
    ctx.globalAlpha = 0.9;
    ctx.font = 'bold 10px Arial';
    ctx.fillText(ship.noteName, 0, -r - 9);
    ctx.restore();
  }

  // Glifo musical que sube y se desvanece al destruir una nave.
  function drawMelodyGlyph(ctx, g) {
    const t = Math.min(1, g.age / g.life);
    const alpha = Math.max(0, 1 - t * t);
    const pop = 1 + 0.3 * Math.sin(Math.min(1, t * 3.2) * Math.PI);
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(Math.sin(g.age * 10) * 0.14);
    ctx.scale(pop, pop);

    ctx.globalAlpha = alpha * 0.7;
    ctx.strokeStyle = g.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -2, 9 + t * 22, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${g.size}px "Segoe UI Symbol", Arial, sans-serif`;
    ctx.shadowColor = g.color;
    ctx.shadowBlur = 16;
    ctx.fillStyle = g.glow;
    ctx.fillText(g.glyph, 0, 0);
    ctx.restore();
  }

  function drawMelody(ctx, time) {
    const m = state.melody;
    if (!m.ships.length && !m.glyphs.length && !m.sparks.length) return;
    for (const ship of m.ships) drawMelodyShip(ctx, ship, time);

    if (m.sparks.length) {
      ctx.save();
      for (const s of m.sparks) {
        ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    for (const g of m.glyphs) drawMelodyGlyph(ctx, g);
  }

  function draw(ctx) {
    const now = performance.now() / 1000;
    for (const item of state.items) {
      drawIcon(ctx, item.type, item.x, item.y, item.r, now, item.phase, 1);
    }
    drawMelody(ctx, now);
  }

  function getModifiers() {
    return {
      shieldActive: state.effects.shield > 0,
      // Poder Velocidad: duplica la cadencia de disparo (no cambia el movimiento).
      fireRateMul: state.effects.speed > 0 ? 2 : 1,
      doubleShot: state.effects.shots > 0,
      tripleShips: state.effects.tripleShips > 0,
      robotActive: state.effects.robot > 0,
      effects: { ...state.effects },
    };
  }

  // El marco muestra siempre el poder temporal que acaba primero.
  function getFuse() {
    let best = null;
    for (const timed of TIMED_EFFECTS) {
      const remaining = state.effects[timed.key];
      if (remaining <= 0) continue;
      const def = TYPES.find((t) => t.type === timed.type);
      const candidate = {
        type: timed.type,
        name: def.name,
        color: def.color,
        remaining,
        total: timed.duration,
        progress: 1 - remaining / timed.duration,
      };
      if (!best || candidate.remaining < best.remaining) best = candidate;
    }
    return best;
  }

  // Orden fijo de los 8 casilleros de habilidad (uno por tipo de poder).
  // Incluye `chance` para que los tests puedan comprobar el reparto de drops.
  function getTypes() {
    return TYPES.map((t) => ({ type: t.type, name: t.name, color: t.color, label: t.label, chance: t.chance }));
  }

  window.GamePowers = { reset, maybeDrop, update, draw, drawIcon, getModifiers, getFuse, getTypes, activate: applyEffect };
})();
