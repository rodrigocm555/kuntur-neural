import React from 'react';
import {Activity, ShieldCheck, ShieldAlert, ShieldX, ScanLine} from 'lucide-react';

export function RiskReadout({output}) {
  const [Icon,color]=output.decision==='Aprobada'?[ShieldCheck,'approved']:output.decision==='Bloqueada'?[ShieldX,'blocked']:[ShieldAlert,'review'];
  return <div className="result risk-readout" role="status" style={{'--signal':`var(--${color})`}}>
    <div className="risk-dial" role="meter" aria-label="Riesgo estimado" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(output.risk.toFixed(2))}>
      <svg viewBox="0 0 100 100" aria-hidden="true"><circle className="dial-track" cx="50" cy="50" r="44"/><circle className="dial-value" cx="50" cy="50" r="44" pathLength="100" strokeDasharray="100" strokeDashoffset={100-output.risk} transform="rotate(-90 50 50)"/></svg>
      <b>{output.risk.toFixed(2)}<small> %</small></b>
    </div>
    <div><span className="readout-label">DECISIÓN OPERATIVA</span><h4><Icon size={22}/>{output.decision}</h4><small>{output.model} · Riesgo estimado</small></div>
  </div>;
}

function WeightList({name,values}) {
  if(!values?.length)return null;
  return <section><small>{name} · {values.length}</small><div className="weight-list">{values.map((v,j)=><span key={j} className={v<0?'negative':'positive'} title={`Neurona ${j+1}: ${v}`}><i>N{j+1}</i>{v>=0?'+':''}{v.toFixed(3)}</span>)}</div></section>;
}
export function NeuronReadout({selection:[layer,index],weights,acts}) {
  const activation=acts?.[layer]?.[index],bias=weights[layer-1]?.b[index],incoming=weights[layer-1]?.w.map(row=>row[index]),outgoing=weights[layer]?.w[index];
  return <section className="inspect neuron-readout"><header><ScanLine size={17}/><b>Neurona {String(index+1).padStart(2,'0')}</b><span>Capa {layer}</span></header>
    <dl><div><dt><Activity size={13}/> Activación</dt><dd>{activation?.toFixed(4)??'Sin inferencia'}</dd></div><div><dt>Sesgo</dt><dd>{bias?.toFixed(4)??(layer===0?'No aplica':'Sin pesos')}</dd></div></dl>
    <details><summary>Pesos conectados</summary>{incoming||outgoing?<><WeightList name="Entrantes" values={incoming}/><WeightList name="Salientes" values={outgoing}/></>:<p>Todavía no hay pesos para inspeccionar.</p>}</details>
  </section>;
}
