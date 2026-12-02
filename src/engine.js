import * as tf from "@tensorflow/tfjs";
export const fields = [
    "Monto relativo",
    "Hora de operación",
    "Operaciones por hora",
    "Distancia habitual",
    "Antigüedad del dispositivo",
  ],
  units = ["×", "h", "op.", "km", "días"],
  ranges = [
    [0.1, 15],
    [0, 23],
    [0, 12],
    [0, 2000],
    [0, 730],
  ];
export const scenarios = {
  "Transferencia habitual": [1.2, 14, 2, 4, 350],
  "Transferencia de madrugada": [2, 3, 2, 15, 140],
  "Dispositivo nuevo": [2, 18, 3, 25, 1],
  "Actividad moderada de madrugada": [5, 4, 4, 60, 25],
  "Actividad inusual": [5, 4, 6, 450, 25],
  "Operación altamente sospechosa": [13, 2, 10, 1700, 1],
};
export const normalize = (x, limits = ranges) =>
  x.map((v, i) => (v - limits[i][0]) / (limits[i][1] - limits[i][0]));
export function rng(seed) {
  let n = seed | 0;
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
function shuffle(a, r) {
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function generate(seed = 1107, count=2000, fraud=10) {
  if (!Number.isSafeInteger(seed) || !Number.isInteger(count) || count<14 || count>10000 ||
      !Number.isFinite(fraud) || fraud<=0 || fraud>=100) throw Error('Generación inválida: usa 14–10 000 operaciones, semilla entera y fraude entre 0 y 100 %.');
  const positives=Math.round(count*fraud/100);
  if(Math.min(positives,count-positives)<7)throw Error('Se requieren al menos 7 operaciones por clase.');
  const r = rng(seed),
    rows = Array.from({ length: count }, (_, i) => {
      const x = [
        +(0.1 + 14.9 * r() ** 3).toFixed(1),
        Math.floor(r() * 24),
        Math.round(12 * r() ** 2),
        Math.round(2000 * r() ** 4),
        Math.round(730 * r() ** 2),
      ];
      let f = [
        x[0] / 10,
        x[1] < 6 ? 0.8 : 0,
        x[2] / 9,
        x[3] / 1500,
        Math.exp(-x[4] / 50),
      ];
      return {
        id: `KT-${String(i + 1).padStart(5, "0")}`,
        date: new Date(
          Date.UTC(
            2025,
            0,
            1 + Math.floor(r() * 300),
            x[1],
            Math.floor(r() * 60),
          ),
        ).toISOString(),
        x,
        score:
          f.reduce((a, b) => a + b, 0) + f[0] * f[3] + f[2] * f[4] + 1.5 * r(),
      };
    });
  rows
    .sort((a, b) => b.score - a.score)
    .forEach((a, i) => {
      a.y = +(i < positives);
      delete a.score;
    });
  return shuffle(rows, r);
}
export function split(rows, seed = 1107, ratios=[70,15,15]) {
  if (!Number.isSafeInteger(seed) || ratios.length!==3 || !ratios.every(v=>Number.isInteger(v)&&v>0) || ratios.reduce((a,b)=>a+b,0)!==100)
    throw Error('La división requiere tres porcentajes enteros positivos que sumen 100 % y una semilla entera.');
  const r = rng(seed),
    sets = [[], [], []];
  for (let y of [0, 1]) {
    let g = shuffle(
        rows.filter((a) => a.y === y),
        r,
      ),
      a = Math.floor((ratios[0]/100) * g.length),
      b = Math.floor((ratios[1]/100) * g.length);
    if (!a || !b || a+b>=g.length)throw Error('No hay suficientes ejemplos de ambas clases en cada partición.');
    [g.slice(0, a), g.slice(a, a + b), g.slice(a + b)].forEach((v, i) =>
      sets[i].push(...v),
    );
  }
  return sets.map((s) => shuffle(s, r));
}
export const decision = (p, l = 30, h = 70) =>
  p < l ? "Aprobada" : p > h ? "Bloqueada" : "Verificación adicional";
export const validArch = (a) =>
  Array.isArray(a) &&
  a.length > 0 &&
  a.length < 4 &&
    a.every((n) => Number.isInteger(n) && n >= 2 && n <= 16);
export const validConfig = ({ epochs, batch, lr }) =>
  Number.isInteger(epochs) && epochs >= 1 && epochs <= 150 &&
  Number.isInteger(batch) && batch >= 4 && batch <= 256 &&
  Number.isFinite(lr) && lr >= 0.0001 && lr <= 0.05;
export const params = (a) =>
  a.slice(1).reduce((v, n, i) => v + (a[i] + 1) * n, 0);
export function create(hidden = [12, 6], lr = 0.001, seed = 1107) {
  if (!validArch(hidden)) throw Error("Arquitectura inválida");
  let m = tf.sequential();
  [...hidden, 1].forEach((n, i) =>
    m.add(
      tf.layers.dense({
        ...(i === 0 ? { inputShape: [5] } : {}),
        units: n,
        activation: i === hidden.length ? "sigmoid" : "relu",
        kernelInitializer: tf.initializers.glorotUniform({ seed: seed + i }),
      }),
    ),
  );
  m.compile({
    optimizer: tf.train.adam(lr),
    loss: "binaryCrossentropy",
    metrics: ["accuracy"],
  });
  return m;
}
export const weights = (m) =>
  m.layers.map((l) => {
    let [k, b] = l.getWeights();
    return { w: k.arraySync(), b: b.arraySync() };
  });
export const predict = (m, x) =>
  tf.tidy(() => {
    let t = tf.tensor2d([normalize(x, m.normalization)]),
      acts = [Array.from(t.dataSync())];
    for (const l of m.layers) {
      t = l.apply(t);
      acts.push(Array.from(t.dataSync()));
    }
    return { acts, risk: acts.at(-1)[0] * 100 };
  });
export const scores = (m, rows) =>
  tf.tidy(() =>
    Array.from(
      m.predict(tf.tensor2d(rows.map((a) => normalize(a.x, m.normalization)))).dataSync(),
    ),
  );
export function metrics(rows, ps, t = 0.5) {
  if (rows.length !== ps.length) throw Error("Faltan predicciones de evaluación.");
  let tp = 0,
    tn = 0,
    fp = 0,
    fn = 0;
  rows.forEach((a, i) =>
    ps[i] >= t ? (a.y ? tp++ : fp++) : a.y ? fn++ : tn++,
  );
  const d = (a, b) => (b ? a / b : 0);
  return {
    tp,
    tn,
    fp,
    fn,
    Exactitud: d(tp + tn, rows.length),
    Precisión: d(tp, tp + fp),
    Sensibilidad: d(tp, tp + fn),
    F1: d(2 * tp, 2 * tp + fp + fn),
    Especificidad: d(tn, tn + fp),
  };
}
export function precisionRecall(rows, ps) {
  const positives = rows.filter((r) => r.y === 1).length;
  if (!positives || rows.length !== ps.length) return [];
  const sorted = ps.map((score, i) => ({ score, y: rows[i].y }))
    .sort((a, b) => b.score - a.score);
  let tp = 0;
  return sorted.flatMap(({ score, y }, i) => {
    tp += y;
    return sorted[i + 1]?.score === score ? [] : [{
      threshold: score, recall: tp / positives, precision: tp / (i + 1),
    }];
  });
}
export function classWeights(rows) {
  const positive = rows.filter((r) => r.y === 1).length;
  const negative = rows.length - positive;
  if (!positive || !negative) throw Error("El entrenamiento requiere ambas clases.");
  return { 0: Math.max(1, positive / negative), 1: Math.max(1, negative / positive) };
}
export async function train(m, sets, cfg, control, onEpoch) {
  if (!validConfig(cfg)) throw Error("Configuración de entrenamiento inválida.");
  const [tr, va] = sets;
  const classWeight = cfg.weighted ? classWeights(tr) : undefined;
  if (!tr.length || !va.length) throw Error("Entrenamiento o validación sin muestras.");
  const tensors = tf.tidy(() => [tr, va].flatMap((s) => [
      tf.tensor2d(s.map((a) => normalize(a.x, m.normalization))),
      tf.tensor2d(s.map((a) => [a.y])),
    ]));
  const [x, y, vx, vy] = tensors;
  let batches = 0;
  const batchesPerEpoch = Math.ceil(tr.length / cfg.batch);
  try {
    await m.fit(x, y, {
      epochs: cfg.epochs,
      batchSize: cfg.batch,
      validationData: [vx, vy],
      shuffle: false,
      classWeight,
      callbacks: {
        onBatchEnd: async () => {
          batches++;
          await tf.nextFrame();
          while (control.pause && !control.cancel)
            await new Promise((r) => setTimeout(r, 70));
          if (control.cancel) m.stopTraining = true;
        },
        onEpochEnd: async (e, l) => {
          if (batches === batchesPerEpoch) onEpoch(e + 1, l);
          batches = 0;
          await tf.nextFrame();
        },
      },
    });
  } finally {
    tf.dispose(tensors);
  }
}
export const refValues = (rows) =>
  fields.map(
    (_, i) =>
      rows.map((r) => r.x[i]).sort((a, b) => a - b)[
        Math.floor(rows.length / 2)
      ],
  );
export function experiment(dataset, sets, arch, cfg) {
  return {
    arch: [...arch], cfg: { ...cfg }, seed: dataset.seed,
    source: dataset.source ?? "Sintético", test: sets[2], ref: refValues(sets[0]),
    normalization: ranges.map((r) => [...r]),
    importedRows: dataset.rows,
  };
}
let demoExperiment;
export const getDemoExperiment = () =>
  demoExperiment ??= experiment({ seed: 1107 }, split(generate()), [12, 6], {
    epochs: 30, batch: 32, lr: 0.001, weighted: true,
  });
export async function loadVersion(version) {
  if (!version?.test?.length || !version.ref?.every(Number.isFinite) ||
      version.ref.length !== fields.length || version.normalization?.length !== fields.length ||
      !version.normalization.every((r) => r?.length === 2 && r.every(Number.isFinite) && r[0] < r[1]))
    throw Error("La versión no tiene sus datos de evaluación o normalización.");
  const m = await tf.loadLayersModel("indexeddb://kuntur-" + version.id);
  m.normalization = version.normalization;
  return m;
}
export const release = (m) => {
  if (m) {
    m.optimizer?.dispose();
    m.dispose();
  }
};
export async function ready() {
  await tf.setBackend("cpu");
  await tf.ready();
}
export async function loadDemo() {
  let raw = await (await fetch(`${import.meta.env.BASE_URL}demo.json`)).json();
  let m = create();
  try {
    tf.tidy(() => m.setWeights(raw.flatMap((l) => [tf.tensor2d(l.w), tf.tensor1d(l.b)])));
    m.normalization = getDemoExperiment().normalization;
    return m;
  } catch (e) {
    release(m);
    throw e;
  }
}
export { tf };
