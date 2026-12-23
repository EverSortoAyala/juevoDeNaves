// Tests de balance de combate (sin dependencias): node tests/combat-balance.test.js
// Carga powers.js, index.js y levels/level2.js en sandboxes de vm con stubs
// mínimos de navegador y comprueba la lógica real expuesta por el juego.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function makeCanvas() {
  const noop = () => {};
  const ctx = new Proxy({}, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return () => ({ addColorStop: noop });
    },
    set(target, prop, value) { target[prop] = value; return true; },
  });
  return {
    width: 960,
    height: 600,
    getContext: () => ctx,
    addEventListener: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 600 }),
    requestPointerLock: noop,
  };
}

// Crea un sandbox con lo mínimo que necesitan los scripts del juego.
function makeSandbox() {
  const sandbox = { console };
  vm.createContext(sandbox);
  sandbox.window = sandbox;
  const canvas = makeCanvas();
  sandbox.document = {
    getElementById: () => canvas,
    addEventListener: () => {},
    hasFocus: () => true,
    pointerLockElement: null,
  };
  sandbox.canvas = canvas;
  sandbox.addEventListener = () => {};
  sandbox.requestAnimationFrame = () => 0;
  sandbox.performance = { now: () => 0 };
  // Math.random controlable desde el test.
  sandbox.__random = () => 0;
  vm.runInContext('Math.random = () => __random();', sandbox);
  // Audio sintetizado falso: cuenta osciladores iniciados (1 nota = 2).
  sandbox.__audioStats = { oscStarts: 0 };
  sandbox.AudioContext = class FakeAudioContext {
    constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; }
    createGain() {
      return {
        gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }
    createDelay() { return { delayTime: { value: 0 }, connect() {} }; }
    createOscillator() {
      const stats = sandbox.__audioStats;
      return {
        type: '',
        frequency: { setValueAtTime() {} },
        connect() {},
        start() { stats.oscStarts++; },
        stop() {},
      };
    }
    resume() { return Promise.resolve(); }
  };
  return sandbox;
}

function loadMainSandbox() {
  const sandbox = makeSandbox();
  vm.runInContext(read('powers.js'), sandbox, { filename: 'powers.js' });
  vm.runInContext(read('index.js'), sandbox, { filename: 'index.js' });
  assert.ok(sandbox.GamePowers, 'powers.js debe registrar window.GamePowers');
  assert.ok(sandbox.GameEngine, 'index.js debe exponer window.GameEngine para tests');
  return sandbox;
}

const sandbox = loadMainSandbox();
const GamePowers = sandbox.GamePowers;
const E = sandbox.GameEngine;

function setRandom(value) {
  sandbox.__random = () => value;
}

// --- 1. Reparto de probabilidades de drops ---
{
  const types = GamePowers.getTypes();
  const total = types.reduce((sum, t) => sum + t.chance, 0);
  assert.strictEqual(total, 100, 'las probabilidades de drop deben sumar 100');
  const byType = {};
  for (const t of types) byType[t.type] = t.chance;
  assert.deepStrictEqual(byType, {
    salud: 8, escudo: 20, disparos: 13, velocidad: 13,
    multiplicar: 13, laser: 20, robot: 9, melodia: 4,
  });
  assert.strictEqual(types.length, 8, 'deben existir 8 casilleros de poder');
}

