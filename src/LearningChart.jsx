import React, {useState} from 'react';

export default function LearningChart({data,accuracy=false}) {
 const [idx,select]=useState(null),keys=accuracy?['acc','val_acc']:['loss','val_loss'];
 const hi=accuracy?1:Math.max(.1,Math.ceil(Math.max(0,...data.flatMap(d=>keys.map(k=>d[k]||0)))*10)/10);
 const count=data.length, fmt=n=>Number.isFinite(n)?accuracy?(n*100).toFixed(1)+' %':n.toFixed(3):'—';
 const x=i=>44+i*340/Math.max(1,count-1), y=n=>112-94*n/hi, at=Math.max(0,Math.min(count-1,idx??count-1));
 function keyboard(e){if(!['ArrowRight','ArrowLeft'].includes(e.key))return;e.preventDefault();select(Math.max(0,Math.min(count-1,at+(e.key==='ArrowRight'?1:-1))))}
 function hover(e){const svg=e.currentTarget,pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const u=(pt.matrixTransform(svg.getScreenCTM().inverse()).x-44)/340;select(Math.round(Math.max(0,Math.min(1,u))*(count-1)))}
 return <section className="learning-chart"><header><strong>{accuracy?'Exactitud':'Pérdida'}</strong><small>ÉPOCA {data[at]?.epoch??'—'}</small></header>
 <div className="series-labels">{keys.map((k,i)=><span key={k}>{i?'Validación':'Entrenamiento'} <b>{fmt(data[at]?.[k])}</b></span>)}</div>
 <svg viewBox="0 0 400 142" role="img" tabIndex={0} aria-label={(accuracy?'Exactitud':'Pérdida')+' por época. Usa las flechas para explorar.'} onKeyDown={keyboard} onPointerMove={hover} onPointerLeave={()=>select(null)}>
 {[0,.5,1].map(t=><g key={t}><path d={`M44 ${y(hi*t)}H384`} stroke="#264051"/><text x="39" y={y(hi*t)+3} textAnchor="end">{accuracy?t*100+'%':(hi*t).toFixed(2)}</text></g>)}
 {keys.map((k,i)=><g key={k} fill={i?'#efc77e':'#51e1ef'}><polyline points={data.filter(d=>Number.isFinite(d[k])).map(d=>`${x(d.epoch-1)},${y(d[k])}`).join(' ')} fill="none" stroke={i?'#efc77e':'#51e1ef'} strokeWidth="2"/>{Number.isFinite(data[at]?.[k])&&<circle cx={x(at)} cy={y(data[at][k])} r="3.4"><title>Época {at+1}: {fmt(data[at][k])}</title></circle>}</g>)}
 <text x="44" y="133">{count?'1':'—'}</text><text x="215" y="133" textAnchor="middle">Época</text><text x="384" y="133" textAnchor="end">{count||'—'}</text>{!count&&<text x="215" y="60" textAnchor="middle">Esperando la primera época</text>}</svg></section>
}
