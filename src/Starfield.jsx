import React,{useEffect,useRef} from 'react';
import {rng} from './engine';

export default function Starfield(){
  const ref=useRef();
  useEffect(()=>{
    const canvas=ref.current,ctx=canvas.getContext('2d');
    const clouds=document.createElement('canvas'),dust=document.createElement('canvas');
    const g=clouds.getContext('2d'),d=dust.getContext('2d');
    const pref=matchMedia('(prefers-reduced-motion: reduce)');
    let w=0,h=0,stars=[],edges=[],id,last=null,time=0;
    let mx=0,my=0,px=0,py=0,cx=0,cy=0,inside=false,influence=0;

    function prepare(){
      w=canvas.clientWidth;h=canvas.clientHeight;if(!w||!h)return;
      const ratio=Math.min(devicePixelRatio,1.5);
      canvas.width=w*ratio;canvas.height=h*ratio;ctx.setTransform(ratio,0,0,ratio,0,0);
      clouds.width=dust.width=w;clouds.height=dust.height=h;
      const r=rng(9821),ribbon=t=>h*(.7-.46*t+.14*Math.sin(t*5.4));
      // Misma semilla, orden y paleta; dos superficies reutilizadas para la profundidad.
      for(let i=0;i<220;i++){
        const t=r(),s=r()+r()+r()-1.5,x=t*w,y=ribbon(t)+s*h*.19,rad=(.018+r()*.085)*w;
        const grad=g.createRadialGradient(x,y,0,x,y,rad);
        grad.addColorStop(0,i%7===0?'rgba(162,119,55,.075)':i%3?'rgba(16,95,135,.09)':'rgba(37,142,145,.07)');grad.addColorStop(1,'transparent');
        g.fillStyle=grad;g.fillRect(x-rad,y-rad,2*rad,2*rad);
      }
      for(let i=0;i<Math.min(9000,w*h/125);i++){
        const t=r(),x=t*w,y=i%3?ribbon(t)+(r()+r()+r()-1.5)*h*.19:r()*h;
        d.fillStyle=i%8?`rgba(148,210,231,${.13+r()*.56})`:`rgba(248,205,139,${.25+r()*.5})`;
        d.fillRect(x,y,.36+r()*1.1,.45+r()*.8);
      }
      stars=Array.from({length:Math.min(235,Math.max(75,w*h/5100))},(_,i)=>({x:r()*w,y:r()*h,z:r(),phase:r()*6,gold:i%13===0}));
      edges=[];const reach=Math.min(142,w*.21);
      for(let i=0;i<stars.length;i++)for(let j=0;j<i;j++){
        if(Math.hypot(stars[i].x-stars[j].x,stars[i].y-stars[j].y)<reach+32)edges.push([i,j]);
      }
      restart();
    }
    function draw(now){
      if(document.hidden||!w||!h)return;
      const still=pref.matches;
      if(last===null||now-last>=32){
        const dt=last===null?0:Math.min((now-last)/1000,.08);last=now;
        if(!still)time+=dt;
        const t=still?0:time,blend=1-Math.exp(-dt*4);
        px+=(mx-px)*blend;py+=(my-py)*blend;influence+=((inside?1:0)-influence)*blend;
        ctx.clearRect(0,0,w,h);
        ctx.globalAlpha=still?1:.97+.03*Math.cos(t*.19);
        ctx.drawImage(clouds,still?0:px*3+Math.sin(t*.11)*1.2,still?0:py*3+Math.sin(t*.14)*.85);
        ctx.globalAlpha=1;ctx.drawImage(dust,still?0:px*7+Math.sin(t*.13)*1.8,still?0:py*7+Math.sin(t*.16)*1.2);
        for(const s of stars){
          const parallax=8+14*s.z;
          s.sx=s.x+(still?0:px*parallax+Math.sin(t*.2+s.phase)*3*s.z);
          s.sy=s.y+(still?0:py*parallax+Math.cos(t*.2+s.phase)*3*s.z);
          const near=still?0:Math.max(0,1-Math.hypot(s.sx-cx,s.sy-cy)/125);
          s.light=still?1:1+.045*Math.sin(t*(.3+.2*s.z)+s.phase)+.20*near*near*influence;
        }
        ctx.lineWidth=.75;const reach=Math.min(142,w*.21);
        for(const [i,j] of edges){
          const a=stars[i],b=stars[j],dist=Math.hypot(a.sx-b.sx,a.sy-b.sy);
          if(dist>=reach)continue;
          ctx.strokeStyle=`rgba(111,198,213,${.29*(1-dist/150)*Math.min(1,(reach-dist)/8)})`;
          ctx.beginPath();ctx.moveTo(a.sx,a.sy);ctx.lineTo(b.sx,b.sy);ctx.stroke();
        }
        for(const s of stars){
          const x=s.sx,y=s.sy,col=s.gold?'245,201,133':'152,230,249',rad=.5+s.z*1.4;
          if(s.z>.76){
            const size=rad*6,gr=ctx.createRadialGradient(x,y,0,x,y,size);
            gr.addColorStop(0,`rgba(${col},${.64*s.light})`);gr.addColorStop(.26,`rgba(${col},${.21*s.light})`);gr.addColorStop(1,`rgba(${col},0)`);
            ctx.fillStyle=gr;ctx.fillRect(x-size,y-size,size*2,size*2);
            if(s.z>.94){ctx.fillStyle=`rgba(${col},.5)`;ctx.fillRect(x-size*.75,y-.45,size*1.5,.9);ctx.fillRect(x-.45,y-size*.75,.9,size*1.5)}
          }
          ctx.fillStyle=`rgba(${col},${Math.min(1,(.4+s.z*.52)*s.light)})`;ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);ctx.fill();
        }
      }
      if(!still)id=requestAnimationFrame(draw);
    }
    function restart(){cancelAnimationFrame(id);last=null;draw(performance.now())}
    function move(e){if(pref.matches||e.pointerType==='touch')return;const rect=canvas.getBoundingClientRect();cx=e.clientX-rect.left;cy=e.clientY-rect.top;mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5;inside=true}
    function leave(){mx=my=0;inside=false}
    function out(e){if(!e.relatedTarget)leave()}
    function visibility(){if(document.hidden)leave();restart()}
    function preference(){leave();px=py=influence=0;restart()}
    const ro=new ResizeObserver(prepare);ro.observe(canvas);
    window.addEventListener('pointermove',move,{passive:true});window.addEventListener('pointerout',out);window.addEventListener('blur',leave);
    document.addEventListener('visibilitychange',visibility);pref.addEventListener('change',preference);
    return()=>{cancelAnimationFrame(id);ro.disconnect();window.removeEventListener('pointermove',move);window.removeEventListener('pointerout',out);window.removeEventListener('blur',leave);document.removeEventListener('visibilitychange',visibility);pref.removeEventListener('change',preference)};
  },[]);
  return <canvas ref={ref} className="sky" aria-hidden="true"/>;
}
