import * as T from 'three';

// El volumen delimita dónde nacen las fibras; nunca se dibuja su superficie.
export function buildBrainField(rng) {
  const neurons=[], connections=[], shades=[], dust=[], pigments=[], bins=new Map();
  const blue=new T.Color('#1262b4'),cyan=new T.Color('#00c5ed'),teal=new T.Color('#076780');
  function sample(side) {
    const y=rng()*2-1,a=rng()*Math.PI*2,s=Math.sqrt(1-y*y),x=s*Math.cos(a),z=s*Math.sin(a);
    const shell=rng()<.64?.91+.09*rng():Math.cbrt(rng());
    const crease=1-.09*Math.exp(-8*(Math.sin(6*x+2*Math.sin(3*y))+Math.cos(6*y+z))**2);
    return new T.Vector3(1.94*x*shell*crease-.1*y,.16+1.08*y*shell*crease-.19*x*x+.12*x,side*(.06+(.48+.48*z)*shell*Math.pow(s,.6)*crease));
  }
  function cell(x,y,z){return `${x}|${y}|${z}`}
  function node(p,connect){
    const col=blue.clone().lerp(rng()<.72?cyan:teal,rng()).multiplyScalar(.27+.76*rng());dust.push(...p.toArray());pigments.push(...col.toArray());
    if(!connect)return;
    const x=Math.floor(p.x/.19),y=Math.floor(p.y/.19),z=Math.floor(p.z/.19),near=[];
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)for(const q of bins.get(cell(x+i,y+j,z+k))??[]){const d=q.distanceToSquared(p);if(d<.038&&d>.00012)near.push([d,q])}
    near.sort((a,b)=>a[0]-b[0]);for(const [,q] of near.slice(0,3)){connections.push(...p.toArray(),...q.toArray());const v=col.clone().multiplyScalar(.22+.42*rng());shades.push(...v.toArray(),...v.toArray())}
    const key=cell(x,y,z);if(!bins.has(key))bins.set(key,[]);bins.get(key).push(p);
  }
  for(let i=0;i<15700;i++){const p=sample(i%2?1:-1);node(p,i%3===0);if(i%19===0)neurons.push(p)}
  for(let i=0;i<1500;i++){const p=new T.Vector3().randomDirection();p.multiplyScalar(Math.cbrt(rng()));p.set(.99+p.x*.57,-.69+p.y*.39,p.z*.57);node(p,i%2===0)}
  for(let i=0;i<420;i++){const t=rng(),a=rng()*Math.PI*2,r=(.07+.12*(1-t))*Math.sqrt(rng());node(new T.Vector3(.46+.31*t+r*Math.cos(a),-.62-.77*t,.86*r*Math.sin(a)),i%3===0)}
  return {dust,pigments,connections,shades,neurons};
}

// Rutas profundas en haces: distancia longitudinal y fase compartida dentro de
// cada haz. Solo cambia un uniforme temporal por cuadro, no las geometrías.
export function activityTracts(neurons,rng){
  const pos=[],signal=[],indices=[],time={value:0},delta=new T.Vector3();
  const hubs=[[-1.41,.22,.44],[1.22,.48,-.39],[-.76,.83,-.4],[1.38,-.24,.38],[-1.19,-.38,-.34],[.37,.91,.44],[.9,-.54,-.41],[-.38,.54,.83]].map(v=>new T.Vector3(...v));
  function nearby(h){let dest=h.clone().add(new T.Vector3(rng()-.5,rng()-.5,rng()-.5).multiplyScalar(.52));return neurons.reduce((best,p)=>p.distanceToSquared(dest)<best.distanceToSquared(dest)?p:best,neurons[0])}
  for(let b=0;b<14;b++){
    const h=hubs[b%8],end=hubs[(b%8+(b<8?1:3))%8],phase=rng(),speed=.19+rng()*.10;
    const bend=new T.Vector3((rng()-.5)*.28,(rng()-.5)*.58,(rng()-.5)*.85);
    for(let n=0;n<7;n++){
      const start=nearby(h),finish=nearby(end),controls=[start];
      for(let j=1;j<=3;j++){const u=j/4;controls.push(start.clone().lerp(finish,u).addScaledVector(bend,Math.sin(u*Math.PI)).add(new T.Vector3((rng()-.5)*.11,(rng()-.5)*.18,(rng()-.5)*.24)))}
      controls.push(finish);const path=new T.CatmullRomCurve3(controls),geo=new T.TubeGeometry(path,48,n===0?.010:.004+rng()*.003,4,false),at=geo.attributes.position,uv=geo.attributes.uv,base=pos.length/3,delay=phase+rng()*.09;
      for(let k=0;k<at.count;k++){delta.fromBufferAttribute(at,k);pos.push(...delta.toArray());signal.push(uv.getX(k),delay,speed,n===0?1:.7)}for(const k of geo.index.array)indices.push(base+k);geo.dispose();
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('signal',new T.Float32BufferAttribute(signal,4));geo.setIndex(indices);
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock:time},vertexShader:`attribute vec4 signal;varying vec4 v;varying float depth;void main(){v=signal;vec4 mv=modelViewMatrix*vec4(position,1.);depth=smoothstep(-8.,-6.,mv.z);gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`uniform float clock;varying vec4 v;varying float depth;void main(){float cycle=fract(clock*v.z+v.y);float head=cycle*1.65-.12;float d=head-v.x;float tail=smoothstep(-.025,.012,d)*exp(-max(d,0.)*7.);float core=exp(-4200.*d*d);float burst=tail*v.w;vec3 cold=vec3(.003,.065,.11);vec3 heat=mix(vec3(.95,.024,.002),vec3(1.,.24,.004),tail);vec3 c=cold+burst*heat+core*vec3(1.,.52,.06);gl_FragColor=vec4(c,(.24+.73*max(burst,core))*(.62+.38*depth));
    #include <colorspace_fragment>
    }`});return {mesh:new T.Mesh(geo,mat),time};
}
