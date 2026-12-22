// Triaje automático de issues de GitHub.
// - Clasifica el issue por palabras clave (tipo y componente).
// - Asegura y aplica etiquetas sin quitar las que ya tenga el issue.
// - Publica un comentario con información y checklist.
// IMPORTANTE: nunca modifica el título ni el cuerpo del issue.
'use strict';

// Catálogo de etiquetas: nombre -> { color, description }. Los colores van sin '#'.
const LABELS = {
  triage:         { color: '6e7781', description: 'Issue nuevo pendiente de revisión' },
  bug:            { color: 'd73a4a', description: 'Algo no funciona como debería' },
  mejora:         { color: '1d76db', description: 'Nueva función o mejora' },
  documentacion:  { color: '0075ca', description: 'README, guías o documentación' },
  pregunta:       { color: 'a2eeef', description: 'Duda o consulta' },
  'necesita-info': { color: 'fbca04', description: 'Falta información para entender el issue' },
  poderes:        { color: 'ff4d6d', description: 'Habilidades, poderes y casilleros' },
  'nivel-1':      { color: '8b5cf6', description: 'Nivel 1: Pirata Espacial' },
  'nivel-2':      { color: '0ea5e9', description: 'Nivel 2: Marino Espacial' },
  robot:          { color: '22c55e', description: 'Rangos, robot humanoide y combate cuerpo a cuerpo' },
  hud:            { color: 'f59e0b', description: 'HUD, barras, marco y puntaje' },
  controles:      { color: '64748b', description: 'Teclado, mouse y Configuración' },
  graficos:       { color: 'ec4899', description: 'Dibujo, colores, sprites y animaciones' },
};

const COMMENT_MARKER = '<!-- issue-triage -->';

const TYPE_LABELS = {
  bug: 'Bug / error',
  mejora: 'Mejora / propuesta',
  documentacion: 'Documentación',
  pregunta: 'Pregunta',
  triage: 'Sin clasificar',
};

// Normaliza texto: minúsculas y sin acentos, para comparar palabras clave.
function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

// Reglas por tipo. Se elige el tipo con más coincidencias; en empate manda el orden.
const TYPE_RULES = [
  ['bug', [
    /\bbug\b/, /\berror(es)?\b/, /\bfall[ao]\b/, /\bno funciona\b/, /\bno anda\b/,
    /\bcrash\b/, /\bse cierra\b/, /\brot[ao]\b/, /\bglitch\b/, /\bexcepcion\b/,
    /\bexception\b/, /\bproblema\b/, /\bse rompe\b/,
  ]],
  ['documentacion', [
    /\bdocumentacion\b/, /\bdocumentar\b/, /\breadme\b/, /\bdocs\b/, /\bguia\b/,
    /\bmanual\b/, /\binstrucciones\b/,
  ]],
  ['mejora', [
    /\bagregar\b/, /\banadir\b/, /\bquiero\b/, /\bquisiera\b/, /\bmejorar\b/,
    /\bmejora\b/, /\bnuev[ao]\b/, /\bidea\b/, /\bfeature\b/, /\bsugerencia\b/,
    /\bpropuesta\b/, /\bimplementar\b/, /\bhacer que\b/,
  ]],
  ['pregunta', [
    /\bcomo\b/, /\bpregunta\b/, /\bduda\b/, /\bconsulta\b/, /\bpor que\b/,
    /\bque pasa\b/, /\bayuda\b/, /\?/,
  ]],
];

