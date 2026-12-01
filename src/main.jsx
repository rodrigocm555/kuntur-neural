import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ScanLine,
  Inbox,
  Database,
  Layers3,
  ChartNoAxesCombined,
  FlaskConical,
  Archive,
  BookOpen,
  PanelLeftClose,
  LogOut,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Maximize,
  StepForward,
  SlidersHorizontal,
  Sun, Moon,
} from "lucide-react";
import Login, { Logo } from "./Login";
import LearningChart from './LearningChart';
import Network from "./Network";
import * as E from "./engine";
import { get, put } from "./store";
import Extra from "./Extra";
import "./style.css";
import './observatory.css';
import './themes.css';
import {RiskReadout,NeuronReadout} from './Readouts';
const names = [
    "Simulador antifraude",
    "Cola de verificación",
    "Historial de datos",
    "Arquitectura",
    "Entrenamiento",
    "Evaluación",
    "Registro de modelos",
    "Guía interactiva",
  ],
  icons = [
    ScanLine,
    Inbox,
    Database,
    Layers3,
    Activity,
    ChartNoAxesCombined,
    Archive,
    BookOpen,
  ];
const dcfg = { epochs: 30, batch: 32, lr: 0.001, weighted: true };
export function Slider({ label, value, set, min, max, step = 1, unit = "" }) {
  return (
    <label className="slider">
      <span>
        {label}
        <span>
          <input
            aria-label={label}
            type="number"
            {...{ min, max, step }}
            value={value}
            onChange={(e) => set(Math.min(max, Math.max(min, +e.target.value)))}
          />
          {unit}
        </span>
      </span>
      <input
        aria-label={`Ajustar ${label}`}
        type="range"
        {...{ min, max, step }}
        value={value}
        onChange={(e) => set(+e.target.value)}
      />
    </label>
  );
}
export function Graph({ data, keys }) {
  let colors = ["#2ed6ed", "#efbb6b", "#e295ab", "#7ddab6"],
    vals = data.flatMap((a) => keys.map((k) => a[k] ?? 0)),
    hi = Math.max(1, ...vals);
  return (
    <div>
      <svg
        className="chart"
        viewBox="0 0 600 120"
        preserveAspectRatio="none"
        role="img"
        aria-label="Evolución de las métricas por época"
      >
        {[10, 60, 110].map((y) => (
          <path key={y} d={`M0 ${y}H600`} stroke="#253748" />
        ))}
        {keys.map((k, i) => (
          <polyline
            key={k}
            points={data
              .map(
                (r, j) =>
                  `${(j * 598) / Math.max(data.length - 1, 1)},${110 - (100 * (r[k] ?? 0)) / hi}`,
              )
              .join(" ")}
            fill="none"
            stroke={colors[i]}
            strokeWidth="2"
          />
        ))}
      </svg>
      <div className="legend">
        {keys.map((k, i) => (
          <span key={k} style={{ color: colors[i] }}>
            {
              {
                loss: "Pérdida",
                val_loss: "Pérdida de validación",
                acc: "Exactitud",
                val_acc: "Exactitud de validación",
              }[k]
            }
            : {data.at(-1)?.[k]?.toFixed(3) ?? "—"}
          </span>
        ))}
      </div>
    </div>
  );
}
function App() {
  const [theme,setTheme]=useState(()=>get('theme','dark')==='light'?'light':'dark');
  function toggleTheme(){const next=theme==='dark'?'light':'dark';setTheme(next);put('theme',next)}
  let [session, S] = useState(get("session", null)),
    [page, P] = useState(0),
    [small, Q] = useState(false),
    [msg, M] = useState(""),
    [loading, L] = useState(true),
    [active, A] = useState(null),
    [activeId, AI] = useState(get("active", "demo")),
    [versions, V] = useState(get("versions", [])),
    [dataset, D] = useState(() => get("dataset", { seed: 1107, rows: null })),
    [arch, H] = useState(get("arch", [12, 6])),
    [cfg, C] = useState(get("cfg", dcfg)),
    [draft, DF] = useState(null),
    [history, U] = useState([]),
    [running, R] = useState(false),
    [paused, PA] = useState(false),
    [elapsed, EL] = useState(0),
    [draftWs, DW] = useState([]),
    ctrl = useRef({}),
    [input, I] = useState(E.scenarios["Transferencia habitual"]),
    [scenario, SC] = useState("Transferencia habitual"),
    [output, O] = useState(null),
    [ops, OP] = useState(get("ops", [])),
    [th, TH] = useState(get("thresholds", [30, 70])),
    [motion, MO] = useState(
      get("motion", !matchMedia("(prefers-reduced-motion: reduce)").matches),
    ),
    [sel, SE] = useState(null),
    [reset, RE] = useState(0),
    [stage, ST] = useState(null),
    [progress, PR] = useState(-1),
    [compare, CO] = useState(null),
    board = useRef(),
    timer = useRef();
  const rows = useMemo(
      () => dataset.rows ?? E.generate(dataset.seed),
      [dataset],
    ),
    sets = useMemo(() => E.split(rows, dataset.seed), [rows]),
    ws = useMemo(() => (active ? E.weights(active) : []), [active]),
    ns = [5, ...ws.map((l) => l.b.length)],
    modelName =
      versions.find((v) => v.id === activeId)?.name ?? "Kuntur · Demo 1.0",
    ref = useMemo(
      () =>
        versions.find((v) => v.id === activeId)?.ref ??
        E.refValues(E.split(E.generate())[0]),
      [activeId, versions],
    ),
    demoActs = useMemo(
      () =>
        active
          ? E.predict(active, E.scenarios["Transferencia habitual"]).acts
          : null,
      [active],
    );
  useEffect(() => {
    (async () => {
      try {
        await E.ready();
        if (activeId !== "demo") {
          try {
            A(await E.tf.loadLayersModel("indexeddb://kuntur-" + activeId));
            return;
          } catch {
            AI("demo");
            put("active", "demo");
            M("No se encontró el modelo guardado. Se ha recuperado la demo.");
          }
        }
        try {
          A(await E.loadDemo());
        } catch {
          let m = E.create();
          await E.train(m, E.split(E.generate()), dcfg, {}, (e) =>
            M(`Preparando demo: época ${e}/30`),
          );
          A(m);
          M("");
        }
      } catch (e) {
        M("No se pudo preparar TensorFlow.js: " + e.message);
      } finally {
        L(false);
      }
    })();
    let err = () =>
      M(
        "Almacenamiento local no disponible o lleno. Los cambios solo se conservan en esta sesión.",
      );
    window.addEventListener("storage-error", err);
    return () => window.removeEventListener("storage-error", err);
  }, []);
  useEffect(() => () => E.release(active), [active]);
  useEffect(() => () => E.release(draft), [draft]);
  useEffect(() => {
    put("arch", arch);
    put("cfg", cfg);
    put("thresholds", th);
    put("ops", ops);
    put("versions", versions);
    put("motion", motion);
  }, [arch, cfg, th, ops, versions, motion]);
  useEffect(() => {
    if (progress < 0 || !motion) return;
    timer.current = setTimeout(
      () => PR(progress >= ns.length - 2 ? -1 : progress + 1),
      380,
    );
    return () => clearTimeout(timer.current);
  }, [progress, motion]);
  const goto = (i) => {
      P(i);
      SE(null);
      ST(null);
      window.scrollTo(0, 0);
    },
    enter = (name) => {
      put("session", name);
      S(name);
    },
    changeArch = (a) => {
      if (E.validArch(a)) {
        H(a);
        DF(null);
        DW([]);
        U([]);
        SE(null);
      }
    },
    changeData = (d) => {
      if (running) return;
      D(d);
      put("dataset", d);
      DF(null);
      DW([]);
      U([]);
    },
    activate = (m, id) => {
      A(m);
      AI(id);
      put("active", id);
      O(null);
      CO(null);
      SE(null);
    },
    analyze = () => {
      let p = E.predict(active, input),
        f = input.map(
          (_, i) =>
            p.risk -
            E.predict(
              active,
              input.map((v, j) => (j === i ? ref[i] : v)),
            ).risk,
        ),
        op = {
          ...p,
          id: "SIM-" + crypto.randomUUID().slice(0, 8),
          date: new Date().toISOString(),
          x: [...input],
          f,
          model: modelName,
          modelId: activeId,
          decision: E.decision(p.risk, ...th),
          weights:
            E.decision(p.risk, ...th) === "Verificación adicional"
              ? ws
              : undefined,
          state: "Pendiente",
        };
      O(op);
      OP((a) => [op, ...a]);
      SE(null);
      ST(null);
      PR(motion ? 0 : -1);
    },
    run = async () => {
      if (running) return;
      let m = E.create(arch, cfg.lr);
      DF(m);
      DW(E.weights(m));
      R(true);
      PA(false);
      U([]);
      EL(0);
      ctrl.current = {};
      m.trainingConfig = { ...cfg };
      let start = performance.now();
      try {
        await E.train(m, sets, cfg, ctrl.current, (e, l) => {
          U((a) => [...a, { ...l, epoch: e }]);
          DW(E.weights(m));
          EL((performance.now() - start) / 1000);
        });
        M(
          ctrl.current.cancel
            ? "Entrenamiento cancelado. Se conservan los pesos alcanzados."
            : "Entrenamiento finalizado. Evalúa y registra esta versión.",
        );
      } catch (e) {
        M("Error de entrenamiento: " + e.message);
      } finally {
        R(false);
        PA(false);
      }
    };
  const ctx = {
    rows,
    sets,
    dataset,
    changeData,
    active,
    activeId,
    activate,
    modelName,
    versions,
    V,
    draft,
    cfg: draft?.trainingConfig ?? cfg,
    arch,
    history,
    ops,
    OP,
    th,
    TH,
    M,
    goto,
    running,
  };
  let pick = (l, i) => SE(sel?.[0] === l && sel?.[1] === i ? null : [l, i]);
  function inspector(w, act) {
    if (!sel) return null;
    return <NeuronReadout key={sel.join(':')} selection={sel} weights={w} acts={act}/>;
  }
  if (!session)
    return (
      <>
        <Login {...{ enter, ws, loading }} acts={demoActs} />
        {!loading && !active && msg && (
          <div className="toast" onClick={() => M("")}>
            {msg}
          </div>
        )}
      </>
    );
  return (
    <div data-theme={theme} className={"shell " + (small ? "collapsed" : "")}>
      <aside>
        <Logo />
        <button
          className="collapse"
          title="Contraer o expandir navegación"
          onClick={() => Q(!small)}
        >
          <PanelLeftClose size={16} />
        </button>
        <nav>
          {names.map((n, i) => {
            let Icon = icons[i];
            return (
              <React.Fragment key={n}>
                {[0, 2, 7].includes(i) && (
                  <small>
                    {i === 0
                      ? "OPERACIONES"
                      : i === 2
                        ? "LABORATORIO DE IA"
                        : "APRENDIZAJE"}
                  </small>
                )}
                <button
                  className={page === i ? "nav-active" : ""}
                  title={n}
                  onClick={() => goto(i)}
                >
                  <Icon size={17} />
                  <span>{n}</span>
                </button>
              </React.Fragment>
            );
          })}
        </nav>
        <div className="account">
          <span className="avatar">{session.slice(0, 1).toUpperCase()}</span>
          <span>
            {session}
            <small>Sesión local</small>
          </span>
          <button
            className="bare"
            title="Cerrar sesión"
            onClick={() => {
              if (running) {
                M("Cancela el entrenamiento antes de cerrar sesión.");
                return;
              }
              S(null);
              put("session", null);
            }}
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      <div className="work">
        <header className="bar">
          <span>
            Laboratorio <ChevronRight size={13} /> {names[page]}
          </span>
          <div className="bar-tools"><span className="status">
            <i className="dot mint" /> Modelo activo: {modelName}
          </span><button className="theme-toggle" onClick={toggleTheme} aria-label="Modo claro" aria-pressed={theme==='light'} title={theme==='dark'?'Cambiar a modo claro':'Cambiar a modo oscuro'}>{theme==='dark'?<Sun size={17}/>:<Moon size={17}/>}</button></div>
        </header>
        <main className="module">
          <div className="eyebrow">
            <i />
            {page < 2
              ? "CENTRO DE OPERACIONES"
              : page === 7
                ? "AULA INTERACTIVA"
                : "LABORATORIO DE IA"}
          </div>
          <h1>{names[page]}</h1>
          <p className="subtitle">
            {
              [
                "Explora el recorrido de una transferencia a través de la red neuronal.",
                "Revisa las transferencias que requieren una decisión humana.",
                "Explora el historial sintético utilizado para aprender y evaluar.",
                "Diseña las capas que transforman las señales de entrada.",
                "Observa cómo cambian los pesos de la red en cada época.",
                "Mide la capacidad del modelo sobre operaciones reservadas.",
                "Gestiona las versiones del laboratorio y el modelo en producción simulada.",
                "Experimenta con una neurona y descubre cómo aprende.",
              ][page]
            }
          </p>
          {loading ? (
            <p>Preparando motor neuronal…</p>
          ) : page === 0 ? (
            <>
              <div className="simulation">
                <div className="panel viewport" ref={board}>
                  <div className="panel-head">
                    <strong>
                      <FlaskConical size={17} /> Visualización neuronal
                    </strong>
                    <span className="badge">EN VIVO</span>
                  </div>
                  <div className="network">
                    <Network
                      {...{ ns, ws, sel, reset }}
                      acts={output?.acts ?? demoActs}
                      paused={!motion}
                      flow={progress >= 0 || stage != null}
                      stage={stage ?? (progress >= 0 ? progress : null)}
                      onPick={pick}
                    />
                  </div>
                  <div className="net-caption">
                    {ns.map((n, i) => (
                      <span key={i}>
                        {i === 0
                          ? "ENTRADA"
                          : i === ns.length - 1
                            ? "SALIDA"
                            : "OCULTA " + i}{" "}
                        · {n}
                      </span>
                    ))}
                  </div>
                  <div className="toolbar">
                    <span className="mono">{ns.join(" → ")}</span>
                    <select
                      className="neuron-picker"
                      aria-label="Inspeccionar neurona"
                      value={sel?.join(":") ?? ""}
                      onChange={(e) =>
                        SE(
                          e.target.value
                            ? e.target.value.split(":").map(Number)
                            : null,
                        )
                      }
                    >
                      <option value="">Inspeccionar neurona</option>
                      {ns.flatMap((n, l) =>
                        Array.from({ length: n }, (_, i) => (
                          <option key={`${l}:${i}`} value={`${l}:${i}`}>
                            Capa {l} · neurona {i + 1}
                          </option>
                        )),
                      )}
                    </select>
                    {[
                      [
                        motion ? Pause : Play,
                        "Pausar o reproducir",
                        () => MO(!motion),
                      ],
                      [
                        StepForward,
                        "Avanzar una capa",
                        () =>
                          ST((s) =>
                            s == null ? 0 : (s + 1) % (ns.length - 1),
                          ),
                      ],
                      [RotateCcw, "Reiniciar cámara", () => RE(reset + 1)],
                      [
                        Maximize,
                        "Pantalla completa",
                        () =>
                          document.fullscreenElement
                            ? document.exitFullscreen()
                            : board.current
                                .requestFullscreen()
                                .catch(() =>
                                  M("Pantalla completa no disponible."),
                                ),
                      ],
                    ].map(([Icon, label, fn]) => (
                      <button
                        key={label}
                        title={label}
                        aria-label={label}
                        onClick={fn}
                      >
                        <Icon size={15} />
                      </button>
                    ))}
                  </div>
                  {stage != null && (
                    <small>
                      Recorrido conceptual · capa {stage} → {stage + 1}
                    </small>
                  )}
                  {inspector(ws, output?.acts ?? demoActs)}
                </div>
                <div className="panel">
                  <h3>
                    <SlidersHorizontal size={18} /> Simular transferencia
                  </h3>
                  <label>
                    Escenario
                    <select
                      value={scenario}
                      onChange={(e) => {
                        SC(e.target.value);
                        I(E.scenarios[e.target.value]);
                      }}
                    >
                      {Object.keys(E.scenarios).map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                      {scenario === "Personalizado" && (
                        <option>Personalizado</option>
                      )}
                    </select>
                  </label>
                  {E.fields.map((f, i) => (
                    <Slider
                      key={f}
                      label={f}
                      min={E.ranges[i][0]}
                      max={E.ranges[i][1]}
                      step={i ? 1 : 0.1}
                      unit={E.units[i]}
                      value={input[i]}
                      set={(v) => {
                        SC("Personalizado");
                        I(input.map((x, j) => (i === j ? v : x)));
                      }}
                    />
                  ))}
                  <button
                    className="primary"
                    onClick={analyze}
                    disabled={!active || (progress >= 0 && motion)}
                  >
                    <Activity size={16} /> Analizar transferencia
                  </button>
                </div>
              </div>
              <div className="panel">
                <h3>Resultado del análisis</h3>
                {output && !(progress >= 0 && motion) ? (
                  <>
                    <RiskReadout key={output.id} output={output}/>
                    <p>
                      Estimación educativa del riesgo; no es una probabilidad
                      calibrada.
                    </p>
                    <div className="legend">
                      {output.f.map((v, i) => (
                        <span key={i}>
                          {E.fields[i]}: {v >= 0 ? "+" : ""}
                          {v.toFixed(1)} pp
                        </span>
                      ))}
                    </div>
                    <small>
                      Sensibilidad respecto a la mediana de entrenamiento; no
                      implica causalidad.
                    </small>
                    <p>
                      <button onClick={() => CO(output)}>
                        Fijar para comparar
                      </button>
                    </p>
                    {compare && (
                      <p>
                        Referencia {compare.id}: {compare.risk.toFixed(2)} % ·
                        Diferencia: {(output.risk - compare.risk).toFixed(2)}{" "}
                        pp. Cambio medio absoluto de activación por capa:{" "}
                        {output.acts
                          .map((a, l) =>
                            (
                              a.reduce(
                                (s, v, i) =>
                                  s + Math.abs(v - compare.acts[l][i]),
                                0,
                              ) / a.length
                            ).toFixed(3),
                          )
                          .join(" / ")}
                        .
                      </p>
                    )}
                  </>
                ) : (
                  <p>
                    {progress >= 0
                      ? "Propagación conceptual en curso…"
                      : "Analiza una transferencia para ver su riesgo, decisión y factores explicativos."}
                  </p>
                )}
                <details>
                  <summary>Umbrales operativos</summary>
                  <Slider
                    label="Aprobar por debajo de"
                    value={th[0]}
                    set={(v) => TH([v, th[1]])}
                    min={0}
                    max={th[1] - 1}
                    unit="%"
                  />
                  <Slider
                    label="Bloquear por encima de"
                    value={th[1]}
                    set={(v) => TH([th[0], v])}
                    min={th[0] + 1}
                    max={100}
                    unit="%"
                  />
                </details>
                <details>
                  <summary>
                    Historial local de simulaciones · {ops.length}
                  </summary>
                  <div className="examples">
                    {ops.length ? (
                      ops.map((o) => (
                        <p key={o.id}>
                          {o.id} · {new Date(o.date).toLocaleString("es-PE")} ·{" "}
                          {o.model} · {o.risk.toFixed(2)} % · {o.decision}
                        </p>
                      ))
                    ) : (
                      <p>Aún no hay análisis registrados.</p>
                    )}
                  </div>
                </details>
              </div>
            </>
          ) : page === 3 ? (
            <div className="panel">
              <h3>Diseño de red · {draft ? "entrenada" : "sin entrenar"}</h3>
              <div className="technical">
                <Network
                  ns={[5, ...arch, 1]}
                  ws={draftWs}
                  technical
                  onPick={pick}
                  sel={sel}
                />
              </div>
              {inspector(draftWs, null)}
              <p>
                Entrada: 5 variables normalizadas →{" "}
                {arch.map((n) => `${n} ReLU`).join(" → ")} → 1 sigmoide
              </p>
              <p>
                {arch.length + 2} capas · {arch.reduce((s, n) => s + n, 6)}{" "}
                neuronas · {E.params([5, ...arch, 1])} parámetros entrenables
              </p>
              <fieldset className="arch-controls" disabled={running}>
                {arch.map((v, i) => (
                  <Slider
                    key={i}
                    label={`Neuronas · capa oculta ${i + 1}`}
                    min={2}
                    max={16}
                    value={v}
                    set={(n) =>
                      changeArch(arch.map((a, j) => (i === j ? n : a)))
                    }
                  />
                ))}
                <div className="actions">
                  <button
                    disabled={arch.length === 3}
                    onClick={() => changeArch([...arch, 4])}
                  >
                    Añadir capa
                  </button>
                  <button
                    disabled={arch.length === 1}
                    onClick={() => changeArch(arch.slice(0, -1))}
                  >
                    Eliminar capa
                  </button>
                </div>
              </fieldset>
              <button className="primary" onClick={() => goto(4)}>
                Guardar arquitectura e ir a entrenamiento
              </button>
            </div>
          ) : page === 4 ? (
            <div className="training">
              <div className="panel">
                <h3>Configuración de aprendizaje</h3>
                <fieldset disabled={running}>
                  {[
                    ["epochs", "Épocas", 1, 150, 1],
                    ["batch", "Tamaño de lote", 4, 256, 1],
                    ["lr", "Tasa de aprendizaje", 0.0001, 0.05, 0.0001],
                  ].map(([k, n, min, max, step]) => (
                    <Slider
                      key={k}
                      label={n}
                      {...{ min, max, step }}
                      value={cfg[k]}
                      set={(v) => C({ ...cfg, [k]: v })}
                    />
                  ))}
                  <label>
                    <input
                      type="checkbox"
                      checked={cfg.weighted}
                      onChange={(e) =>
                        C({ ...cfg, weighted: e.target.checked })
                      }
                    />{" "}
                    Ponderar clase minoritaria
                  </label>
                </fieldset>
                <p>
                  Dar más peso al fraude puede mejorar la sensibilidad y
                  aumentar las falsas alarmas. Cambia la escala del riesgo.
                </p>
                <div className="actions">
                  <button className="primary" disabled={running} onClick={run}>
                    Iniciar entrenamiento
                  </button>
                  {running && (
                    <>
                      <button
                        onClick={() => {
                          ctrl.current.pause = !paused;
                          PA(!paused);
                        }}
                      >
                        {paused ? "Continuar" : "Pausar"}
                      </button>
                      <button
                        onClick={() => {
                          ctrl.current.cancel = true;
                          ctrl.current.pause = false;
                        }}
                      >
                        Cancelar
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className="panel">
                <h3>Aprendizaje en vivo</h3>
                <div className="epoch-strip"><span className="badge">{running?(paused?'EN PAUSA':'ENTRENANDO'):history.length?'EN REPOSO':'LISTA PARA ENTRENAR'}</span><b>Época {history.length} / {draft?.trainingConfig?.epochs??cfg.epochs}</b><small>{elapsed.toFixed(1)} s</small><progress aria-label="Progreso de entrenamiento" value={history.length} max={draft?.trainingConfig?.epochs??cfg.epochs}/></div>
                <div className="trainnet">
                  <Network
                    ns={[5, ...arch, 1]}
                    ws={draftWs}
                    flow={running}
                    reverse
                    paused={!motion || paused}
                  />
                </div>
                <small>
                  Pulsos inversos: representación conceptual de
                  retropropagación.
                </small>
                <div className="learning-plots"><LearningChart data={history}/><LearningChart data={history} accuracy/></div>
                <p>
                  Una época recorre todo el conjunto de entrenamiento. Adam
                  ajusta pesos siguiendo el gradiente para reducir la entropía
                  cruzada. Si la pérdida de validación sube mientras baja la de
                  entrenamiento, puede haber sobreajuste.
                </p>
              </div>
            </div>
          ) : (
            <Extra page={page} ctx={ctx} />
          )}
        </main>
      </div>
      {msg && (
        <button className="toast" onClick={() => M("")}>
          {msg}　×
        </button>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
