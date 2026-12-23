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
    // Gracia tras recibir un golpe: evita que varios impactos del mismo
    // instante (grupos de medusas, proyectiles juntos) se acumulen de golpe.
    PLAYER_HIT_GRACE: 0.28,
    // Recarga del dano por contacto con el jefe (evita dano en cada frame).
    BOSS_CONTACT_COOLDOWN: 0.9,
    BOSS_SCORE: 600,
    SATELLITE_BASE_SPEED: 70,
    SATELLITE_SPEED_STEP: 20,
    // Rangos: una sola barra (0-8000) que sube con los puntos concedidos x4
    // (asi se llena pese a la reduccion acumulativa del 8% del puntaje) y que
    // tambien es la defensa del escudo, el canon y el robot humanoide.
    ROBOT_CHARGE_MAX: 8000,
    ROBOT_CHARGE_GAIN: 4,
    RANK_SHIELD_SCORE: 200,           // puntaje minimo para el rango 1 (Escudo)
    RANK_CANNON_SCORE: 400,           // puntaje minimo para el rango 2 (Canon)
    RANK_SHIELD_CHARGE: 800,          // carga de barra equivalente a 200 pts
    RANK_CANNON_CHARGE: 1600,         // carga de barra equivalente a 400 pts
    RANK_DEFENSE_MUL: 10,             // puntos de barra absorbidos por punto de dano
    RANK_TRANSFORM_TIME: 1.0,         // animacion de subida de rango
    RANK_BREAK_TIME: 0.7,             // animacion al perder el rango
    // Poder "Robot" (el robot temporal de siempre).
    ROBOT_DURATION: 30,
    ROBOT_TRANSFORM_TIME: 1.2,
    ROBOT_DAMAGE_MUL: 1.10,           // +10% de dano
    ROBOT_SPEED_MUL: 0.96,            // -4% de velocidad de movimiento
    // Robot humanoide (rango 3): golpes, combos, salto y agacharse.
    // Puñetazo basico: rapido, corto y de baja recarga.
    PUNCH_RANGE: 56,
    PUNCH_ARC: 1.5,                   // rad (~86 grados)
    PUNCH_DMG: 30,
    PUNCH_CD: 0.26,
    PUNCH_ANIM: 0.20,
    PUNCH_KNOCKBACK: 12,
    // Patada: mas lenta, con mayor alcance, arco y empuje.
    KICK_RANGE: 74,
    KICK_ARC: 1.85,                   // rad (~106 grados)
    KICK_DMG: 54,
    KICK_CD: 0.58,
    KICK_ANIM: 0.32,
    KICK_KNOCKBACK: 26,
    // Barrida (agachado + puñetazo): golpe bajo de arco amplio.
    SWEEP_RANGE: 66,
    SWEEP_ARC: 2.4,                   // rad (~137 grados)
    SWEEP_DMG: 40,
    SWEEP_CD: 0.42,
    SWEEP_ANIM: 0.28,
    SWEEP_KNOCKBACK: 18,
    // Combos: encadenar golpes dentro de la ventana sube el contador (1..3).
    COMBO_WINDOW: 1.0,                // s para encadenar el siguiente golpe
    COMBO_STEP2_DMG_MUL: 1.15,        // +15% en el segundo golpe encadenado
    // Remate con puñetazo: gancho ascendente.
    UPPERCUT_RANGE: 64,
    UPPERCUT_ARC: 2.0,
    UPPERCUT_DMG: 62,
    UPPERCUT_ANIM: 0.30,
    UPPERCUT_KNOCKBACK: 34,
    // Remate con patada: patada giratoria (barre casi alrededor).
    SPINKICK_RANGE: 86,
    SPINKICK_ARC: 3.0,                // rad (~172 grados)
    SPINKICK_DMG: 90,
    SPINKICK_ANIM: 0.42,
    SPINKICK_KNOCKBACK: 48,
    FINISHER_CD: 0.45,                // recuperacion tras un remate
    // El cuerpo a cuerpo pega menos a los jefes para no facilitar sus batallas.
    MELEE_BOSS_DMG_MUL: 0.8,
    // Agachado: reduce el daño recibido ademas del hitbox y la velocidad.
    ROBOT_CROUCH_DMG_MUL: 0.6,
    // Respuesta de impacto: hit-stop (micro pausa) y sacudida de camara.
    HITSTOP_HIT: 0.035,
    HITSTOP_FINISHER: 0.07,
    SHAKE_HIT: 2.5,
    SHAKE_FINISHER: 6.5,
    JUMP_TIME: 0.50,
    JUMP_CD: 1.05,
    JUMP_HEIGHT: 26,
    ROBOT_CROUCH_R: 11,               // radio de colision agachado
    ROBOT_CROUCH_SPEED_MUL: 0.45,
    ENEMY_SCORE_LEVEL_DROP: 0.08,     // -8% acumulativo por Nivel del HUD
    PLAYER_TURN_SPEED: 3.2,           // rad/s al girar con teclas/botones
    ROTATE_STEP_DEG: 15,              // giro por toque de la tecla de giro
    ROTATE_HOLD_DELAY_MS: 260,        // espera antes de repetir al mantener
    ROTATE_HOLD_REPEAT_MS: 90,        // intervalo entre pasos al mantener
  };
  CONFIG.BOSS_MAX_HP = CONFIG.PLAYER_MAX_HP * 4; // 2000
  const RIGHT_HOLD_MS = 400; // gesto: clic rápido retrocede; mantener activa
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
  // Poder "Láser": haz recto continuo que atraviesa enemigos.
  const LASER_TICK_INTERVAL = 0.18; // segundos entre ticks de daño
  const LASER_TICK_DMG = CONFIG.PLAYER_BULLET_DMG; // 20 por tick
  const LASER_BOSS_DMG_MUL = 0.8;   // el jefe recibe un 20 % menos
  const LASER_ARC = 0.04;           // apertura del haz (rad): ~2,3°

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
    punch: 'KeyJ',
    kick: 'KeyK',
    jump: 'ShiftLeft',
    crouch: 'KeyC',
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
    abilityGesture: 'Habilidad (atrás / mantener activa)',
    punch: 'Puñetazo (robot)',
    kick: 'Patada (robot)',
    jump: 'Saltar (robot)',
    crouch: 'Agacharse (robot)',
    menu: 'Volver al menú',
    menuUp: 'Arriba',
    menuDown: 'Abajo',
    menuConfirm: 'Confirmar',
    menuBack: 'Atrás',
  };
  const ACTION_GROUPS = [
    { title: 'Movimiento', actions: ['moveUp', 'moveDown', 'moveLeft', 'moveRight', 'rotateLeft', 'rotateRight', 'rotateStep'] },
    { title: 'Habilidades', actions: ['changeAbility', 'activateAbility', 'abilityGesture'] },
    { title: 'Robot (rango 3)', actions: ['punch', 'kick', 'jump', 'crouch'] },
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

  // Slots fijos de habilidad: uno por tipo de poder, en el orden de powers.js.
  // Cada casillero guarda hasta MAX_ABILITY_STACK copias del mismo poder.
  const ABILITY_SLOTS = (window.GamePowers && typeof window.GamePowers.getTypes === 'function')
    ? window.GamePowers.getTypes().map((t) => ({ type: t.type, name: t.name, color: t.color, label: t.label }))
    : [];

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
    // Gesto de habilidad: clic rápido retrocede; mantener activa.
    gesture: { down: false, downAt: 0, activated: false },
    // Clic izquierdo rápido: avanza al siguiente casillero.
    advanceGesture: { down: false, downAt: 0 },
    player: null,
    bullets: [],
    enemyBullets: [],
    particles: [],
    // Efectos de combate cuerpo a cuerpo (rango 3).
    shake: 0, shakeTime: 0, // sacudida de camara al conectar golpes
    hitStop: 0,             // micro pausa de impacto (segundos)
    meleeFx: [],            // ondas expansivas de los golpes conectados
    floatTexts: [],         // numeros de daño y avisos flotantes
    boss: null,
    score: 0,
    lives: CONFIG.PLAYER_LIVES,
    gameOver: false,
    win: false,
    lastTime: 0,
    levelSpeedBonus: 0,
    currentLevel: 1,
    laserTick: 0, // temporizador del daño por tick del poder Láser
    bossContactCd: 0, // recarga del daño por contacto con el jefe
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
      hitGrace: 0,                  // gracia tras recibir un golpe (evita rafagas)
      blink: 0,
      exploding: 0,
      angle: 0,
      abilities: ABILITY_SLOTS.map(() => null),
      selectedAbility: 0,
      // Ralentizacion temporal (tentaculo del pulpo en el nivel 2).
      slowTimer: 0,
      slowFactor: 1,
      // Barra de rango: carga con puntos (x4) y defensa de los rangos.
      robotCharge: 0,
      rank: 0,                      // 0 nave, 1 escudo, 2 canon, 3 robot humanoide
      rankTransformTimer: 0,        // animacion de subida de rango
      rankTransformFrom: 0,
      rankTransformTo: 0,
      rankBreakTimer: 0,            // animacion al perder el rango
      rankBreakFrom: 0,
      // Poder Robot temporal (lo marca GamePowers; aqui solo su animacion).
      robotPowerWasActive: false,
      robotPowerTransformTimer: 0,
      // Robot humanoide: acciones, combos y estado corporal.
      baseR: 18,                    // radio normal (agachado se reduce p.r)
      punchCd: 0,
      kickCd: 0,
      jumpCd: 0,
      jumpTimer: 0,
      crouching: false,
      crouchBlend: 0,               // 0..1 transicion visual de agacharse
      attackTimer: 0,
      attackKind: null,
      attackFinisher: false,        // el golpe en curso es un remate
      comboStep: 0,                 // 0 sin cadena; 1..3 golpes encadenados
      comboTimer: 0,                // ventana restante para encadenar
      walkPhase: 0,
      moving: false,
      robotPrev: { punch: false, kick: false, jump: false },
    };
  }

  function resetRun() {
    state.player = makePlayer();
    state.bullets = [];
    state.enemyBullets = [];
    state.particles = [];
    state.shake = 0; state.shakeTime = 0; state.hitStop = 0;
    state.meleeFx = [];
    state.floatTexts = [];
    state.boss = null;
    state.score = 0;
    state.lives = CONFIG.PLAYER_LIVES;
    state.gameOver = false;
    state.win = false;
    state.lastTime = 0;
    state.levelSpeedBonus = 0;
    state.laserTick = 0;
    state.bossContactCd = 0;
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
    // En partida, las teclas 1-8 eligen el casillero directamente (si no tienen
    // otra asignación en Configuración). E / clic siguen recorriendo.
    if (!action && state.screen === 'playing') {
      const slotIndex = abilitySlotFromCode(code);
      if (slotIndex >= 0) { selectAbilityByIndex(slotIndex); return; }
    }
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
    if (!canvas.requestPointerLock || !document.hasFocus()) return;
    try {
      // Los navegadores modernos devuelven una promesa que se rechaza si el
      // documento no tiene foco; se ignora para no dejar errores sin capturar.
      const request = canvas.requestPointerLock();
      if (request && typeof request.catch === 'function') request.catch(() => {});
    } catch (_) {
      // Navegadores antiguos pueden lanzar de forma síncrona.
    }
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
    // Clic izquierdo sin asignación en partida: avanza al siguiente casillero.
    else if (state.screen === 'playing' && e.button === 0) startAdvanceGesture();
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
    if (state.advanceGesture.down && e.button === 0) endAdvanceGesture();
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
    state.advanceGesture.down = false;
    state.advanceGesture.downAt = 0;
  }

  // Recorre los casilleros: step 1 avanza, -1 retrocede (circular).
  function cycleAbility(step = 1) {
    const p = state.player;
    if (!p || !p.abilities.length) return;
    const len = p.abilities.length;
    p.selectedAbility = (((p.selectedAbility + step) % len) + len) % len;
  }

  // Elige un casillero de habilidad por índice (0-7).
  function selectAbilityByIndex(index) {
    const p = state.player;
    if (!p || !p.abilities.length) return;
    if (index < 0 || index >= p.abilities.length) return;
    p.selectedAbility = index;
  }

  // Teclas numéricas 1-8 (fila superior o teclado numérico) -> índice de casillero.
  function abilitySlotFromCode(code) {
    const match = /^(?:Digit|Numpad)([1-8])$/.exec(code || '');
    return match ? Number(match[1]) - 1 : -1;
  }

  // Gesto dual: mantener el botón activa la habilidad; un clic rápido retrocede.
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
    cycleAbility(-1);
  }

  // Clic izquierdo rápido: avanza al siguiente casillero (si se mantiene, no hace nada).
  function startAdvanceGesture() {
    const p = state.player;
    if (state.screen !== 'playing' || !p || state.gameOver || state.win || p.exploding > 0) return;
    state.advanceGesture.down = true;
    state.advanceGesture.downAt = performance.now();
  }

  function endAdvanceGesture() {
    const g = state.advanceGesture;
    if (!g.down) return;
    const heldMs = performance.now() - g.downAt;
    g.down = false;
    g.downAt = 0;
    if (heldMs >= RIGHT_HOLD_MS) return;
    if (state.screen !== 'playing') return;
    const p = state.player;
    if (!p || state.gameOver || state.win || p.exploding > 0) return;
    cycleAbility(1);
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
  // Hay 8 casilleros fijos, uno por tipo de poder (ver ABILITY_SLOTS).
  // Cada casillero guarda hasta 3 copias del mismo poder; se activan una por una.
  function addAbilityToSlot(ability) {
    const p = state.player;
    if (!p || !ability) return;
    const idx = ABILITY_SLOTS.findIndex((slot) => slot.type === ability.type);
    if (idx === -1) return;
    const slot = p.abilities[idx];
    if (!slot) {
      p.abilities[idx] = { ...ability, count: 1 };
      return;
    }
    // El mismo tipo solo apila en su casillero y nunca supera el tope de 3.
    slot.count = Math.min(MAX_ABILITY_STACK, (slot.count || 1) + 1);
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

  // La barra de rango se llena siempre con los puntos concedidos al destruir
  // enemigos: cada punto vale ROBOT_CHARGE_GAIN (x4) sobre un maximo de 8000.
  // Ademas de progreso, es la defensa de los rangos 1-3 (ver damagePlayer).
  function addRobotCharge(points) {
    const p = state.player;
    if (!p || !(points > 0) || state.gameOver || state.win) return;
    p.robotCharge = Math.min(CONFIG.ROBOT_CHARGE_MAX, p.robotCharge + points * CONFIG.ROBOT_CHARGE_GAIN);
    checkRankUp(p);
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

  // Limpia el estado corporal del robot humanoide (al perder el rango o morir).
  function resetHumanoidState(p) {
    if (!p) return;
    p.crouching = false;
    p.crouchBlend = 0;
    p.r = p.baseR || 18;
    p.jumpTimer = 0;
    p.attackTimer = 0;
    p.attackKind = null;
    p.attackFinisher = false;
    p.comboStep = 0;
    p.comboTimer = 0;
    p.punchCd = 0;
    p.kickCd = 0;
    p.jumpCd = 0;
    p.robotPrev = { punch: false, kick: false, jump: false };
  }

  // Sube un rango por vez; cada subida tiene su propia animacion de transformacion.
  function checkRankUp(p) {
    if (!p || p.exploding > 0 || state.gameOver || state.win) return;
    if (p.rankTransformTimer > 0) return; // se reevalua al terminar la animacion
    let target = p.rank;
    if (p.rank < 1 && state.score >= CONFIG.RANK_SHIELD_SCORE && p.robotCharge >= CONFIG.RANK_SHIELD_CHARGE) target = 1;
    else if (p.rank < 2 && state.score >= CONFIG.RANK_CANNON_SCORE && p.robotCharge >= CONFIG.RANK_CANNON_CHARGE) target = 2;
    else if (p.rank < 3 && p.robotCharge >= CONFIG.ROBOT_CHARGE_MAX) target = 3;
    if (target > p.rank) startRankTransform(p, target);
  }

  function startRankTransform(p, toRank) {
    p.rankTransformFrom = p.rank;
    p.rankTransformTo = toRank;
    p.rankTransformTimer = CONFIG.RANK_TRANSFORM_TIME;
    // El efecto del rango queda activo de inmediato; la animacion es visual.
    p.rank = toRank;
    resetHumanoidState(p);
    p.rankBreakTimer = 0;
    spawnParticleBurst(p.x, p.y, toRank === 1 ? '#35c8ff' : (toRank === 2 ? '#ffc233' : '#a970ff'), 16);
  }

  // La barra llego a 0: se pierde el rango, vuelve la nave base y la barra
  // queda vacia para volver a llenarse con puntos.
  function breakRank(p) {
    if (!p || p.rank <= 0) return;
    const lost = p.rank;
    p.rank = 0;
    p.robotCharge = 0;
    p.rankBreakFrom = lost;
    p.rankBreakTimer = CONFIG.RANK_BREAK_TIME;
    resetHumanoidState(p);
    spawnParticleBurst(p.x, p.y, lost === 1 ? '#35c8ff' : (lost === 2 ? '#ffc233' : '#a970ff'), 26);
    spawnParticleBurst(p.x, p.y, '#ffffff', 12);
  }

  // El poder Robot esta activo solo despues de terminar su animacion.
  function isRobotActive() {
    const p = state.player;
    return !!(p && p.robotPowerWasActive && p.robotPowerTransformTimer <= 0);
  }

  function robotSpeedMul() {
    return isRobotActive() ? CONFIG.ROBOT_SPEED_MUL : 1;
  }

  // Timers de rangos, poder Robot y acciones del robot humanoide.
  function updateRankState(p, dt) {
    if (!p) return;

    // Animacion de subida de rango: al terminar se reevalua si toca otro rango.
    if (p.rankTransformTimer > 0) {
      p.rankTransformTimer = Math.max(0, p.rankTransformTimer - dt);
      if (p.rankTransformTimer === 0) {
        spawnParticleBurst(p.x, p.y, '#ffffff', 12);
        checkRankUp(p);
      }
    }
    if (p.rankBreakTimer > 0) p.rankBreakTimer = Math.max(0, p.rankBreakTimer - dt);

    // Poder Robot temporal: detecta cuando empieza y cuando termina.
    const effects = (window.GamePowers && window.GamePowers.getModifiers().effects) || {};
    const robotPower = (effects.robot || 0) > 0;
    if (robotPower && !p.robotPowerWasActive) {
      p.robotPowerTransformTimer = CONFIG.ROBOT_TRANSFORM_TIME;
      spawnParticleBurst(p.x, p.y, '#9fe8ff', 18);
      spawnParticleBurst(p.x, p.y, '#ffd34d', 14);
    }
    if (!robotPower && p.robotPowerWasActive) {
      spawnParticleBurst(p.x, p.y, '#9fe8ff', 14);
      p.robotPowerTransformTimer = 0;
    }
    p.robotPowerWasActive = robotPower;
    if (p.robotPowerTransformTimer > 0) {
      p.robotPowerTransformTimer = Math.max(0, p.robotPowerTransformTimer - dt);
      if (p.robotPowerTransformTimer === 0 && robotPower) {
        spawnParticleBurst(p.x, p.y, '#9fe8ff', 22);
        spawnParticleBurst(p.x, p.y, '#ffd34d', 16);
      }
    }

    // Gracias de impacto y acciones del robot humanoide (solo con rango 3 activo).
    p.hitGrace = Math.max(0, (p.hitGrace || 0) - dt);
    p.punchCd = Math.max(0, p.punchCd - dt);
    p.kickCd = Math.max(0, p.kickCd - dt);
    p.jumpCd = Math.max(0, p.jumpCd - dt);
    if (p.attackTimer > 0) {
      p.attackTimer = Math.max(0, p.attackTimer - dt);
      if (p.attackTimer === 0) { p.attackKind = null; p.attackFinisher = false; }
    }
    if (p.jumpTimer > 0) {
      p.jumpTimer = Math.max(0, p.jumpTimer - dt);
      if (p.jumpTimer === 0) spawnParticleBurst(p.x, p.y + 14, '#cfe6ff', 6);
    }
    // Ventana de combo: si pasa sin encadenar otro golpe, la cadena se reinicia.
    if (p.comboTimer > 0) {
      p.comboTimer = Math.max(0, p.comboTimer - dt);
      if (p.comboTimer === 0) p.comboStep = 0;
    }

    const humanoid = p.rank === 3;
    const wantCrouch = humanoid && isHeld('crouch') && p.jumpTimer <= 0;
    p.crouching = wantCrouch;
    // Transicion suave de la postura agachada (animacion).
    p.crouchBlend = clamp((p.crouchBlend || 0) + (wantCrouch ? 1 : -1) * Math.min(1, dt * 14), 0, 1);
    const targetR = wantCrouch ? CONFIG.ROBOT_CROUCH_R : (p.baseR || 18);
    if (p.r !== targetR) p.r = targetR;

    const punchHeld = humanoid && isHeld('punch');
    const kickHeld = humanoid && isHeld('kick');
    const jumpHeld = humanoid && isHeld('jump');
    const prev = p.robotPrev || (p.robotPrev = { punch: false, kick: false, jump: false });

    // Puñetazo y patada: se disparan al presionar, no al mantener.
    if (punchHeld && !prev.punch && p.punchCd <= 0 && p.attackTimer <= 0) {
      if (p.crouching) {
        // Agachado + puñetazo: barrida baja de arco amplio (fuera de la cadena de combo).
        startMeleeAttack(p, 'sweep', 0);
      } else {
        startComboAttack(p, 'punch');
      }
    }
    if (kickHeld && !prev.kick && p.kickCd <= 0 && p.attackTimer <= 0) {
      startComboAttack(p, 'kick');
    }
    // Salto: no se puede saltar agachado ni en el aire.
    if (jumpHeld && !prev.jump && p.jumpCd <= 0 && p.jumpTimer <= 0 && !p.crouching) {
      p.jumpCd = CONFIG.JUMP_CD;
      p.jumpTimer = CONFIG.JUMP_TIME;
      spawnParticleBurst(p.x, p.y + 16, '#cfe6ff', 8);
    }
    prev.punch = punchHeld;
    prev.kick = kickHeld;
    prev.jump = jumpHeld;

    if (p.moving) p.walkPhase = (p.walkPhase || 0) + dt * 10;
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
    const p = state.player;
    const mods = window.GamePowers ? window.GamePowers.getModifiers() : null;
    // El agarre del pulpo solo lo bloquean el escudo de poder o el robot
    // humanoide (rango 3) con barra: los rangos 1-2 ya pueden ser agarrados.
    return !!((mods && mods.shieldActive) || (p && p.rank === 3 && p.robotCharge > 0));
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

  // Proyectiles de la nave principal (1, 2 o 3): 1 base + 1 por el canon del
  // rango 2 (se conserva en rango 3) + 1 por el poder Disparos. El tope de 3
  // mantiene util a Disparos tambien en rango 3 (antes no sumaba nada).
  function mainShipShotCount(rank, doubleShotPower) {
    return Math.min(3, 1 + (rank >= 2 ? 1 : 0) + (doubleShotPower ? 1 : 0));
  }

  // Patron de disparo segun el numero de proyectiles (1, 2 o 3).
  function fireShipVolley(x, y, angle, nose, shots) {
    if (shots >= 3) {
      firePlayerBullet(x, y, angle, nose, 0);
      firePlayerBullet(x, y, angle, nose, 8);
      firePlayerBullet(x, y, angle, nose, -8);
    } else if (shots === 2) {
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
    const shots = mainShipShotCount(p.rank, !!mods.doubleShot);
    const nose = (p.baseR || 18) + 8;
    fireShipVolley(p.x, p.y, angle, nose, shots);
    if (mods.tripleShips) {
      // Cada escolta dispara desde su posicion con el mismo patron que la nave principal.
      for (const e of getEscortPositions(p)) {
        fireShipVolley(e.x, e.y, angle, nose * ESCORT_SCALE, shots);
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
    // Salto del robot humanoide: esquiva el golpe mientras esta en el aire.
    if (p.rank === 3 && p.jumpTimer > 0) { spawnParticleBurst(p.x, p.y, '#bfe9ff', 6); return; }
    // Gracia tras un golpe: escudo/salto/invulnerabilidad van antes y no la
    // consumen; los impactos simultaneos no se acumulan en el mismo instante.
    if (p.hitGrace > 0) return;
    p.hitGrace = CONFIG.PLAYER_HIT_GRACE;
    // Agachado: el robot encaja el golpe y reduce el daño recibido un 40 %.
    const guardMul = (p.rank === 3 && p.crouching) ? CONFIG.ROBOT_CROUCH_DMG_MUL : 1;
    // Rangos 1-3: la barra absorbe el daño antes que el HP.
    if (p.rank >= 1 && p.robotCharge > 0) {
      const absorbed = Math.max(1, Math.round(amount * CONFIG.RANK_DEFENSE_MUL * guardMul));
      p.robotCharge = Math.max(0, p.robotCharge - absorbed);
      const hitColor = p.rank === 1 ? '#66cfff' : (p.rank === 2 ? '#ffc233' : '#9fe8ff');
      spawnParticleBurst(p.x, p.y, hitColor, 12);
      if (p.robotCharge <= 0) breakRank(p);
      return;
    }
    const hpDmg = Math.max(1, Math.round(amount * guardMul));
    p.hp -= hpDmg;
    spawnParticleBurst(p.x, p.y, '#ff9a9a', 10);
    if (p.hp <= 0) {
      p.hp = 0;
      p.exploding = 1.0;
      resetHumanoidState(p);
      spawnParticleBurst(p.x, p.y, '#ffcc66', 28);
      spawnParticleBurst(p.x, p.y, '#ff6b6b', 28);
      spawnParticleBurst(p.x, p.y, '#ffffff', 12);
    }
  }

  // --- Poder Láser: haz recto continuo que atraviesa enemigos ---
  // El temporizador del poder lo lleva powers.js; aquí solo se aplican los
  // ticks de daño mientras está activo (cada LASER_TICK_INTERVAL segundos).
  function updateLaser(dt, mods) {
    const p = state.player;
    if (!p) return;
    const active = !!(mods && mods.effects && mods.effects.laser > 0);
    if (!active) { state.laserTick = 0; return; }
    state.laserTick = Math.max(0, state.laserTick - dt);
    if (state.laserTick > 0) return;
    state.laserTick = LASER_TICK_INTERVAL;
    fireLaserTick(p);
  }

  // Daña a todos los enemigos que atraviesa el haz. El jefe es genérico del
  // motor (×0,8); los enemigos de cada nivel se resuelven con su melee(),
  // reutilizando el mismo arco estrecho y largo del haz.
  function fireLaserTick(p) {
    const angle = p.angle || 0;
    let dmg = LASER_TICK_DMG;
    if (isRobotActive()) dmg *= CONFIG.ROBOT_DAMAGE_MUL;
    dmg = Math.round(dmg);
    const strike = {
      kind: 'laser', x: p.x, y: p.y, angle,
      range: Math.hypot(W, H) * 1.1, arc: LASER_ARC, dmg,
      knockback: 0, finisher: false,
    };
    const boss = state.boss;
    if (boss && meleeHits(strike, boss.x, boss.y, boss.r)) {
      const bossDmg = Math.max(1, Math.round(dmg * LASER_BOSS_DMG_MUL));
      // Guardar la posicion antes de dañar: si el jefe muere, state.boss pasa a null.
      const hitX = boss.x, hitY = boss.y, hitR = boss.r;
      const result = damageBoss(bossDmg, hitX, hitY);
      if (!result.blocked) {
        spawnDamageText(hitX, hitY - hitR * 0.4, bossDmg, { color: '#ffb3c2' });
      }
    }
    const def = state.currentLevelDef;
    if (def && typeof def.melee === 'function') def.melee(api, strike);
  }

  // --- Golpes cuerpo a cuerpo del robot humanoide (rango 3) ---
  // Movimientos disponibles: cada uno define alcance, arco, daño base,
  // animacion, recarga, empuje y color de su estela.
  const MELEE_MOVES = {
    punch:    { label: 'Puñetazo',           range: CONFIG.PUNCH_RANGE,    arc: CONFIG.PUNCH_ARC,    dmg: CONFIG.PUNCH_DMG,    anim: CONFIG.PUNCH_ANIM,    cd: CONFIG.PUNCH_CD,    knockback: CONFIG.PUNCH_KNOCKBACK,    color: '#9fe8ff' },
    kick:     { label: 'Patada',             range: CONFIG.KICK_RANGE,     arc: CONFIG.KICK_ARC,     dmg: CONFIG.KICK_DMG,     anim: CONFIG.KICK_ANIM,     cd: CONFIG.KICK_CD,     knockback: CONFIG.KICK_KNOCKBACK,     color: '#ffd34d' },
    sweep:    { label: 'Barrida',            range: CONFIG.SWEEP_RANGE,    arc: CONFIG.SWEEP_ARC,    dmg: CONFIG.SWEEP_DMG,    anim: CONFIG.SWEEP_ANIM,    cd: CONFIG.SWEEP_CD,    knockback: CONFIG.SWEEP_KNOCKBACK,    color: '#7fffe0' },
    uppercut: { label: '¡Gancho!',           range: CONFIG.UPPERCUT_RANGE, arc: CONFIG.UPPERCUT_ARC, dmg: CONFIG.UPPERCUT_DMG, anim: CONFIG.UPPERCUT_ANIM, cd: CONFIG.FINISHER_CD, knockback: CONFIG.UPPERCUT_KNOCKBACK, color: '#ffb36b' },
    spinkick: { label: '¡Patada giratoria!', range: CONFIG.SPINKICK_RANGE, arc: CONFIG.SPINKICK_ARC, dmg: CONFIG.SPINKICK_DMG, anim: CONFIG.SPINKICK_ANIM, cd: CONFIG.FINISHER_CD, knockback: CONFIG.SPINKICK_KNOCKBACK, color: '#ff8fe0' },
  };

  // Comprueba si un circulo (x, y, r) cae dentro del arco del golpe.
  function meleeHits(strike, x, y, r) {
    const dx = x - strike.x;
    const dy = y - strike.y;
    const d = Math.hypot(dx, dy);
    if (d > strike.range + r) return false;
    if (d <= 2) return true;
    let diff = Math.atan2(dy, dx) - strike.angle;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    return Math.abs(diff) <= strike.arc / 2 + Math.atan2(r, Math.max(1, d));
  }

  // --- Efectos de impacto de los golpes: sacudida, hit-stop y textos ---
  function addShake(intensity, duration = 0.16) {
    if (!(intensity > 0)) return;
    state.shake = Math.max(state.shake, intensity);
    state.shakeTime = Math.max(state.shakeTime, duration);
  }

  function addHitStop(seconds) {
    if (seconds > 0) state.hitStop = Math.max(state.hitStop, seconds);
  }

  function spawnFloatText(x, y, text, color = '#ffffff', size = 16) {
    state.floatTexts.push({
      x, y, vy: -46, life: 0.7, maxLife: 0.7,
      text: String(text), color, size,
    });
  }

  // Los niveles llaman a api.spawnDamageText(x, y, daño, opciones) por cada
  // enemigo alcanzado para mostrar el numero de daño flotante.
  function spawnDamageText(x, y, amount, opts = {}) {
    const finisher = !!opts.finisher;
    spawnFloatText(
      x + rand(-6, 6), y - 8, amount,
      opts.color || (finisher ? '#ffd34d' : '#ffffff'),
      finisher ? 22 : 15
    );
  }

  // Encadena puñetazos y patadas: 1.er golpe normal, 2.º reforzado (+15 %)
  // y 3.º remate (gancho con puñetazo, patada giratoria con patada).
  function startComboAttack(p, baseKind) {
    const chained = p.comboTimer > 0 && p.comboStep > 0;
    const step = chained ? Math.min(3, p.comboStep + 1) : 1;
    let kind = baseKind;
    if (step >= 3) kind = baseKind === 'kick' ? 'spinkick' : 'uppercut';
    startMeleeAttack(p, kind, step);
    if (step >= 3) {
      // El remate cierra la cadena y deja una breve recuperacion en ambos ataques.
      p.comboStep = 0;
      p.comboTimer = 0;
      p.punchCd = Math.max(p.punchCd, CONFIG.FINISHER_CD);
      p.kickCd = Math.max(p.kickCd, CONFIG.FINISHER_CD);
    } else {
      p.comboStep = step;
      p.comboTimer = CONFIG.COMBO_WINDOW;
    }
  }

  // Ejecuta un golpe cuerpo a cuerpo: fija animacion/recarga y aplica el daño.
  function startMeleeAttack(p, kind, comboStep) {
    const move = MELEE_MOVES[kind];
    if (!move) return;
    p.attackKind = kind;
    p.attackFinisher = comboStep >= 3 || kind === 'uppercut' || kind === 'spinkick';
    p.attackTimer = move.anim;
    if (kind === 'punch') p.punchCd = CONFIG.PUNCH_CD;
    else if (kind === 'kick') p.kickCd = CONFIG.KICK_CD;
    else if (kind === 'sweep') p.punchCd = CONFIG.SWEEP_CD;
    applyPlayerMelee(kind, comboStep);
  }

  function applyPlayerMelee(kind, comboStep = 1) {
    const p = state.player;
    if (!p) return;
    const move = MELEE_MOVES[kind] || MELEE_MOVES.punch;
    const isFinisher = comboStep >= 3 || kind === 'uppercut' || kind === 'spinkick';
    // 2.º golpe encadenado: +15 % de daño. El poder Robot suma su +10 %.
    let dmg = move.dmg;
    if (comboStep === 2) dmg *= CONFIG.COMBO_STEP2_DMG_MUL;
    if (isRobotActive()) dmg *= CONFIG.ROBOT_DAMAGE_MUL;
    dmg = Math.round(dmg);
    const strike = {
      kind, x: p.x, y: p.y, angle: p.angle || 0,
      range: move.range, arc: move.arc, dmg,
      knockback: move.knockback, finisher: isFinisher,
    };
    const fx = p.x + Math.cos(strike.angle) * (move.range * 0.6);
    const fy = p.y + Math.sin(strike.angle) * (move.range * 0.6);
    // Chispas direccionales en el sentido del golpe.
    const sparkCount = isFinisher ? 12 : 6;
    for (let i = 0; i < sparkCount; i++) {
      const a = strike.angle + rand(-move.arc * 0.35, move.arc * 0.35);
      const spd = rand(120, isFinisher ? 340 : 240);
      const life = rand(0.18, 0.34);
      state.particles.push({
        x: fx, y: fy, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
        life, maxLife: life, r: rand(2, 3.6), color: move.color,
      });
    }

    let hits = 0;
    // El jefe es generico del motor: se golpea aqui con la misma logica que las balas.
    // El cuerpo a cuerpo pega menos a los jefes para no facilitar demasiado sus batallas.
    const boss = state.boss;
    if (boss && meleeHits(strike, boss.x, boss.y, boss.r)) {
      const bossDmg = Math.max(1, Math.round(dmg * CONFIG.MELEE_BOSS_DMG_MUL));
      const hitX = boss.x - Math.cos(strike.angle) * boss.r * 0.6;
      const hitY = boss.y - Math.sin(strike.angle) * boss.r * 0.6;
      // Guardar la posicion antes de dañar: si el jefe muere, state.boss pasa a null.
      const textX = boss.x, textY = boss.y, textR = boss.r;
      const result = damageBoss(bossDmg, hitX, hitY);
      if (!result.blocked) {
        spawnDamageText(textX, textY - textR * 0.4, bossDmg, {
          color: isFinisher ? '#ffd34d' : '#ffe9a6', finisher: isFinisher,
        });
      }
      hits++;
    }
    // Enemigos propios de cada nivel: devuelven cuantos alcanzaron.
    const def = state.currentLevelDef;
    if (def && typeof def.melee === 'function') hits += def.melee(api, strike) || 0;

    if (hits > 0) {
      // Respuesta de impacto: hit-stop, sacudida, onda expansiva y aviso de remate.
      addHitStop(isFinisher ? CONFIG.HITSTOP_FINISHER : CONFIG.HITSTOP_HIT);
      addShake(isFinisher ? CONFIG.SHAKE_FINISHER : CONFIG.SHAKE_HIT, isFinisher ? 0.24 : 0.14);
      state.meleeFx.push({
        x: fx, y: fy, angle: strike.angle, range: move.range, arc: move.arc,
        color: move.color, kind, finisher: isFinisher,
        life: isFinisher ? 0.26 : 0.18, maxLife: isFinisher ? 0.26 : 0.18,
      });
      if (isFinisher) {
        spawnFloatText(p.x, p.y - 34, move.label, move.color, 19);
        spawnParticleBurst(p.x + Math.cos(strike.angle) * 14, p.y + Math.sin(strike.angle) * 14, '#ffffff', 10);
      }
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

  // Reglas opcionales de movimiento del nivel activo (por ejemplo, una carrera:
  // sin envolvimiento en los bordes, con limites y nave mirando hacia la meta).
  function getPlayerRules() {
    const def = state.currentLevelDef;
    if (def && typeof def.getPlayerRules === 'function') return def.getPlayerRules(api) || null;
    return null;
  }

  function movePlayerTo(p, nx, ny, rules) {
    if (rules && rules.wrap === false) {
      const b = rules.bounds || {};
      p.x = clamp(nx, typeof b.minX === 'number' ? b.minX : 0, typeof b.maxX === 'number' ? b.maxX : W);
      p.y = clamp(ny, typeof b.minY === 'number' ? b.minY : 0, typeof b.maxY === 'number' ? b.maxY : H);
    } else {
      p.x = wrapCoord(nx, W);
      p.y = wrapCoord(ny, H);
    }
  }

  // --- Update ---
  function update(dt) {
    const p = state.player;
    if (!p) return;
    if (state.gameOver || state.win) { resetMouseMovement(); return; }
    // Hit-stop: micro pausa que da peso al impacto de los golpes cuerpo a cuerpo.
    if (state.hitStop > 0) {
      state.hitStop = Math.max(0, state.hitStop - dt);
      dt *= 0.12;
    }
    // Efectos de impacto: sacudida de camara, ondas de golpe y textos flotantes.
    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
      if (state.shakeTime === 0) state.shake = 0;
    }
    for (const fx of state.meleeFx) fx.life -= dt;
    state.meleeFx = state.meleeFx.filter((fx) => fx.life > 0);
    for (const ft of state.floatTexts) { ft.y += ft.vy * dt; ft.vy *= 0.92; ft.life -= dt; }
    state.floatTexts = state.floatTexts.filter((ft) => ft.life > 0);
    updateAbilityGesture();

    if (p.exploding > 0) {
      resetMouseMovement();
      p.exploding -= dt;
      for (const part of state.particles) { part.x += part.vx * dt; part.y += part.vy * dt; part.life -= dt; part.vx *= 0.98; part.vy *= 0.98; }
      state.particles = state.particles.filter((part) => part.life > 0);
      if (p.exploding <= 0) {
        state.lives -= 1;
        if (state.lives <= 0) { state.gameOver = true; }
        else { p.x = W * 0.2; p.y = H * 0.5; p.hp = p.maxHp; p.invuln = CONFIG.PLAYER_INVULN_TIME; p.hitGrace = 0; p.blink = 0; p.exploding = 0; p.slowTimer = 0; p.slowFactor = 1; state.enemyBullets = []; resetAbilityGesture(); }
      }
      return;
    }

    // Timers de rangos, poder Robot y acciones del robot humanoide: se pausan
    // solos mientras la nave esta explotando.
    updateRankState(p, dt);

    const mods = window.GamePowers ? window.GamePowers.getModifiers() : { fireRateMul: 1, doubleShot: false, tripleShips: false, shieldActive: false, effects: {} };

    // Ralentizacion temporal (agarre del pulpo): afecta teclado y mouse.
    if (p.slowTimer > 0) {
      p.slowTimer = Math.max(0, p.slowTimer - dt);
      if (p.slowTimer === 0) p.slowFactor = 1;
    }
    const slowMul = p.slowTimer > 0 ? p.slowFactor : 1;
    const robotMul = robotSpeedMul();
    const crouchMul = (p.rank === 3 && p.crouching) ? CONFIG.ROBOT_CROUCH_SPEED_MUL : 1;
    const rules = getPlayerRules();
    const ruleSpeed = rules && typeof rules.speedMul === 'number' ? rules.speedMul : 1;

    const speed = CONFIG.PLAYER_SPEED * slowMul * robotMul * crouchMul * ruleSpeed;
    // Movimiento direccional (teclas o botones) y movimiento directo del mouse.
    // Las carreras pueden desactivar el envolvimiento y fijar limites de pista.
    const moveX = (isHeld('moveRight') ? 1 : 0) - (isHeld('moveLeft') ? 1 : 0);
    const moveY = (isHeld('moveDown') ? 1 : 0) - (isHeld('moveUp') ? 1 : 0);
    let moved = false;
    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY) || 1;
      // Fuera de las carreras, al tocar un borde la nave reaparece en el opuesto.
      movePlayerTo(p, p.x + (moveX / len) * speed * dt, p.y + (moveY / len) * speed * dt, rules);
      moved = true;
    }
    if (state.mouse.dx !== 0 || state.mouse.dy !== 0) {
      // El -4% del robot tambien se aplica al movimiento directo con mouse.
      const mouseMul = slowMul * robotMul * crouchMul * ruleSpeed;
      movePlayerTo(p, p.x + state.mouse.dx * mouseMul, p.y + state.mouse.dy * mouseMul, rules);
      state.mouse.dx = 0;
      state.mouse.dy = 0;
      moved = true;
    }
    p.moving = moved;
    // Giro continuo con flechas/botones y giro por pasos de la tecla configurable.
    const turn = CONFIG.PLAYER_TURN_SPEED * dt;
    if (isHeld('rotateLeft')) p.angle -= turn;
    if (isHeld('rotateRight')) p.angle += turn;
    updateStepRotation(p);
    // En una carrera la nave mira siempre hacia la meta.
    if (rules && typeof rules.faceAngle === 'number') {
      let angleDiff = rules.faceAngle - p.angle;
      angleDiff = Math.atan2(Math.sin(angleDiff), Math.cos(angleDiff));
      p.angle += angleDiff * Math.min(1, dt * 12);
    }

    // Disparo automático continuo mientras la nave está en partida.
    // El poder Velocidad duplica la cadencia (×2) en cualquier estado.
    const fireDelay = CONFIG.PLAYER_FIRE_DELAY / (mods.fireRateMul || 1);
    p.fireCooldown = Math.min(p.fireCooldown, fireDelay) - dt;
    if (p.fireCooldown <= 0) { shootPlayer(mods); p.fireCooldown = fireDelay; }
    if (p.invuln > 0) { p.invuln -= dt; p.blink += dt * 12; }

    for (const b of state.bullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
    state.bullets = state.bullets.filter((b) => b.x < W + 60 && b.x > -60 && b.y > -60 && b.y < H + 60);
    for (const b of state.enemyBullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
    state.enemyBullets = state.enemyBullets.filter((b) => b.x < W + 80 && b.x > -80 && b.y > -80 && b.y < H + 80);

    // El jefe puede activar sus habilidades (escudo, velocidad, disparos, clones, salud).
    updateBossAbilities(dt);
    state.bossContactCd = Math.max(0, state.bossContactCd - dt);

    // El nivel activo actualiza sus enemigos, spawns y jefe.
    const def = state.currentLevelDef;
    if (def && def.update) def.update(dt, api);

    for (const part of state.particles) { part.x += part.vx * dt; part.y += part.vy * dt; part.life -= dt; part.vx *= 0.98; part.vy *= 0.98; }
    state.particles = state.particles.filter((part) => part.life > 0);

    if (window.GamePowers) {
      window.GamePowers.update(dt, {
        player: state.player,
        width: W,
        height: H,
        bullets: state.bullets, // el poder Melodía destruye sus naves con estas balas
        gameOver: state.gameOver,
        win: state.win,
        addAbility: addAbilityToSlot,
      });
      // Poder Láser: daño por tick del haz (se resuelve tras mover enemigos).
      updateLaser(dt, window.GamePowers.getModifiers());
    }

    handleCollisions();
  }


  // Daño generico al jefe (lo usan las balas y los golpes cuerpo a cuerpo).
  function damageBoss(amount, hitX, hitY) {
    const boss = state.boss;
    if (!boss) return { blocked: false, dealt: 0, killed: false };
    if (bossAbilityActive(boss, 'escudo')) {
      // El escudo del jefe bloquea el golpe sin bajarle vida.
      spawnParticleBurst(hitX, hitY, '#66cfff', 6);
      return { blocked: true, dealt: 0, killed: false };
    }
    boss.hp -= amount;
    spawnParticleBurst(hitX, hitY, '#ffd0d0', 4);
    let killed = false;
    if (boss.hp <= 0) {
      const def = state.currentLevelDef;
      spawnParticleBurst(boss.x, boss.y, '#ffcc66', 40);
      if (boss.phase < (boss.maxPhase || 1) && def && def.nextBossPhase) {
        // Pasa a la siguiente fase del jefe (reinicia sus habilidades).
        def.nextBossPhase(api);
        resetBossAbilities(state.boss);
      } else {
        spawnParticleBurst(boss.x, boss.y, '#ff6666', 60);
        state.boss = null;
        state.win = true;
        killed = true;
        addScore(boss.score || 0);
      }
    }
    return { blocked: false, dealt: amount, killed };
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
          damageBoss(b.dmg, b.x, b.y);
          break;
        }
      }
    }

    // Balas enemigas vs jugador
    for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
      const b = state.enemyBullets[i];
      if (dist(p, b) < p.r + b.r) { state.enemyBullets.splice(i, 1); damagePlayer(b.dmg); }
    }

    // Contacto con el jefe: con recarga para no aplicar dano en cada frame.
    if (state.boss && state.bossContactCd <= 0 && dist(p, state.boss) < p.r + state.boss.r) {
      state.bossContactCd = CONFIG.BOSS_CONTACT_COOLDOWN;
      damagePlayer(state.boss.contactDmg || 80);
    }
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

  // Pinta el robot del nivel activo (poder Robot). Si el nivel no define
  // drawRobot, usa el generico. El radio visual no depende del agachado.
  function drawPlayerRobot(p, bodyColor) {
    const def = state.currentLevelDef;
    const baseR = p.baseR || 18;
    const info = { x: p.x, y: p.y, angle: p.angle || 0, r: baseR, color: bodyColor, time: performance.now() / 1000 };
    if (def && typeof def.drawRobot === 'function') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle || 0);
      ctx.scale(baseR / 18, baseR / 18);
      def.drawRobot(ctx, info);
      ctx.restore();
      return;
    }
    drawRobotShapeAt(p.x, p.y, p.angle, 1, baseR, bodyColor, 1);
  }

  // Cañon visible de la nave con rango 2 (dispara doble).
  function drawShipCannon(p, baseR) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle || 0);
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#5a6a80';
      ctx.fillRect(2, side * 11 - 3, 18, 6);
      ctx.fillStyle = '#ffc233';
      ctx.fillRect(19, side * 11 - 2, 6, 4);
    }
    ctx.restore();
  }

  // Aro de energia de los rangos 1-3: la barra de rango es la defensa.
  function drawRankShieldAura(p, baseR) {
    const t = performance.now() / 1000;
    const charge = Math.max(0, p.robotCharge || 0);
    const ratio = clamp(charge / CONFIG.ROBOT_CHARGE_MAX, 0, 1);
    const low = charge < 1200;
    const color = p.rank === 1 ? '#35c8ff' : (p.rank === 2 ? '#ffc233' : '#a970ff');
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    const radius = baseR + 12 + (p.rank === 1 ? pulse * 2 : 0);
    ctx.save();
    ctx.translate(p.x, p.y);
    // Relleno suave del escudo de rango 1.
    if (p.rank === 1) {
      ctx.globalAlpha = 0.08 + 0.06 * pulse;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.fill();
    }
    // Aro principal.
    ctx.globalAlpha = (low ? 0.45 + 0.4 * pulse : 0.7) * (0.55 + 0.45 * ratio);
    ctx.strokeStyle = color; ctx.lineWidth = p.rank === 1 ? 3.5 : 2.5;
    ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.stroke();
    // Segmentos giratorios.
    ctx.globalAlpha = 0.8; ctx.lineWidth = 2.5;
    const segs = p.rank === 1 ? 6 : 4;
    for (let i = 0; i < segs; i++) {
      const a = t * (p.rank === 1 ? 0.8 : 1.6) + (i / segs) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(0, 0, radius, a, a + 0.32); ctx.stroke();
    }
    ctx.restore();
  }

  // Robot humanoide (rango 3): de pie en vista cenital, mirando hacia donde
  // apunta la nave. Anima caminar, puñetazo, patada, salto y agacharse.
  function drawHumanoidRobot(p, bodyColor) {
    const t = performance.now() / 1000;
    const marine = state.currentLevel === 2;
    const accent = marine ? '#4fd6ff' : '#9fe8ff';
    const dark = marine ? '#0d2238' : '#132033';
    const metal = marine ? '#1d4766' : '#344b6b';
    const facing = Math.cos(p.angle || 0) >= 0 ? 1 : -1;

    // Altura del salto: desplazamiento vertical con sombra en el piso.
    let z = 0;
    if (p.jumpTimer > 0) {
      const prog = clamp(1 - p.jumpTimer / CONFIG.JUMP_TIME, 0, 1);
      z = Math.sin(Math.PI * prog) * CONFIG.JUMP_HEIGHT;
    }
    const crouchBlend = clamp(p.crouchBlend !== undefined ? p.crouchBlend : (p.crouching ? 1 : 0), 0, 1);
    const walk = p.moving ? Math.sin(p.walkPhase || 0) : Math.sin(t * 2) * 0.25;
    const attacking = p.attackTimer > 0 && !!p.attackKind;
    const move = attacking ? MELEE_MOVES[p.attackKind] : null;
    const attackTotal = move ? move.anim : CONFIG.PUNCH_ANIM;
    const atkProg = attacking ? clamp(1 - p.attackTimer / attackTotal, 0, 1) : 0;
    const atk = attacking ? Math.sin(atkProg * Math.PI) : 0; // 0 -> 1 -> 0 durante el golpe
    const isPunch = attacking && p.attackKind === 'punch';
    const isKick = attacking && p.attackKind === 'kick';
    const isSweep = attacking && p.attackKind === 'sweep';
    const isUpper = attacking && p.attackKind === 'uppercut';
    const isSpin = attacking && p.attackKind === 'spinkick';

    // Sombra en el suelo.
    ctx.save();
    ctx.globalAlpha = 0.35 * (1 - z / (CONFIG.JUMP_HEIGHT * 1.6));
    ctx.fillStyle = '#000000';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 20, 16 - z * 0.08, 6 - z * 0.03, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(p.x, p.y - z);
    ctx.scale(facing, 1);
    // Agachado: el cuerpo se comprime suavemente hacia el piso (transicion crouchBlend).
    if (crouchBlend > 0.001) ctx.scale(1, Math.max(0.5, 1 - 0.22 * crouchBlend));
    // La barrida baja aun mas el torso durante el golpe.
    if (isSweep) ctx.scale(1, Math.max(0.5, 1 - 0.12 * atk));
    // Patada giratoria: giro completo del cuerpo alrededor del centro.
    if (isSpin) ctx.rotate(atkProg * Math.PI * 2);

    const hipY = 4;
    const footY = 21;
    const drawLeg = (side, swing, kickExt) => {
      const hipX = side * 6 - 1;
      const footX = hipX + swing * 5 + kickExt;
      const lift = kickExt > 0 ? 6 : Math.max(0, swing) * 2;
      ctx.strokeStyle = dark; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(footX, footY - lift); ctx.stroke();
      ctx.fillStyle = metal;
      ctx.beginPath(); ctx.ellipse(footX + 2, footY - lift + 1, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    };
    const kickLeg = isKick ? atk * 24 : (isSpin ? atk * 28 : (isSweep ? atk * 22 : 0));
    const punchArm = isPunch ? atk * 26 : 0;
    const upperArm = isUpper ? atk * 20 : 0;
    const drawArm = (shoulderX, shoulderY, extend, swing, liftMul = 0.45) => {
      const handX = shoulderX + 4 + extend + swing * 3;
      const handY = shoulderY + 12 - extend * liftMul;
      ctx.strokeStyle = metal; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(shoulderX, shoulderY); ctx.lineTo(handX, handY); ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(handX, handY, 4.2, 0, Math.PI * 2); ctx.fill();
    };

    // Pierna y brazo traseros.
    drawLeg(-1, -walk, 0);
    drawArm(-8, -7, 0, walk);
    // Pierna delantera (patea con la patada).
    drawLeg(1, walk, kickLeg);

    // Torso acorazado con el color de vida.
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = dark; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-11, -13); ctx.lineTo(7, -13); ctx.lineTo(12, -6); ctx.lineTo(10, 6); ctx.lineTo(-10, 6); ctx.lineTo(-13, -5); ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Panel pectoral y nucleo.
    ctx.fillStyle = dark; ctx.fillRect(-6, -9, 11, 12);
    ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(0, -3, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(-1, -4, 1.2, 0, Math.PI * 2); ctx.fill();
    if (marine) {
      // Aleta marina en la espalda.
      ctx.fillStyle = 'rgba(79,214,255,0.55)'; ctx.strokeStyle = '#7fe8ff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-11, -7); ctx.lineTo(-20, -16); ctx.lineTo(-15, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      // Mochila con propulsores espaciales.
      ctx.fillStyle = '#17263d'; ctx.fillRect(-17, -8, 6, 13);
      ctx.fillStyle = `rgba(143,232,255,${0.6 + 0.4 * Math.sin(t * 7)})`;
      ctx.fillRect(-20, -5, 3, 4); ctx.fillRect(-20, 1, 3, 4);
    }

    // Cabeza con visor (mira hacia +X).
    ctx.fillStyle = marine ? '#d6f8ff' : '#e6f5ff';
    ctx.strokeStyle = dark; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(1, -20, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = marine ? '#46c9f2' : '#55d9ff';
    ctx.beginPath(); ctx.ellipse(4, -20, 5, 4.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(5.5, -21.5, 1.5, 0, Math.PI * 2); ctx.fill();
    if (marine) {
      // Cresta marina.
      ctx.fillStyle = '#ff8fe0';
      ctx.beginPath(); ctx.moveTo(-2, -28); ctx.lineTo(2, -35); ctx.lineTo(5, -27); ctx.closePath(); ctx.fill();
    } else {
      // Antena espacial.
      ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-3, -27); ctx.lineTo(-6, -33); ctx.stroke();
      ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(-6, -33, 1.8, 0, Math.PI * 2); ctx.fill();
    }

    // Brazo delantero (da el puñetazo o el gancho ascendente).
    drawArm(8, -8, isUpper ? upperArm : punchArm, -walk, isUpper ? 2.2 : 0.45);

    ctx.restore();
  }

  // Animacion de subida de rango: una variante por fase (escudo, canon, robot).
  function drawRankTransformFx(p) {
    const total = CONFIG.RANK_TRANSFORM_TIME;
    if (!(p.rankTransformTimer > 0) || total <= 0) return;
    const progress = clamp(1 - p.rankTransformTimer / total, 0, 1);
    const now = performance.now() / 1000;
    const baseR = p.baseR || 18;
    const to = p.rankTransformTo;
    const colorA = to === 1 ? '#35c8ff' : (to === 2 ? '#ffc233' : '#a970ff');
    const colorB = to === 1 ? '#b8ecff' : (to === 2 ? '#ffe9a6' : '#9fe8ff');
    const pulse = 0.5 + 0.5 * Math.sin(now * 16);
    ctx.save();
    ctx.translate(p.x, p.y);

    // Halo creciente detras del ensamblaje.
    ctx.globalAlpha = 0.12 + progress * 0.25;
    ctx.fillStyle = colorA;
    ctx.beginPath(); ctx.arc(0, 0, baseR + 16 + pulse * 4, 0, Math.PI * 2); ctx.fill();

    // Anillos que se expanden desde la nave.
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const phase = ((progress * 2.2) + i / 3) % 1;
      ctx.globalAlpha = (1 - phase) * 0.8;
      ctx.strokeStyle = i % 2 === 0 ? colorA : colorB;
      ctx.beginPath(); ctx.arc(0, 0, baseR + 6 + phase * 34, 0, Math.PI * 2); ctx.stroke();
    }

    if (to === 1) {
      // Escudo: segmentos hexagonales que se ensamblan alrededor de la nave.
      ctx.globalAlpha = 0.5 + progress * 0.5;
      ctx.strokeStyle = colorB; ctx.lineWidth = 3;
      const radius = baseR + 14;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + progress * Math.PI * 0.6;
        ctx.beginPath();
        ctx.arc(0, 0, radius, a - 0.16 + (1 - progress) * 0.5, a + 0.16 + (1 - progress) * 0.5);
        ctx.stroke();
      }
    } else if (to === 2) {
      // Canon: piezas metalicas que se acoplan a los costados de la nave.
      ctx.rotate(p.angle || 0);
      const off = (1 - progress) * 30;
      ctx.globalAlpha = 0.55 + progress * 0.45;
      for (const side of [-1, 1]) {
        ctx.fillStyle = colorB;
        ctx.fillRect(4 - off, side * 11 - 3, 18, 6);
        ctx.fillStyle = colorA;
        ctx.fillRect(20 - off, side * 11 - 2, 5, 4);
      }
    } else {
      // Robot: piezas metalicas que giran y se acercan al centro.
      ctx.globalAlpha = 0.55 + progress * 0.45;
      ctx.rotate(progress * Math.PI * 2);
      ctx.fillStyle = '#e8f6ff';
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i / 6) * Math.PI * 2);
        ctx.fillRect(14 + (1 - progress) * 28, -2, 6, 4);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // Animacion de ensamblaje del poder Robot (anillos, piezas y brillo).
  function drawRobotPowerTransformFx(p) {
    const total = CONFIG.ROBOT_TRANSFORM_TIME;
    if (!(p.robotPowerTransformTimer > 0) || total <= 0) return;
    const progress = clamp(1 - p.robotPowerTransformTimer / total, 0, 1);
    const now = performance.now() / 1000;
    const baseR = p.baseR || 18;
    const pulse = 0.5 + 0.5 * Math.sin(now * 16);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = 0.12 + progress * 0.22;
    ctx.fillStyle = '#7fe8ff';
    ctx.beginPath(); ctx.arc(0, 0, baseR + 14 + pulse * 4, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const phase = ((progress * 2.2) + i / 3) % 1;
      ctx.globalAlpha = (1 - phase) * 0.8;
      ctx.strokeStyle = i % 2 === 0 ? '#9fe8ff' : '#ffd34d';
      ctx.beginPath(); ctx.arc(0, 0, baseR + 6 + phase * 34, 0, Math.PI * 2); ctx.stroke();
    }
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

  // Rotura del rango al vaciarse la barra: onda y fragmentos que se alejan.
  function drawRankBreakFx(p) {
    if (!(p.rankBreakTimer > 0)) return;
    const total = CONFIG.RANK_BREAK_TIME;
    const progress = clamp(1 - p.rankBreakTimer / total, 0, 1);
    const baseR = p.baseR || 18;
    const color = p.rankBreakFrom === 1 ? '#35c8ff' : (p.rankBreakFrom === 2 ? '#ffc233' : '#a970ff');
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = 1 - progress;
    ctx.strokeStyle = color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, baseR + 12 + progress * 36, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + progress * 1.5;
      const d = baseR + 10 + progress * 30;
      ctx.save(); ctx.translate(Math.cos(a) * d, Math.sin(a) * d); ctx.rotate(a);
      ctx.fillRect(-3, -2, 6, 4);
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
    const baseR = p.baseR || 18;
    const humanoid = p.rank === 3;

    // Poder Nave x3: dos escoltas que siguen el apuntado y disparan junto a la principal.
    // Son solo visuales y de fuego: no reciben dano ni tienen vida propia.
    if (mods.tripleShips) {
      for (const e of getEscortPositions(p)) {
        drawShipShapeAt(e.x, e.y, p.angle, ESCORT_SCALE, baseR, bodyColor, 0.85);
      }
    }

    // Poder Escudo (temporal): aro cian exterior.
    if (mods.shieldActive) {
      ctx.save();
      ctx.strokeStyle = '#66cfff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, baseR + 8, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // Escudo de rango (la barra es la defensa): aro de energia segun el rango.
    if (p.rank >= 1 && p.robotCharge > 0) drawRankShieldAura(p, baseR);

    if (humanoid) {
      drawHumanoidRobot(p, bodyColor);
      drawComboBadge(p);
    } else if (isRobotActive()) {
      // Poder Robot: robot del nivel activo tras terminar su ensamblaje.
      drawPlayerRobot(p, bodyColor);
    } else {
      drawShipShapeAt(p.x, p.y, p.angle, 1, baseR, bodyColor, 1);
      if (p.rank === 2) drawShipCannon(p, baseR);
    }

    // Animaciones de transformacion (rango o poder Robot) y rotura de rango.
    if (p.rankTransformTimer > 0) drawRankTransformFx(p);
    else if (p.robotPowerTransformTimer > 0 && !humanoid) drawRobotPowerTransformFx(p);
    drawRankBreakFx(p);

    // Indicador visual de ralentizacion (agarre del pulpo).
    if (p.slowTimer > 0) {
      const tt = performance.now() / 1000;
      const slowR = p.rank === 3 ? baseR : p.r;
      ctx.save();
      ctx.strokeStyle = `rgba(120,220,255,${0.55 + 0.25 * Math.sin(tt * 10)})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(p.x, p.y, slowR + 12, tt * 2, tt * 2 + Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(150,230,255,0.85)';
      for (let i = 0; i < 4; i++) {
        const a = tt * 2.4 + i * Math.PI / 2;
        ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * (slowR + 17), p.y + Math.sin(a) * (slowR + 17), 2.5, 0, Math.PI * 2); ctx.fill();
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
    // Las 3 fases del nivel son otra cosa: aqui se muestra la forma del jefe.
    ctx.fillText(`Nivel ${state.currentLevel} - ${b.name} (Forma ${b.phase}/${b.maxPhase || 2})`, W / 2, y + 30);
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

  // Poder "Láser": punto donde el haz sale de la pantalla (sigue el apuntado).
  function laserBeamEnd(p) {
    const angle = p.angle || 0;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    let t = Infinity;
    if (cos > 1e-4) t = Math.min(t, (W - p.x) / cos);
    else if (cos < -1e-4) t = Math.min(t, -p.x / cos);
    if (sin > 1e-4) t = Math.min(t, (H - p.y) / sin);
    else if (sin < -1e-4) t = Math.min(t, -p.y / sin);
    if (!isFinite(t) || t < 0) t = 0;
    return { x: p.x + cos * t, y: p.y + sin * t };
  }

  // Dibuja el haz continuo desde la nave hasta el borde de la pantalla.
  function drawLaserBeam() {
    const mods = window.GamePowers ? window.GamePowers.getModifiers() : null;
    const remaining = mods && mods.effects ? mods.effects.laser : 0;
    const p = state.player;
    if (!remaining || remaining <= 0 || !p || p.exploding > 0) return;
    const end = laserBeamEnd(p);
    const angle = p.angle || 0;
    const now = performance.now() / 1000;
    const pulse = 0.5 + 0.5 * Math.sin(now * 24);
    const nose = (p.baseR || 18) + 6;
    const startX = p.x + Math.cos(angle) * nose;
    const startY = p.y + Math.sin(angle) * nose;

    ctx.save();
    ctx.lineCap = 'round';
    // Halo exterior, haz medio y nucleo brillante.
    const layers = [
      { w: 22 + pulse * 6, style: 'rgba(255, 77, 109, 0.20)' },
      { w: 10 + pulse * 3, style: 'rgba(255, 125, 155, 0.55)' },
      { w: 3.5, style: 'rgba(255, 240, 245, 0.95)' },
    ];
    for (const layer of layers) {
      ctx.strokeStyle = layer.style;
      ctx.lineWidth = layer.w;
      ctx.beginPath(); ctx.moveTo(startX, startY); ctx.lineTo(end.x, end.y); ctx.stroke();
    }
    // Fogonazo en la boca del cañón y chispa en el borde de la pantalla.
    ctx.fillStyle = `rgba(255, 190, 205, ${0.7 + 0.3 * pulse})`;
    ctx.beginPath(); ctx.arc(startX, startY, 6 + pulse * 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255, 120, 150, ${0.5 + 0.35 * pulse})`;
    ctx.beginPath(); ctx.arc(end.x, end.y, 9 + pulse * 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(end.x, end.y, 3.5 + pulse * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawParticles() {
    for (const p of state.particles) { ctx.globalAlpha = Math.max(0, p.life / p.maxLife); ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
  }

  // Estelas de los golpes cuerpo a cuerpo: un arco que barre en la direccion
  // del ataque mientras dura la animacion, mas ondas de impacto al conectar.
  function drawMeleeFx() {
    const p = state.player;
    if (p && p.rank === 3 && p.attackTimer > 0 && p.attackKind && MELEE_MOVES[p.attackKind]) {
      const move = MELEE_MOVES[p.attackKind];
      const total = move.anim || 0.2;
      const prog = clamp(1 - p.attackTimer / total, 0, 1);
      const a0 = p.angle || 0;
      const arc = move.arc;
      const radius = move.range * 0.78;
      // El arco crece rapido (ease-out) y se desvanece al final del golpe.
      const ease = 1 - (1 - prog) * (1 - prog);
      const alpha = clamp(1 - prog, 0, 1) * 0.85 + 0.15 * Math.sin(prog * Math.PI);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(a0);
      const start = -arc / 2;
      const end = start + arc * ease;
      ctx.lineCap = 'round';
      // Estela principal del barrido.
      ctx.strokeStyle = move.color;
      ctx.globalAlpha = alpha * 0.55;
      ctx.lineWidth = 12;
      ctx.beginPath(); ctx.arc(0, 0, radius, start, Math.max(start + 0.01, end)); ctx.stroke();
      // Nucleo brillante en el borde delantero.
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(0, 0, radius, Math.max(start, end - 0.7), Math.max(start + 0.01, end)); ctx.stroke();
      // La patada giratoria deja un segundo arco en el lado opuesto.
      if (p.attackKind === 'spinkick') {
        ctx.strokeStyle = move.color;
        ctx.globalAlpha = alpha * 0.7;
        ctx.lineWidth = 9;
        ctx.beginPath(); ctx.arc(0, 0, radius * 0.72, end, end + arc * ease * 0.6); ctx.stroke();
      }
      ctx.restore();
    }
    for (const fx of state.meleeFx) {
      const t = 1 - clamp(fx.life / fx.maxLife, 0, 1); // 0 -> 1
      const r = fx.range * (0.35 + 0.55 * t);
      ctx.save();
      ctx.translate(fx.x, fx.y);
      ctx.globalAlpha = clamp(1 - t, 0, 1) * 0.9;
      ctx.strokeStyle = fx.finisher ? '#ffd34d' : fx.color;
      ctx.lineWidth = fx.finisher ? 5 : 3;
      ctx.beginPath();
      if (fx.finisher) ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
      else ctx.arc(0, 0, r, fx.angle - fx.arc * 0.42, fx.angle + fx.arc * 0.42);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Numeros de daño y avisos flotantes ("¡Gancho!", "¡Patada giratoria!").
  function drawFloatTexts() {
    if (!state.floatTexts.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of state.floatTexts) {
      const k = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.font = `bold ${ft.size}px Arial`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(10,16,28,0.85)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  // Indicador de combo sobre el robot: x2 / x3 mientras la cadena sigue viva.
  function drawComboBadge(p) {
    if (!p || p.rank !== 3) return;
    if (p.comboStep < 2 || p.comboTimer <= 0) return;
    const t = performance.now() / 1000;
    const isMax = p.comboStep >= 3;
    const color = isMax ? '#ffd34d' : '#9fe8ff';
    const pulse = 1 + 0.08 * Math.sin(t * 18);
    ctx.save();
    ctx.translate(p.x, p.y - 46);
    ctx.scale(pulse, pulse);
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px Arial';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(10,16,28,0.85)';
    ctx.strokeText(`COMBO x${p.comboStep}`, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(`COMBO x${p.comboStep}`, 0, 0);
    // Barra del tiempo restante de la ventana de combo.
    const w = 44;
    ctx.fillStyle = 'rgba(10,16,28,0.7)';
    ctx.fillRect(-w / 2, 6, w, 3);
    ctx.fillStyle = color;
    ctx.fillRect(-w / 2, 6, w * clamp(p.comboTimer / CONFIG.COMBO_WINDOW, 0, 1), 3);
    ctx.restore();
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

  // Barra de rango: progreso con puntos (x4, maximo 8000) y defensa de los
  // rangos. Muestra marcas en 800 (escudo) y 1600 (canon).
  function drawRankBar(p) {
    if (!p) return;
    const x = 16; const y = 128; const barW = 190; const barH = 10;
    const RANK_NAMES = ['Nave', 'Escudo', 'Cañón', 'Robot'];
    const RANK_COLORS = ['#7fd7ff', '#35c8ff', '#ffc233', '#a970ff'];
    const charge = Math.min(CONFIG.ROBOT_CHARGE_MAX, Math.max(0, p.robotCharge || 0));
    const ratio = clamp(charge / CONFIG.ROBOT_CHARGE_MAX, 0, 1);
    const transforming = p.rankTransformTimer > 0;
    const breaking = p.rankBreakTimer > 0;
    const rank = clamp(Math.floor(p.rank || 0), 0, 3);
    const color = RANK_COLORS[rank];
    let label = `Rango: ${RANK_NAMES[rank]} ${Math.floor(charge)}/${CONFIG.ROBOT_CHARGE_MAX}`;
    if (transforming) {
      const to = clamp(Math.floor(p.rankTransformTo || rank), 0, 3);
      label = `Rango: transformando a ${RANK_NAMES[to]}...`;
    } else if (breaking) {
      label = '¡Rango perdido!';
    }

    ctx.save();
    ctx.font = '14px Arial'; ctx.textAlign = 'left';
    ctx.fillStyle = transforming ? '#ffd34d' : (breaking ? '#ff8a8a' : '#e8eefc');
    ctx.fillText(label, x, y - 6);
    // Fondo, relleno y marcas de los umbrales de escudo y canon.
    ctx.fillStyle = '#141c28'; ctx.fillRect(x, y, barW, barH);
    ctx.fillStyle = breaking ? '#ff8a8a' : color;
    if (transforming) ctx.globalAlpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(performance.now() / 1000 * 12));
    if (ratio > 0) ctx.fillRect(x, y, barW * ratio, barH);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = transforming ? '#ffd34d' : (breaking ? '#ff8a8a' : '#5a6a80');
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, barW, barH);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (const tick of [CONFIG.RANK_SHIELD_CHARGE, CONFIG.RANK_CANNON_CHARGE]) {
      const tx = x + barW * clamp(tick / CONFIG.ROBOT_CHARGE_MAX, 0, 1);
      ctx.fillRect(tx, y, 1, barH);
    }
    // Aviso de barra baja (defensa a punto de romperse).
    if (rank >= 1 && charge > 0 && charge < 1200) {
      ctx.globalAlpha = 0.4 + 0.4 * Math.sin(performance.now() / 1000 * 14);
      ctx.strokeStyle = '#ff8a8a'; ctx.lineWidth = 2;
      ctx.strokeRect(x - 2, y - 2, barW + 4, barH + 4);
      ctx.globalAlpha = 1;
    }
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
    drawRankBar(p);
    if (p && p.slowTimer > 0) {
      ctx.font = '18px Arial';
      ctx.fillStyle = '#7fe8ff';
      ctx.fillText(`Ralentizado: ${p.slowTimer.toFixed(1)}s`, 16, 160);
      ctx.fillStyle = '#e8eefc';
    }

    // Los tiempos de habilidades se muestran en el marco, no en texto.

    // Slots de habilidad: 8 casilleros fijos, uno por tipo de poder.
    // Los vacios muestran su icono atenuado; cada uno guarda hasta 3 copias.
    // El ancho se ajusta para que los 8 casilleros quepan en el canvas (960 px).
    const slots = (p && p.abilities) ? p.abilities : ABILITY_SLOTS.map(() => null);
    const selected = p ? p.selectedAbility : 0;
    const slotY = H - 58; const slotH = 38; const slotW = 106; const slotGap = 5;
    const slotCount = Math.max(1, slots.length);
    const startX = W / 2 - (slotW * slotCount + slotGap * (slotCount - 1)) / 2;
    ctx.textAlign = 'left';
    for (let i = 0; i < slotCount; i++) {
      const def = ABILITY_SLOTS[i] || {};
      const x = startX + i * (slotW + slotGap); const isSel = i === selected; const slot = slots[i];
      ctx.fillStyle = isSel ? '#1f3a5a' : '#141c28'; ctx.fillRect(x, slotY, slotW, slotH);
      ctx.strokeStyle = isSel ? '#7fd7ff' : (slot ? slot.color : '#3d4b63'); ctx.lineWidth = isSel ? 2 : 1; ctx.strokeRect(x, slotY, slotW, slotH);
      // Icono del poder (atenuado si el casillero esta vacio).
      if (def.type && window.GamePowers && typeof window.GamePowers.drawIcon === 'function') {
        window.GamePowers.drawIcon(ctx, def.type, x + 17, slotY + slotH / 2, 8, performance.now() / 1000, i * 1.3, slot ? (isSel ? 0.9 : 0.65) : 0.22);
      }
      // Numero del casillero (1-8) en la esquina superior izquierda.
      ctx.fillStyle = '#7f93b3'; ctx.font = '9px Arial';
      ctx.fillText(String(i + 1), x + 4, slotY + 10);
      // Nombre del poder; en los casilleros vacios se muestra atenuado.
      ctx.fillStyle = slot ? '#e8eefc' : '#6d7d99'; ctx.font = '12px Arial';
      ctx.fillText(slot ? slot.name : (def.name || 'Vacio'), x + 29, slotY + 24);
      if (slot && (slot.count || 1) > 1) {
        ctx.fillStyle = slot.color || '#e8eefc';
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'right';
        ctx.fillText(`x${slot.count}`, x + slotW - 6, slotY + 24);
        ctx.textAlign = 'left';
      }
    }
    ctx.fillStyle = '#b9c7e6'; ctx.font = '12px Arial'; ctx.textAlign = 'center';
    const k = state.config.bindings;
    const moveKeys = ['moveUp', 'moveLeft', 'moveDown', 'moveRight'].map((a) => bindingLabel(k[a])).join('/');
    ctx.fillText(`Mover: ${moveKeys} o mouse | Girar: ${bindingLabel(k.rotateStep)} (${CONFIG.ROTATE_STEP_DEG}°) o ${bindingLabel(k.rotateLeft)}/${bindingLabel(k.rotateRight)} | Disparo: automático | ${bindingLabel(k.changeAbility)}: cambiar | ${bindingLabel(k.activateAbility)}: activar | 1-8: elegir casillero`, W / 2, slotY - 22);
    ctx.fillText(`${bindingLabel(k.abilityGesture)}: rápido atrás / mantener activa | Clic izq.: siguiente | ${bindingLabel(k.menu)}: menú | Reasigna en Configuración`, W / 2, slotY - 8);
    // Pista contextual del robot humanoide (rango 3).
    if (p && p.rank === 3) {
      ctx.fillStyle = '#c9b8ff';
      ctx.fillText(`Robot: ${bindingLabel(k.punch)} puñetazo | ${bindingLabel(k.kick)} patada | ${bindingLabel(k.jump)} saltar | ${bindingLabel(k.crouch)} agacharse`, W / 2, slotY - 36);
    }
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
    // Sacudida de camara: afecta solo a las entidades del mundo, no al fondo ni al HUD.
    let sx = 0; let sy = 0;
    if (state.shake > 0 && state.shakeTime > 0) {
      const mag = state.shake * Math.min(1, state.shakeTime * 12);
      sx = rand(-mag, mag); sy = rand(-mag, mag);
    }
    ctx.save();
    ctx.translate(sx, sy);
    drawBossAbilityFx();
    if (window.GamePowers) window.GamePowers.draw(ctx);
    drawBullets();
    drawLaserBeam();
    drawMeleeFx();
    drawPlayer();
    drawFloatTexts();
    ctx.restore();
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
    meleeHits, spawnDamageText,
    bossAbilityActive, bossCloneOffsets, bossSpeedMul,
    maybeDrop(x, y, chanceMul) { return window.GamePowers ? window.GamePowers.maybeDrop(x, y, chanceMul) : false; },
  };

  // Hook para los tests automatizados (tests/combat-balance.test.js). El juego
  // en el navegador no lo usa; solo expone estado y funciones ya existentes.
  window.GameEngine = {
    CONFIG, state, api,
    resetRun, startLevel, damagePlayer, handleCollisions,
    fireShipVolley, shootPlayer, mainShipShotCount, isPlayerShielded, update,
  };

  // Inicio
  state.player = makePlayer();
  requestAnimationFrame((t) => { state.lastTime = t; requestAnimationFrame(loop); });
})();
