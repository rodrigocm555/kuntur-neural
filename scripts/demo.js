import { create, generate, split, weights, release } from "../src/engine.js";
import * as tf from "@tensorflow/tfjs";
import { normalize } from "../src/engine.js";
import { mkdir, writeFile } from "node:fs/promises";
const [tr, va] = split(generate()),
  m = create(),
  [x, y, vx, vy] = [tr, va].flatMap((s) => [
    tf.tensor2d(s.map((r) => normalize(r.x))),
    tf.tensor2d(s.map((r) => [r.y])),
  ]);
await m.fit(x, y, {
  epochs: 30,
  batchSize: 32,
  shuffle: false,
  classWeight: { 0: 1, 1: 9 },
  validationData: [vx, vy],
});
await mkdir("public", { recursive: true });
await writeFile("public/demo.json", JSON.stringify(weights(m)));
tf.dispose([x, y, vx, vy]);
release(m);
