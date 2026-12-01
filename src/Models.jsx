import React, { useMemo, useState } from "react";
import * as E from "./engine";
import { Stats } from "./Data";
import { clear, put, get } from "./store";
export function Evaluation({ ctx }) {
  let { active, draft, sets, history, running, versions, activeId, modelName } =
      ctx,
    [which, W] = useState(draft && !running ? "draft" : "active"),
    [t, T] = useState(50),
    [category, C] = useState("fn");
  let useDraft = which === "draft" && draft && !running,
    m = useDraft ? draft : active,
    rows = useMemo(
      () =>
        useDraft
          ? sets[2]
          : activeId === "demo"
            ? E.split(E.generate())[2]
            : (versions.find((v) => v.id === activeId)?.test ?? sets[2]),
      [useDraft, sets, activeId, versions],
    ),
    ps = useMemo(() => (m ? E.scores(m, rows) : []), [m, rows]),
    me = E.metrics(rows, ps, t / 100),
    cats = {
      tp: "Verdaderos positivos",
      tn: "Verdaderos negativos",
      fp: "Falsos positivos",
      fn: "Falsos negativos",
    },
    examples = rows.filter(
      (r, i) =>
        (ps[i] >= t / 100 ? (r.y ? "tp" : "fp") : r.y ? "fn" : "tn") ===
        category,
    ),
    pr = useMemo(() => {
      let sorted = ps.map((v, i) => [v, rows[i].y]).sort((a, b) => b[0] - a[0]),
        pos = rows.filter((r) => r.y).length,
        tp = 0,
        points = ["0,0"];
      sorted.forEach(([v, y], i) => {
        tp += y;
        if (i === sorted.length - 1 || sorted[i + 1][0] !== v)
          points.push(`${(tp / pos) * 400},${100 - (tp / (i + 1)) * 100}`);
      });
      return points.join(" ");
    }, [ps, rows]);
  return (
    <>
      <div className="panel">
        <h3>Evaluación del modelo</h3>
        <select
          aria-label="Modelo a evaluar"
          value={useDraft ? "draft" : "active"}
          onChange={(e) => W(e.target.value)}
        >
          <option value="active">Activo: {modelName}</option>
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
          {rows.length} muestras de prueba reservadas del modelo. Este umbral es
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
              examples.map((r) => (
                <p key={r.id}>
                  {r.id} · Riesgo {(ps[rows.indexOf(r)] * 100).toFixed(2)} % ·{" "}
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
    activate,
    versions,
    V,
    draft,
    cfg,
    arch,
    sets,
    history,
    dataset,
    running,
    M,
  },
}) {
  let [name, N] = useState(""),
    [busy, B] = useState(false);
  async function save() {
    if (!name.trim() || !draft || running || !history.length) return;
    B(true);
    let id = crypto.randomUUID(),
      key = "indexeddb://kuntur-" + id,
      check;
    try {
      await draft.save(key);
      check = await E.tf.loadLayersModel(key);
      let p = E.predict(draft, sets[2][0].x).risk,
        q = E.predict(check, sets[2][0].x).risk;
      if (Math.abs(p - q) > 1e-4)
        throw Error("Predicción distinta después de recargar.");
      let v = {
        id,
        name: name.trim(),
        date: new Date().toISOString(),
        status: "Borrador",
        arch: [...arch],
        cfg: { ...cfg },
        seed: dataset.seed,
        source: dataset.source ?? "Sintético",
        test: sets[2],
        ref: E.refValues(sets[0]),
        normalization: E.ranges,
        metrics: E.metrics(sets[2], E.scores(draft, sets[2])),
        epochs: history.length,
        configAtTraining: true,
      };
      if (dataset.rows) await saveDataset(id, dataset.rows);
      if (!put("versions", [v, ...versions]))
        throw Error("Espacio insuficiente para el registro.");
      V([v, ...versions]);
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
          : await E.tf.loadLayersModel("indexeddb://kuntur-" + id);
      activate(m, id);
      M("Modelo activo actualizado.");
    } catch (e) {
      M("No se pudo cargar el modelo: " + e.message);
    } finally {
      B(false);
    }
  }
  async function del(v) {
    if (!confirm(`¿Eliminar permanentemente «${v.name}»?`)) return;
    try {
      await E.tf.io.removeModel("indexeddb://kuntur-" + v.id);
      V(versions.filter((a) => a.id !== v.id));
      await saveDataset(v.id, null);
    } catch (e) {
      M(e.message);
    }
  }
  return (
    <>
      <div className="panel">
        <h3>Registrar el último entrenamiento</h3>
        <p>
          {draft && history.length
            ? `${history.length} épocas completadas · arquitectura 5 → ${arch.join(" → ")} → 1`
            : "Entrena una red para registrar una versión propia. La demo ya está disponible."}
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
          {
            id: "demo",
            name: "Kuntur · Demo 1.0",
            status: "Aprobado",
            arch: [12, 6],
            seed: 1107,
          },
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
              5 → {v.arch.join(" → ")} → 1 · Semilla {v.seed} ·{" "}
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
                    )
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
      <details className="panel">
        <summary>Restablecer laboratorio</summary>
        <p>
          Elimina cuentas, sesión, registros y modelos locales de Kuntur Neural.
        </p>
        <button
          disabled={running || busy}
          onClick={async () => {
            if (!confirm("¿Borrar todos los datos locales del laboratorio?"))
              return;
            try {
              for (let k of Object.keys(await E.tf.io.listModels()).filter(
                (k) => k.startsWith("indexeddb://kuntur-"),
              ))
                await E.tf.io.removeModel(k);
              for (const v of versions) await saveDataset(v.id, null);
              clear();
              location.reload();
            } catch (e) {
              M(e.message);
            }
          }}
        >
          Restablecer demo
        </button>
      </details>
    </>
  );
}
async function saveDataset(id, rows) {
  return new Promise((resolve, reject) => {
    let req = indexedDB.open("kuntur-datasets-v1", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      let db = req.result,
        tx = db.transaction("files", "readwrite");
      if (rows) tx.objectStore("files").put(rows, id);
      else tx.objectStore("files").delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
