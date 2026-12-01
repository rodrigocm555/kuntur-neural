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
  "Actividad inusual": [5, 4, 6, 450, 25],
  "Operación altamente sospechosa": [13, 2, 10, 1700, 1],
};
export const normalize = (x) =>
  x.map((v, i) => (v - ranges[i][0]) / (ranges[i][1] - ranges[i][0]));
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
export function generate(seed = 1107) {
  const r = rng(seed),
    rows = Array.from({ length: 2000 }, (_, i) => {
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
      a.y = +(i < 200);
      delete a.score;
    });
  return shuffle(rows, r);
}
export function split(rows, seed = 1107) {
  const r = rng(seed),
    sets = [[], [], []];
  for (let y of [0, 1]) {
    let g = shuffle(
        rows.filter((a) => a.y === y),
        r,
      ),
      a = Math.floor(0.7 * g.length),
      b = Math.floor(0.15 * g.length);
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
    let t = tf.tensor2d([normalize(x)]),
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
      m.predict(tf.tensor2d(rows.map((a) => normalize(a.x)))).dataSync(),
    ),
  );
export function metrics(rows, ps, t = 0.5) {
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
export async function train(m, sets, cfg, control, onEpoch) {
  const [tr, va] = sets,
    tensors = [tr, va].flatMap((s) => [
      tf.tensor2d(s.map((a) => normalize(a.x))),
      tf.tensor2d(s.map((a) => [a.y])),
    ]);
  const [x, y, vx, vy] = tensors;
  let count = tr.filter((a) => a.y).length;
  try {
    await m.fit(x, y, {
      epochs: cfg.epochs,
      batchSize: cfg.batch,
      validationData: [vx, vy],
      shuffle: false,
      classWeight: cfg.weighted
        ? { 0: 1, 1: (tr.length - count) / count }
        : undefined,
      callbacks: {
        onBatchEnd: async () => {
          while (control.pause && !control.cancel)
            await new Promise((r) => setTimeout(r, 70));
          if (control.cancel) m.stopTraining = true;
          await tf.nextFrame();
        },
        onEpochEnd: async (e, l) => {
          onEpoch(e + 1, l);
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
  const ts = raw.flatMap((l) => [tf.tensor2d(l.w), tf.tensor1d(l.b)]);
  m.setWeights(ts);
  tf.dispose(ts);
  return m;
}
export { tf };
