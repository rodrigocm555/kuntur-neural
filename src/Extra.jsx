import React, { useState } from "react";
import Data from "./Data";
import { Evaluation, Registry } from "./Models";
import Network from "./Network";
import { fields, units } from "./engine";
const topics = [
  [
    "Red neuronal",
    "Una red densa compone transformaciones de las entradas para aprender una puntuación.",
  ],
  [
    "Entradas",
    "Las cinco variables se escalan a [0,1]. No se usan ID, fecha ni etiqueta como señales.",
  ],
  [
    "Pesos y sesgos",
    "Un peso multiplica una entrada. El sesgo desplaza la suma antes de aplicar la activación.",
  ],
  [
    "Capas ocultas",
    "Cada neurona combina todas las salidas de la capa anterior. Varias capas representan interacciones.",
  ],
  [
    "Activación",
    "ReLU devuelve cero para sumas negativas; la sigmoide transforma una suma en un valor entre cero y uno.",
  ],
  [
    "Propagación",
    "Las activaciones se calculan en orden desde los datos de entrada hasta el riesgo.",
  ],
  [
    "Entrenamiento",
    "En cada mini-lote se compara la salida con las etiquetas reales del conjunto de entrenamiento.",
  ],
  [
    "Retropropagación",
    "La regla de la cadena distribuye el gradiente de la pérdida. Adam utiliza esos gradientes para ajustar parámetros.",
  ],
  [
    "Evaluación",
    "La sensibilidad cuenta qué proporción de los fraudes fue detectada. La precisión mide cuántas alertas correspondieron a fraude.",
  ],
  [
    "Decisión operativa",
    "Dos umbrales convierten el riesgo en aprobación, revisión o bloqueo. La revisión humana no constituye una etiqueta real.",
  ],
];
function Guide({ goto }) {
  let [n, N] = useState(0),
    [x, X] = useState(1),
    [w, W] = useState(0.7),
    [b, B] = useState(0),
    [f, F] = useState("Sigmoide"),
    act = (z) =>
      f === "Lineal"
        ? z
        : f === "ReLU"
          ? Math.max(0, z)
          : f === "tanh"
            ? Math.tanh(z)
            : 1 / (1 + Math.exp(-z)),
    z = x * w + b,
    hi = f === "Sigmoide" || f === "tanh" ? 1.1 : 11,
    py = (y) => 75 - (y * 65) / hi;
  return (
    <>
      <div className="panel">
        <span className="badge">LECCIÓN {n + 1} / 10</span>
        <h3>{topics[n][0]}</h3>
        <p>{topics[n][1]}</p>
        <div className="actions">
          <button disabled={!n} onClick={() => N(n - 1)}>
            Anterior
          </button>
          <button disabled={n === 9} onClick={() => N(n + 1)}>
            Siguiente concepto
          </button>
        </div>
      </div>
      <div className="panel">
        <h3>Banco de pruebas · una neurona</h3>
        {[
          ["Entrada", x, X],
          ["Peso", w, W],
          ["Sesgo", b, B],
        ].map(([k, v, set]) => (
          <label key={k}>
            {k}: {v}
            <input
              type="range"
              min="-3"
              max="3"
              step="0.1"
              value={v}
              onChange={(e) => set(+e.target.value)}
            />
          </label>
        ))}
        <label>
          Función de activación
          <select value={f} onChange={(e) => F(e.target.value)}>
            {["Lineal", "ReLU", "Sigmoide", "tanh"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <p>
          z = x · w + b = {x} × {w} + {b} = {z.toFixed(3)}　 →　 {f}(z) ={" "}
          {act(z).toFixed(4)}
        </p>
        <svg
          viewBox="0 0 480 150"
          className="chart"
          role="img"
          aria-label="Curva de activación y punto calculado"
        >
          <path d="M0 75H480M240 0V150" stroke="#577383" />
          <polyline
            points={Array.from(
              { length: 241 },
              (_, i) => `${i * 2},${py(act((i - 120) / 10))}`,
            ).join(" ")}
            fill="none"
            stroke="#35daee"
            strokeWidth="2"
          />
          <circle cx={240 + 20 * z} cy={py(act(z))} r="4" fill="#ffcd72" />
        </svg>
      </div>
      <div className="panel">
        <h3>Recorrido para la exposición</h3>
        <div className="actions">
          {[
            "Datos",
            "Arquitectura",
            "Entrenamiento",
            "Evaluación",
            "Modelos",
            "Simulación",
            "Explicación",
          ].map((s, i) => (
            <button key={s} onClick={() => goto([2, 3, 4, 5, 6, 0, 0][i])}>
              {i + 1}. {s}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
function Queue({ ops, OP }) {
  let [id, I] = useState(null),
    list = ops
      .filter((a) => a.decision === "Verificación adicional")
      .sort(
        (a, b) =>
          (b.state === "Pendiente") - (a.state === "Pendiente") ||
          b.risk - a.risk,
      );
  return (
    <div className="panel">
      <h3>
        Operaciones en revisión ·{" "}
        {list.filter((r) => r.state === "Pendiente").length} pendientes
      </h3>
      <p>
        La decisión manual se almacena separada del riesgo del modelo. No
        verifica la etiqueta real.
      </p>
      {!list.length && (
        <p>
          Aún no hay transferencias para revisar. Analiza operaciones en el
          simulador: las puntuaciones entre los umbrales operativos llegarán
          aquí.
        </p>
      )}
      {list.map((r) => (
        <article className="version" key={r.id}>
          <div className="panel-head">
            <strong>
              {r.id} · {r.risk.toFixed(2)} %
            </strong>
            <span className="badge">{r.state}</span>
          </div>
          <p>
            {new Date(r.date).toLocaleString("es-PE")} · {r.model}
          </p>
          <div className="actions">
            <button onClick={() => I(id === r.id ? null : r.id)}>
              Procesamiento y detalles
            </button>
            {r.state === "Pendiente" &&
              ["Aprobar", "Bloquear"].map((s, i) => (
                <button
                  key={s}
                  onClick={() =>
                    OP(
                      ops.map((a) =>
                        a.id === r.id
                          ? {
                              ...a,
                              state: i
                                ? "Bloqueada por analista"
                                : "Aprobada por analista",
                              reviewDate: new Date().toISOString(),
                            }
                          : a,
                      ),
                    )
                  }
                >
                  {s}
                </button>
              ))}
          </div>
          {id === r.id && (
            <>
              <div className="trainnet">
                <Network
                  ns={r.acts.map((a) => a.length)}
                  ws={r.weights ?? []}
                  acts={r.acts}
                  technical
                />
              </div>
              {fields.map((f, i) => (
                <p key={f}>
                  {f}: {r.x[i]} {units[i]} · sensibilidad: {r.f[i].toFixed(2)}{" "}
                  pp
                </p>
              ))}
              <small>
                Activaciones registradas:{" "}
                {r.acts
                  .map((a) => a.map((x) => x.toFixed(2)).join(", "))
                  .join(" → ")}
              </small>
            </>
          )}
        </article>
      ))}
    </div>
  );
}
export default function Extra({ page, ctx }) {
  return page === 1 ? (
    <Queue {...ctx} />
  ) : page === 2 ? (
    <Data ctx={ctx} />
  ) : page === 5 ? (
    <Evaluation ctx={ctx} />
  ) : page === 6 ? (
    <Registry ctx={ctx} />
  ) : (
    <Guide goto={ctx.goto} />
  );
}
