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
  console.log("Demo, prueba reservada:", E.metrics(r, a));
  E.release(loaded);
  E.release(m);
});
