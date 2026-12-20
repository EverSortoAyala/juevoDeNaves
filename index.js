/*
  Juego de Naves - logica principal (ES6 + Canvas)
  Mouse: mueve la nave de forma directa (desplazamiento relativo).
  El giro usa una tecla configurable (por defecto Espacio) en pasos de 15°.
  Todas las acciones (movimiento, habilidades y menú) se asignan a una tecla
  o a un botón del mouse desde el menú Configuración.
*/
(() => {
  'use strict';

  const CONFIG = {
    PLAYER_MAX_HP: 500,
    PLAYER_LIVES: 3,
    PLAYER_SPEED: 280,
    PLAYER_FIRE_DELAY: 0.22,
    PLAYER_BULLET_SPEED: 520,
    PLAYER_BULLET_DMG: 20,
    PLAYER_INVULN_TIME: 2.0,
    BOSS_SCORE: 600,
    SATELLITE_BASE_SPEED: 70,
    SATELLITE_SPEED_STEP: 20,
    // Transformacion en robot: barra de carga, animacion, duracion y efectos.
    ROBOT_CHARGE_MAX: 2000,
    ROBOT_DURATION: 30,
    ROBOT_TRANSFORM_TIME: 1.2,
    ROBOT_DAMAGE_MUL: 1.10,           // +10% de dano
    ROBOT_SPEED_MUL: 0.96,            // -4% de velocidad de movimiento
    ENEMY_SCORE_LEVEL_DROP: 0.08,     // -8% acumulativo por Nivel del HUD
    PLAYER_TURN_SPEED: 3.2,           // rad/s al girar con teclas/botones
    ROTATE_STEP_DEG: 15,              // giro por toque de la tecla de giro
    ROTATE_HOLD_DELAY_MS: 260,        // espera antes de repetir al mantener
    ROTATE_HOLD_REPEAT_MS: 90,        // intervalo entre pasos al mantener
  };
  CONFIG.BOSS_MAX_HP = CONFIG.PLAYER_MAX_HP * 4; // 2000
  const RIGHT_HOLD_MS = 250; // clic derecho rápido cambia; mantener activa
  const MAX_ABILITY_STACK = 3; // copias máximas del mismo poder por casillero
  // Habilidades que los jefes (de cualquier nivel) usan igual que el jugador.
  const BOSS_ABILITIES = [
    { type: 'escudo',      name: 'Escudo',   color: '#35c8ff' },
    { type: 'velocidad',   name: 'Velocidad', color: '#ff5fc8' },
    { type: 'disparos',    name: 'Disparos',  color: '#ffc233' },
    { type: 'multiplicar', name: 'Nave ×3',   color: '#a970ff' },
    { type: 'salud',       name: 'Salud',     color: '#35f28f' },
  ];
  const BOSS_ABILITY_FIRST_DELAY = 6.0;
  const BOSS_ABILITY_COOLDOWN_MIN = 9.0;
  const BOSS_ABILITY_COOLDOWN_MAX = 12.0;
  const BOSS_ABILITY_DURATION = 4.5;
  const BOSS_ABILITY_SPEED_MUL = 1.5;
  const BOSS_CLONE_OFFSET = 70;
  // Poder "Ruta Segura": carriles verticales y trayectorias futuras de balas.
  const ROUTE_LANES = 12;
  const ROUTE_LOOKAHEAD = 1.6; // segundos que se proyectan los disparos
  const ROUTE_BAND_HALF = 100; // franja alrededor del jugador que define el peligro

  const SETTINGS_STORAGE_KEY = 'juegoNaves.config.v1';
  // Cada acción se guarda con el código de tecla (KeyboardEvent.code) o con un
  // botón del mouse: Mouse0 izquierdo, Mouse1 medio, Mouse2 derecho, Mouse3/4 extra.
  const DEFAULT_BINDINGS = {
    moveUp: 'KeyW',
    moveDown: 'KeyS',
    moveLeft: 'KeyA',
    moveRight: 'KeyD',
    rotateLeft: 'ArrowLeft',
    rotateRight: 'ArrowRight',
    rotateStep: 'Space',
    changeAbility: 'KeyE',
    activateAbility: 'KeyF',
    abilityGesture: 'Mouse2',
    menu: 'KeyR',
    menuUp: 'ArrowUp',
    menuDown: 'ArrowDown',
    menuConfirm: 'Enter',
    menuBack: 'Escape',
  };
  const ACTION_LABELS = {
    moveUp: 'Mover arriba',
    moveDown: 'Mover abajo',
    moveLeft: 'Mover izquierda',
    moveRight: 'Mover derecha',
    rotateLeft: 'Girar izquierda',
    rotateRight: 'Girar derecha',
    rotateStep: 'Girar 15°',
    changeAbility: 'Cambiar habilidad',
    activateAbility: 'Activar habilidad',
    abilityGesture: 'Habilidad (rápido/mantenido)',
    menu: 'Volver al menú',
    menuUp: 'Arriba',
    menuDown: 'Abajo',
    menuConfirm: 'Confirmar',
    menuBack: 'Atrás',
  };
  const ACTION_GROUPS = [
    { title: 'Movimiento', actions: ['moveUp', 'moveDown', 'moveLeft', 'moveRight', 'rotateLeft', 'rotateRight', 'rotateStep'] },
    { title: 'Habilidades', actions: ['changeAbility', 'activateAbility', 'abilityGesture'] },
    { title: 'Menú', actions: ['menu', 'menuUp', 'menuDown', 'menuConfirm', 'menuBack'] },
  ];
  const ACTION_ORDER = ACTION_GROUPS.flatMap((group) => group.actions);
  const MOUSE_BUTTON_NAMES = {
    Mouse0: 'CLIC IZQ',
    Mouse1: 'CLIC MEDIO',
    Mouse2: 'CLIC DER',
    Mouse3: 'BOTÓN 4',
    Mouse4: 'BOTÓN 5',
  };
  // Filas de Configuración: secciones, asignaciones, sensibilidades y acciones.
  function buildSettingsRows() {
    const rows = [];
    for (const group of ACTION_GROUPS) {
      rows.push({ type: 'header', label: group.title });
      for (const action of group.actions) rows.push({ type: 'binding', action });
    }
    rows.push({ type: 'header', label: 'Ratón' });
    rows.push({ type: 'slider', key: 'moveSensitivity', label: 'Sensibilidad de movimiento' });
    rows.push({ type: 'action', action: 'reset', label: 'Restablecer valores' });
    rows.push({ type: 'action', action: 'back', label: 'Volver' });
    return rows;
  }
  const SETTINGS_ROWS = buildSettingsRows();
  const SENS_MIN = 0.25;
  const SENS_MAX = 2.5;
  const SENS_STEP = 0.05;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const SETTINGS_VIEW = { top: 150, bottom: H - 80 };
  const SETTINGS_ROW_H = 30;
  const SETTINGS_HEADER_H = 26;
  const SETTINGS_BOX_X = W / 2 - 320;
  const SETTINGS_BOX_W = 640;
  // Posición de cada fila dentro de la lista desplazable de Configuración.
  const SETTINGS_LAYOUT = (() => {
    let y = 0;
    const items = SETTINGS_ROWS.map((row) => {
      const h = row.type === 'header' ? SETTINGS_HEADER_H : SETTINGS_ROW_H;
      const item = { row, y, h };
      y += h;
      return item;
    });
    return { items, total: y };
  })();

  // Niveles registrados por los scripts de levels/ (se cargan antes que index.js).
  const LEVEL_DEFS = (window.GameLevels && Array.isArray(window.GameLevels.list) ? window.GameLevels.list.slice() : [])
    .sort((a, b) => a.id - b.id);
  function getLevelDef(id) { return LEVEL_DEFS.find((def) => def.id === id) || null; }

  const state = {
    screen: 'menu', // menu | levelSelect | settings | playing
    menuIndex: 0,
    menuX: W / 2 - 160,
    menuY: 240,
    levelIndex: 0,
    config: loadConfig(),
    settingsIndex: 0,
    settingsScroll: 0,
    capturing: null,
    draggingSlider: null,
    levels: LEVEL_DEFS.map((def) => ({ id: def.id, name: def.name, unlocked: def.unlocked !== false })),
    currentLevelDef: null,
    held: new Set(), // teclas y botones del mouse presionados ahora mismo
    // Mouse: posición virtual para menús y deltas acumulados para mover la nave.
    mouse: {
      x: W * 0.2, y: H * 0.5, active: false, locked: false, dx: 0, dy: 0,
    },
    // Giro por pasos de la tecla configurable: primer toque y repetición al mantener.
    rotateStepHeld: false,
    rotateStepNextAt: 0,
    // Posición y arrastre del menú
    menuDragging: false,
    menuDragStart: { x: 0, y: 0 },
    // Gesto de habilidad: clic rápido cambia, mantener activa.
    gesture: { down: false, downAt: 0, activated: false },
    player: null,
    bullets: [],
    enemyBullets: [],
    particles: [],
    boss: null,
    score: 0,
    lives: CONFIG.PLAYER_LIVES,
    gameOver: false,
    win: false,
    lastTime: 0,
    levelSpeedBonus: 0,
    currentLevel: 1,
  };

  const rand = (min, max) => Math.random() * (max - min) + min;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // Wrap del escenario: al cruzar un borde, la posición reaparece en el opuesto.
  const wrapCoord = (v, max) => ((v % max) + max) % max;

  // --- Configuración (asignaciones y sensibilidades) ---
  function defaultConfig() {
    return {
      bindings: { ...DEFAULT_BINDINGS },
      moveSensitivity: 1,
    };
  }

  function clampSensitivity(value) {
    const v = Math.max(SENS_MIN, Math.min(SENS_MAX, Number(value) || 1));
    return Math.round(v / SENS_STEP) * SENS_STEP;
  }

  // Migra configuraciones viejas ({ keys, sensitivity }) al modelo nuevo.
  function loadConfig() {
    const cfg = defaultConfig();
    try {
      if (typeof localStorage === 'undefined') return cfg;
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return cfg;
      const data = JSON.parse(raw);
      if (!data) return cfg;
      const stored = data.bindings || data.keys || {};
      const storedActions = new Set();
      for (const action of ACTION_ORDER) {
        if (typeof stored[action] === 'string' && stored[action]) {
          cfg.bindings[action] = stored[action];
          storedActions.add(action);
        }
      }
      // La antigua tecla por defecto de "Activar habilidad" (A) ahora es
      // "Mover izquierda"; si el jugador no la había cambiado, se actualiza.
      if (stored.activateAbility === 'KeyA' && !stored.moveLeft) {
        cfg.bindings.activateAbility = DEFAULT_BINDINGS.activateAbility;
      }
      if (typeof data.sensitivity === 'number') cfg.moveSensitivity = clampSensitivity(data.sensitivity);
      if (typeof data.moveSensitivity === 'number') cfg.moveSensitivity = clampSensitivity(data.moveSensitivity);
      normalizeBindings(cfg.bindings, storedActions);
    } catch (_) {
      // localStorage puede estar bloqueado: se usan valores por defecto.
    }
    return cfg;
  }

  // Evita duplicados: conserva primero lo guardado y desasigna los valores
  // por defecto que chocaron con la configuración existente.
  function normalizeBindings(bindings, storedActions) {
    const used = new Set();
    const order = [
      ...ACTION_ORDER.filter((action) => storedActions.has(action)),
      ...ACTION_ORDER.filter((action) => !storedActions.has(action)),
    ];
    for (const action of order) {
      const token = bindings[action];
      if (!token || used.has(token)) { bindings[action] = ''; continue; }
      used.add(token);
    }
  }

  function saveConfig() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(state.config));
      }
    } catch (_) {
      // No romper la partida si no se puede guardar.
    }
  }

  function resetConfig() {
    state.config = defaultConfig();
    saveConfig();
  }

  function keyLabel(code) {
    if (!code) return '—';
    const names = {
      Space: 'ESPACIO', Enter: 'ENTER', Escape: 'ESC', Backspace: 'BACKSPACE', Tab: 'TAB',
      ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
      ShiftLeft: 'SHIFT IZQ', ShiftRight: 'SHIFT DER',
      ControlLeft: 'CTRL IZQ', ControlRight: 'CTRL DER',
      AltLeft: 'ALT IZQ', AltRight: 'ALT DER',
    };
    if (names[code]) return names[code];
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    if (code.startsWith('Numpad')) return `NUM ${code.slice(6)}`;
    return code.toUpperCase();
  }

  function bindingLabel(token) {
    if (!token) return '—';
    return MOUSE_BUTTON_NAMES[token] || keyLabel(token);
  }

  function bindingFor(action) {
    return state.config.bindings[action] || '';
  }

  function actionForToken(token) {
    return ACTION_ORDER.find((action) => bindingFor(action) === token) || null;
  }

  function isHeld(action) {
    const token = bindingFor(action);
    return !!token && state.held.has(token);
  }

  function selectableSettingsRows() {
    return SETTINGS_ROWS.filter((row) => row.type !== 'header');
  }

  function currentSettingsRow() {
    return selectableSettingsRows()[state.settingsIndex] || null;
  }

  function settingsRowItem(row) {
    return SETTINGS_LAYOUT.items.find((item) => item.row === row) || null;
  }

  function settingsSliderRect(key) {
    const item = SETTINGS_LAYOUT.items.find((i) => i.row.type === 'slider' && i.row.key === key);
    if (!item) return { x: 0, y: 0, w: 0, h: 0 };
    const y = SETTINGS_VIEW.top + item.y - state.settingsScroll;
    return { x: W / 2 + 40, y: y + 8, w: 190, h: 14 };
  }

  function setSensitivityFromX(key, x) {
    const r = settingsSliderRect(key);
    if (!r.w) return;
    const ratio = clamp((x - r.x) / r.w, 0, 1);
    state.config[key] = clampSensitivity(SENS_MIN + ratio * (SENS_MAX - SENS_MIN));
  }

  function adjustSensitivity(key, direction) {
    state.config[key] = clampSensitivity(state.config[key] + direction * SENS_STEP);
    saveConfig();
  }

  function settingsMaxScroll() {
    const viewH = SETTINGS_VIEW.bottom - SETTINGS_VIEW.top;
    return Math.max(0, SETTINGS_LAYOUT.total - viewH);
  }

  // Mantiene visible la fila seleccionada dentro de la lista desplazable.
  function ensureSettingsVisible() {
    const item = settingsRowItem(currentSettingsRow());
    if (!item) return;
    const viewH = SETTINGS_VIEW.bottom - SETTINGS_VIEW.top;
    if (item.y - state.settingsScroll < 0) state.settingsScroll = item.y;
    else if (item.y + item.h - state.settingsScroll > viewH) state.settingsScroll = item.y + item.h - viewH;
    state.settingsScroll = clamp(state.settingsScroll, 0, settingsMaxScroll());
  }

  function assignBinding(action, token) {
    if (!ACTION_ORDER.includes(action)) return;
    if (token === 'Escape') { state.capturing = null; return; }
    const current = bindingFor(action);
    const other = ACTION_ORDER.find((a) => a !== action && bindingFor(a) === token);
    if (other) state.config.bindings[other] = current;
    state.config.bindings[action] = token;
    state.capturing = null;
    saveConfig();
  }

  function openSettings() {
    state.screen = 'settings';
    state.settingsIndex = 0;
    state.settingsScroll = 0;
    state.capturing = null;
    state.draggingSlider = null;
    resetAbilityGesture();
  }

  function makePlayer() {
    return {
      x: W * 0.2,
      y: H * 0.5,
      r: 18,
      hp: CONFIG.PLAYER_MAX_HP,
      maxHp: CONFIG.PLAYER_MAX_HP,
      fireCooldown: 0,
      invuln: 0,
      blink: 0,
      exploding: 0,
      angle: 0,
      abilities: [null, null, null],
      selectedAbility: 0,
      // Ralentizacion temporal (tentaculo del pulpo en el nivel 2).
      slowTimer: 0,
      slowFactor: 1,
      // Robot: carga con puntos de enemigos, animacion y tiempo activo.
      robotCharge: 0,
      robotTriggered: false,        // la transformacion ya se consumio en esta partida
      robotTransformTimer: 0,       // segundos que quedan de la animacion
      robotTimer: 0,                // segundos que quedan como robot
    };
  }

  function resetRun() {
    state.player = makePlayer();
    state.bullets = [];
    state.enemyBullets = [];
    state.particles = [];
    state.boss = null;
    state.score = 0;
    state.lives = CONFIG.PLAYER_LIVES;
    state.gameOver = false;
    state.win = false;
    state.lastTime = 0;
    state.levelSpeedBonus = 0;
    // Cada nivel inicializa su propio estado (enemigos, jefe, temporizadores).
    state.currentLevelDef = getLevelDef(state.currentLevel);
    if (state.currentLevelDef && state.currentLevelDef.reset) state.currentLevelDef.reset(api);
    resetAbilityGesture();
    resetMouseMovement();
    if (window.GamePowers) window.GamePowers.reset();
  }

  function startLevel(levelId) {
    state.currentLevel = levelId;
    resetRun();
    state.mouse.active = true;
    state.screen = 'playing';
  }

  function restAtMenu() {
    if (!state.player) state.player = makePlayer();
    state.player.hp = state.player.maxHp;
    state.player.exploding = 0;
    state.player.invuln = 0;
    state.screen = 'menu';
    resetMouseMovement();
  }

  function goMenu() {
    state.screen = 'menu';
    state.gameOver = false;
    state.win = false;
    state.capturing = null;
    state.draggingSlider = null;
    resetAbilityGesture();
    resetMouseMovement();
  }

  // Limpia deltas de mouse y estado del giro por pasos al cambiar de pantalla.
  function resetMouseMovement() {
    state.mouse.dx = 0;
    state.mouse.dy = 0;
    state.rotateStepHeld = false;
    state.rotateStepNextAt = 0;
  }

  // --- Entrada (teclado y botones del mouse) ---
  function shouldPreventDefault(code) {
    return ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)
      || ACTION_ORDER.some((action) => bindingFor(action) === code);
  }

  // Ejecuta la acción semántica, venga de tecla o de botón del mouse.
  function handleActionPress(action) {
    if (!action) return;
    if (state.screen === 'menu') { handleMenuAction(action); return; }
    if (state.screen === 'levelSelect') { handleLevelAction(action); return; }
    if (state.screen === 'settings') { handleSettingsAction(action); return; }
    if (state.screen !== 'playing') return;
    if (action === 'changeAbility') cycleAbility();
    else if (action === 'activateAbility') activateSelectedAbility();
    else if (action === 'menu') goMenu();
    else if (action === 'menuConfirm' && (state.gameOver || state.win)) goMenu();
    else if (action === 'abilityGesture') startAbilityGesture();
  }

  window.addEventListener('keydown', (e) => {
    const code = e.code;

    // Captura de asignación: la siguiente tecla (o botón) se guarda.
    if (state.screen === 'settings' && state.capturing) {
      e.preventDefault();
      if (e.repeat) return; // ignorar repeticiones de la tecla que abrió la captura
      if (code === 'Escape') { state.capturing = null; return; }
      assignBinding(state.capturing, code);
      return;
    }

    state.held.add(code);
    if (shouldPreventDefault(code)) e.preventDefault();

    // Ajuste de sensibilidad con flechas (independiente de las asignaciones).
    if (state.screen === 'settings') {
      const row = currentSettingsRow();
      if (row && row.type === 'slider') {
        if (code === 'ArrowLeft') { adjustSensitivity(row.key, -1); return; }
        if (code === 'ArrowRight') { adjustSensitivity(row.key, 1); return; }
      }
    }

    if (e.repeat) return;
    const action = actionForToken(code) || (code === 'Backspace' ? 'menuBack' : null);
    if (action) handleActionPress(action);
  });

  window.addEventListener('keyup', (e) => {
    state.held.delete(e.code);
    if (state.gesture.down && bindingFor('abilityGesture') === e.code) endAbilityGesture();
  });

  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  // Pointer Lock: confina el mouse al canvas (sale con Esc, comportamiento nativo del navegador).
  function lockMouse() {
    if (canvas.requestPointerLock) canvas.requestPointerLock();
  }
  document.addEventListener('pointerlockchange', () => {
    state.mouse.locked = document.pointerLockElement === canvas;
    if (state.mouse.locked) state.mouse.active = true;
  });
  document.addEventListener('pointerlockerror', () => { state.mouse.locked = false; });

  canvas.addEventListener('mousemove', (e) => {
    if (state.menuDragging && state.screen === 'menu') {
      const sens = state.config.moveSensitivity;
      // Calcular cuánto se movió el mouse desde que se empezó el arrastre
      const deltaX = e.clientX - state.menuDragStart.x;
      const deltaY = e.clientY - state.menuDragStart.y;
      // Aplicar sensibilidad: el menú se mueve delta * sensibilidad píxeles
      state.menuX = clamp(state.menuPosAtStart.x + deltaX * sens, 0, W - 320);
      state.menuY = clamp(state.menuPosAtStart.y + deltaY * sens, 0, H - 4 * 60 - 80);
    }
    if (state.screen === 'settings' && state.draggingSlider) {
      setSensitivityFromX(state.draggingSlider, canvasPos(e).x);
      return;
    }

    // En partida el mouse mueve la nave directamente: se acumulan los deltas
    // (con Pointer Lock o con el cursor sobre el canvas) y update() los aplica.
    if (state.screen === 'playing') {
      const p = state.player;
      if (p && !state.gameOver && !state.win && p.exploding <= 0) {
        const sens = state.config.moveSensitivity;
        state.mouse.dx += (e.movementX || 0) * sens;
        state.mouse.dy += (e.movementY || 0) * sens;
      }
      state.mouse.active = true;
      return;
    }

    if (state.mouse.locked) {
      // Fuera de partida el cursor virtual sigue usando deltas con Pointer Lock.
      const sens = state.config.moveSensitivity;
      state.mouse.x = clamp(state.mouse.x + e.movementX * sens, 0, W);
      state.mouse.y = clamp(state.mouse.y + e.movementY * sens, 0, H);
    } else {
      const pos = canvasPos(e);
      state.mouse.x = clamp(pos.x, 0, W);
      state.mouse.y = clamp(pos.y, 0, H);
    }
    state.mouse.active = true;
  });
  canvas.addEventListener('mouseleave', () => {
    // Si está bloqueado el puntero no debe "salir" lógicamente del canvas.
    if (!state.mouse.locked) state.mouse.active = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('auxclick', (e) => e.preventDefault());
  canvas.addEventListener('mousedown', (e) => {
    // Captura de asignación: cualquier botón del mouse es válido.
    if (state.screen === 'settings' && state.capturing) {
      e.preventDefault();
      assignBinding(state.capturing, `Mouse${e.button}`);
      return;
    }

    // En partida, cualquier clic fija el mouse al canvas.
    if (state.screen === 'playing' && !state.mouse.locked) lockMouse();
    e.preventDefault();

    // Las barras de sensibilidad se pueden arrastrar con clic izquierdo.
    if (state.screen === 'settings' && e.button === 0) {
      const pos = canvasPos(e);
      const rows = selectableSettingsRows();
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (row.type !== 'slider') continue;
        const r = settingsSliderRect(row.key);
        if (pos.x >= r.x - 10 && pos.x <= r.x + r.w + 10 && pos.y >= r.y - 10 && pos.y <= r.y + r.h + 10) {
          state.settingsIndex = i;
          state.draggingSlider = row.key;
          setSensitivityFromX(row.key, pos.x);
          return;
        }
      }
    }

    // Manejo de arrastre del menú (solo en pantalla de menú)
    if (state.screen === 'menu') {
      const clickX = e.clientX;
      const clickY = e.clientY;
      // Verificar si el clic está dentro del rectángulo del menú (título + items)
      // El menú tiene 320 de ancho, empieza en menuX, y items van desde menuY
      const menuRight = state.menuX + 320;
      const menuBottom = state.menuY + 4 * 60 + 40; // título + 4 items * 60px + border
      if (clickX >= state.menuX && clickX <= menuRight && clickY >= state.menuY && clickY <= menuBottom) {
        state.menuDragging = true;
        // Guardar posición absoluta del mouse y del menú al iniciar el arrastre
        state.menuDragStart = { x: clickX, y: clickY };
        state.menuPosAtStart = { x: state.menuX, y: state.menuY };
      }
      return;
    }

    const token = `Mouse${e.button}`;
    state.held.add(token);
    const action = actionForToken(token);
    if (action) handleActionPress(action);
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0 && state.draggingSlider) {
      state.draggingSlider = null;
      saveConfig();
      return;
    }
    // Si estaba arrastrando el menú, detener el arrastre
    if (state.menuDragging) {
      state.menuDragging = false;
      // Si sueltamos sobre un ítem del menú, seleccionarlo
      if (state.screen === 'menu') {
        const mouseX = state.mouse.x;
        const mouseY = state.mouse.y;
        const items = MENU_ITEMS;
        for (let i = 0; i < items.length; i++) {
          const y = state.menuY + i * 60;
          if (mouseX >= state.menuX && mouseX <= state.menuX + 320 && mouseY >= y && mouseY <= y + 40) {
            state.menuIndex = i;
            // Ejecutar la acción del ítem seleccionado
            const choice = items[i];
            if (choice === 'Jugar') startLevel(state.currentLevel || 1);
            if (choice === 'Niveles') state.screen = 'levelSelect';
            if (choice === 'Descansar') restAtMenu();
            if (choice === 'Configuración') openSettings();
            break;
          }
        }
      }
      return;
    }
    const token = `Mouse${e.button}`;
    state.held.delete(token);
    if (state.gesture.down && bindingFor('abilityGesture') === token) endAbilityGesture();
  });

  window.addEventListener('blur', () => {
    state.held.clear();
    resetAbilityGesture();
    if (state.draggingSlider) saveConfig();
    state.draggingSlider = null;
  });

  function resetAbilityGesture() {
    state.gesture.down = false;
    state.gesture.downAt = 0;
    state.gesture.activated = false;
  }

  function cycleAbility() {
    const p = state.player;
    if (!p) return;
    p.selectedAbility = (p.selectedAbility + 1) % p.abilities.length;
  }

  // Gesto dual: mantener el botón activa la habilidad; un clic rápido cambia.
  function startAbilityGesture() {
    const p = state.player;
    if (state.screen !== 'playing' || !p || state.gameOver || state.win || p.exploding > 0) return;
    state.gesture.down = true;
    state.gesture.downAt = performance.now();
    state.gesture.activated = false;
  }

  function endAbilityGesture() {
    if (!state.gesture.down) return;
    const heldMs = performance.now() - state.gesture.downAt;
    const wasActivated = state.gesture.activated;
    resetAbilityGesture();
    if (wasActivated || heldMs >= RIGHT_HOLD_MS) return;
    if (state.screen !== 'playing') return;
    const p = state.player;
    if (!p || state.gameOver || state.win || p.exploding > 0) return;
    cycleAbility();
  }

  // Mantener el botón activa al superar el umbral, sin esperar a soltar.
  function updateAbilityGesture() {
    const g = state.gesture;
    if (!g.down || g.activated) return;
    const p = state.player;
    if (state.screen !== 'playing' || !p || state.gameOver || state.win || p.exploding > 0) {
      resetAbilityGesture();
      return;
    }
    if (performance.now() - g.downAt >= RIGHT_HOLD_MS) {
      activateSelectedAbility();
      g.activated = true;
    }
  }

  const MENU_ITEMS = ['Jugar', 'Niveles', 'Descansar', 'Configuración'];

  function handleMenuAction(action) {
    if (action === 'menuUp') state.menuIndex = (state.menuIndex + MENU_ITEMS.length - 1) % MENU_ITEMS.length;
    if (action === 'menuDown') state.menuIndex = (state.menuIndex + 1) % MENU_ITEMS.length;
    if (action === 'menuConfirm') {
      const choice = MENU_ITEMS[state.menuIndex];
      if (choice === 'Jugar') startLevel(state.currentLevel || 1);
      if (choice === 'Niveles') state.screen = 'levelSelect';
      if (choice === 'Descansar') restAtMenu();
      if (choice === 'Configuración') openSettings();
    }
  }

  function handleLevelAction(action) {
    if (action === 'menuUp') state.levelIndex = (state.levelIndex + state.levels.length - 1) % state.levels.length;
    if (action === 'menuDown') state.levelIndex = (state.levelIndex + 1) % state.levels.length;
    if (action === 'menuConfirm') {
      const lvl = state.levels[state.levelIndex];
      if (lvl && lvl.unlocked) startLevel(lvl.id);
    }
    if (action === 'menuBack') state.screen = 'menu';
  }

  function handleSettingsAction(action) {
    const rows = selectableSettingsRows();
    const row = rows[state.settingsIndex];
    if (!row) return;

    if (action === 'menuUp') {
      state.settingsIndex = (state.settingsIndex + rows.length - 1) % rows.length;
      ensureSettingsVisible();
      return;
    }
    if (action === 'menuDown') {
      state.settingsIndex = (state.settingsIndex + 1) % rows.length;
      ensureSettingsVisible();
      return;
    }
    if (action === 'menuConfirm') {
      if (row.type === 'binding') state.capturing = row.action;
      else if (row.type === 'action' && row.action === 'reset') resetConfig();
      else if (row.type === 'action' && row.action === 'back') { saveConfig(); goMenu(); }
      return;
    }
    if (action === 'menuBack') {
      saveConfig();
      goMenu();
    }
  }

  // --- Habilidades (slots) ---
  // Cada casillero guarda hasta 3 copias del mismo poder; se activan una por una.
  function addAbilityToSlot(ability) {
    const p = state.player;
    if (!p) return;
    // Si ya existe el mismo tipo, apila en un casillero que no esté lleno.
    const stackIdx = p.abilities.findIndex((s) => s && s.type === ability.type && (s.count || 1) < MAX_ABILITY_STACK);
    if (stackIdx !== -1) {
      const slot = p.abilities[stackIdx];
      slot.count = (slot.count || 1) + 1;
      return;
    }
    // El tipo ya existe pero su stack está al máximo: no se supera el tope de 3.
    if (p.abilities.some((s) => s && s.type === ability.type)) return;
    let idx = p.abilities.findIndex((s) => s === null);
    if (idx === -1) idx = p.selectedAbility;
    p.abilities[idx] = { ...ability, count: 1 };
  }
  function activateSelectedAbility() {
    const p = state.player;
    if (!p) return;
    const ability = p.abilities[p.selectedAbility];
    if (!ability) return;
    if (window.GamePowers && typeof window.GamePowers.activate === 'function') {
      window.GamePowers.activate(ability.type, { player: p });
    }
    if (typeof ability.activate === 'function') {
      ability.activate({ player: p, state, CONFIG });
    }
    // Consume una sola copia; el casillero se libera al agotar el stack.
    ability.count = (ability.count || 1) - 1;
    if (ability.count <= 0) p.abilities[p.selectedAbility] = null;
  }

  function getLevel() { return Math.floor(state.score / 300); }
  function enemySpeedMul() { return 1 + getLevel() * 0.12; }

  // Los enemigos dan 8% menos de puntos por cada Nivel del HUD (acumulativo).
  // Se redondea hacia abajo y siempre se concede al menos 1 punto.
  function scoreForCurrentLevel(points) {
    if (!(points > 0)) return 0;
    const factor = Math.pow(1 - CONFIG.ENEMY_SCORE_LEVEL_DROP, getLevel());
    return Math.max(1, Math.floor(points * factor));
  }

  // La barra del robot se llena con los puntos concedidos al destruir enemigos.
  // Al completar 2000 se inicia la animacion; solo puede ocurrir una vez por partida.
  function addRobotCharge(points) {
    const p = state.player;
    if (!p || p.robotTriggered || !(points > 0) || state.gameOver || state.win) return;
    p.robotCharge = Math.min(CONFIG.ROBOT_CHARGE_MAX, p.robotCharge + points);
    if (p.robotCharge < CONFIG.ROBOT_CHARGE_MAX) return;
    p.robotTriggered = true;
    p.robotTransformTimer = CONFIG.ROBOT_TRANSFORM_TIME;
    spawnParticleBurst(p.x, p.y, '#9fe8ff', 18);
    spawnParticleBurst(p.x, p.y, '#ffd34d', 14);
  }

  function addScore(points) {
    const awarded = scoreForCurrentLevel(points);
    state.score += awarded;
    state.levelSpeedBonus = getLevel() * CONFIG.SATELLITE_SPEED_STEP;
    addRobotCharge(awarded);
    // Cada nivel decide si con este puntaje aparece su jefe.
    const def = state.currentLevelDef;
    if (def && def.onScore) def.onScore(api);
  }

  // El robot esta activo solo despues de terminar la animacion de transformacion.
  function isRobotActive() {
    return !!(state.player && state.player.robotTimer > 0);
  }

  function robotSpeedMul() {
    return isRobotActive() ? CONFIG.ROBOT_SPEED_MUL : 1;
  }

  function updateRobotTimers(dt) {
    const p = state.player;
    if (!p) return;
    if (p.robotTransformTimer > 0) {
      p.robotTransformTimer = Math.max(0, p.robotTransformTimer - dt);
      if (p.robotTransformTimer === 0) {
        p.robotTimer = CONFIG.ROBOT_DURATION;
        spawnParticleBurst(p.x, p.y, '#9fe8ff', 22);
        spawnParticleBurst(p.x, p.y, '#ffd34d', 16);
      }
      return;
    }
    if (p.robotTimer > 0) {
      p.robotTimer = Math.max(0, p.robotTimer - dt);
      if (p.robotTimer === 0) spawnParticleBurst(p.x, p.y, '#9fe8ff', 14);
    }
  }

  // --- Ralentizacion del jugador (la usa el pulpo del nivel 2) ---
  function slowPlayer(factor, duration) {
    const p = state.player;
    if (!p) return;
    p.slowFactor = factor;
    p.slowTimer = Math.max(p.slowTimer, duration);
  }

  function clearSlow() {
    const p = state.player;
    if (!p) return;
    p.slowTimer = 0;
    p.slowFactor = 1;
  }

  function isPlayerShielded() {
    const mods = window.GamePowers ? window.GamePowers.getModifiers() : null;
    return !!(mods && mods.shieldActive);
  }

  // --- Habilidades de los jefes (mismos poderes que el jugador) ---
  function ensureBossAbilityState(b) {
    if (!b) return;
    if (typeof b.abilityCd !== 'number') b.abilityCd = BOSS_ABILITY_FIRST_DELAY;
    if (b.ability === undefined) b.ability = null;
  }

  function resetBossAbilities(b) {
    if (!b) return;
    b.ability = null;
    b.abilityCd = BOSS_ABILITY_FIRST_DELAY;
  }

  function bossAbilityActive(b, type) {
    return !!(b && b.ability && b.ability.type === type && b.ability.remaining > 0);
  }

  function bossCloneOffsets(b) {
    return bossAbilityActive(b, 'multiplicar') ? [-BOSS_CLONE_OFFSET, BOSS_CLONE_OFFSET] : [];
  }

  function bossSpeedMul(b) {
    return bossAbilityActive(b, 'velocidad') ? BOSS_ABILITY_SPEED_MUL : 1;
  }

  function activateBossAbility(b) {
    // "Salud" solo se elige si al jefe le falta vida; las demas son temporales.
    const pool = BOSS_ABILITIES.filter((a) => a.type !== 'salud' || b.hp <= b.maxHp * 0.7);
    const pick = pool[Math.floor(Math.random() * pool.length)] || BOSS_ABILITIES[0];
    if (pick.type === 'salud') {
      b.hp = Math.min(b.maxHp, b.hp + Math.round(b.maxHp * 0.15));
      spawnParticleBurst(b.x, b.y, pick.color, 22);
      b.ability = { type: pick.type, name: pick.name, color: pick.color, remaining: 1.2, duration: 1.2 };
    } else {
      spawnParticleBurst(b.x, b.y, pick.color, 18);
      b.ability = { type: pick.type, name: pick.name, color: pick.color, remaining: BOSS_ABILITY_DURATION, duration: BOSS_ABILITY_DURATION };
    }
    b.abilityCd = rand(BOSS_ABILITY_COOLDOWN_MIN, BOSS_ABILITY_COOLDOWN_MAX);
  }

  function updateBossAbilities(dt) {
    const b = state.boss;
    if (!b) return;
    ensureBossAbilityState(b);
    if (b.ability) {
      b.ability.remaining -= dt;
      if (b.ability.remaining <= 0) b.ability = null;
    }
    b.abilityCd -= dt;
    if (b.abilityCd <= 0 && !b.ability) activateBossAbility(b);
  }

  // --- Utilidades / spawns ---
  function spawnParticleBurst(x, y, color, count = 18) {
    for (let i = 0; i < count; i++) {
      const ang = rand(0, Math.PI * 2);
      const spd = rand(40, 220);
      const life = rand(0.3, 0.8);
      state.particles.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life, maxLife: life, r: rand(2, 4), color });
    }
  }


  // --- Disparos ---
  // Posiciones de las dos naves escolta del poder Nave x3 (detras y a los lados segun el apuntado).
  const ESCORT_SCALE = 0.72;
  function getEscortPositions(p) {
    const angle = p.angle || 0;
    const sideX = -Math.sin(angle);
    const sideY = Math.cos(angle);
    const backX = -Math.cos(angle) * 12;
    const backY = -Math.sin(angle) * 12;
    const spread = 34;
    return [1, -1].map((side) => ({
      x: clamp(p.x + sideX * spread * side + backX, 12, W - 12),
      y: clamp(p.y + sideY * spread * side + backY, 12, H - 12),
    }));
  }

  function firePlayerBullet(x, y, angle, nose, sideOffset) {
    const speed = CONFIG.PLAYER_BULLET_SPEED;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const px = -sin * sideOffset;
    const py = cos * sideOffset;
    const dmgMul = isRobotActive() ? CONFIG.ROBOT_DAMAGE_MUL : 1;
    state.bullets.push({
      x: x + cos * nose + px,
      y: y + sin * nose + py,
      vx: cos * speed,
      vy: sin * speed,
      r: 4,
      // El +10% del robot se fija al disparar; las balas anteriores no cambian.
      dmg: Math.round(CONFIG.PLAYER_BULLET_DMG * dmgMul),
    });
  }

  function fireShipVolley(x, y, angle, nose, doubleShot) {
    if (doubleShot) {
      firePlayerBullet(x, y, angle, nose, 6);
      firePlayerBullet(x, y, angle, nose, -6);
    } else {
      firePlayerBullet(x, y, angle, nose, 0);
    }
  }

  function shootPlayer(mods = {}) {
    const p = state.player;
    if (!p) return;
    const angle = p.angle || 0;
    const doubleShot = !!mods.doubleShot;
    const nose = p.r + 8;
    fireShipVolley(p.x, p.y, angle, nose, doubleShot);
    if (mods.tripleShips) {
      // Cada escolta dispara desde su posicion con el mismo patron que la nave principal.
      for (const e of getEscortPositions(p)) {
        fireShipVolley(e.x, e.y, angle, nose * ESCORT_SCALE, doubleShot);
      }
    }
  }
  function shootEnemy(entity, speed = 260, dmg = 1) {
    const angle = Math.atan2(state.player.y - entity.y, state.player.x - entity.x);
    state.enemyBullets.push({ x: entity.x + Math.cos(angle) * (entity.r + 6), y: entity.y + Math.sin(angle) * (entity.r + 6), vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 4, dmg });
  }

  function damagePlayer(amount) {
    const p = state.player;
    if (!p || p.invuln > 0 || p.exploding > 0 || state.gameOver || state.win) return;
    const mods = window.GamePowers ? window.GamePowers.getModifiers() : { shieldActive: false };
    if (mods.shieldActive) { spawnParticleBurst(p.x, p.y, '#66cfff', 8); return; }
    p.hp -= amount;
    spawnParticleBurst(p.x, p.y, '#ff9a9a', 10);
    if (p.hp <= 0) {
      p.hp = 0;
      p.exploding = 1.0;
      spawnParticleBurst(p.x, p.y, '#ffcc66', 28);
      spawnParticleBurst(p.x, p.y, '#ff6b6b', 28);
      spawnParticleBurst(p.x, p.y, '#ffffff', 12);
    }
  }

  // Giro en pasos de 15° con la tecla configurable: un paso por toque y,
  // si se mantiene apretada, repite el paso tras una breve espera.
  function updateStepRotation(p) {
    const held = isHeld('rotateStep');
    if (!held) { state.rotateStepHeld = false; return; }
    const now = performance.now();
    const stepRad = (CONFIG.ROTATE_STEP_DEG * Math.PI) / 180;
    if (!state.rotateStepHeld) {
      state.rotateStepHeld = true;
      p.angle += stepRad;
      state.rotateStepNextAt = now + CONFIG.ROTATE_HOLD_DELAY_MS;
      return;
    }
    if (now >= state.rotateStepNextAt) {
      p.angle += stepRad;
      state.rotateStepNextAt = now + CONFIG.ROTATE_HOLD_REPEAT_MS;
    }
  }

  // --- Update ---
  function update(dt) {
    const p = state.player;
    if (!p) return;
    if (state.gameOver || state.win) { resetMouseMovement(); return; }
    updateAbilityGesture();

    if (p.exploding > 0) {
      resetMouseMovement();
      p.exploding -= dt;
      for (const part of state.particles) { part.x += part.vx * dt; part.y += part.vy * dt; part.life -= dt; part.vx *= 0.98; part.vy *= 0.98; }
      state.particles = state.particles.filter((part) => part.life > 0);
      if (p.exploding <= 0) {
        state.lives -= 1;
        if (state.lives <= 0) { state.gameOver = true; }
        else { p.x = W * 0.2; p.y = H * 0.5; p.hp = p.maxHp; p.invuln = CONFIG.PLAYER_INVULN_TIME; p.blink = 0; p.exploding = 0; p.slowTimer = 0; p.slowFactor = 1; state.enemyBullets = []; resetAbilityGesture(); }
      }
      return;
    }

    // Timers del robot: se pausan solos mientras la nave esta explotando.
    updateRobotTimers(dt);

    const mods = window.GamePowers ? window.GamePowers.getModifiers() : { speedMul: 1, doubleShot: false, tripleShips: false, shieldActive: false, effects: {} };

    // Ralentizacion temporal (agarre del pulpo): afecta teclado y mouse.
    if (p.slowTimer > 0) {
      p.slowTimer = Math.max(0, p.slowTimer - dt);
      if (p.slowTimer === 0) p.slowFactor = 1;
    }
    const slowMul = p.slowTimer > 0 ? p.slowFactor : 1;
    const robotMul = robotSpeedMul();

    const speed = CONFIG.PLAYER_SPEED * mods.speedMul * slowMul * robotMul;
    // Movimiento direccional (teclas o botones) y movimiento directo del mouse.
    const moveX = (isHeld('moveRight') ? 1 : 0) - (isHeld('moveLeft') ? 1 : 0);
    const moveY = (isHeld('moveDown') ? 1 : 0) - (isHeld('moveUp') ? 1 : 0);
    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY) || 1;
      // Al tocar un borde, la nave reaparece en el borde opuesto.
      p.x = wrapCoord(p.x + (moveX / len) * speed * dt, W);
      p.y = wrapCoord(p.y + (moveY / len) * speed * dt, H);
    }
    if (state.mouse.dx !== 0 || state.mouse.dy !== 0) {
      // El -4% del robot tambien se aplica al movimiento directo con mouse.
      const mouseMul = slowMul * robotMul;
      p.x = wrapCoord(p.x + state.mouse.dx * mouseMul, W);
      p.y = wrapCoord(p.y + state.mouse.dy * mouseMul, H);
      state.mouse.dx = 0;
      state.mouse.dy = 0;
    }
    // Giro continuo con flechas/botones y giro por pasos de la tecla configurable.
    const turn = CONFIG.PLAYER_TURN_SPEED * dt;
    if (isHeld('rotateLeft')) p.angle -= turn;
    if (isHeld('rotateRight')) p.angle += turn;
    updateStepRotation(p);

    // Disparo automático continuo mientras la nave está en partida.
    p.fireCooldown -= dt;
    if (p.fireCooldown <= 0) { shootPlayer(mods); p.fireCooldown = CONFIG.PLAYER_FIRE_DELAY; }
    if (p.invuln > 0) { p.invuln -= dt; p.blink += dt * 12; }

    for (const b of state.bullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
    state.bullets = state.bullets.filter((b) => b.x < W + 60 && b.x > -60 && b.y > -60 && b.y < H + 60);
    for (const b of state.enemyBullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
    state.enemyBullets = state.enemyBullets.filter((b) => b.x < W + 80 && b.x > -80 && b.y > -80 && b.y < H + 80);

    // El jefe puede activar sus habilidades (escudo, velocidad, disparos, clones, salud).
    updateBossAbilities(dt);

    // El nivel activo actualiza sus enemigos, spawns y jefe.
    const def = state.currentLevelDef;
    if (def && def.update) def.update(dt, api);

    for (const part of state.particles) { part.x += part.vx * dt; part.y += part.vy * dt; part.life -= dt; part.vx *= 0.98; part.vy *= 0.98; }
    state.particles = state.particles.filter((part) => part.life > 0);

    if (window.GamePowers) {
      window.GamePowers.update(dt, { player: state.player, height: H, gameOver: state.gameOver, win: state.win, addAbility: addAbilityToSlot });
    }

    handleCollisions();
  }


  function handleCollisions() {
    const p = state.player;
    if (!p || p.exploding > 0) return;
    const def = state.currentLevelDef;

    // Colisiones propias del nivel (enemigos, proyectiles especiales, contacto).
    if (def && def.collisions) def.collisions(api);

    // Balas jugador vs jefe (2 fases)
    if (state.boss) {
      const boss = state.boss;
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        if (dist(boss, b) < boss.r + b.r) {
          state.bullets.splice(j, 1);
          if (bossAbilityActive(boss, 'escudo')) {
            // El escudo del jefe bloquea el disparo sin bajarle vida.
            spawnParticleBurst(b.x, b.y, '#66cfff', 6);
            continue;
          }
          boss.hp -= b.dmg; spawnParticleBurst(b.x, b.y, '#ffd0d0', 4);
          if (boss.hp <= 0) {
            spawnParticleBurst(boss.x, boss.y, '#ffcc66', 40);
            if (boss.phase < (boss.maxPhase || 1) && def && def.nextBossPhase) {
              // Pasa a la siguiente fase del jefe (reinicia sus habilidades).
              def.nextBossPhase(api);
              resetBossAbilities(state.boss);
            } else {
              spawnParticleBurst(boss.x, boss.y, '#ff6666', 60);
              state.boss = null;
              state.win = true;
              addScore(boss.score || 0);
            }
          }
          break;
        }
      }
    }

    // Balas enemigas vs jugador
    for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
      const b = state.enemyBullets[i];
      if (dist(p, b) < p.r + b.r) { state.enemyBullets.splice(i, 1); damagePlayer(b.dmg); }
    }

    // Contacto con el jefe
    if (state.boss && dist(p, state.boss) < p.r + state.boss.r) { damagePlayer(state.boss.contactDmg || 80); }
  }

  // --- Render ---
  function drawBackground() {
    // Cada nivel puede pintar su propio fondo durante la partida.
    const def = state.screen === 'playing' ? state.currentLevelDef : null;
    if (def && def.background) { def.background(ctx, api); return; }
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 70; i++) { const x = (i * 97) % W; const y = (i * 53) % H; ctx.fillRect(x, y, 2, 2); }
  }

  function drawShipShapeAt(x, y, angle, scale, r, bodyColor, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(angle || 0);
    ctx.scale(scale, scale);
    ctx.fillStyle = bodyColor;
    ctx.beginPath(); ctx.moveTo(r + 8, 0); ctx.lineTo(-r, -r * 0.8); ctx.lineTo(-r * 0.5, 0); ctx.lineTo(-r, r * 0.8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4fbff'; ctx.fillRect(-4, -4, 10, 8);
    ctx.restore();
  }

  // Robot generico de respaldo (coordenadas locales: centro 0,0 y frente hacia +X).
  function drawRobotShapeAt(x, y, angle, scale, r, bodyColor, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(angle || 0);
    ctx.scale(scale * (r / 18), scale * (r / 18));
    // Piernas y botas.
    ctx.fillStyle = '#28364d';
    ctx.fillRect(-17, -14, 12, 6); ctx.fillRect(-17, 8, 12, 6);
    ctx.fillStyle = '#3d5273';
    ctx.fillRect(-21, -15, 5, 8); ctx.fillRect(-21, 7, 5, 8);
    // Mochila.
    ctx.fillStyle = '#1b2a44';
    ctx.fillRect(-19, -7, 7, 14);
    // Torso acorazado.
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.moveTo(-10, -11); ctx.lineTo(7, -11); ctx.lineTo(12, -6); ctx.lineTo(12, 6); ctx.lineTo(7, 11); ctx.lineTo(-10, 11); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#162235'; ctx.lineWidth = 2; ctx.stroke();
    // Panel y nucleo.
    ctx.fillStyle = '#1f3047'; ctx.fillRect(-7, -5, 10, 10);
    ctx.fillStyle = '#8fe8ff'; ctx.beginPath(); ctx.arc(-2, 0, 3.5, 0, Math.PI * 2); ctx.fill();
    // Hombros y canones.
    ctx.fillStyle = '#344a68';
    ctx.beginPath(); ctx.arc(-1, -13, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-1, 13, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#26364d';
    ctx.fillRect(0, -17, 14, 5); ctx.fillRect(0, 12, 14, 5);
    ctx.fillStyle = '#8fe8ff';
    ctx.fillRect(13, -17, 4, 5); ctx.fillRect(13, 12, 4, 5);
    // Cabeza y visor.
    ctx.fillStyle = '#dff3ff'; ctx.fillRect(8, -6.5, 10, 13);
    ctx.fillStyle = '#55d9ff'; ctx.fillRect(14, -4, 4, 8);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(15, -3, 1.5, 3);
    ctx.restore();
  }

  // Pinta el robot del nivel activo. Si el nivel no define drawRobot, usa el generico.
  function drawPlayerRobot(p, bodyColor) {
    const def = state.currentLevelDef;
    const info = { x: p.x, y: p.y, angle: p.angle || 0, r: p.r, color: bodyColor, time: performance.now() / 1000 };
    if (def && typeof def.drawRobot === 'function') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle || 0);
      ctx.scale(p.r / 18, p.r / 18);
      def.drawRobot(ctx, info);
      ctx.restore();
      return;
    }
    drawRobotShapeAt(p.x, p.y, p.angle, 1, p.r, bodyColor, 1);
  }

  // Animacion breve de ensamblaje: anillos, fragmentos y brillo antes del robot.
  function drawRobotTransformFx(p) {
    const total = CONFIG.ROBOT_TRANSFORM_TIME;
    if (!(p.robotTransformTimer > 0) || total <= 0) return;
    const progress = clamp(1 - p.robotTransformTimer / total, 0, 1);
    const now = performance.now() / 1000;
    ctx.save();
    ctx.translate(p.x, p.y);

    // Halo creciente detras del ensamblaje.
    const pulse = 0.5 + 0.5 * Math.sin(now * 16);
    ctx.globalAlpha = 0.12 + progress * 0.22;
    ctx.fillStyle = '#7fe8ff';
    ctx.beginPath(); ctx.arc(0, 0, p.r + 14 + pulse * 4, 0, Math.PI * 2); ctx.fill();

    // Anillos que se expanden desde la nave.
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const phase = ((progress * 2.2) + i / 3) % 1;
      ctx.globalAlpha = (1 - phase) * 0.8;
      ctx.strokeStyle = i % 2 === 0 ? '#9fe8ff' : '#ffd34d';
      ctx.beginPath(); ctx.arc(0, 0, p.r + 6 + phase * 34, 0, Math.PI * 2); ctx.stroke();
    }

    // Piezas metalicas que giran y se acercan al centro.
    ctx.globalAlpha = 0.55 + progress * 0.45;
    ctx.rotate(progress * Math.PI * 2);
    ctx.fillStyle = '#e8f6ff';
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i / 6) * Math.PI * 2);
      ctx.fillRect(14 + (1 - progress) * 28, -2, 6, 4);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawPlayer() {
    const p = state.player;
    if (!p || p.exploding > 0) return;
    if (p.invuln > 0 && Math.floor(p.blink) % 2 === 0) return;
    const mods = window.GamePowers ? window.GamePowers.getModifiers() : { shieldActive: false, tripleShips: false };
    const pct = p.maxHp > 0 ? p.hp / p.maxHp : 0;
    let bodyColor = '#4dff88'; if (pct <= 0.3) bodyColor = '#ff5d5d'; else if (pct <= 0.6) bodyColor = '#ffd34d';

    // Poder Nave x3: dos escoltas que siguen el apuntado y disparan junto a la principal.
    // Son solo visuales y de fuego: no reciben dano ni tienen vida propia.
    if (mods.tripleShips) {
      for (const e of getEscortPositions(p)) {
        drawShipShapeAt(e.x, e.y, p.angle, ESCORT_SCALE, p.r, bodyColor, 0.85);
      }
    }

    if (mods.shieldActive) {
      ctx.save();
      ctx.strokeStyle = '#66cfff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 8, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    if (isRobotActive()) drawPlayerRobot(p, bodyColor);
    else drawShipShapeAt(p.x, p.y, p.angle, 1, p.r, bodyColor, 1);
    // Durante la animacion la nave sigue siendo la normal; al terminar aparece el robot.
    drawRobotTransformFx(p);

    // Indicador visual de ralentizacion (agarre del pulpo).
    if (p.slowTimer > 0) {
      const tt = performance.now() / 1000;
      ctx.save();
      ctx.strokeStyle = `rgba(120,220,255,${0.55 + 0.25 * Math.sin(tt * 10)})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 12, tt * 2, tt * 2 + Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(150,230,255,0.85)';
      for (let i = 0; i < 4; i++) {
        const a = tt * 2.4 + i * Math.PI / 2;
        ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * (p.r + 17), p.y + Math.sin(a) * (p.r + 17), 2.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawBullets() {
    ctx.fillStyle = '#ffe86b';
    for (const b of state.bullets) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); }
    const kindColors = {
      sword: '#d9b3ff', ice: '#bff4ff', water: '#4fd6ff', bubble: '#9ff0ff', cannon: '#ffb347',
      // Proyectiles de los jefes fusionados.
      rock: '#c9b18a', lash: '#a8ff6b', abyss: '#c88bff', missile: '#ffcf7a',
    };
    for (const b of state.enemyBullets) {
      ctx.fillStyle = b.kind ? (kindColors[b.kind] || '#ff7b7b') : (b.sword ? '#d9b3ff' : '#ff7b7b');
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      // Brillo interior para proyectiles de agua/hielo/burbuja.
      if (b.kind) {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath(); ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.35, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // Barra de vida del jefe (comun a todos los niveles).
  function drawBossBar() {
    const b = state.boss;
    if (!b) return;
    const barW = 300; const barH = 14; const x = W / 2 - barW / 2; const y = 14;
    ctx.fillStyle = '#333'; ctx.fillRect(x, y, barW, barH);
    ctx.fillStyle = b.barColor || (b.phase === 1 ? '#ff9a4d' : '#b88cff');
    ctx.fillRect(x, y, barW * Math.max(0, b.hp / b.maxHp), barH);
    ctx.strokeStyle = '#fff'; ctx.strokeRect(x, y, barW, barH);
    ctx.fillStyle = '#fff'; ctx.font = '12px Arial'; ctx.textAlign = 'center';
    ctx.fillText(`Nivel ${state.currentLevel} - ${b.name} (Fase ${b.phase}/${b.maxPhase || 2})`, W / 2, y + 30);
    // Aviso de la habilidad activa del jefe (nombre y tiempo restante).
    if (b.ability && b.ability.remaining > 0) {
      ctx.fillStyle = b.ability.color || '#ffd34d';
      ctx.font = 'bold 13px Arial';
      ctx.fillText(`Habilidad: ${b.ability.name} (${Math.max(0, b.ability.remaining).toFixed(1)}s)`, W / 2, y + 48);
    }
    ctx.textAlign = 'left';
  }

  // Aura/indicadores visuales de la habilidad activa del jefe.
  function drawBossAbilityFx() {
    const b = state.boss;
    if (!b || !b.ability || b.ability.remaining <= 0) return;
    const t = performance.now() / 1000;
    const pulse = 0.5 + 0.5 * Math.sin(t * 7);
    ctx.save();
    if (b.ability.type === 'escudo') {
      ctx.strokeStyle = `rgba(102,207,255,${0.6 + 0.3 * pulse})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 16 + pulse * 4, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(102,207,255,0.12)';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 16, 0, Math.PI * 2); ctx.fill();
    } else if (b.ability.type === 'velocidad') {
      ctx.strokeStyle = `rgba(255,120,210,${0.4 + 0.3 * pulse})`;
      ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        const ly = b.y + i * (b.r * 0.4);
        const len = 34 + pulse * 20 + (i % 2 ? 10 : 0);
        ctx.beginPath(); ctx.moveTo(b.x - b.r - 8, ly); ctx.lineTo(b.x - b.r - 8 - len, ly); ctx.stroke();
      }
    } else if (b.ability.type === 'disparos') {
      ctx.strokeStyle = `rgba(255,200,80,${0.45 + 0.35 * pulse})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const a = t * 3 + (i / 6) * Math.PI * 2;
        const rr = b.r + 14;
        ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * rr, b.y + Math.sin(a) * rr, 3, 0, Math.PI * 2); ctx.stroke();
      }
    } else if (b.ability.type === 'multiplicar') {
      ctx.strokeStyle = `rgba(190,150,255,${0.35 + 0.3 * pulse})`;
      ctx.lineWidth = 2;
      for (const off of [-BOSS_CLONE_OFFSET, BOSS_CLONE_OFFSET]) {
        ctx.beginPath(); ctx.arc(b.x, b.y + off, b.r + 8, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Poder "Ruta Segura": proyecta las trayectorias enemigas y resalta carriles libres.
  function segmentIntersectsRect(x1, y1, x2, y2, rx, ry, rw, rh) {
    const dx = x2 - x1; const dy = y2 - y1;
    let t0 = 0; let t1 = 1;
    const p = [-dx, dx, -dy, dy];
    const q = [x1 - rx, rx + rw - x1, y1 - ry, ry + rh - y1];
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) { if (q[i] < 0) return false; }
      else {
        const r = q[i] / p[i];
        if (p[i] < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
        else { if (r < t0) return false; if (r < t1) t1 = r; }
      }
    }
    return t0 <= t1;
  }

  function drawRouteOverlay() {
    const mods = window.GamePowers ? window.GamePowers.getModifiers() : null;
    const remaining = mods && mods.effects ? mods.effects.route : 0;
    if (!remaining || remaining <= 0) return;
    const p = state.player;
    if (!p) return;
    const now = performance.now() / 1000;
    const laneW = W / ROUTE_LANES;
    const bandTop = p.y - ROUTE_BAND_HALF;
    const bandH = ROUTE_BAND_HALF * 2;
    const blocked = new Array(ROUTE_LANES).fill(false);

    ctx.save();
    // 1) Trayectorias futuras de las balas enemigas (lineas rojas punteadas).
    ctx.lineWidth = 1.5;
    for (const b of state.enemyBullets) {
      const ex = b.x + b.vx * ROUTE_LOOKAHEAD;
      const ey = b.y + b.vy * ROUTE_LOOKAHEAD;
      ctx.strokeStyle = 'rgba(255,90,90,0.5)';
      ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(ex, ey); ctx.stroke();
      // Punta de flecha al final de la trayectoria.
      const ang = Math.atan2(b.vy, b.vx);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,120,120,0.75)';
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - Math.cos(ang - 0.4) * 9, ey - Math.sin(ang - 0.4) * 9);
      ctx.lineTo(ex - Math.cos(ang + 0.4) * 9, ey - Math.sin(ang + 0.4) * 9);
      ctx.closePath(); ctx.fill();
      // Marca los carriles por donde pasara el disparo cerca de la altura del jugador.
      const pad = (b.r || 4) + 6;
      for (let i = 0; i < ROUTE_LANES; i++) {
        if (blocked[i]) continue;
        if (segmentIntersectsRect(b.x, b.y, ex, ey, i * laneW - pad, bandTop - pad, laneW + pad * 2, bandH + pad * 2)) {
          blocked[i] = true;
        }
      }
    }
    ctx.setLineDash([]);

    // 2) Carriles seguros (franjas verdes); el mas cercano a la nave se marca mas fuerte.
    let nearest = -1; let nearestDist = Infinity;
    for (let i = 0; i < ROUTE_LANES; i++) {
      if (blocked[i]) continue;
      const center = i * laneW + laneW / 2;
      const d = Math.abs(center - p.x);
      if (d < nearestDist) { nearestDist = d; nearest = i; }
    }
    for (let i = 0; i < ROUTE_LANES; i++) {
      if (blocked[i]) continue;
      const lx = i * laneW; const isNear = i === nearest;
      const pulse = 0.5 + 0.5 * Math.sin(now * 6);
      ctx.fillStyle = isNear ? `rgba(77,255,184,${0.16 + 0.08 * pulse})` : 'rgba(77,255,184,0.07)';
      ctx.fillRect(lx + 2, 8, laneW - 4, H - 16);
      if (isNear) {
        const cx = lx + laneW / 2;
        ctx.strokeStyle = `rgba(160,255,214,${0.55 + 0.25 * pulse})`;
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.moveTo(cx, 10); ctx.lineTo(cx, H - 10); ctx.stroke();
        // Guia horizontal desde la nave al carril seguro mas cercano.
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 6]);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(cx, p.y); ctx.stroke();
        ctx.setLineDash([]);
        // Flecha indicando hacia donde moverse.
        const dir = cx >= p.x ? 1 : -1;
        ctx.fillStyle = `rgba(160,255,214,${0.7 + 0.25 * pulse})`;
        ctx.beginPath();
        ctx.moveTo(cx + dir * 14, p.y);
        ctx.lineTo(cx + dir * 2, p.y - 8);
        ctx.lineTo(cx + dir * 2, p.y + 8);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(77,255,184,0.22)';
        ctx.lineWidth = 1;
        ctx.strokeRect(lx + 2, 8, laneW - 4, H - 16);
      }
    }
    ctx.restore();
  }

  function drawParticles() {
    for (const p of state.particles) { ctx.globalAlpha = Math.max(0, p.life / p.maxLife); ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
  }

  // --- Mecha del marco: abajo-izq -> abajo-der -> arriba-der -> arriba-izq ---
  const FRAME_INSET = 4;
  const FRAME_WIDTH = 4;
  const framePath = (() => {
    const segments = [
      { x1: FRAME_INSET, y1: H - FRAME_INSET, x2: W - FRAME_INSET, y2: H - FRAME_INSET },
      { x1: W - FRAME_INSET, y1: H - FRAME_INSET, x2: W - FRAME_INSET, y2: FRAME_INSET },
      { x1: W - FRAME_INSET, y1: FRAME_INSET, x2: FRAME_INSET, y2: FRAME_INSET },
    ];
    let total = 0;
    for (const s of segments) {
      s.start = total;
      s.length = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
      total += s.length;
      s.end = total;
    }
    return { segments, total, bounds: segments.slice(0, -1).map((s) => s.end) };
  })();

  function framePoint(distance) {
    const d = clamp(distance, 0, framePath.total);
    const seg = framePath.segments.find((s) => d <= s.end) || framePath.segments[framePath.segments.length - 1];
    const t = seg.length ? (d - seg.start) / seg.length : 0;
    return { x: seg.x1 + (seg.x2 - seg.x1) * t, y: seg.y1 + (seg.y2 - seg.y1) * t };
  }

  function traceFrameRange(from, to) {
    const a = clamp(from, 0, framePath.total);
    const b = clamp(to, 0, framePath.total);
    if (b <= a) return false;
    const start = framePoint(a);
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    for (const bound of framePath.bounds) {
      if (bound > a && bound < b) {
        const p = framePoint(bound);
        ctx.lineTo(p.x, p.y);
      }
    }
    const end = framePoint(b);
    ctx.lineTo(end.x, end.y);
    return true;
  }

  function fuseColor(ratio) {
    if (ratio > 0.6) return '#4dff88';
    if (ratio > 0.3) return '#ffd34d';
    return '#ff5d5d';
  }

  function drawFuse() {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Marco base siempre visible; la mecha se dibuja justo encima.
    ctx.strokeStyle = '#1b2a44';
    ctx.lineWidth = FRAME_WIDTH;
    ctx.strokeRect(FRAME_INSET, FRAME_INSET, W - FRAME_INSET * 2, H - FRAME_INSET * 2);

    const fuse = window.GamePowers && typeof window.GamePowers.getFuse === 'function'
      ? window.GamePowers.getFuse()
      : null;
    if (!fuse) { ctx.restore(); return; }

    const ratio = clamp(fuse.remaining / fuse.total, 0, 1);
    const burned = framePath.total * clamp(fuse.progress, 0, 1);
    const tip = framePoint(burned);
    const color = fuseColor(ratio);

    if (traceFrameRange(0, burned)) {
      ctx.strokeStyle = color;
      ctx.lineWidth = FRAME_WIDTH;
      ctx.stroke();
    }

    // Chispa parpadeante en la punta que se consume.
    const flicker = 1 + Math.sin(performance.now() / 1000 * 18) * 0.18;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(tip.x, tip.y, 10 * flicker, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff4b8';
    ctx.beginPath(); ctx.arc(tip.x, tip.y, 4 * flicker, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Barra del robot: carga con puntos de enemigos, animacion, tiempo activo o "usado".
  function drawRobotBar(p) {
    if (!p) return;
    const x = 16; const y = 128; const barW = 190; const barH = 10;
    const active = p.robotTimer > 0;
    const transforming = p.robotTransformTimer > 0;
    const used = !!p.robotTriggered && !transforming && !active;
    const charge = Math.min(CONFIG.ROBOT_CHARGE_MAX, Math.max(0, p.robotCharge || 0));
    const ratio = active
      ? clamp(p.robotTimer / CONFIG.ROBOT_DURATION, 0, 1)
      : (used ? 1 : clamp(charge / CONFIG.ROBOT_CHARGE_MAX, 0, 1));
    let label = `Robot: ${Math.floor(charge)}/${CONFIG.ROBOT_CHARGE_MAX}`;
    let color = '#7fd7ff';
    if (transforming) { label = 'Robot: transformando...'; color = '#ffd34d'; }
    else if (active) { label = `Robot: ${p.robotTimer.toFixed(1)}s`; color = fuseColor(ratio); }
    else if (used) { label = 'Robot: usado'; color = '#5f7088'; }

    ctx.save();
    ctx.font = '14px Arial'; ctx.textAlign = 'left';
    ctx.fillStyle = active || transforming ? color : '#e8eefc';
    ctx.fillText(label, x, y - 6);
    // Fondo y relleno de la barra.
    ctx.fillStyle = '#141c28'; ctx.fillRect(x, y, barW, barH);
    ctx.fillStyle = color;
    if (transforming) ctx.globalAlpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(performance.now() / 1000 * 12));
    if (ratio > 0) ctx.fillRect(x, y, barW * ratio, barH);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = transforming ? '#ffd34d' : '#5a6a80'; ctx.lineWidth = 1;
    ctx.strokeRect(x, y, barW, barH);
    ctx.restore();
  }

  function drawHUD() {
    const p = state.player;
    ctx.fillStyle = '#e8eefc'; ctx.font = '18px Arial'; ctx.textAlign = 'left';
    ctx.fillText(`Puntaje: ${state.score}`, 16, 28);
    ctx.fillText(`Vidas: ${state.lives}`, 16, 52);
    const hp = p ? Math.max(0, p.hp) : 0;
    ctx.fillText(`HP nave: ${hp}/${CONFIG.PLAYER_MAX_HP}`, 16, 76);
    ctx.fillText(`Nivel: ${getLevel() + 1}`, 16, 100);
    drawRobotBar(p);
    if (p && p.slowTimer > 0) {
      ctx.font = '18px Arial';
      ctx.fillStyle = '#7fe8ff';
      ctx.fillText(`Ralentizado: ${p.slowTimer.toFixed(1)}s`, 16, 160);
      ctx.fillStyle = '#e8eefc';
    }

    // Los tiempos de habilidades se muestran en el marco, no en texto.

    // Slots habilidades
    const slots = (p && p.abilities) ? p.abilities : [null, null, null];
    const selected = p ? p.selectedAbility : 0;
    const slotY = H - 58; const slotW = 150; const slotH = 38; const startX = W / 2 - (slotW * 3 + 20) / 2;
    ctx.font = '14px Arial'; ctx.textAlign = 'left';
    for (let i = 0; i < 3; i++) {
      const x = startX + i * (slotW + 10); const isSel = i === selected; const slot = slots[i];
      ctx.fillStyle = isSel ? '#1f3a5a' : '#141c28'; ctx.fillRect(x, slotY, slotW, slotH);
      ctx.strokeStyle = isSel ? '#7fd7ff' : (slot ? slot.color : '#5a6a80'); ctx.lineWidth = isSel ? 2 : 1; ctx.strokeRect(x, slotY, slotW, slotH);
      if (slot && slot.type && window.GamePowers && typeof window.GamePowers.drawIcon === 'function') {
        window.GamePowers.drawIcon(ctx, slot.type, x + 20, slotY + slotH / 2, 9, performance.now() / 1000, i * 1.3, isSel ? 0.8 : 0.5);
      } else if (slot && slot.color) {
        ctx.fillStyle = slot.color; ctx.beginPath(); ctx.arc(x + 18, slotY + slotH / 2, 8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#e8eefc'; const name = slot && slot.name ? slot.name : 'Vacio'; ctx.fillText(`${i + 1}. ${name}`, x + 34, slotY + 24);
      if (slot && (slot.count || 1) > 1) {
        ctx.fillStyle = slot.color || '#e8eefc';
        ctx.font = 'bold 13px Arial';
        ctx.textAlign = 'right';
        ctx.fillText(`x${slot.count}`, x + slotW - 8, slotY + 24);
        ctx.textAlign = 'left';
        ctx.font = '14px Arial';
      }
    }
    ctx.fillStyle = '#b9c7e6'; ctx.font = '12px Arial'; ctx.textAlign = 'center';
    const k = state.config.bindings;
    const moveKeys = ['moveUp', 'moveLeft', 'moveDown', 'moveRight'].map((a) => bindingLabel(k[a])).join('/');
    ctx.fillText(`Mover: ${moveKeys} o mouse | Girar: ${bindingLabel(k.rotateStep)} (${CONFIG.ROTATE_STEP_DEG}°) o ${bindingLabel(k.rotateLeft)}/${bindingLabel(k.rotateRight)} | Disparo: automático | ${bindingLabel(k.changeAbility)}: cambiar | ${bindingLabel(k.activateAbility)}: activar`, W / 2, slotY - 22);
    ctx.fillText(`${bindingLabel(k.abilityGesture)}: rápido cambia / mantener activa | ${bindingLabel(k.menu)}: menú | Reasigna todo en Configuración`, W / 2, slotY - 8);
    ctx.textAlign = 'left';

    if (state.gameOver) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ff8a8a'; ctx.font = '48px Arial'; ctx.textAlign = 'center'; ctx.fillText('GAME OVER', W / 2, H / 2 - 10);
      ctx.fillStyle = '#fff'; ctx.font = '20px Arial'; ctx.fillText(`${bindingLabel(k.menuConfirm)} o ${bindingLabel(k.menu)} para volver al menú`, W / 2, H / 2 + 30);
    }
    if (state.win) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#8dffb0'; ctx.font = '48px Arial'; ctx.textAlign = 'center'; ctx.fillText('VICTORIA', W / 2, H / 2 - 10);
      ctx.fillStyle = '#fff'; ctx.font = '20px Arial'; ctx.fillText(`Derrotaste al jefe. ${bindingLabel(k.menuConfirm)} o ${bindingLabel(k.menu)} para menú`, W / 2, H / 2 + 30);
    }
  }

  function drawMenu() {
    drawBackground();
    ctx.fillStyle = '#e8eefc'; ctx.font = '48px Arial'; ctx.textAlign = 'center';
    ctx.fillText('JUEGO DE NAVES', W / 2, 130);
    ctx.font = '20px Arial'; ctx.fillStyle = '#b9c7e6';
    ctx.fillText('Menu principal', W / 2, 170);

    const items = MENU_ITEMS;
    for (let i = 0; i < items.length; i++) {
      const y = state.menuY + i * 60;
      const selected = i === state.menuIndex;
      ctx.fillStyle = selected ? '#1f3a5a' : '#141c28';
      ctx.fillRect(state.menuX, y - 32, 320, 44);
      ctx.strokeStyle = selected ? '#7fd7ff' : '#5a6a80';
      ctx.strokeRect(state.menuX, y - 32, 320, 44);
      ctx.fillStyle = selected ? '#ffffff' : '#d6e2fb';
      ctx.font = '28px Arial';
      ctx.fillText(items[i], state.menuX + 160, y);
    }

    ctx.font = '16px Arial'; ctx.fillStyle = '#9fb2d9';
    ctx.fillText(`${bindingLabel(bindingFor('menuUp'))}/${bindingLabel(bindingFor('menuDown'))} mover | ${bindingLabel(bindingFor('menuConfirm'))} seleccionar`, state.menuX + 160, 470);
    ctx.fillText(`HP nave: ${state.player ? state.player.hp : CONFIG.PLAYER_MAX_HP}/${CONFIG.PLAYER_MAX_HP}`, state.menuX + 160, 500);
    ctx.fillText('Descansar recupera la vida al maximo', state.menuX + 160, 530);
  }

  function drawSettingsRow(item, y, selected) {
    const row = item.row;

    // Cabecera de sección: no es seleccionable.
    if (row.type === 'header') {
      ctx.textAlign = 'left';
      ctx.font = 'bold 13px Arial';
      ctx.fillStyle = '#7fd7ff';
      ctx.fillText(row.label.toUpperCase(), SETTINGS_BOX_X + 6, y + 17);
      ctx.strokeStyle = '#243a5c';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(SETTINGS_BOX_X + 6, y + 23);
      ctx.lineTo(SETTINGS_BOX_X + SETTINGS_BOX_W - 6, y + 23);
      ctx.stroke();
      return;
    }

    const boxH = SETTINGS_ROW_H - 4;
    ctx.fillStyle = selected ? '#1f3a5a' : '#141c28';
    ctx.fillRect(SETTINGS_BOX_X, y + 2, SETTINGS_BOX_W, boxH);
    ctx.strokeStyle = selected ? '#7fd7ff' : '#5a6a80';
    ctx.lineWidth = selected ? 2 : 1;
    ctx.strokeRect(SETTINGS_BOX_X, y + 2, SETTINGS_BOX_W, boxH);

    const label = row.type === 'binding' ? ACTION_LABELS[row.action] : row.label;
    ctx.font = '17px Arial';
    ctx.fillStyle = selected ? '#ffffff' : '#d6e2fb';
    ctx.textAlign = 'left';
    ctx.fillText(label, SETTINGS_BOX_X + 18, y + 22);

    ctx.font = '15px Arial';
    if (row.type === 'binding') {
      const capturing = selected && state.capturing === row.action;
      ctx.textAlign = 'right';
      ctx.fillStyle = capturing ? '#ffd34d' : '#b9c7e6';
      ctx.fillText(
        capturing ? 'Presiona tecla/botón…' : bindingLabel(bindingFor(row.action)),
        SETTINGS_BOX_X + SETTINGS_BOX_W - 18,
        y + 22
      );
    } else if (row.type === 'slider') {
      const r = settingsSliderRect(row.key);
      const ratio = (state.config[row.key] - SENS_MIN) / (SENS_MAX - SENS_MIN);
      ctx.fillStyle = '#0b1424';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = '#66cfff';
      ctx.fillRect(r.x, r.y, r.w * ratio, r.h);
      ctx.strokeStyle = '#7fd7ff';
      ctx.lineWidth = 1;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r.x + r.w * ratio, r.y + r.h / 2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'right';
      ctx.fillStyle = '#b9c7e6';
      ctx.fillText(`${state.config[row.key].toFixed(2)}x`, SETTINGS_BOX_X + SETTINGS_BOX_W - 18, y + 22);
    } else {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#b9c7e6';
      ctx.fillText(bindingLabel(bindingFor('menuConfirm')), SETTINGS_BOX_X + SETTINGS_BOX_W - 18, y + 22);
    }
    ctx.textAlign = 'left';
  }

  function drawSettings() {
    drawBackground();

    ctx.fillStyle = '#e8eefc';
    ctx.font = '40px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('CONFIGURACIÓN', W / 2, 92);
    ctx.font = '14px Arial';
    ctx.fillStyle = '#9fb2d9';
    ctx.fillText('Confirmar en una acción: presiona una tecla o botón | ←/→ o arrastra la barra: sensibilidad', W / 2, 120);

    const rows = selectableSettingsRows();
    const selectedRow = rows[state.settingsIndex] || null;
    const viewH = SETTINGS_VIEW.bottom - SETTINGS_VIEW.top;

    // Lista desplazable: solo se dibuja lo que cae dentro de la ventana.
    ctx.save();
    ctx.beginPath();
    ctx.rect(SETTINGS_BOX_X - 16, SETTINGS_VIEW.top - 4, SETTINGS_BOX_W + 40, viewH + 8);
    ctx.clip();
    for (const item of SETTINGS_LAYOUT.items) {
      const y = SETTINGS_VIEW.top + item.y - state.settingsScroll;
      if (y + item.h < SETTINGS_VIEW.top - 4 || y > SETTINGS_VIEW.bottom + 4) continue;
      drawSettingsRow(item, y, item.row === selectedRow);
    }
    ctx.restore();

    // Barra de desplazamiento.
    const maxScroll = settingsMaxScroll();
    if (maxScroll > 0) {
      const barX = SETTINGS_BOX_X + SETTINGS_BOX_W + 10;
      ctx.fillStyle = '#101a2c';
      ctx.fillRect(barX, SETTINGS_VIEW.top, 6, viewH);
      const thumbH = Math.max(28, viewH * (viewH / SETTINGS_LAYOUT.total));
      const thumbY = SETTINGS_VIEW.top + (viewH - thumbH) * (state.settingsScroll / maxScroll);
      ctx.fillStyle = '#3f5a80';
      ctx.fillRect(barX, thumbY, 6, thumbH);
    }

    ctx.textAlign = 'center';
    ctx.font = '16px Arial';
    ctx.fillStyle = state.capturing ? '#ffd34d' : '#9fb2d9';
    if (state.capturing) {
      ctx.fillText(`Capturando ${ACTION_LABELS[state.capturing]}: presiona una tecla o botón (${keyLabel('Escape')} cancela)`, W / 2, H - 46);
    } else {
      ctx.fillText(`${bindingLabel(bindingFor('menuUp'))}/${bindingLabel(bindingFor('menuDown'))} mover | ${bindingLabel(bindingFor('menuConfirm'))} editar | ${bindingLabel(bindingFor('menuBack'))} volver`, W / 2, H - 46);
    }
    ctx.textAlign = 'left';
  }

  function drawLevelSelect() {
    drawBackground();
    ctx.fillStyle = '#e8eefc'; ctx.font = '42px Arial'; ctx.textAlign = 'center';
    ctx.fillText('SELECCIONAR NIVEL', W / 2, 120);
    for (let i = 0; i < state.levels.length; i++) {
      const lvl = state.levels[i];
      const y = 240 + i * 70;
      const selected = i === state.levelIndex;
      ctx.fillStyle = selected ? '#1f3a5a' : '#141c28';
      ctx.fillRect(W / 2 - 260, y - 36, 520, 50);
      ctx.strokeStyle = selected ? '#7fd7ff' : '#5a6a80';
      ctx.strokeRect(W / 2 - 260, y - 36, 520, 50);
      ctx.fillStyle = lvl.unlocked ? '#fff' : '#888';
      ctx.font = '24px Arial';
      ctx.fillText(`${lvl.name}${lvl.unlocked ? '' : ' (bloqueado)'}`, W / 2, y);
    }
    ctx.font = '16px Arial'; ctx.fillStyle = '#9fb2d9';
    ctx.fillText(`${bindingLabel(bindingFor('menuConfirm'))}: jugar nivel | ${bindingLabel(bindingFor('menuBack'))}: volver`, W / 2, 500);
  }

  // Retícula virtual del mouse (solo en menús; en partida el mouse mueve la nave).
  function drawCursor() {
    if (!state.mouse.active || state.screen === 'playing') return;
    const x = state.mouse.x;
    const y = state.mouse.y;
    ctx.save();
    ctx.strokeStyle = state.mouse.locked ? '#7fd7ff' : '#9fb2d9';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - 10, y); ctx.lineTo(x + 10, y);
    ctx.moveTo(x, y - 10); ctx.lineTo(x, y + 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function render() {
    if (state.screen === 'menu') { drawMenu(); drawCursor(); return; }
    if (state.screen === 'levelSelect') { drawLevelSelect(); drawCursor(); return; }
    if (state.screen === 'settings') { drawSettings(); drawCursor(); return; }
    drawBackground();
    drawParticles();
    if (state.currentLevelDef && state.currentLevelDef.draw) state.currentLevelDef.draw(ctx, api);
    drawBossAbilityFx();
    if (window.GamePowers) window.GamePowers.draw(ctx);
    drawBullets();
    drawRouteOverlay();
    drawPlayer();
    drawBossBar();
    drawHUD();
    drawFuse();
    drawCursor();
  }

  function loop(timestamp) {
    const dt = Math.min((timestamp - state.lastTime) / 1000, 0.033);
    state.lastTime = timestamp;
    if (state.screen === 'playing') update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Interfaz que el motor expone a los scripts de nivel (levels/level1.js, level2.js...).
  const api = {
    state, CONFIG, W, H, canvas, ctx,
    rand, clamp, dist, wrapCoord,
    getLevel, enemySpeedMul,
    spawnParticleBurst, shootEnemy, damagePlayer, addScore,
    slowPlayer, clearSlow, isPlayerShielded,
    bossAbilityActive, bossCloneOffsets, bossSpeedMul,
    maybeDrop(x, y) { if (window.GamePowers) window.GamePowers.maybeDrop(x, y); },
  };

  // Inicio
  state.player = makePlayer();
  requestAnimationFrame((t) => { state.lastTime = t; requestAnimationFrame(loop); });
})();
