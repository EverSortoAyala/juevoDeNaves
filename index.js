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
    PLAYER_TURN_SPEED: 3.2,           // rad/s al girar con teclas/botones
    ROTATE_STEP_DEG: 15,              // giro por toque de la tecla de giro
    ROTATE_HOLD_DELAY_MS: 260,        // espera antes de repetir al mantener
    ROTATE_HOLD_REPEAT_MS: 90,        // intervalo entre pasos al mantener
  };
  CONFIG.BOSS_MAX_HP = CONFIG.PLAYER_MAX_HP * 4; // 2000
  const RIGHT_HOLD_MS = 250; // clic derecho rápido cambia; mantener activa
  const MAX_ABILITY_STACK = 3; // copias máximas del mismo poder por casillero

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
    levels: [
      { id: 1, name: 'Nivel 1 - Pirata Espacial', unlocked: true },
    ],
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
    asteroids: [],
    satellites: [],
    worms: [],
    enemies: [],
    particles: [],
    boss: null,
    score: 0,
    lives: CONFIG.PLAYER_LIVES,
    gameOver: false,
    win: false,
    lastTime: 0,
    spawnTimers: { asteroid: 1.4, satellite: 2.2, worm: 4.0, enemy: 4.5 },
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
    };
  }

  function resetRun() {
    state.player = makePlayer();
    state.bullets = [];
    state.enemyBullets = [];
    state.asteroids = [];
    state.satellites = [];
    state.worms = [];
    state.enemies = [];
    state.particles = [];
    state.boss = null;
    state.score = 0;
    state.lives = CONFIG.PLAYER_LIVES;
    state.gameOver = false;
    state.win = false;
    state.lastTime = 0;
    state.spawnTimers = { asteroid: 1.4, satellite: 2.2, worm: 4.0, enemy: 4.5 };
    state.levelSpeedBonus = 0;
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

  function addScore(points) {
    state.score += points;
    state.levelSpeedBonus = getLevel() * CONFIG.SATELLITE_SPEED_STEP;
    // Jefe del nivel 1 aparece por puntaje
    if (state.currentLevel === 1 && !state.boss && !state.win && state.score >= CONFIG.BOSS_SCORE) {
      spawnLevel1Boss();
    }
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

  function spawnAsteroid(size = 'big', x = W + 60, y = rand(60, H - 60), vx = null, vy = null) {
    const sizes = {
      big: { r: 34, score: 20, next: 'med', hp: 60 },
      med: { r: 22, score: 10, next: 'small', hp: 40 },
      small: { r: 12, score: 10, next: null, hp: 20 },
    };
    const def = sizes[size];
    const mul = enemySpeedMul();
    state.asteroids.push({
      x, y, vx: vx ?? rand(-70, -40) * mul, vy: vy ?? rand(-20, 20) * mul,
      r: def.r, size, score: def.score, next: def.next,
      rot: rand(0, Math.PI * 2), vr: rand(-1.2, 1.2), hp: def.hp, contactDmg: 25,
    });
  }

  function spawnSatellite() {
    const speed = CONFIG.SATELLITE_BASE_SPEED + state.levelSpeedBonus;
    const fromLeft = Math.random() < 0.5;
    state.satellites.push({ x: fromLeft ? -40 : W + 40, y: rand(50, H - 50), vx: fromLeft ? speed : -speed, vy: 0, r: 16, hp: 40, score: 0, contactDmg: 20 });
  }

  function spawnWorm() {
    const corners = [
      { x: -30, y: -30, tx: W + 30, ty: H + 30 },
      { x: W + 30, y: -30, tx: -30, ty: H + 30 },
      { x: -30, y: H + 30, tx: W + 30, ty: -30 },
      { x: W + 30, y: H + 30, tx: -30, ty: -30 },
    ];
    const c = corners[Math.floor(rand(0, corners.length))];
    const colors = ['#7CFF6B', '#FF7AD9', '#7AD7FF', '#FFD36A', '#C28BFF'];
    const dx = c.tx - c.x; const dy = c.ty - c.y;
    const len = Math.hypot(dx, dy) || 1;
    const speed = rand(55, 85) * enemySpeedMul();
    state.worms.push({
      x: c.x, y: c.y, baseVx: (dx / len) * speed, baseVy: (dy / len) * speed,
      t: rand(0, Math.PI * 2), amp: rand(30, 60), freq: rand(2.5, 4), r: 14,
      color: colors[Math.floor(rand(0, colors.length))], score: 10, contactDmg: 20,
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

  function spawnEnemyShip() {
    const mul = enemySpeedMul();
    state.enemies.push({ x: W + 40, y: rand(60, H - 60), vx: rand(-70, -45) * mul, vy: rand(-25, 25) * mul, r: 18, hp: 60, fireCooldown: rand(1.0, 1.8), score: 5, contactDmg: 30 });
  }

  // --- Jefe Nivel 1: Fase 1 Barco Pirata, Fase 2 Esqueleto en la Luna ---
  function spawnLevel1Boss() {
    state.boss = {
      type: 'pirate',
      phase: 1,
      name: 'Barco Pirata',
      x: W + 140,
      y: H / 2,
      vx: -45,
      vy: 50,
      r: 56,
      hp: CONFIG.BOSS_MAX_HP,      // fase 1
      maxHp: CONFIG.BOSS_MAX_HP,
      fireCooldown: 1.0,
      enter: true,
      score: 200,
      contactDmg: 80,
      t: 0,
    };
  }

  function transformBossToPhase2() {
    const b = state.boss;
    if (!b) return;
    b.phase = 2;
    b.type = 'skeletonMoon';
    b.name = 'Esqueleto en la Luna';
    b.x = W - 160;
    b.y = H / 2;
    b.vx = -35;
    b.vy = 65;
    b.r = 62;
    b.maxHp = Math.round(CONFIG.BOSS_MAX_HP * 0.9); // fase 2 fuerte
    b.hp = b.maxHp;
    b.fireCooldown = 0.9;
    b.enter = false;
    b.contactDmg = 100;
    b.t = 0;
    spawnParticleBurst(b.x, b.y, '#d8c7ff', 40);
    spawnParticleBurst(b.x, b.y, '#ffffff', 20);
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
    state.bullets.push({
      x: x + cos * nose + px,
      y: y + sin * nose + py,
      vx: cos * speed,
      vy: sin * speed,
      r: 4,
      dmg: CONFIG.PLAYER_BULLET_DMG,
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
        else { p.x = W * 0.2; p.y = H * 0.5; p.hp = p.maxHp; p.invuln = CONFIG.PLAYER_INVULN_TIME; p.blink = 0; p.exploding = 0; state.enemyBullets = []; resetAbilityGesture(); }
      }
      return;
    }

    const mods = window.GamePowers ? window.GamePowers.getModifiers() : { speedMul: 1, doubleShot: false, tripleShips: false, shieldActive: false, effects: {} };

    const speed = CONFIG.PLAYER_SPEED * mods.speedMul;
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
      p.x = wrapCoord(p.x + state.mouse.dx, W);
      p.y = wrapCoord(p.y + state.mouse.dy, H);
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

    // Spawns
    state.spawnTimers.asteroid -= dt; state.spawnTimers.satellite -= dt; state.spawnTimers.worm -= dt; state.spawnTimers.enemy -= dt;
    const maxA = 4, maxS = 2, maxW = 1, maxE = 2;
    if (!state.boss) {
      if (state.spawnTimers.asteroid <= 0 && state.asteroids.length < maxA) { spawnAsteroid('big'); state.spawnTimers.asteroid = rand(1.6, 2.6); }
      if (state.spawnTimers.satellite <= 0 && state.satellites.length < maxS) { spawnSatellite(); state.spawnTimers.satellite = rand(2.4, 3.6); }
      if (state.spawnTimers.worm <= 0 && state.worms.length < maxW) { spawnWorm(); state.spawnTimers.worm = rand(4.5, 7.0); }
      if (state.spawnTimers.enemy <= 0 && state.enemies.length < maxE) { spawnEnemyShip(); state.spawnTimers.enemy = rand(3.5, 5.5); }
    } else {
      if (state.spawnTimers.asteroid <= 0 && state.asteroids.length < 2) { spawnAsteroid('small'); state.spawnTimers.asteroid = rand(2.0, 3.2); }
    }

    for (const b of state.bullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
    state.bullets = state.bullets.filter((b) => b.x < W + 60 && b.x > -60 && b.y > -60 && b.y < H + 60);
    for (const b of state.enemyBullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
    state.enemyBullets = state.enemyBullets.filter((b) => b.x < W + 80 && b.x > -80 && b.y > -80 && b.y < H + 80);

    for (const a of state.asteroids) { a.x += a.vx * dt; a.y += a.vy * dt; a.rot += a.vr * dt; if (a.y < -80) a.y = H + 80; if (a.y > H + 80) a.y = -80; }
    state.asteroids = state.asteroids.filter((a) => a.x > -120 && a.x < W + 120);
    for (const s of state.satellites) { s.x += s.vx * dt; s.y += s.vy * dt; }
    state.satellites = state.satellites.filter((s) => s.x > -100 && s.x < W + 100);

    for (const g of state.worms) {
      g.t += dt * g.freq;
      const nx = -g.baseVy; const ny = g.baseVx; const nlen = Math.hypot(nx, ny) || 1;
      const wave = Math.sin(g.t) * g.amp * dt;
      g.x += g.baseVx * dt + (nx / nlen) * wave;
      g.y += g.baseVy * dt + (ny / nlen) * wave;
    }
    state.worms = state.worms.filter((g) => g.x > -140 && g.x < W + 140 && g.y > -140 && g.y < H + 140);

    for (const e of state.enemies) {
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (e.y < e.r + 20 || e.y > H - e.r - 20) e.vy *= -1;
      e.fireCooldown -= dt;
      if (e.fireCooldown <= 0) { shootEnemy(e, 180 * enemySpeedMul(), 15); e.fireCooldown = rand(1.2, 2.0); }
    }
    state.enemies = state.enemies.filter((e) => e.x > -100);

    updateBoss(dt);

    for (const part of state.particles) { part.x += part.vx * dt; part.y += part.vy * dt; part.life -= dt; part.vx *= 0.98; part.vy *= 0.98; }
    state.particles = state.particles.filter((part) => part.life > 0);

    if (window.GamePowers) {
      window.GamePowers.update(dt, { player: state.player, height: H, gameOver: state.gameOver, win: state.win, addAbility: addAbilityToSlot });
    }

    handleCollisions();
  }

  function updateBoss(dt) {
    const b = state.boss;
    if (!b) return;
    b.t += dt;
    if (b.enter) {
      b.x += b.vx * dt;
      if (b.x <= W - 170) { b.x = W - 170; b.enter = false; }
    } else {
      b.y += b.vy * dt;
      if (b.y < b.r + 30 || b.y > H - b.r - 30) b.vy *= -1;
      // leve movimiento horizontal
      b.x += Math.sin(b.t * 0.8) * 10 * dt;
      b.x = clamp(b.x, W - 260, W - 120);
    }

    b.fireCooldown -= dt;
    if (b.fireCooldown <= 0 && !b.enter) {
      if (b.phase === 1) {
        // Fase 1: Barco pirata - cañonazos en abanico
        for (let i = -1; i <= 1; i++) {
          const angle = Math.atan2(state.player.y - b.y, state.player.x - b.x) + i * 0.22;
          state.enemyBullets.push({ x: b.x - b.r, y: b.y + i * 10, vx: Math.cos(angle) * 220, vy: Math.sin(angle) * 220, r: 6, dmg: 35 });
        }
        b.fireCooldown = 1.2;
      } else {
        // Fase 2: Esqueleto en la luna - espada espacial (cortes) + disparos
        for (let i = -2; i <= 2; i++) {
          const angle = Math.atan2(state.player.y - b.y, state.player.x - b.x) + i * 0.16;
          state.enemyBullets.push({ x: b.x - b.r, y: b.y, vx: Math.cos(angle) * 260, vy: Math.sin(angle) * 260, r: 5, dmg: 45 });
        }
        // "corte" de espada (proyectil grande lento)
        const angle = Math.atan2(state.player.y - b.y, state.player.x - b.x);
        state.enemyBullets.push({ x: b.x - 30, y: b.y - 10, vx: Math.cos(angle) * 160, vy: Math.sin(angle) * 160, r: 10, dmg: 70, sword: true });
        b.fireCooldown = 1.0;
      }
    }
  }
  function destroyAsteroid(a, index) {
    spawnParticleBurst(a.x, a.y, '#ffcc88', a.size === 'big' ? 24 : 14);
    addScore(a.score);
    if (window.GamePowers) window.GamePowers.maybeDrop(a.x, a.y);
    if (a.next) {
      const next = a.next;
      for (let i = 0; i < 2; i++) spawnAsteroid(next, a.x, a.y, rand(-100, 100), rand(-90, 90));
    }
    state.asteroids.splice(index, 1);
  }

  function handleCollisions() {
    const p = state.player;
    if (!p || p.exploding > 0) return;

    // Balas jugador vs asteroides
    for (let i = state.asteroids.length - 1; i >= 0; i--) {
      const a = state.asteroids[i];
      let hit = false;
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        if (dist(a, b) < a.r + b.r) {
          state.bullets.splice(j, 1); a.hp -= b.dmg; hit = true;
          if (a.hp <= 0) { destroyAsteroid(a, i); }
          break;
        }
      }
      if (hit) continue;
    }

    // Balas jugador vs satelites
    for (let i = state.satellites.length - 1; i >= 0; i--) {
      const s = state.satellites[i];
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        if (dist(s, b) < s.r + b.r) {
          state.bullets.splice(j, 1); s.hp -= b.dmg;
          if (s.hp <= 0) { spawnParticleBurst(s.x, s.y, '#9ad0ff', 12); if (window.GamePowers) window.GamePowers.maybeDrop(s.x, s.y); state.satellites.splice(i, 1); }
          break;
        }
      }
    }

    // Balas jugador vs gusanos (3 segmentos)
    for (let i = state.worms.length - 1; i >= 0; i--) {
      const g = state.worms[i];
      const pos = getWormSegmentPositions(g);
      let hit = false;
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        for (let k = 0; k < g.segments.length; k++) {
          const seg = g.segments[k]; if (!seg.alive) continue;
          const sp = pos[k];
          if (dist(sp, b) < sp.r + b.r) {
            state.bullets.splice(j, 1); seg.hp -= b.dmg; spawnParticleBurst(sp.x, sp.y, g.color, 6);
            if (seg.hp <= 0) { seg.alive = false; spawnParticleBurst(sp.x, sp.y, g.color, 10); }
            hit = true; break;
          }
        }
        if (hit) break;
      }
      if (hit && g.segments.every((s) => !s.alive)) { addScore(g.score); if (window.GamePowers) window.GamePowers.maybeDrop(g.x, g.y); state.worms.splice(i, 1); }
    }

    // Balas jugador vs naves enemigas
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        if (dist(e, b) < e.r + b.r) {
          state.bullets.splice(j, 1); e.hp -= b.dmg;
          if (e.hp <= 0) { spawnParticleBurst(e.x, e.y, '#ffb36b', 16); addScore(e.score); if (window.GamePowers) window.GamePowers.maybeDrop(e.x, e.y); state.enemies.splice(i, 1); }
          break;
        }
      }
    }

    // Balas jugador vs jefe (2 fases)
    if (state.boss) {
      const boss = state.boss;
      for (let j = state.bullets.length - 1; j >= 0; j--) {
        const b = state.bullets[j];
        if (dist(boss, b) < boss.r + b.r) {
          state.bullets.splice(j, 1); boss.hp -= b.dmg; spawnParticleBurst(b.x, b.y, '#ffd0d0', 4);
          if (boss.hp <= 0) {
            spawnParticleBurst(boss.x, boss.y, '#ffcc66', 40);
            if (boss.phase === 1) {
              // pasa a fase 2
              transformBossToPhase2();
            } else {
              spawnParticleBurst(boss.x, boss.y, '#ff6666', 60);
              addScore(boss.score);
              state.boss = null;
              state.win = true;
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

    // Contacto
    for (let i = state.asteroids.length - 1; i >= 0; i--) {
      const a = state.asteroids[i];
      if (dist(p, a) < p.r + a.r) { const dmg = a.contactDmg || 25; destroyAsteroid(a, i); damagePlayer(dmg); }
    }
    for (let i = state.satellites.length - 1; i >= 0; i--) {
      const s = state.satellites[i];
      if (dist(p, s) < p.r + s.r) { spawnParticleBurst(s.x, s.y, '#9ad0ff', 12); state.satellites.splice(i, 1); damagePlayer(s.contactDmg || 20); }
    }
    for (let i = state.worms.length - 1; i >= 0; i--) {
      const g = state.worms[i];
      const pos = getWormSegmentPositions(g);
      let touched = false;
      for (let k = 0; k < g.segments.length; k++) {
        const seg = g.segments[k]; if (!seg.alive) continue;
        const sp = pos[k];
        if (dist(p, sp) < p.r + sp.r) { seg.alive = false; spawnParticleBurst(sp.x, sp.y, g.color, 10); touched = true; break; }
      }
      if (touched) {
        damagePlayer(g.contactDmg || 20);
        if (g.segments.every((s) => !s.alive)) { addScore(g.score); if (window.GamePowers) window.GamePowers.maybeDrop(g.x, g.y); state.worms.splice(i, 1); }
      }
    }
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      if (dist(p, e) < p.r + e.r) { spawnParticleBurst(e.x, e.y, '#ffb36b', 12); state.enemies.splice(i, 1); damagePlayer(e.contactDmg || 30); }
    }
    if (state.boss && dist(p, state.boss) < p.r + state.boss.r) { damagePlayer(state.boss.contactDmg || 80); }
  }

  // --- Render ---
  function drawBackground() {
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
    drawShipShapeAt(p.x, p.y, p.angle, 1, p.r, bodyColor, 1);
  }

  function drawBullets() {
    ctx.fillStyle = '#ffe86b';
    for (const b of state.bullets) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); }
    for (const b of state.enemyBullets) {
      ctx.fillStyle = b.sword ? '#d9b3ff' : '#ff7b7b';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawAsteroids() {
    for (const a of state.asteroids) {
      ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.rot);
      ctx.strokeStyle = '#d6c2a1'; ctx.fillStyle = '#7a6a58'; ctx.lineWidth = 2;
      ctx.beginPath();
      const spikes = 8;
      for (let i = 0; i < spikes; i++) { const ang = (i / spikes) * Math.PI * 2; const rad = a.r * (0.75 + (i % 2) * 0.25); const px = Math.cos(ang) * rad; const py = Math.sin(ang) * rad; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }
  }

  function drawSatellites() {
    for (const s of state.satellites) {
      ctx.save(); ctx.translate(s.x, s.y); ctx.fillStyle = '#9ad0ff'; ctx.fillRect(-s.r, -6, s.r * 2, 12); ctx.fillStyle = '#d7efff'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#d7efff'; ctx.strokeRect(-s.r - 10, -10, 10, 20); ctx.strokeRect(s.r, -10, 10, 20); ctx.restore();
    }
  }

  function drawWorms() {
    for (const g of state.worms) {
      const pos = getWormSegmentPositions(g);
      ctx.save(); ctx.fillStyle = g.color;
      for (let i = 0; i < g.segments.length; i++) { if (!g.segments[i].alive) continue; const p = pos[i]; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
  }

  function drawEnemies() {
    for (const e of state.enemies) {
      ctx.save(); ctx.translate(e.x, e.y); ctx.fillStyle = '#ff8f6b'; ctx.beginPath(); ctx.moveTo(-e.r - 6, 0); ctx.lineTo(e.r, -e.r * 0.8); ctx.lineTo(e.r * 0.4, 0); ctx.lineTo(e.r, e.r * 0.8); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ffd2c2'; ctx.fillRect(-6, -4, 10, 8); ctx.restore();
    }
  }

  function drawBoss() {
    const b = state.boss;
    if (!b) return;
    ctx.save(); ctx.translate(b.x, b.y);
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
      // luna
      ctx.fillStyle = '#d8d2c8'; ctx.beginPath(); ctx.arc(0, 20, 48, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b9b2a7'; ctx.beginPath(); ctx.arc(-15, 10, 7, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(18, 28, 9, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(5, 40, 5, 0, Math.PI * 2); ctx.fill();
      // esqueleto
      ctx.strokeStyle = '#f3f0ea'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -20, 10, 0, Math.PI * 2); ctx.stroke(); // cabeza
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, 15); ctx.moveTo(0, 0); ctx.lineTo(-15, -5); ctx.moveTo(0, 0); ctx.lineTo(15, -8); ctx.moveTo(0, 15); ctx.lineTo(-10, 30); ctx.moveTo(0, 15); ctx.lineTo(10, 30); ctx.stroke();
      // espada espacial
      ctx.strokeStyle = '#8ff3ff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(15, -8); ctx.lineTo(55, -45); ctx.stroke();
      ctx.strokeStyle = '#d9ffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(15, -8); ctx.lineTo(55, -45); ctx.stroke();
      ctx.fillStyle = '#8ff3ff'; ctx.fillRect(10, -12, 10, 4);
    }
    ctx.restore();

    // Barra de vida jefe
    const barW = 300; const barH = 14; const x = W / 2 - barW / 2; const y = 14;
    ctx.fillStyle = '#333'; ctx.fillRect(x, y, barW, barH);
    ctx.fillStyle = b.phase === 1 ? '#ff9a4d' : '#b88cff';
    ctx.fillRect(x, y, barW * Math.max(0, b.hp / b.maxHp), barH);
    ctx.strokeStyle = '#fff'; ctx.strokeRect(x, y, barW, barH);
    ctx.fillStyle = '#fff'; ctx.font = '12px Arial'; ctx.textAlign = 'center';
    ctx.fillText(`Nivel ${state.currentLevel} - ${b.name} (Fase ${b.phase}/2)`, W / 2, y + 30);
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

  function drawHUD() {
    const p = state.player;
    ctx.fillStyle = '#e8eefc'; ctx.font = '18px Arial'; ctx.textAlign = 'left';
    ctx.fillText(`Puntaje: ${state.score}`, 16, 28);
    ctx.fillText(`Vidas: ${state.lives}`, 16, 52);
    const hp = p ? Math.max(0, p.hp) : 0;
    ctx.fillText(`HP nave: ${hp}/${CONFIG.PLAYER_MAX_HP}`, 16, 76);
    ctx.fillText(`Nivel: ${getLevel() + 1}`, 16, 100);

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
    drawAsteroids();
    drawSatellites();
    drawWorms();
    drawEnemies();
    drawBoss();
    if (window.GamePowers) window.GamePowers.draw(ctx);
    drawBullets();
    drawPlayer();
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

  // Inicio
  state.player = makePlayer();
  requestAnimationFrame((t) => { state.lastTime = t; requestAnimationFrame(loop); });
})();
