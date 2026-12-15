/*
  Powers module (archivo separado)
  - Poderes que caen en bolitas y se activan al tocarlos.
  - Probabilidades al soltar: salud 10%, escudo 50%, disparos 20%, velocidad 20%.
  - Escudo, disparos y velocidad son temporales; su tiempo se muestra en el marco del juego.
*/
(() => {
  'use strict';

  const TYPES = [
    { type: 'salud',     chance: 10, color: '#4dff88', label: 'S', name: 'Salud' },
    { type: 'escudo',    chance: 50, color: '#66cfff', label: 'E', name: 'Escudo' },
    { type: 'disparos',  chance: 20, color: '#ffcc4d', label: 'D', name: 'Disparos' },
    { type: 'velocidad', chance: 20, color: '#ff7ad9', label: 'V', name: 'Velocidad' },
  ];

  // Duración de cada poder temporal (el marco del juego usa estos valores).
  const TIMED_EFFECTS = [
    { key: 'shield', type: 'escudo', duration: 6 },
    { key: 'shots', type: 'disparos', duration: 8 },
    { key: 'speed', type: 'velocidad', duration: 8 },
  ];

  const state = {
    items: [],
    effects: {
      shield: 0,
      speed: 0,
      shots: 0,
    },
    dropChance: 0.35, // probabilidad de que aparezca un poder al eliminar enemigo
  };

  function reset() {
    state.items = [];
    state.effects.shield = 0;
    state.effects.speed = 0;
    state.effects.shots = 0;
  }

  // Selecciona tipo por probabilidad (10/50/20/20).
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

  function draw(ctx) {
    for (const item of state.items) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.r, 0, Math.PI * 2);
      ctx.fillStyle = item.color;
      ctx.globalAlpha = 0.9;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#08111f';
      ctx.font = 'bold 13px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.label, item.x, item.y + 0.5);
      ctx.restore();
    }
  }

  function getModifiers() {
    return {
      shieldActive: state.effects.shield > 0,
      speedMul: state.effects.speed > 0 ? 1.4 : 1,
      doubleShot: state.effects.shots > 0,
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

  window.GamePowers = { reset, maybeDrop, update, draw, getModifiers, getFuse, activate: applyEffect };
})();
