import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as E from "../src/engine.js";
import { csv, parseCSV } from "../src/csv.js";
test("Normalización: cinco límites conocidos, extremos e interior", () => {
  assert.deepEqual(E.normalize(E.ranges.map((a) => a[0])), [0, 0, 0, 0, 0]);
  assert.deepEqual(E.normalize(E.ranges.map((a) => a[1])), [1, 1, 1, 1, 1]);
  assert.deepEqual(
    E.normalize(E.ranges.map(([a, b]) => (a + b) / 2)),
    Array(5).fill(0.5),
  );
});
test("Semilla reproducible y patrones diferentes con otra semilla", () => {
  assert.deepEqual(E.generate(13), E.generate(13));
  assert.notDeepEqual(E.generate(14), E.generate(13));
});
test("Particiones disjuntas, completas y estratificadas", () => {
  let s = E.split(E.generate());
  assert.deepEqual(
    s.map((a) => a.length),
    [1400, 300, 300],
  );
  assert.deepEqual(
    s.map((a) => a.filter((r) => r.y).length),
    [140, 30, 30],
  );
  assert.equal(new Set(s.flat().map((a) => a.id)).size, 2000);
});
test("Ambas fronteras operativas pertenecen a revisión", () =>
  assert.deepEqual(
    [29.99, 30, 70, 70.01].map((p) => E.decision(p)),
    [
      "Aprobada",
      "Verificación adicional",
      "Verificación adicional",
      "Bloqueada",
    ],
  ));