// --- 2. Drop: probabilidad 18 %, cooldown de 1 s y multiplicador de medusa ---
{
  const game = { player: null, width: 960, height: 600, bullets: [], gameOver: false, win: false };
  GamePowers.reset();
  // Medusa (x0.5): 18 % * 0.5 = 9 %; 0.10 falla, 0.08 acierta.
  setRandom(0.10);
  assert.strictEqual(GamePowers.maybeDrop(100, 100, 0.5), false, '0.10 > 9 % no debe soltar');
  setRandom(0.08);
  assert.strictEqual(GamePowers.maybeDrop(100, 100, 0.5), true, '0.08 <= 9 % debe soltar');
  // Cooldown interno: un segundo drop inmediato se bloquea aunque acierte.
  setRandom(0.01);
  assert.strictEqual(GamePowers.maybeDrop(100, 100, 1), false, 'el cooldown debe bloquear el drop inmediato');
  // Pasado 1 s de juego el cooldown se libera.
  GamePowers.update(1.0, game);
  setRandom(0.17);
  assert.strictEqual(GamePowers.maybeDrop(200, 100, 1), true, '0.17 <= 18 % debe soltar tras el cooldown');
  GamePowers.update(1.0, game);
  setRandom(0.19);
  assert.strictEqual(GamePowers.maybeDrop(200, 100, 1), false, '0.19 > 18 % no debe soltar');
  // El api del motor reenvía el multiplicador de probabilidad.
  GamePowers.reset();
  setRandom(0.10);
  assert.strictEqual(E.api.maybeDrop(50, 50, 0.5), false, 'api.maybeDrop debe reenviar chanceMul');
  setRandom(0.08);
  assert.strictEqual(E.api.maybeDrop(50, 50, 0.5), true);
}

// --- 3. Melodía: la bala que destruye una nave musical no se consume ---
{
  const stats = sandbox.__audioStats;
  stats.oscStarts = 0;
  GamePowers.reset();
  const player = { x: 100, y: 300, r: 18 };
  const game = { player, width: 960, height: 600, bullets: [], gameOver: false, win: false, addAbility() {} };
  GamePowers.activate('melodia', { player });
  // Primera nota A4 (midi 69) -> carril inferior: y = H - 96 = 504.
  const bullet = { x: 0, y: 504, r: 4, vx: 0, vy: 0 };
  game.bullets.push(bullet);
  const dt = 0.05;
  let elapsed = 0;
  let spawnFrame = -1;
  let hitFrame = -1;
  for (let frame = 1; frame <= 80 && hitFrame < 0; frame++) {
    elapsed += dt;
    if (spawnFrame < 0 && elapsed >= 0.6) spawnFrame = frame;
    // La nave sale en x = W + 34 = 994 y avanza 155 px/s tras aparecer.
    if (spawnFrame >= 0) {
      const frames = frame - spawnFrame + 1;
      bullet.x = 994 - 155 * dt * frames;
      bullet.y = 504;
    }
    GamePowers.update(dt, game);
    assert.strictEqual(game.bullets.length, 1, 'la bala debe seguir existiendo tras impactar');
    if (stats.oscStarts >= 2) hitFrame = frame;
  }
  assert.ok(hitFrame > 0, 'la bala debe haber destruido una nave musical (nota reproducida)');
  assert.strictEqual(game.bullets[0], bullet, 'la bala no se consume al destruir la nave');
  assert.strictEqual(game.bullets.length, 1);
  GamePowers.reset();
}

// --- 4. Patrón de disparo: Disparos suma un tercer proyectil también en rango 3 ---
{
  E.startLevel(1);
  const p = E.state.player;
  const countFor = (rank, mods) => {
    p.rank = rank;
    E.state.bullets = [];
    E.shootPlayer(mods);
    return E.state.bullets.length;
  };
  assert.strictEqual(E.mainShipShotCount(0, false), 1);
  assert.strictEqual(E.mainShipShotCount(0, true), 2);
  assert.strictEqual(E.mainShipShotCount(2, false), 2);
  assert.strictEqual(E.mainShipShotCount(2, true), 3);
  assert.strictEqual(E.mainShipShotCount(3, false), 2);
  assert.strictEqual(E.mainShipShotCount(3, true), 3, 'rango 3 + Disparos = 3 balas');
  assert.strictEqual(countFor(0, {}), 1);
  assert.strictEqual(countFor(0, { doubleShot: true }), 2);
  assert.strictEqual(countFor(2, {}), 2);
  assert.strictEqual(countFor(2, { doubleShot: true }), 3);
  assert.strictEqual(countFor(3, {}), 2);
  assert.strictEqual(countFor(3, { doubleShot: true }), 3, 'Disparos no debe ser un poder muerto en rango 3');
  // Nave x3: 3 naves con el mismo patrón (3 balas cada una).
  p.rank = 3;
  E.state.bullets = [];
  E.shootPlayer({ doubleShot: true, tripleShips: true });
  assert.strictEqual(E.state.bullets.length, 9);
  p.rank = 0;
  // Daño de bala sin robot: 20.
  assert.strictEqual(E.state.bullets[0].dmg, 20);
}

