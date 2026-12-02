import Papa from "papaparse";
import { ranges } from "./engine.js";
export const columns = [
  "id",
  "fecha",
  "monto_relativo",
  "hora",
  "operaciones",
  "distancia_km",
  "dispositivo_dias",
  "etiqueta",
];
export function csv(rows) {
  return Papa.unparse(
    [
      columns,
      ...rows.map((a) => [
        a.id,
        a.date,
        ...a.x,
        a.y ? "fraudulenta" : "legítima",
      ]),
    ],
    { escapeFormulae: true },
  );
}
export function parseCSV(text) {
  let { data, errors, meta } = Papa.parse(text.replace(/^\uFEFF/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (s) => s.trim(),
  });
  if (errors.length)
    throw Error(
      "CSV inválido: revisa los separadores y el número de columnas.",
    );
  if (meta.renamedHeaders && Object.keys(meta.renamedHeaders).length)
    throw Error("CSV inválido: hay encabezados repetidos.");
  if (columns.some((k) => !meta.fields?.includes(k)))
    throw Error("Columnas requeridas: " + columns.join(", "));
  if (data.length > 10000) throw Error("Máximo: 10 000 registros por archivo.");
  let ids = new Set(), features = new Set(),
    rows = data.map((a, i) => {
      let fail = (s) => {
        throw Error(`Fila ${i + 2}: ${s}`);
      };
      let id = a.id.trim();
      if (!id || ids.has(id)) fail("ID vacío o repetido");
      ids.add(id);
      if (!Number.isFinite(Date.parse(a.fecha))) fail("fecha inválida");
      let x = columns.slice(2, 7).map((k, j) => {
        let v = Number(a[k]);
        if (
          !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(a[k].trim()) ||
          !Number.isFinite(v) ||
          v < ranges[j][0] ||
          v > ranges[j][1] ||
          (j > 0 && j !== 3 && !Number.isInteger(v))
        )
          fail(`${k} fuera de rango o tipo inválido`);
        return v;
      });
      const key = x.join(",");
      if (features.has(key)) fail("variables idénticas a otra fila; evita duplicados entre particiones");
      features.add(key);
      let label = a.etiqueta.trim().toLowerCase(),
        y = ["fraudulenta", "1"].includes(label)
          ? 1
          : ["legítima", "legitima", "0"].includes(label)
            ? 0
            : null;
      if (y === null) fail("etiqueta desconocida");
      return { id, date: new Date(a.fecha).toISOString(), x, y };
    });
  if ([0, 1].some((c) => rows.filter((a) => a.y === c).length < 7))
    throw Error(
      "Incluye al menos 7 operaciones por clase para la división estratificada.",
    );
  return rows;
}
