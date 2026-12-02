import React,{useRef,useState} from 'react';
import {addData, revision, rowsFor, removeData, selectData} from './workspace.js';
import {split} from './engine';
import {parseCSV,csv} from './csv';

function download(d,v,i){const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\uFEFF'+csv(rowsFor(v))],{type:'text/csv;charset=utf-8'}));link.download=`${d.name}-v${i+1}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)}
export default function DatasetCatalog({ctx:{project:p,selected,changeCatalog,dataLocked,M}}){
  const [name,N]=useState(''),[description,D]=useState(''),[target,T]=useState(''),[seed,S]=useState('1107'),[count,C]=useState('2000'),[fraud,F]=useState('10'),[ratios,R]=useState(['70','15','15']);
  const [editing,edit]=useState(null),[pending,B]=useState(false),file=useRef();
  const locked=dataLocked||pending;
  const perform=async fn=>{if(locked)return;B(true);try{await fn()}catch(e){M(e.message)}finally{B(false)}};
  async function create(kind,f){
    if(kind==='csv'&&!f)return;
    if(f?.size>3e6)throw Error('El archivo supera 3 MB.');
    const d=p.datasets.find(d=>d.id===target);
    const title=kind==='example'?'Operaciones de ejemplo':d?.name||name.trim()||f?.name;
    if(!title)throw Error('Introduce un nombre de dataset.');
    if(kind!=='example'&&(!seed.trim()||!Number.isSafeInteger(+seed)))throw Error('Introduce una semilla entera.');
    const v=kind==='example'?revision():revision({seed:+seed,count:+count,fraud:+fraud,ratios:ratios.map(Number),...(f?{rows:parseCSV(await f.text()),source:f.name}:{})});
    const rows=rowsFor(v);split(rows,v.seed,v.ratios);
    if(f){v.count=rows.length;v.fraud=100*rows.filter(r=>r.y).length/rows.length}
    await changeCatalog(p=>addData(p,title,v,kind==='example'?null:target,description));
    M('Versión guardada y seleccionada. El modelo activo conserva su evaluación.');
  }
  return <><section className="panel"><h3>Datasets del proyecto</h3>{!p.datasets.length&&<p>Empieza con las operaciones de ejemplo, genera datos sintéticos o importa un CSV de Kuntur Bank.</p>}
    <fieldset disabled={locked}><label>Dataset y versión activos<select value={p.activeVersion??''} onChange={e=>{const id=e.target.value;perform(()=>changeCatalog(p=>selectData(p,id)))}}><option value="" disabled>Selecciona una versión</option>{p.datasets.map(d=><optgroup key={d.id} label={d.name}>{d.versions.map((v,i)=><option key={v.id} disabled={v.evaluationOnly} value={v.id}>{d.name} · v{i+1}{v.evaluationOnly?' · solo evaluación':''}</option>)}</optgroup>)}</select></label>
    {p.datasets.map(d=><article className="version" key={d.id}><strong>{d.name}</strong><p>{d.description}</p>{d.versions.map((v,i)=><div key={v.id} className="actions"><small>v{i+1} · {v.source} · semilla {v.seed} · {new Date(v.date).toLocaleDateString()} {v.id===selected?.version.id?'· Activa':''}{v.evaluationOnly?' · Solo prueba histórica':''}</small><button onClick={()=>download(d,v,i)}>Descargar v{i+1}</button></div>)}<div className="actions"><button onClick={()=>edit({...d})}>Editar dataset</button><button onClick={()=>{if(confirm(`¿Eliminar «${d.name}» y todas sus versiones?`))perform(async()=>{await changeCatalog(p=>removeData(p,d.id));if(target===d.id)T('');edit(null)})}}>Eliminar dataset</button></div></article>)}
    {editing&&<div><label>Nombre del dataset<input value={editing.name} maxLength={80} onChange={e=>edit({...editing,name:e.target.value})}/></label><label>Descripción del dataset<input value={editing.description} maxLength={400} onChange={e=>edit({...editing,description:e.target.value})}/></label><button disabled={!editing.name.trim()} onClick={()=>perform(async()=>{await changeCatalog(p=>({...p,datasets:p.datasets.map(d=>d.id===editing.id?{...d,name:editing.name.trim(),description:editing.description}:d)}));edit(null)})}>Guardar metadatos</button><button onClick={()=>edit(null)}>Cancelar edición</button></div>}</fieldset></section>
    <section className="panel"><h3>Preparar datos antifraude</h3><fieldset disabled={locked}><button onClick={()=>perform(()=>create('example'))}>Utilizar dataset de ejemplo</button><label>Destino<select value={target} onChange={e=>T(e.target.value)}><option value="">Crear otro dataset</option>{p.datasets.map(d=><option key={d.id} value={d.id}>Nueva versión de {d.name}</option>)}</select></label>
    {!target&&<><label>Nombre<input value={name} onChange={e=>N(e.target.value)} maxLength={80}/></label><label>Descripción<input value={description} onChange={e=>D(e.target.value)} maxLength={400}/></label></>}
    <div className="dataset-options">{[['Operaciones',count,C],['Fraude (%)',fraud,F],['Semilla',seed,S],...['Entrenamiento (%)','Validación (%)','Prueba (%)'].map((n,i)=>[n,ratios[i],v=>R(ratios.map((r,j)=>j===i?v:r))])].map(([label,val,set])=><label key={label}>{label}<input type="number" value={val} onChange={e=>set(e.target.value)}/></label>)}</div>
    <p>La importación conserva las filas y etiquetas del archivo y usa la semilla y la división indicadas.</p><div className="actions"><button className="primary" onClick={()=>perform(()=>create('generate'))}>{target?'Generar nueva versión':'Generar dataset'}</button><button onClick={()=>file.current.click()}>Importar CSV</button><input type="file" hidden ref={file} accept=".csv,text/csv" onChange={e=>{const f=e.target.files[0];e.target.value='';perform(()=>create('csv',f))}}/></div></fieldset></section></>;
}
