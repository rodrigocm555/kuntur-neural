import React,{useEffect,useRef} from 'react';
import * as T from 'three';
import {buildBrainField,activityTracts} from './brainField';

function geometry(pos,col){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));return g}

export default function DigitalBrain(){const host=useRef(null);
  useEffect(()=>{
    const el=host.current;let renderer;
    try{renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'})}catch{return}
    const scene=new T.Scene(),brain=new T.Group(),camera=new T.OrthographicCamera(-3,3,1.7,-1.7,.1,30);scene.add(brain);camera.position.z=7;
    renderer.setClearColor(0,0);renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));Object.assign(renderer.domElement.style,{display:'block',width:'100%',height:'100%'});el.appendChild(renderer.domElement);
    let seed=81573;const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const field=buildBrainField(rng),active=activityTracts(field.neurons,rng);
    brain.add(new T.LineSegments(geometry(field.connections,field.shades),new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.54,depthWrite:false,blending:T.AdditiveBlending})));
    const dust=new T.ShaderMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{dpr:{value:renderer.getPixelRatio()}},
      vertexShader:`uniform float dpr;varying vec3 tint;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);float d=smoothstep(-8.3,-5.8,mv.z);tint=color*(.24+.95*d*d);gl_PointSize=dpr*(1.3+2.1*d);gl_Position=projectionMatrix*mv;}`,
      fragmentShader:`varying vec3 tint;void main(){float rr=length(gl_PointCoord-.5)*2.;if(rr>1.)discard;gl_FragColor=vec4(tint,exp(-4.8*rr*rr));
      #include <colorspace_fragment>
      }`});brain.add(new T.Points(geometry(field.dust,field.pigments),dust),active.mesh);active.mesh.renderOrder=2;
    let frame,last=0,time=0,mx=0,my=0,px=0,py=0;const pref=matchMedia('(prefers-reduced-motion: reduce)');
    function draw(now){if(document.hidden)return;if(!last||now-last>=30){const dt=last?Math.min(.08,(now-last)/1000):0;last=now;if(!pref.matches)time+=dt;const k=1-Math.exp(-3*dt);px+=(mx-px)*k;py+=(my-py)*k;brain.rotation.set(.20+(pref.matches?0:py*.10),-.36+(pref.matches?0:.48*Math.sin(time*.056)+px*.14),.07);active.time.value=time;renderer.render(scene,camera)}if(!pref.matches)frame=requestAnimationFrame(draw)}
    function restart(){cancelAnimationFrame(frame);last=0;draw(performance.now())}
    function resize(){let w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;let half=Math.max(1.40,2.04*h/w);Object.assign(camera,{left:-half*w/h,right:half*w/h,top:half,bottom:-half});camera.position.y=-.07;camera.updateProjectionMatrix();renderer.setSize(w,h,false);restart()}
    function move(e){mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5}function leave(){mx=my=0}
    const ro=new ResizeObserver(resize);ro.observe(el);resize();window.addEventListener('pointermove',move,{passive:true});document.documentElement.addEventListener('pointerleave',leave);document.addEventListener('visibilitychange',restart);pref.addEventListener('change',restart);
    return()=>{cancelAnimationFrame(frame);ro.disconnect();window.removeEventListener('pointermove',move);document.documentElement.removeEventListener('pointerleave',leave);document.removeEventListener('visibilitychange',restart);pref.removeEventListener('change',restart);brain.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});renderer.dispose();renderer.domElement.remove()};
  },[]);
  return <div className="hero-net digital-brain" aria-hidden="true" ref={host} style={{pointerEvents:'none',background:'radial-gradient(ellipse closest-side at center,rgba(2,12,23,.72) 12%,rgba(3,14,24,.42) 74%,transparent 135%)'}}/>;
}
