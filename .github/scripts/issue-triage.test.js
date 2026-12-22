// Prueba local del triaje de issues (sin dependencias): node .github/scripts/issue-triage.test.js
'use strict';
const assert = require('assert');
const triage = require('./issue-triage.js');

// --- Clasificación ---
let c = triage.classifyIssue('El juego no funciona al disparar', 'Tiene un error y se cierra en el nivel 1 con el láser.');
assert.strictEqual(c.type, 'bug');
assert.ok(c.components.includes('nivel-1'));
assert.ok(c.components.includes('poderes'));
assert.strictEqual(c.needsInfo, false);

c = triage.classifyIssue('Quiero agregar una nueva habilidad', 'Sería una mejora para el robot en el nivel 2.');
assert.strictEqual(c.type, 'mejora');
assert.ok(c.components.includes('poderes'));
assert.ok(c.components.includes('robot'));
assert.ok(c.components.includes('nivel-2'));

c = triage.classifyIssue('Actualizar README', 'La documentación de controles está desactualizada y falta la guía de poderes.');
assert.strictEqual(c.type, 'documentacion');

c = triage.classifyIssue('¿Cómo se usa el escudo?', 'Es una duda sobre el HUD y el casillero de poderes.');
assert.strictEqual(c.type, 'pregunta');

c = triage.classifyIssue('Hola', '');
assert.strictEqual(c.type, 'triage');
assert.strictEqual(c.needsInfo, true);
assert.deepStrictEqual(triage.labelsFor(c), ['triage', 'necesita-info']);

// --- Etiquetas sin duplicados ---
c = triage.classifyIssue('Error de gráficos en el nivel 1', 'El color del hud y los sprites del nivel 1 se ven mal; suficiente texto para no pedir más info.');
const labels = triage.labelsFor(c);
assert.strictEqual(new Set(labels).size, labels.length);
assert.ok(labels.includes('triage') && labels.includes('bug') && labels.includes('hud') && labels.includes('graficos') && labels.includes('nivel-1'));

// --- Comentario ---
const comment = triage.buildComment({
  issue: { title: 'x', body: 'texto original' },
  labels,
  classification: c,
  repoUrl: 'https://github.com/EverSortoAyala/juevoDeNaves',
});
assert.ok(comment.includes(triage.COMMENT_MARKER));
assert.ok(comment.includes('Bug / error'));
assert.ok(comment.includes('README.md'));
assert.ok(comment.includes('Checklist sugerida'));
assert.ok(comment.includes('no se modificó'));
assert.ok(!comment.includes('texto original'), 'el comentario no reescribe el cuerpo del issue');

// --- run() con API simulada, incluyendo idempotencia y etiqueta existente ---
(async () => {
  const calls = { createLabel: 0, addLabels: [], createComment: [] };
  let existingComments = [];
  const github = {
    paginate: async (fn, params) => { assert.strictEqual(fn, github.rest.issues.listComments); return existingComments; },
    rest: {
      issues: {
        createLabel: async (args) => {
          calls.createLabel += 1;
          if (args.name === 'triage') { const err = new Error('already exists'); err.status = 422; throw err; }
        },
        addLabels: async (args) => { calls.addLabels.push(args.labels); },
        listComments: async () => existingComments,
        createComment: async (args) => { calls.createComment.push(args.body); existingComments = [{ body: args.body }]; },
      },
    },
  };
  const context = {
    repo: { owner: 'EverSortoAyala', repo: 'juevoDeNaves' },
    payload: {
      repository: { html_url: 'https://github.com/EverSortoAyala/juevoDeNaves', default_branch: 'main' },
      issue: { number: 7, title: 'No funciona el clic derecho', body: 'Al usar el mouse en el casillero de poderes el clic derecho no cambia la habilidad seleccionada.' },
    },
  };
  await triage.run({ github, context });
  assert.deepStrictEqual(calls.addLabels[0], ['triage', 'bug', 'poderes', 'controles']);
  assert.strictEqual(calls.createComment.length, 1);
  assert.ok(calls.createComment[0].includes('no se modificó'));
  // Segunda ejecución: no duplica el comentario, pero vuelve a aplicar etiquetas.
  await triage.run({ github, context });
  assert.strictEqual(calls.createComment.length, 1);
  assert.strictEqual(calls.addLabels.length, 2);

  console.log('PRUEBA DE TRIAJE OK');
})().catch((err) => { console.error(err); process.exit(1); });
