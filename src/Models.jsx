import React, { useMemo, useState } from "react";
import * as E from "./engine";
import { Stats } from "./Data";
export function Evaluation({ ctx }) {
  let { active, draft, activeExperiment, history, running, modelName } =
      ctx,
    [which, W] = useState(draft && !running ? "draft" : "active"),
    [t, T] = useState(50),
    [category, C] = useState("fn");
  let useDraft = which === "draft" && draft && !running && history.length > 0,
    m = useDraft ? draft : active,
    experiment = useDraft ? draft.experiment : activeExperiment,
    rows = experiment?.test,
    ps = useMemo(() => (m && rows?.length ? E.scores(m, rows) : []), [m, rows]),
    pr = useMemo(() => ps.length ? ["0,0", ...E.precisionRecall(rows, ps)
      .map(({ recall, precision }) => `${recall * 400},${100 - precision * 100}`)].join(" ") : "", [ps, rows]);
  if (!ps.length) return <p>No hay predicciones ni muestras de prueba disponibles para este modelo.</p>;
  const me = E.metrics(rows, ps, t / 100),
    cats = {
      tp: "Verdaderos positivos",
      tn: "Verdaderos negativos",
      fp: "Falsos positivos",
      fn: "Falsos negativos",
    },
    examples = rows.map((r, i) => ({ r, score: ps[i] })).filter(({ r, score }) =>
      (score >= t / 100 ? (r.y ? "tp" : "fp") : r.y ? "fn" : "tn") === category);
  return (
    <>
      <div className="panel">
        <h3>Evaluación del modelo</h3>
        <select
          aria-label="Modelo a evaluar"
          value={useDraft ? "draft" : "active"}
          onChange={(e) => W(e.target.value)}
        >
          <option value="active" disabled={!active}>Activo: {modelName}</option>
          {draft && !running && history.length > 0 && (
            <option value="draft">Último entrenamiento</option>
          )}
        </select>
        <label>
          Umbral binario: {t} %{" "}
          <input
            type="range"
            min="0"
            max="100"
            value={t}
            onChange={(e) => T(+e.target.value)}
          />
        </label>
        <p>
          {rows.length} muestras de prueba reservadas del modelo · {versionLabel(ctx.project,experiment.datasetVersionId??ctx.project.demoVersion)} · {experiment.source} · semilla {experiment.seed}. Este umbral es
          independiente de los dos umbrales operativos. Ajustarlo aquí es
          exploratorio, no una nueva validación independiente.
        </p>
        <Stats
          items={Object.entries(me)
            .slice(4)
            .map(([k, v]) => [k, (v * 100).toFixed(1) + " %"])}
        />
        <p>
          Línea base «siempre legítima»: exactitud{" "}
          {((100 * rows.filter((r) => !r.y).length) / rows.length).toFixed(1)}{" "}
          %, sensibilidad y F1 de fraude 0 %. Una exactitud alta no garantiza
          detectar fraudes.
        </p>
      </div>
      <div className="panel">
        <h3>Matriz de confusión</h3>
        <p>Selecciona una celda para inspeccionar ejemplos de prueba.</p>
        <div className="matrix">
          {["tn", "fp", "fn", "tp"].map((k) => (
            <button key={k} aria-pressed={category === k} onClick={() => C(k)}>
              {cats[k]}
              <b>{me[k]}</b>
            </button>
          ))}
        </div>
        <p>
          Un falso positivo incomoda al cliente legítimo; un falso negativo
          permite pasar un fraude.
        </p>
        <details open key={category}>
          <summary>
            {cats[category]} · {examples.length} ejemplos
          </summary>
          <div className="examples">
            {examples.length ? (
              examples.map(({ r, score }) => (
                <p key={r.id}>
                  {r.id} · Riesgo {(score * 100).toFixed(2)} % ·{" "}
                  {r.x.map((v, i) => `${v} ${E.units[i]}`).join(" / ")}
                </p>
              ))
            ) : (
              <p>No hay ejemplos con este umbral.</p>
            )}
          </div>
        </details>
      </div>
      <div className="panel">
        <h3>Curva precisión–sensibilidad</h3>
        <svg
          viewBox="-3 -5 410 110"
          className="chart"
          role="img"
          aria-label="Precisión en función de la sensibilidad"
        >
          <path d="M0 0V100H400" fill="none" stroke="#637b8b" />
          <polyline
            points={pr}
            stroke="#45daea"
            strokeWidth="1.7"
            fill="none"
          />
        </svg>
        <small>
          Eje horizontal: sensibilidad (0–1). Eje vertical: precisión (0–1).
        </small>
      </div>
    </>
  );
}
export function Registry({
  ctx: {
    activeId,
    project,
    activate,
    versions,
    V,
    draft,
    history,
    running,
    registryBusy: busy,
    setRegistryBusy: B,
    M,
  },
}) {
  let [name, N] = useState("");
  async function save() {
    if (!name.trim() || !draft || running || busy || !history.length) return;
    B(true);
    let id = crypto.randomUUID(),
      key = "indexeddb://kuntur-" + id,
      check;
    const { test, normalization, importedRows, ...metadata } = draft.experiment;
    try {
      await draft.save(key);
      check = await E.tf.loadLayersModel(key);
      check.normalization = normalization;
      let p = E.predict(draft, test[0].x).risk,
        q = E.predict(check, test[0].x).risk;
      if (!Number.isFinite(p) || !Number.isFinite(q) || Math.abs(p - q) > 1e-4)
        throw Error("Predicción distinta después de recargar.");
      let v = {
        id,
        name: name.trim(),
        date: new Date().toISOString(),
        status: "Borrador",
        ...metadata,
        test,
        normalization,
        metrics: E.metrics(test, E.scores(draft, test)),
        epochs: history.length,
        configAtTraining: true,
      };
      await V(list=>[v,...list]);
      N("");
      M("Versión guardada y predicción verificada tras su recarga.");
    } catch (e) {
      await E.tf.io.removeModel(key).catch(() => {});
      M(e.message);
    } finally {
      E.release(check);
      B(false);
    }
  }
  async function use(id) {
    B(true);
    try {
      let m =
        id === "demo"
          ? await E.loadDemo()
           : await E.loadVersion(versions.find((v) => v.id === id && v.status === "Aprobado"));
      await activate(m, id);
      M("Modelo activo actualizado.");
    } catch (e) {
      M("No se pudo cargar el modelo: " + e.message);
    } finally {
      B(false);
    }
  }
  async function del(v) {
    if (!confirm(`¿Eliminar permanentemente «${v.name}»?`)) return;
    B(true);
    try {
      await V(list=>list.filter((a) => a.id !== v.id));
      if(!v.legacy)await E.tf.io.removeModel("indexeddb://kuntur-" + v.id);
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <>
      <div className="panel">
        <h3>Registrar el último entrenamiento</h3>
        <p>
          {draft && history.length
             ? `${history.length} épocas completadas · arquitectura 5 → ${draft.experiment.arch.join(" → ")} → 1`
            : "Entrena una red para registrar una versión propia."}
        </p>
        <div className="actions">
          <input
            maxLength={48}
            aria-label="Nombre de versión"
            placeholder="Nombre de la versión"
            value={name}
            onChange={(e) => N(e.target.value)}
          />
          <button
            className="primary"
            disabled={
              !draft || !history.length || !name.trim() || busy || running
            }
            onClick={save}
          >
            Registrar versión
          </button>
        </div>
      </div>
      <div className="panel">
        <h3>Versiones del laboratorio</h3>
        <p>
          Compara F1 y sensibilidad al 50 %. Si los conjuntos de prueba
          difieren, la comparación es orientativa.
        </p>
        {[
           ...(project.demo?[{
             ...E.getDemoExperiment(),
            id: "demo",
            name: "Kuntur · Demo 1.0",
            status: "Aprobado",
          }]:[]),
          ...versions,
        ].map((v) => (
          <article className="version" key={v.id}>
            <div className="panel-head">
              <strong>{v.name}</strong>
              <span className="badge">
                {activeId === v.id ? "ACTIVO" : v.status}
              </span>
            </div>
            <p>
              5 → {v.arch.join(" → ")} → 1 · {versionLabel(project,v.datasetVersionId??project.demoVersion)} · Semilla {v.seed} ·{" "}
              {v.date
                ? new Date(v.date).toLocaleString("es-PE")
                : "Modelo inicial incluido"}
            </p>
            {v.metrics && (
              <p>
                F1: {v.metrics.F1.toFixed(3)} · Sensibilidad:{" "}
                {v.metrics.Sensibilidad.toFixed(3)} · {v.epochs} épocas ·{" "}
                {v.source}
              </p>
            )}
            <div className="actions">
              {v.status !== "Aprobado" ? (
                 <button
                   disabled={busy}
                  onClick={() =>
                    V(
                      versions.map((a) =>
                        a.id === v.id
                          ? {
                              ...a,
                              status:
                                a.status === "Borrador"
                                  ? "En revisión"
                                  : "Aprobado",
                            }
                          : a,
                      ),
                    ).catch(e=>M(e.message))
                  }
                >
                  {v.status === "Borrador"
                    ? "Enviar a revisión"
                    : "Aprobar versión"}
                </button>
              ) : (
                <button
                  disabled={activeId === v.id || busy}
                  onClick={() => use(v.id)}
                >
                  {activeId === v.id ? "Modelo seleccionado" : "Activar modelo"}
                </button>
              )}
              {v.id !== "demo" && (
                <button
                  disabled={v.id === activeId || busy}
                  onClick={() => del(v)}
                >
                  Eliminar
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      <section className="panel"><h3>Entrenamientos del proyecto</h3>{!project.runs.length&&<p>Aún no hay entrenamientos propios.</p>}{project.runs.slice().reverse().map(r=><p key={r.id}>{r.status} · {new Date(r.date).toLocaleString()} · {r.epochs} épocas · 5 → {r.arch.join(' → ')} → 1 · F1 al 50 %: {r.metrics?.F1?.toFixed(3)??'—'} · {versionLabel(project,r.datasetVersionId)}</p>)}</section>
    </>
  );
}
function versionLabel(project,id){for(const d of project.datasets){const i=d.versions.findIndex(v=>v.id===id);if(i!==-1)return `${d.name} · v${i+1}`}return 'Sin procedencia documentada'}