test("Matriz de confusión y métricas con cuatro casos conocidos", () => {
  let m = E.metrics(
    [1, 0, 0, 1].map((y) => ({ y })),
    [0.5, 0.3, 0.9, 0.1],
  );
  for (let k of ["tp", "fp", "tn", "fn"]) assert.equal(m[k], 1);
  assert.equal(m.F1, 0.5);
  assert.equal(m.Sensibilidad, 0.5);
});
test("Arquitectura válida y parámetros exactos de Layers", () => {
  for (const a of [[], [1], [17], [2, 2, 2, 2], [2.5]])
    assert.throws(() => E.create(a));
  for (const a of [[2], [12, 6], [16, 8, 2]]) {
    let m = E.create(a);
    assert.equal(m.countParams(), E.params([5, ...a, 1]));
    E.release(m);
  }
});
test("CSV reversible y rechazo de IDs repetidos o datos fuera de rango", () => {
  let r = E.generate();
  assert.deepEqual(parseCSV(csv(r)), r);
  assert.throws(() => parseCSV(csv([...r, r[0]])), /repetido/);
  assert.throws(
    () => parseCSV(csv([{ ...r[0], x: [30, 1, 1, 1, 1] }, ...r.slice(1)])),
    /rango/,
  );
});
test("Demo real: activación de salida coincide con predict y se conserva tras guardar/cargar", async () => {
  let raw = JSON.parse(
      await readFile(new URL("../public/demo.json", import.meta.url)),
    ),
    m = E.create(),
    ts = raw.flatMap((l) => [E.tf.tensor2d(l.w), E.tf.tensor1d(l.b)]);
  m.setWeights(ts);
  E.tf.dispose(ts);
  let data;
  await m.save(
    E.tf.io.withSaveHandler(async (d) => {
      data = d;
      return { modelArtifactsInfo: E.tf.io.getModelArtifactsInfoForJSON(d) };
    }),
  );
  let loaded = await E.tf.loadLayersModel(E.tf.io.fromMemory(data)),
    r = E.split(E.generate())[2],
    a = E.scores(m, r);
  assert.deepEqual(a, E.scores(loaded, r));
  assert.deepEqual(
    E.predict(loaded, r[0].x).acts.map((s) => s.length),
    [5, 12, 6, 1],
  );
  assert.ok(Math.abs(E.predict(m, r[0].x).risk / 100 - a[0]) < 1e-5);
  let before = E.tf.memory().numTensors;
  for (let i = 0; i < 20; i++) {
    E.predict(m, r[i].x);
    E.weights(m);
  }
  assert.equal(before, E.tf.memory().numTensors);
  const me = E.metrics(r, a);
  assert.deepEqual([me.tn, me.fp, me.fn, me.tp], [237, 33, 2, 28]);
  const byDecision = Object.entries(E.scenarios).map(([name, x]) => [name, E.decision(E.predict(m, x).risk)]);
  assert.deepEqual(new Set(byDecision.map(([, d]) => d)), new Set(["Aprobada", "Bloqueada", "Verificación adicional"]));
  E.release(loaded);
  E.release(m);
});
test("Ajuste real, ponderación, activaciones densas y liberación", async () => {
  await E.ready();
  const sets = E.split(E.generate().slice(0, 160));
  const before = E.tf.memory().numTensors;
  const m = E.create([5, 3], 0.01), plain = E.create([5, 3], 0.01);
  try {
    const initial = E.weights(m), x = sets[2][0].x;
    assert.deepEqual(E.weights(plain), initial);
    const logs = [];
    const cfg = { epochs: 2, batch: 16, lr: 0.01, weighted: true };
    await E.train(m, sets, cfg, {}, (e, l) => logs.push([e, l]));
    await E.train(plain, sets, { ...cfg, weighted: false }, {}, () => {});
    assert.deepEqual(logs.map(([e]) => e), [1, 2]);
    assert.ok(logs.every(([, l]) => [l.loss, l.val_loss, l.acc, l.val_acc].every(Number.isFinite)));
    const learned = E.weights(m);
    assert.notDeepEqual(learned[0].w, initial[0].w);
    assert.notDeepEqual(learned[0].b, initial[0].b);
    assert.notDeepEqual(learned, E.weights(plain));
    m.normalization = E.ranges.map(([a,b]) => [a, b * 2]);
    const actual = E.predict(m, x);
    let a = E.normalize(x, m.normalization);
    assert.ok(a.every((v,i) => Math.abs(v - actual.acts[0][i]) < 1e-6));
    learned.forEach(({w,b}, l) => {
      a = b.map((v,j) => {
        const z = a.reduce((sum, h, i) => sum + h * w[i][j], v);
        return l === learned.length - 1 ? 1 / (1 + Math.exp(-z)) : Math.max(0,z);
      });
      assert.ok(a.every((v,i) => Math.abs(v - actual.acts[l+1][i]) < 1e-6));
    });
    assert.ok(Math.abs(E.scores(m, [{x}])[0] - actual.risk / 100) < 1e-6);
    assert.deepEqual(E.classWeights([0,1,1,1].map(y => ({y}))), { 0: 3, 1: 1 });
  } finally {
    E.release(m);
    E.release(plain);
  }
  assert.equal(E.tf.memory().numTensors, before);
});
test("Cancelar una época incompleta no añade métricas ni pierde los pesos", async () => {
  const sets = E.split(E.generate().slice(0, 160)), control = {};
  const before = E.tf.memory().numTensors, m = E.create();
  try {
    const initial = E.weights(m), epochs = [];
    await E.train(m, sets, { epochs: 5, batch: 16, lr: 0.001, weighted: true }, control, e => {
      epochs.push(e);
      control.cancel = true;
    });
    assert.deepEqual(epochs, [1]);
    assert.notDeepEqual(E.weights(m), initial);
  } finally {
    E.release(m);
  }
  assert.equal(E.tf.memory().numTensors, before);
});
test("Curva PR agrupa empates y coincide con la matriz en cada corte", () => {
  const rows = [1,0,1,0].map(y => ({y})), scores = [0.8,0.8,0.6,0.1];
  const points = E.precisionRecall(rows, scores);
  assert.deepEqual(points.map(p => p.threshold), [0.8,0.6,0.1]);
  for (const p of points) {
    const m = E.metrics(rows, scores, p.threshold);
    assert.equal(p.recall, m.Sensibilidad);
    assert.equal(p.precision, m.Precisión);
  }
});
test("CSV rechaza réplicas de variables con otros IDs y números no decimales", () => {
  const rows = E.generate();
  assert.throws(() => parseCSV(csv([...rows, { ...rows[0], id: 'OTRO' }])), /idénticas/);
  assert.throws(() => parseCSV(csv([{ ...rows[0], x: ['0x2', 1, 1, 1, 1] }, ...rows.slice(1)])), /tipo inválido/);
});
test("El contexto de evaluación pertenece al entrenamiento, no al siguiente dataset", async () => {
  const rows = E.generate(71).slice(0, 135);
  const sets = E.split(rows, 71);
  const arch = [5], cfg = { epochs: 4, batch: 16, lr: 0.01, weighted: true };
  const original = E.experiment({ seed: 71, source: "ejemplo.csv", rows }, sets, arch, cfg);
  const regenerated = E.experiment({ seed: 2179 }, E.split(E.generate(2179), 2179), arch, cfg);
  arch[0] = 9;
  cfg.epochs = 7;
  assert.deepEqual(original.arch, [5]);
  assert.equal(original.cfg.epochs, 4);
  assert.equal(original.source, "ejemplo.csv");
  assert.deepEqual(original.ref, E.refValues(sets[0]));
  assert.notDeepEqual(original.test, regenerated.test);
  await assert.rejects(E.loadVersion({ ...original, test: undefined }), /datos de evaluación/);
});
