import React, { useState } from "react";
import { fields, normalize, units } from "./engine";
import DatasetCatalog from './DatasetCatalog';
export function Stats({ items }) {
  return (
    <div className="metrics">
      {items.map(([n, v]) => (
        <span key={n}>
          {n}
          <b>{v}</b>
        </span>
      ))}
    </div>
  );
}
export default function Data({ctx}) {return <><DatasetCatalog ctx={ctx}/>{ctx.dataset&&<DataTable key={ctx.dataset.id} {...ctx}/>}</>}
function DataTable({rows,sets,dataset}) {
  let [q, Q] = useState(""),
    [filter, F] = useState("Todas"),
    [p, P] = useState(0),
    [id, I] = useState(null);
  let filtered = rows.filter(
      (r) =>
        (r.id.toLowerCase().includes(q.toLowerCase()) || r.date.includes(q)) &&
        (filter === "Todas" || r.y === +filter),
    ),
    max = Math.max(0, Math.ceil(filtered.length / 12) - 1),
    page = Math.min(max, p),
    record = rows.find((r) => r.id === id),
    frauds = rows.filter((r) => r.y).length;
  return (
    <>
      <div className="panel">
        <div className="panel-head">
          <h3>Dataset simulado</h3>
          <span className="badge">
            {dataset?.source ?? (dataset?`SEMILLA ${dataset.seed}`:'Sin dataset')}
          </span>
        </div>
        <Stats
          items={[
            ["Operaciones", rows.length],
            ["Legítimas", rows.length - frauds],
            ["Fraudulentas", frauds],
            [
              "Proporción de fraude",
              ((100 * frauds) / rows.length).toFixed(1) + " %",
            ],
          ]}
        />
        <p>
          División estratificada · Entrenamiento: {sets[0].length} ·
          Validación: {sets[1].length} · Prueba: {sets[2].length}.
          Los identificadores y las fechas no entran en la red.
        </p>
        <div className="partition-strip" aria-label="Distribución real de particiones">{sets.map((s,i)=><span key={i} style={{flex:s.length}} title={`${s.length} filas`}>{Math.round(s.length*100/rows.length)} %</span>)}</div>
      </div>
      <div className="panel">
        <h3>Operaciones del historial</h3>
        <div className="actions">
          <input
            aria-label="Buscar operación"
            placeholder="Buscar ID o fecha"
            value={q}
            onChange={(e) => {
              Q(e.target.value);
              P(0);
            }}
          />
          <select
            aria-label="Filtrar etiqueta"
            value={filter}
            onChange={(e) => {
              F(e.target.value);
              P(0);
            }}
          >
            <option>Todas</option>
            <option value="0">Legítimas</option>
            <option value="1">Fraudulentas</option>
          </select>
        </div>
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                {[
                  "ID",
                  "Fecha",
                  "Monto",
                  "Hora",
                  "Operaciones",
                  "Etiqueta",
                  "Detalle",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(page * 12, page * 12 + 12).map((r) => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  <td>{r.date.slice(0, 10)}</td>
                  <td>{r.x[0]} ×</td>
                  <td>{r.x[1]} h</td>
                  <td>{r.x[2]}</td>
                  <td>{r.y ? "Fraudulenta" : "Legítima"}</td>
                  <td>
                    <button onClick={() => I(r.id)}>Ver</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && <p>No hay coincidencias.</p>}
        <div className="actions">
          <button disabled={!page} onClick={() => P(page - 1)}>
            Anterior
          </button>
          {page + 1} / {max + 1}
          <button disabled={page >= max} onClick={() => P(page + 1)}>
            Siguiente
          </button>
        </div>
        {record && (
          <div className="inspect">
            <strong>
              {record.id} · {record.y ? "Fraudulenta" : "Legítima"}
            </strong>
            <p>
              {record.date} ·{" "}
              {
                ["Entrenamiento", "Validación", "Prueba"][
                  sets.findIndex((s) => s.includes(record))
                ]
              }
            </p>
            {fields.map((n, i) => (
              <p key={n}>
                {n}: {record.x[i]} {units[i]} →{" "}
                {normalize(record.x)[i].toFixed(4)}
              </p>
            ))}
          </div>
        )}
        <details>
          <summary>Diccionario de variables y normalización</summary>
          <p>
            Monto: múltiplo del promedio personal. Hora: hora local declarada.
            Operaciones: transferencias en los últimos 60 minutos. Distancia:
            separación de la ubicación habitual. Dispositivo: días desde su
            registro. Cada valor se transforma mediante (valor − mínimo) /
            (máximo − mínimo), con límites fijos.
          </p>
        </details>
      </div>
    </>
  );
}
