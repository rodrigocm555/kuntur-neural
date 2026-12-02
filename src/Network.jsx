import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, Component } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { rng } from "./engine";
function layout(ns) {
  return ns.map((n, l) =>
    Array.from({ length: n }, (_, i) => {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5,
        angle = i * 2.4;
      return new T.Vector3(
        -3.7 +
          (7.4 * l) / (ns.length - 1) +
          (l && n > 6 ? 0.16 * Math.cos(angle) : 0),
        -t * (l === 0 ? 2.6 : l === 1 ? 3.5 : 2.8),
        Math.sin(angle) * 0.38,
      );
    }),
  );
}
const hue = (l, last) =>
  l === last ? "#ffce70" : l === last - 1 ? "#8ae6f7" : "#20d9ff";
function rgb(c) {
  return new T.Color(c);
}
// Atlas procedural compartido por todo el fondo. No se recalcula al entrenar.
function deepSpace() {
  const c=document.createElement('canvas');c.width=1024;c.height=640;
  const g=c.getContext('2d'),r=rng(308);
  g.fillStyle='#03070e';g.fillRect(0,0,c.width,c.height);
  for(let i=0;i<135;i++){
    const u=r(),x=1024*u,y=455-230*u+80*Math.sin(u*6)+(r()+r()-1)*155;
    const rad=22+r()*116,grad=g.createRadialGradient(x,y,0,x,y,rad);
    grad.addColorStop(0,i%7?'rgba(25,85,119,.095)':'rgba(110,85,64,.09)');grad.addColorStop(1,'transparent');
    g.fillStyle=grad;g.fillRect(x-rad,y-rad,rad*2,rad*2);
  }
  for(let i=0;i<920;i++){
    g.fillStyle=i%13?`rgba(167,204,228,${.14+r()*.6})`:'rgba(237,205,152,.56)';
    const s=.4+r()*.85;g.fillRect(r()*1024,r()*640,s,s);
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return map;
}
function Scene({
  pts,
  ws,
  acts,
  onPick,
  sel,
  paused,
  flow,
  reverse,
  stage,
  reset,
  integrated,
}) {
  let { camera, gl, size } = useThree(),
    clock = useRef(0),
    pulses = useRef(),
    control = useRef(),
    perf = useRef(0);
  const scene = useThree((s) => s.scene),
    composer = useRef(null);
  useEffect(() => {
    if (integrated || !gl.extensions.has("EXT_color_buffer_float")) return;
    let cp = new EffectComposer(gl),
      glow = new UnrealBloomPass(
        new T.Vector2(size.width, size.height),
        0.23,
        0.45,
        0.57,
      ),
      out = new OutputPass();
    cp.setSize(size.width, size.height);
    cp.addPass(new RenderPass(scene, camera));
    cp.addPass(glow);
    cp.addPass(out);
    composer.current = cp;
    return () => {
      composer.current = null;
      glow.dispose();
      out.dispose();
      cp.dispose();
    };
  }, [gl, scene, camera, size.width, size.height, integrated]);
  useFrame(() => {
    if (composer.current && perf.current < 12) composer.current.render();
    else gl.render(scene, camera);
  }, 1);
  useLayoutEffect(() => {
    let c = new OrbitControls(camera, gl.domElement);
    c.enablePan = false;
    c.enableDamping = true;
    c.minPolarAngle = 0.8;
    c.maxPolarAngle = 2.3;
    c.minAzimuthAngle = -0.9;
    c.maxAzimuthAngle = 0.9;
    control.current = c;
    return () => c.dispose();
  }, [camera, gl]);
  const bounds=useMemo(()=>new T.Box3().setFromPoints(pts.flat()).expandByScalar(.34),[pts]);
  const lastFit=useRef(null);
  useLayoutEffect(()=>{
    if(size.width<1||size.height<1)return;
    let c=control.current,old=lastFit.current,home=!old||old.reset!==reset||old.bounds!==bounds;
    const extent=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
    const fit=Math.min(size.width/(extent.x*1.09),size.height/(extent.y*1.07));
    const relative=home?1:camera.zoom/old.fit;
    c.minZoom=fit*.65;c.maxZoom=fit*2.5;
    Object.assign(camera,{left:-size.width/2,right:size.width/2,top:size.height/2,bottom:-size.height/2,zoom:fit*relative});
    if(home){c.target.copy(center);camera.position.copy(center).add(new T.Vector3(.32,.18,12))}
    camera.updateProjectionMatrix();c.update();camera.updateMatrixWorld();
    lastFit.current={bounds,fit,reset};
    // Fracción real del visor ocupada por los centros proyectados, tras aplicar controles.
    const ndc=new T.Box3().setFromPoints(pts.flat().map(p=>p.clone().project(camera)));
    gl.domElement.dataset.projectedSpan=[(ndc.max.x-ndc.min.x)/2,(ndc.max.y-ndc.min.y)/2].map(v=>v.toFixed(3)).join(',');
  },[camera,gl,bounds,pts,reset,size.width,size.height]);
  useLayoutEffect(()=>{gl.setClearColor(integrated?0:0x040911,integrated?0:1)},[integrated,gl]);
  useLayoutEffect(()=>{if(integrated)return;const map=deepSpace();scene.background=map;return()=>{scene.background=null;map.dispose()}},[scene,integrated]);
  const data = useMemo(() => {
    let r = rng(410),
      pos = [],
      col = [],
      particles = [],
      pc = [],
      curves = [];
    const dot = (p, c) => {
      particles.push(p.x, p.y, p.z);
      pc.push(c.r, c.g, c.b);
    };
    const line = (curve, color, strength) => {
      let a = curve.getPoint(0);
      for (let j = 1; j <= 24; j++) {
        let b = curve.getPoint(j / 24);
        pos.push(...a.toArray(), ...b.toArray());
        let k = strength * (0.7 + 0.3 * Math.sin((Math.PI * j) / 24));
        col.push(
          color.r * k,
          color.g * k,
          color.b * k,
          color.r * k,
          color.g * k,
          color.b * k,
        );
        a = b;
      }
    };
    pts.slice(1).forEach((layer, k) =>
      pts[k].forEach((a, i) =>
        layer.forEach((b, j) => {
          let w = ws[k]?.w[i][j] ?? 0,
            last = k === pts.length - 2,
            c = rgb(
              last
                ? w < 0
                  ? "#e1a997"
                  : "#ffc875"
                : w < 0
                  ? "#9b7e9c"
                  : k
                    ? "#76dbff"
                    : "#06aeff",
            ),
            picked =
              sel &&
              ((sel[0] === k && sel[1] === i) ||
                (sel[0] === k + 1 && sel[1] === j));
          for (let h = 0; h < 3; h++) {
            let dy = (r() - 0.5) * (0.12 + 0.38 * Math.min(1, Math.abs(w))),
              dz = (r() - 0.5) * 0.52,
              dx = b.x - a.x;
            let curve = new T.CubicBezierCurve3(
              a,
              new T.Vector3(a.x + dx * 0.48, a.y + dy, a.z + dz),
              new T.Vector3(b.x - dx * 0.48, b.y - dy, b.z - dz),
              b,
            );
            line(
              curve,
              c,
              (picked ? 1.3 : sel ? 0.13 : w < 0 ? 0.19 : 0.38) *
                (0.3 + Math.min(1, Math.abs(w))),
            );
            if (h === 0) {
              curves.push({ curve, k, i, j });
              for (let v = 0; v < 8; v++)
                dot(
                  curve.getPoint(r()),
                  c.clone().multiplyScalar(0.25 + r() * 0.75),
                );
            }
          }
        }),
      ),
    );
    // Microcristales superficiales: un solo lote de partículas para toda la red.
    pts.forEach((layer, l) =>
      layer.forEach((p) => {
        const last = pts.length - 1,
          rad = l === last ? 0.17 : l === 0 ? 0.09 : 0.105;
        for (let n = 0; n < 76; n++) {
          let z = r() * 2 - 1,
            ph = r() * Math.PI * 2,
            rr = Math.sqrt(1 - z * z) * rad;
          dot(
            new T.Vector3(
              p.x + rr * Math.cos(ph),
              p.y + rr * Math.sin(ph),
              p.z + z * rad,
            ),
            rgb(hue(l, last))
              .lerp(rgb("#ffffff"), r() * 0.65)
              .multiplyScalar(0.3 + r() * 1.3),
          );
        }
      }),
    );
    for (let end of [0, pts.length - 1])
      for (let a of pts[end])
        for (let n = 0; n < (end ? 14 : 6); n++) {
          let s = end ? 1 : -1,
            b = new T.Vector3(
              a.x + 1.7 * s,
              a.y + (0.5 - r()) * 0.65,
              a.z + (0.5 - r()) * 0.6,
            ),
            c = rgb(end ? "#ffc465" : "#159ee0");
          let curve = new T.CubicBezierCurve3(
            a,
            a.clone().add(new T.Vector3(0.65 * s, 0.1, 0)),
            b.clone().add(new T.Vector3(-0.5 * s, -0.2, 0)),
            b,
          );
          line(curve, c, 0.1 + r() * 0.22);
          for (let q = 0; q < 5; q++)
            dot(curve.getPoint(r()), c.clone().multiplyScalar(r()));
        }
    for (let i = 0; i < 260; i++)
      dot(
        new T.Vector3((r() - 0.5) * 12, (r() - 0.5) * 6, -2 - r() * 2),
        rgb(i % 8 ? "#3393ac" : "#d5bd78").multiplyScalar(0.1 + r() * 0.5),
      );
    return {
      pos: new Float32Array(pos),
      col: new Float32Array(col),
      particles: new Float32Array(particles),
      pc: new Float32Array(pc),
      curves,
    };
  }, [pts, ws, sel]);
  const halo = useMemo(() => {
    let c = document.createElement("canvas");
    c.width = c.height = 128;
    let g = c.getContext("2d"),
      r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "white");
    r.addColorStop(0.15, "rgba(255,255,255,.65)");
    r.addColorStop(0.45, "rgba(255,255,255,.14)");
    r.addColorStop(1, "transparent");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(c);
  }, []);
  useEffect(() => () => halo.dispose(), [halo]);
  const energy=useMemo(()=>{if(integrated)return halo;const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d'),grad=g.createRadialGradient(16,16,0,16,16,16);grad.addColorStop(0,'white');grad.addColorStop(.26,'#fff');grad.addColorStop(.48,'rgba(255,230,167,.85)');grad.addColorStop(1,'transparent');g.fillStyle=grad;g.fillRect(0,0,32,32);return new T.CanvasTexture(c)},[integrated,halo]);
  useEffect(()=>()=>{if(energy!==halo)energy.dispose()},[energy,halo]);
  const pulsePoint=useMemo(()=>new T.Vector3(),[]);
  const pulsePos = useMemo(
    () => new Float32Array(data.curves.length * 3),
    [data],
  );
  useFrame((_, dt) => {
    control.current?.update();
    if (dt > 0.09 && ++perf.current === 12) gl.setPixelRatio(0.8);
    if (!paused) clock.current += Math.min(dt, 0.07);
    let t = clock.current;
    data.curves.forEach(({ curve, k, i, j }, idx) => {
      let f = (t * (flow ? 0.85 : 0.18) + idx * 0.143) % 1,
        p = curve.getPoint(reverse ? 1 - f : f,pulsePoint);
      if (
        (stage != null && k !== stage) ||
        (!flow && idx % 4 !== 0) ||
        (flow && (acts?.[k]?.[i] ?? 1) <= 0)
      )
        p.z = -200;
      p.toArray(pulsePos, idx * 3);
    });
    if (pulses.current) pulses.current.needsUpdate = true;
  });
  return (
    <>
      <ambientLight intensity={1.5} />
      <directionalLight position={[-3, 4, 5]} intensity={3} />
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[data.pos, 3]} />
          <bufferAttribute attach="attributes-color" args={[data.col, 3]} />
        </bufferGeometry>
        <lineBasicMaterial
          vertexColors
          transparent
          blending={T.AdditiveBlending}
          depthWrite={false}
        />
      </lineSegments>
      <points>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[data.particles, 3]}
          />
          <bufferAttribute attach="attributes-color" args={[data.pc, 3]} />
        </bufferGeometry>
        <pointsMaterial
          size={2.6}
          sizeAttenuation={false}
          vertexColors
          map={halo}
          transparent
          depthWrite={false}
          blending={T.AdditiveBlending}
        />
      </points>
      <points>
        <bufferGeometry>
          <bufferAttribute
            ref={pulses}
            attach="attributes-position"
            args={[pulsePos, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          color="#fff0c1"
          size={integrated?(flow?8:5.6):(flow?7.5:5.1)}
          sizeAttenuation={false}
          map={energy}
          transparent
          depthWrite={false}
        />
      </points>
      {pts.map((layer, l) =>
        layer.map((p, i) => {
          let last = pts.length - 1,
            c = hue(l, last),
            a =
              stage != null && l > stage + 1
                ? 0
                : Math.min(1, acts?.[l]?.[i] ?? 0.5),
            radius = l === last ? 0.17 : l === 0 ? 0.09 : 0.105;
          if (l === last && acts?.at(-1)?.[0] > 0.7) c = "#ffa188";
          return (
            <group
              position={p}
              key={l + "-" + i}
              onClick={(e) => {
                e.stopPropagation();
                onPick?.(l, i);
              }}
            >
              <sprite scale={[radius * 7, radius * 7, 1]}>
                <spriteMaterial
                  map={halo}
                  color={c}
                  transparent
                  opacity={0.48 + a * 0.4}
                  depthWrite={false}
                  blending={T.AdditiveBlending}
                />
              </sprite>
              <mesh>
                <sphereGeometry args={[radius*.48,16,12]} />
                <meshStandardMaterial color={c} emissive={c} emissiveIntensity={.6+a*.6} roughness={.28}/>
              </mesh><mesh>
                <sphereGeometry args={[radius, 20, 16]} />
                {!integrated ? <shaderMaterial transparent depthWrite={false} uniforms={{tint:{value:rgb(c)},activation:{value:a}}}
                  vertexShader={`varying vec3 n; varying vec3 eye; void main(){vec4 mv=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);eye=-mv.xyz;gl_Position=projectionMatrix*mv;}`}
                  fragmentShader={`uniform vec3 tint;uniform float activation;varying vec3 n;varying vec3 eye;void main(){vec3 nn=normalize(n);float rim=pow(1.-max(dot(nn,normalize(eye)),0.),1.6);float glint=pow(max(dot(nn,normalize(vec3(-.45,.55,.8))),0.),22.);gl_FragColor=vec4(tint*(.42+.65*rim+.24*activation)+vec3(glint),.13+.66*rim+.2*glint);
                  #include <tonemapping_fragment>
                  #include <colorspace_fragment>
                  }`}/> : <meshPhongMaterial
                  color={c}
                  emissive={c}
                  emissiveIntensity={0.12 + a * 0.24}
                  transparent
                   opacity={0.43} depthWrite={false}
                  shininess={120}
                />}
              </mesh>
              <mesh>
                <icosahedronGeometry args={[radius * 1.01, 2]} />
                <meshBasicMaterial
                  color={c}
                  wireframe
                  transparent
                  opacity={0.24}
                />
              </mesh>
              <sprite scale={[radius * 1.8, radius * 1.8, 1]}>
                <spriteMaterial
                  map={halo}
                  color="#efffff"
                  depthTest={false}
                  transparent
                  opacity={0.58 + 0.4 * a}
                />
              </sprite>
            </group>
          );
        }),
      )}
    </>
  );
}
function Flat({ ns, ws, acts, onPick, sel, architecture = false }) {
  const id = useId();
  let pts = ns.map((n, l) =>
    Array.from({ length: n }, (_, i) => [
      (architecture ? 47 : 65) + (l * (architecture ? 606 : 570)) / (ns.length - 1),
      n === 1 ? 140 : 30 + (220 * i) / (n - 1),
    ]),
  );
  return (
    <svg
      className="flatnet"
      viewBox="0 0 700 302"
      aria-label="Arquitectura y conexiones de la red"
      style={{ width: "100%", height: "100%" }}
    >
      <defs>
        <radialGradient id={`${id}-orb`} cx={architecture ? '.31' : undefined} cy={architecture ? '.25' : undefined} r={architecture ? '.75' : undefined}>
          <stop stopColor="white" />
          <stop offset=".35" stopColor={architecture ? '#69e7fb' : '#a1f6ff'} />
          <stop offset="1" stopColor={architecture ? '#08415f' : '#0788ac'} />
        </radialGradient>
        {architecture && <>
          <radialGradient id={`${id}-out`} cx=".3" cy=".24" r=".76"><stop stopColor="#fff9d4"/><stop offset=".4" stopColor="#ffc168"/><stop offset="1" stopColor="#70421a"/></radialGradient>
          <linearGradient id={`${id}-plane`} x2="1" y2="1"><stop stopColor="#71d9f1" stopOpacity=".25"/><stop offset="1" stopColor="#287494" stopOpacity=".06"/></linearGradient>
        </>}
      </defs>
      {pts.map((layer,l)=>{const x=layer[0][0],color=l===pts.length-1?'#eabb76':architecture?'#73def5':'#53cddd';return <g key={l}>
        {architecture && <path d={`M${x-21} 17 l8 6 m35 -17 l8 6 m0 251 l-8 -6 m-35 17 l-8 -6 v-251 l43 -11 v251 l-43 11`} fill="none" stroke={color} strokeOpacity=".27"/>}
        <path d={`M${x-20 + (architecture ? 7 : 0)} ${architecture ? 23 : 18} l40 -9 v251 l-40 9 z`} fill={architecture ? `url(#${id}-plane)` : color} fillOpacity={architecture ? 1 : '.055'} stroke={color} strokeOpacity={architecture ? (sel?.[0] === l ? '.95' : '.59') : '.24'}/>
        <text x={x} y="288" fill={color} fontFamily="monospace" fontSize="10" textAnchor="middle">{l===0?'ENTRADA':l===pts.length-1?'SALIDA':'OCULTA '+l} · {layer.length}</text></g>})}
      {pts
        .slice(1)
        .map((layer, k) =>
          pts[k].flatMap(([x, y], i) =>
            layer.map(([b, c], j) => (
              <path
                key={`${k}-${i}-${j}`}
                d={`M${x},${y} C${(x + b) / 2},${y} ${(x + b) / 2},${c} ${b},${c}`}
                fill="none"
                stroke={
                  k === ns.length - 2
                    ? "#efbc69"
                    : (ws[k]?.w[i][j] ?? 1) < 0
                      ? "#ad799e"
                      : "#33ceef"
                }
                strokeOpacity={
                  sel &&
                  ((sel[0] === k && sel[1] === i) ||
                    (sel[0] === k + 1 && sel[1] === j))
                     ? 0.96
                     : architecture ? (sel ? 0.09 : 0.34) : 0.22
                }
                strokeWidth={0.5 + Math.min(2, Math.abs(ws[k]?.w[i][j] ?? 0.4))}
              />
            )),
          ),
        )}
      {pts.map((layer, l) =>
        layer.map(([x, y], i) => (
          <React.Fragment key={`${l}-${i}`}>
          {architecture && sel?.[0] === l && sel[1] === i && <circle cx={x} cy={y} r={l === ns.length - 1 ? 17 : 12} fill="none" stroke="#fff0bb" strokeWidth="1.5" pointerEvents="none"/>}
          <circle
            tabIndex="0"
            role="button"
            aria-label={`Capa ${l}, neurona ${i + 1}`}
            onKeyDown={(e) => {
              if (e.key === "Enter" || (architecture && e.key === " ")) {
                e.preventDefault();
                onPick?.(l, i);
              }
            }}
            onClick={() => onPick?.(l, i)}
            cx={x}
            cy={y}
            r={l === ns.length - 1 ? 10 : 6}
            fill={l === ns.length - 1 ? (architecture ? `url(#${id}-out)` : "#f4c16e") : `url(#${id}-orb)`}
            stroke={architecture ? (sel?.[0] === l && sel[1] === i ? '#fff8d6' : '#80c9dc') : undefined}
            aria-pressed={architecture ? sel?.[0] === l && sel[1] === i : undefined}
            opacity={0.66 + 0.34 * Math.min(1, acts?.[l]?.[i] ?? 1)}
          />
          </React.Fragment>
        )),
      )}
    </svg>
  );
}
class Boundary extends Component {
  state = { bad: false };
  static getDerivedStateFromError() {
    return { bad: true };
  }
  render() {
    return this.state.bad ? this.props.alt : this.props.children;
  }
}
export default function Network({
  ns = [5, 12, 6, 1],
  ws = [],
  acts,
  onPick,
  sel,
  paused = false,
  flow = false,
  reverse = false,
  stage,
  reset = 0,
  technical = false,
  architecture = false,
  integrated = false,
}) {
  let pts = useMemo(() => layout(ns), [ns.join(",")]),
    flat = <Flat {...{ ns, ws, acts, onPick, sel, architecture }} />;
  return technical ? (
    flat
  ) : (
    <Boundary alt={flat}>
      <Canvas
        orthographic
        camera={{ position: [0.25, 0.1, 10], zoom: 60, near: 0.1, far: 35 }}
        dpr={[1, 1.5]}
        gl={{ alpha: true, antialias: true }}
        fallback={flat}
      >
        <Scene
          {...{
            pts,
            ws,
            acts,
            onPick,
            sel,
            paused,
            flow,
            reverse,
            stage,
             reset,
             integrated,
          }}
        />
      </Canvas>
    </Boundary>
  );
}