// --- 5. Gracia de impacto (0,28 s) ---
{
  E.startLevel(1);
  let p = E.state.player;
  E.damagePlayer(30);
  assert.strictEqual(p.hp, 470);
  E.damagePlayer(30);
  assert.strictEqual(p.hp, 470, 'un segundo golpe dentro de la gracia no debe dañar');
  E.update(0.3);
  E.damagePlayer(30);
  assert.strictEqual(p.hp, 440, 'pasada la gracia el golpe vuelve a aplicar');

  // El escudo de poder no consume la gracia.
  E.startLevel(1);
  p = E.state.player;
  GamePowers.activate('escudo', { player: p });
  E.damagePlayer(40);
  assert.strictEqual(p.hp, 500);
  assert.strictEqual(p.hitGrace, 0, 'el escudo no debe consumir la gracia');
  GamePowers.reset();
  E.damagePlayer(40);
  assert.strictEqual(p.hp, 460, 'al caer el escudo el golpe debe aplicar');

  // El salto del robot tampoco consume la gracia.
  E.startLevel(1);
  p = E.state.player;
  p.rank = 3;
  p.jumpTimer = 0.5;
  E.damagePlayer(50);
  assert.strictEqual(p.hp, 500);
  assert.strictEqual(p.hitGrace, 0, 'el salto no debe consumir la gracia');
  p.jumpTimer = 0;
  E.damagePlayer(50);
  assert.strictEqual(p.hp, 450);

  // La barra de rango también respeta la gracia.
  E.startLevel(1);
  p = E.state.player;
  p.rank = 1;
  p.robotCharge = 800;
  E.damagePlayer(20);
  assert.strictEqual(p.robotCharge, 600, '20 de daño absorben 200 de barra');
  E.damagePlayer(20);
  assert.strictEqual(p.robotCharge, 600, 'impacto simultáneo ignorado por la gracia');
  E.update(0.3);
  E.damagePlayer(20);
  assert.strictEqual(p.robotCharge, 400);
}

// --- 6. Contacto con el jefe: daña como máximo una vez cada 0,9 s ---
{
  E.startLevel(1);
  const p = E.state.player;
  p.x = 100; p.y = 100; p.angle = Math.PI;
  E.state.boss = { x: 140, y: 100, r: 50, contactDmg: 80, hp: 1e9, maxHp: 1e9, phase: 1, maxPhase: 1 };
  E.handleCollisions();
  assert.strictEqual(p.hp, 420, 'el primer contacto con el jefe aplica 80 de daño');
  assert.ok(E.state.bossContactCd > 0.89 && E.state.bossContactCd <= 0.9);
  E.handleCollisions();
  assert.strictEqual(p.hp, 420, 'el contacto en frames consecutivos no debe volver a dañar');
  E.update(0.5);
  assert.strictEqual(p.hp, 420, 'a los 0,5 s sigue en recarga');
  E.update(0.5);
  assert.strictEqual(p.hp, 340, 'pasada la recarga de 0,9 s el contacto vuelve a dañar');
}