// Reglas por componente (se pueden aplicar varias a la vez).
const COMPONENT_RULES = [
  ['poderes', [
    /\bpoder(es)?\b/, /\blaser\b/, /\bescudo\b/, /\bvelocidad\b/, /\bdisparos?\b/,
    /\bsalud\b/, /\bmultiplicar\b/, /\bnave x3\b/, /\bhabilidad(es)?\b/,
    /\bslot(s)?\b/, /\bcasillero(s)?\b/, /\bitem(s)?\b/,
  ]],
  ['nivel-1', [
    /\bnivel[ -]?1\b/, /\blevel[ -]?1\b/, /\bpirata\b/, /\basteroide(s)?\b/,
    /\bsatelite(s)?\b/, /\bgusano(s)?\b/, /\bcalavera\b/,
  ]],
  ['nivel-2', [
    /\bnivel[ -]?2\b/, /\blevel[ -]?2\b/, /\bmarino\b/, /\btiburon(es)?\b/,
    /\bpulpo(s)?\b/, /\borca(s)?\b/, /\bping[uü]ino(s)?\b/, /\bcaballito\b/,
  ]],
  ['robot', [
    /\brobot\b/, /\brango [123]\b/, /\bpunetazo\b/, /\bpatada\b/, /\bsaltar\b/,
    /\bagacharse\b/, /\bcuerpo a cuerpo\b/,
  ]],
  ['hud', [
    /\bhud\b/, /\bbarra(s)?\b/, /\bmarco\b/, /\bmecha\b/, /\bpuntaje\b/,
    /\bscore\b/, /\bvidas?\b/,
  ]],
  ['controles', [
    /\bcontrol(es)?\b/, /\btecla(s)?\b/, /\bteclado\b/, /\bmouse\b/, /\brate?on\b/,
    /\bclic\b/, /\bconfiguracion\b/, /\bsensibilidad\b/,
  ]],
  ['graficos', [
    /\bgrafico(s)?\b/, /\bdibujo(s)?\b/, /\bcolor(es)?\b/, /\bsprite(s)?\b/,
    /\bvisual(es)?\b/, /\banimacion(es)?\b/,
  ]],
];

function countMatches(text, patterns) {
  let hits = 0;
  for (const re of patterns) if (re.test(text)) hits += 1;
  return hits;
}

// Devuelve { type, components, needsInfo } a partir del título y cuerpo del issue.
function classifyIssue(title, body) {
  const text = normalize(`${title || ''}\n${body || ''}`);

  let type = 'triage';
  let bestScore = 0;
  for (const [candidate, patterns] of TYPE_RULES) {
    const score = countMatches(text, patterns);
    if (score > bestScore) {
      bestScore = score;
      type = candidate;
    }
  }

  const components = [];
  for (const [component, patterns] of COMPONENT_RULES) {
    if (countMatches(text, patterns) > 0) components.push(component);
  }

  const plainBody = String(body || '').trim();
  const needsInfo = plainBody.length < 30;

  return { type, components, needsInfo };
}

// Lista final de etiquetas a aplicar (sin duplicados, en orden estable).
function labelsFor(classification) {
  const labels = ['triage'];
  if (classification.type !== 'triage') labels.push(classification.type);
  for (const component of classification.components) {
    if (!labels.includes(component)) labels.push(component);
  }
  if (classification.needsInfo) labels.push('necesita-info');
  return labels;
}

const CHECKLISTS = {
  bug: [
    'Pasos para reproducir el problema.',
    'Qué esperabas que pasara y qué pasó realmente.',
    'Nivel y estado de la nave (rango 1-3 o robot humanoide).',
    'Navegador y sistema operativo.',
    'Captura de pantalla o mensaje de la consola, si aplica.',
  ],
  mejora: [
    'Qué te gustaría agregar o cambiar.',
    'Cómo imaginas que funcionaría en el juego.',
    'Por qué beneficia al jugador o al proyecto.',
    'Referencia del README o de una sección existente, si aplica.',
  ],
  documentacion: [
    'Sección del README o documento afectado.',
    'Qué falta, está desactualizado o resulta confuso.',
    'Redacción o ejemplo sugerido, si lo tienes.',
  ],
  pregunta: [
    'Qué intentaste hacer y qué resultado obtuviste.',
    'Qué parte del README o del juego consultaste.',
    'Nivel, rango y poderes activos, si aplica.',
  ],
  triage: [
    'Indica si es un error, una mejora, un tema de documentación o una pregunta.',
    'Agrega pasos, propuesta o contexto para poder revisarlo.',
  ],
};

