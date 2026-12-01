import React, { useState } from "react";
import {
  ArrowRight,
  ShieldCheck,
  FlaskConical,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  Orbit,
  Activity,
  ScanLine,
  Layers3,
  Network as Nodes,
} from "lucide-react";
import Network from "./Network";
import Starfield from './Starfield';
import { get, put } from "./store";
export function Logo() {
  return (
    <div className="brand">
      <svg width="43" height="40" viewBox="0 0 48 42" aria-hidden="true">
        <path
          fill="#49ddf6"
          d="M1 5l18 8 5 10 6-11 17-8-8 13-10 4-5 13-7-13-9-5z"
        />
        <path fill="#108bb8" d="M3 12l13 7 5 10-10-7zM32 20l10-5-7 9-8 4z" />
        <path fill="#f3c678" d="M20 10l5-3 6 2-4 3-3 7z" />
      </svg>
      <div>
        Kuntur <b>Neural</b>
        <small>KUNTUR BANK</small>
      </div>
    </div>
  );
}
async function digest(pass, salt) {
  let key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pass),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  let buf = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: new TextEncoder().encode(salt),
      iterations: 120000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return Array.from(new Uint8Array(buf)).join(".");
}
export default function Login({ enter, ws, acts, loading }) {
  let [reg, R] = useState(false),
    [visible, V] = useState(false),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  async function submit(e) {
    e.preventDefault();
    let f = new FormData(e.currentTarget),
      mail = f.get("email").trim().toLowerCase(),
      p = f.get("pass"),
      all = get("accounts", {});
    B(true);
    try {
      if (reg) {
        if (all[mail]) throw Error("Este correo ya está registrado.");
        let salt = crypto.randomUUID();
        all[mail] = {
          salt,
          hash: await digest(p, salt),
          name: f.get("name").trim(),
        };
        if (!put("accounts", all))
          throw Error("No hay espacio para guardar la cuenta.");
      } else if (
        !all[mail] ||
        (await digest(p, all[mail].salt)) !== all[mail].hash
      )
        throw Error("El correo o la contraseña no coinciden.");
      enter(all[mail].name);
    } catch (err) {
      E(err.message);
    } finally {
      B(false);
    }
  }
  return (
    <div className="access">
      <Starfield />
      <header className="access-head">
        <Logo />
        <span className="head-label">
          <span className="dot mint" /> ESTACIÓN EN LÍNEA
        </span>
      </header>
      <main className="access-main">
        <section className="hero">
          <div className="eyebrow">
            <i /> OBSERVATORIO DE INTELIGENCIA ARTIFICIAL
          </div>
          <h1>
            Laboratorio <em>neural</em><span>.</span>
          </h1>
          <p>
            Sigue cada señal, desde una transferencia digital hasta la decisión de una red antifraude.
          </p>
          <div className="hero-view">
            <div className="view-title">
              <span className="dot" /> TELEMETRÍA NEURONAL <span className="scope-tag">FIG. 01 / VISTA ESPACIAL</span>
            </div>
            <div className="hero-net">
               <Network
                integrated ns={ws.length?[5,...ws.map(v=>v.b.length)]:[5,12,6,1]}
                ws={ws}
                acts={acts}
                paused={matchMedia("(prefers-reduced-motion: reduce)").matches}
              />
            </div>
            <div className="net-caption">
              {(ws.length?[5,...ws.map(v=>v.b.length)]:[5,12,6,1]).map((v,i,a)=>i===0?'ENTRADA':i===a.length-1?'SALIDA':'OCULTA 0'+i).map((a, i) => (
                <span key={a}>
                  <i />
                  {a}
                </span>
              ))}
            </div>
          </div>
          <div className="specs">
            {[
              [Layers3, "Arquitectura", (ws.length?[5,...ws.map(v=>v.b.length)]:[5,12,6,1]).join(' → ')],
              [Nodes, "Motor neuronal", "TensorFlow.js"],
              [Activity, "Procesamiento", "100 % local"],
            ].map(([Icon, label, val]) => (
              <div key={label}>
                <Icon size={18} />
                <section>
                  <small>{label}</small>
                  <strong>{val}</strong>
                </section>
              </div>
            ))}
          </div>
        </section>
        <section className="access-card">
          <div className="card-top">
            <div className="iconbox">
              <Orbit size={27} />
            </div>
            <span className="tiny mono">
              KN / TERMINAL 01
            </span>
          </div>
          <div className="eyebrow gray">IDENTIFICACIÓN DE ANALISTA</div>
          <h2>{reg ? "Crear una cuenta" : "Acceso al laboratorio"}</h2>
          <p>
            {reg
              ? "Registra tu perfil local de analista."
              : "Accede a tu espacio de experimentación."}
          </p>
          <form onSubmit={submit}>
            {reg && (
              <label>
                Nombre de analista
                <input
                  name="name"
                  required
                  placeholder="Tu nombre"
                  maxLength={40}
                />
              </label>
            )}
            <label>
              Correo electrónico
              <div className="inputicon">
                <Mail size={17} />
                <input
                  name="email"
                  type="email"
                  placeholder="analista@ejemplo.com"
                  required
                  autoComplete="email"
                />
              </div>
            </label>
            <label>
              Contraseña
              <div className="inputicon">
                <LockKeyhole size={17} />
                <input
                  name="pass"
                  type={visible ? "text" : "password"}
                  placeholder="Ingresa tu contraseña"
                  autoComplete={reg ? "new-password" : "current-password"}
                  minLength={reg ? 8 : 1}
                  required
                />
                <button
                  type="button"
                  className="bare"
                  aria-label="Mostrar u ocultar contraseña"
                  onClick={() => V(!visible)}
                >
                  {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>
            {error && (
              <small role="alert" className="error">
                {error}
              </small>
            )}
            <button className="primary" disabled={busy || loading}>
              {reg ? "Registrar cuenta" : "Iniciar sesión"}
              <ArrowRight size={17} />
            </button>
          </form>
          <div className="separator">o continúa sin cuenta</div>
          <button
            className="demo"
            disabled={loading}
            onClick={() => enter("Analista demo")}
          >
            <FlaskConical size={17} />
            {loading ? "Preparando modelo…" : "Explorar la demo"}
            <ArrowRight size={16} />
          </button>
          <div className="register">
            {reg ? "¿Ya tienes cuenta?" : "¿Primera vez aquí?"}{" "}
            <button
              className="textbtn"
              onClick={() => {
                R(!reg);
                E("");
              }}
            >
              {reg ? "Inicia sesión" : "Regístrate"}
            </button>
          </div>
        </section>
      </main>
      <footer className="access-foot">
        <span>
          <ShieldCheck size={16} /> Simulación académica · Sin datos bancarios
          reales
        </span>
        <span className="mono">
          ML / DEEP LEARNING <b> / </b> SEMANA 11
        </span>
      </footer>
    </div>
  );
}