// --- 7. Agarrador del pulpo: solo lo bloquean el escudo de poder o el rango 3 ---
{
  E.startLevel(1);
  const p = E.state.player;
  p.rank = 1; p.robotCharge = 800;
  assert.strictEqual(E.isPlayerShielded(), false, 'rango 1 con barra no debe bloquear el agarre');
  p.rank = 2; p.robotCharge = 1600;
  assert.strictEqual(E.isPlayerShielded(), false, 'rango 2 con barra no debe bloquear el agarre');
  p.rank = 3; p.robotCharge = 100;
  assert.strictEqual(E.isPlayerShielded(), true, 'rango 3 con barra sí bloquea el agarre');
  p.robotCharge = 0;
  assert.strictEqual(E.isPlayerShielded(), false, 'rango 3 sin barra no bloquea el agarre');
  p.rank = 1; p.robotCharge = 800;
  GamePowers.activate('escudo', { player: p });
  assert.strictEqual(E.isPlayerShielded(), true, 'el escudo de poder sí bloquea el agarre');
  GamePowers.reset();
}

// --- 8. Constantes de la auditoría ---
{
  assert.strictEqual(E.CONFIG.JUMP_TIME, 0.50);
  assert.strictEqual(E.CONFIG.JUMP_CD, 1.05);
  assert.strictEqual(E.CONFIG.PLAYER_HIT_GRACE, 0.28);
  assert.strictEqual(E.CONFIG.BOSS_CONTACT_COOLDOWN, 0.9);
  const jumpUptime = E.CONFIG.JUMP_TIME / E.CONFIG.JUMP_CD;
  assert.ok(jumpUptime > 0.45 && jumpUptime < 0.50, 'el salto no debe superar ~50 % de inmunidad');
}

// --- 9. Nivel 2: las medusas sueltan poderes con multiplicador 0,5 ---
{
  const ls = makeSandbox();
  vm.runInContext(read('levels/level2.js'), ls, { filename: 'levels/level2.js' });
  const list = ls.GameLevels && ls.GameLevels.list;
  assert.ok(Array.isArray(list) && list.length >= 1, 'level2.js debe registrar su nivel');
  const def = list.find((l) => l.id === 2) || list[0];
  const drops = [];
  let score = 0;
  const state = {
    player: { x: 100, y: 300, r: 18, exploding: 0, invuln: 0, hp: 500, maxHp: 500, robotCharge: 0 },
    bullets: [], enemyBullets: [], boss: null, score: 0,
  };
  const api = {
    W: 960, H: 600, state,
    CONFIG: { BOSS_MAX_HP: 2000, ROBOT_CHARGE_MAX: 8000 },
    rand: (a, b) => (a + b) / 2,
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
    enemySpeedMul: () => 1,
    addScore(pts) { score += pts; state.score += pts; },
    spawnParticleBurst() {},
    shootEnemy() {},
    damagePlayer() {},
    slowPlayer() {},
    clearSlow() {},
    isPlayerShielded: () => false,
    maybeDrop(x, y, mul) { drops.push({ x, y, mul }); },
    meleeHits: () => false,
    spawnDamageText() {},
    bossAbilityActive: () => false,
    bossCloneOffsets: () => [],
    bossSpeedMul: () => 1,
  };
  def.reset(api);
  for (let i = 0; i < 70; i++) def.update(0.1, api);
  // Mata a todos los animales con una bala gigante por llamada.
  for (let i = 0; i < 80; i++) {
    state.bullets = [{ x: 480, y: 300, r: 5000, dmg: 9999 }];
    def.collisions(api);
  }
  assert.ok(drops.length >= 2, 'deben morir varios animales y soltar drops');
  assert.ok(drops.some((d) => d.mul === 0.5), 'las medusas deben usar multiplicador 0,5');
  assert.ok(drops.some((d) => d.mul === 1), 'los demás animales usan multiplicador 1');
}

console.log('combat-balance.test.js: todas las pruebas pasaron');