// Construye el comentario del bot. El texto original del issue no se incluye ni se altera.
function buildComment({ issue, labels, classification, repoUrl }) {
  const type = classification.type;
  const repoLink = `${repoUrl}/blob/main/README.md`;
  const lines = [];
  lines.push(COMMENT_MARKER);
  lines.push('## Triaje automático');
  lines.push('');
  lines.push(`- **Tipo detectado:** ${TYPE_LABELS[type] || TYPE_LABELS.triage}`);
  lines.push(`- **Etiquetas aplicadas:** ${labels.map((label) => `\`${label}\``).join(', ')}`);
  lines.push('- **Texto original:** no se modificó; este comentario solo añade información.');
  lines.push('');
  if (classification.needsInfo) {
    lines.push('> Falta información en la descripción. Si puedes, amplía el issue con los puntos de la checklist.');
    lines.push('');
  }
  lines.push('### Información del proyecto');
  lines.push('');
  lines.push('- **Cómo ejecutar:** abrir `index.html` en el navegador (doble clic). No requiere instalación, build ni dependencias.');
  lines.push(`- **Documentación y controles:** [README.md](${repoLink})`);
  lines.push('- **Tecnología:** HTML5 Canvas + JavaScript vanilla (`powers.js`, `levels/level1.js`, `levels/level2.js`, `index.js`).');
  lines.push('');
  lines.push('### Checklist sugerida');
  lines.push('');
  const checklist = CHECKLISTS[type] || CHECKLISTS.triage;
  for (const item of checklist) lines.push(`- [ ] ${item}`);
  lines.push('');
  lines.push('<!-- /issue-triage -->');
  return lines.join('\n');
}

async function ensureLabelsExist({ github, owner, repo, names, core }) {
  for (const name of names) {
    const def = LABELS[name];
    if (!def) continue;
    try {
      await github.rest.issues.createLabel({
        owner,
        repo,
        name,
        color: def.color,
        description: def.description,
      });
    } catch (err) {
      // 422: la etiqueta ya existe. Cualquier otro error se propaga.
      if (!err || err.status !== 422) throw err;
    }
  }
  if (core && typeof core.info === 'function') {
    core.info(`Etiquetas verificadas: ${names.join(', ')}`);
  }
}

// Punto de entrada llamado desde actions/github-script.
async function run({ github, context, core }) {
  const issue = context.payload && context.payload.issue;
  if (!issue) return;
  const owner = context.repo.owner;
  const repo = context.repo.repo;
  const issueNumber = issue.number;

  const classification = classifyIssue(issue.title, issue.body);
  const labels = labelsFor(classification);

  await ensureLabelsExist({ github, owner, repo, names: labels, core });
  await github.rest.issues.addLabels({
    owner,
    repo,
    issue_number: issueNumber,
    labels,
  });
  if (core && typeof core.info === 'function') {
    core.info(`Issue #${issueNumber}: tipo=${classification.type}, etiquetas=${labels.join(', ')}`);
  }

  // Evita comentarios duplicados si el workflow se relanza.
  const comments = await github.paginate(github.rest.issues.listComments, {
    owner,
    repo,
    issue_number: issueNumber,
    per_page: 100,
  });
  const alreadyCommented = comments.some((comment) => typeof comment.body === 'string' && comment.body.includes(COMMENT_MARKER));
  if (alreadyCommented) {
    if (core && typeof core.info === 'function') core.info('Ya existe el comentario de triaje; no se duplica.');
    return;
  }

  const serverUrl = (context.payload.repository && context.payload.repository.html_url) || `https://github.com/${owner}/${repo}`;
  const body = buildComment({ issue, labels, classification, repoUrl: serverUrl });
  await github.rest.issues.createComment({
    owner,
    repo,
    issue_number: issueNumber,
    body,
  });
  if (core && typeof core.info === 'function') core.info('Comentario de triaje publicado.');
}

module.exports = {
  LABELS,
  COMMENT_MARKER,
  TYPE_LABELS,
  normalize,
  classifyIssue,
  labelsFor,
  buildComment,
  ensureLabelsExist,
  run,
};
