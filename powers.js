/*
  Powers module (archivo separado)
  - Poderes que caen en bolitas y se activan al tocarlos.
  - Cada poder tiene una forma, color y palpitacion propias.
  - Probabilidades al soltar: salud 8%, escudo 20%, disparos 14%, velocidad 14%, nave x3 14%,
    laser 22%, robot 8%.
  - Escudo, disparos, velocidad, nave x3, laser y robot son temporales; su tiempo se muestra en el marco del juego.
  - El orden de TYPES define los 7 casilleros fijos de habilidad del HUD.
*/
(() => {
  'use strict';

  const PULSE_SPEED = 5.2;

  // Formas: cross (cruz), shield (escudo), double (doble disparo), bolt (rayo), trio (tres naves), beam (haz laser), robot (robot).
  // El orden de esta lista es el orden de los 7 casilleros fijos del HUD.
  const TYPES = [
    { type: 'salud',       chance: 8,  color: '#35f28f', glow: '#b5ffd6', shape: 'cross',  label: '+',  name: 'Salud' },
    { type: 'escudo',      chance: 20, color: '#35c8ff', glow: '#b8ecff', shape: 'shield', label: 'E',  name: 'Escudo' },
    { type: 'disparos',    chance: 14, color: '#ffc233', glow: '#ffe9a6', shape: 'double', label: 'D',  name: 'Disparos' },
    { type: 'velocidad',   chance: 14, color: '#ff5fc8', glow: '#ffb9e8', shape: 'bolt',   label: 'V',  name: 'Velocidad' },
    { type: 'multiplicar', chance: 14, color: '#a970ff', glow: '#e0ccff', shape: 'trio',   label: '×3', name: 'Nave ×3' },
    { type: 'laser',       chance: 22, color: '#ff4d6d', glow: '#ffd6e0', shape: 'beam',   label: 'LZ', name: 'Láser' },
    { type: 'robot',       chance: 8,  color: '#9fe8ff', glow: '#ffffff', shape: 'robot',  label: 'RB', name: 'Robot' },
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
    },
    dropChance: 0.35, // probabilidad de que aparezca un poder al eliminar enemigo
  };

  function reset() {
    state.items = [];
    state.effects.shield = 0;
    state.effects.speed = 0;
    state.effects.shots = 0;
    state.effects.tripleShips = 0;
    state.effects.laser = 0;
    state.effects.robot = 0;
  }

  // Selecciona tipo por probabilidad (8/20/14/14/14/22/8).
  function pickType() {
    const roll = Math.random() * 100;
    let acc = 0;
    for (const t of TYPES) {
      acc += t.chance;
      if (roll <= acc) return t;
    }
    return TYPES[TYPES.length - 1];
  }

  function maybeDrop(x, y) {
    if (Math.random() > state.dropChance) return;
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
  }

  function applyEffect(type, game) {
    const p = game.player;
    if (!p) return;
    if (type === 'salud') {
      // Salud: recupera el 10% de HP sin pasar el máximo.
      p.hp = Math.min(p.maxHp, p.hp + Math.max(1, Math.round(p.maxHp * 0.1)));
    } else {
      const timed = TIMED_EFFECTS.find((e) => e.type === type);
      if (timed) state.effects[timed.key] = Math.max(state.effects[timed.key], timed.duration);
    }
  }

  function update(dt, game) {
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

  function draw(ctx) {
    const now = performance.now() / 1000;
    for (const item of state.items) {
      drawIcon(ctx, item.type, item.x, item.y, item.r, now, item.phase, 1);
    }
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

  // Orden fijo de los 7 casilleros de habilidad (uno por tipo de poder).
  function getTypes() {
    return TYPES.map((t) => ({ type: t.type, name: t.name, color: t.color, label: t.label }));
  }

  window.GamePowers = { reset, maybeDrop, update, draw, drawIcon, getModifiers, getFuse, getTypes, activate: applyEffect };
})();
