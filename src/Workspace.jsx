import React,{useState,useEffect,useRef} from 'react';
import Login from './Login';
import {get,put} from './store';
import {project,dropProject,openSpace,saveSpace,originalProfile,needsLegacyClaim} from './workspace.js';
import {tf} from './engine';

const legacyKeys=['dataset','versions','ops','arch','cfg','thresholds','active'];
function Identity({onEnter}) {
  const submitted=useRef(null);
  const demo=useRef(false), alive=useRef(true);
  useEffect(()=>()=>{alive.current=false},[]);
  // Login only reports a display name on success. Capture the submitted account key,
  // never the password, and distinguish the separate demo action.
  return <div onSubmitCapture={e=>{submitted.current=e.target.elements.email.value.trim().toLowerCase()}}
    onClickCapture={e=>{if(e.target.closest('button.demo')){demo.current=true;queueMicrotask(()=>{demo.current=false})}}}>
    <Login ws={[]} loading={false} enter={name=>{if(alive.current)onEnter({name,profile:demo.current?'demo':'account:'+submitted.current})}}/></div>;
}
export function Workspace({Lab}) {
  const [identity,setIdentity]=useState(()=>{
    const saved=get('workspace-session',null); if(saved)return saved;
    const name=get('session',null), profile=originalProfile(name,get('accounts',{}));
    return profile?{name,profile}:null;
  });
  function enter(i){if(!put('workspace-session',i))throw Error('No se pudo guardar la sesión.');setIdentity(i)}
  function logout(){put('workspace-session',{signedOut:true});setIdentity(null)}
  return identity?.profile?<Profile key={identity.profile} {...{identity,Lab,logout}}/>:<Identity onEnter={enter}/>;
}
function Profile({identity,Lab,logout}) {
  const [space,show]=useState(null),[error,err]=useState(''),[claim,ask]=useState(null),[answer,respond]=useState(null);
  const latest=useRef(null), queue=useRef(Promise.resolve());
  useEffect(()=>{let live=true;
    (async()=>{
      const legacy=Object.fromEntries(legacyKeys.map(k=>[k,get(k,null)]));
      const owner=originalProfile(get('session',null),get('accounts',{}));
      const present=legacyKeys.some(k=>legacy[k]!==null);
      if(present && !owner && answer===null && await needsLegacyClaim(identity.profile)){
        if(live)ask(true);return;
      }
      const s=await openSpace(identity.profile,legacy,present && (owner===identity.profile || (!owner && answer===true)));
      if(live){latest.current=s;show(s);ask(false)}
    })().catch(e=>live&&err(e.message));return()=>{live=false};},[identity.profile,answer]);
  function commit(fn){
    const op=queue.current.then(async()=>{const prev=latest.current;const next=await saveSpace(identity.profile,prev,fn(prev));latest.current=next;show(next);return next});
    queue.current=op.catch(e=>err(e.message||'No se pudo guardar el espacio.'));return op;
  }
  if(!space)return <main className="panel"><h2>Espacio de trabajo</h2>{error|| (claim?'El historial anterior era compartido y no identifica a un propietario. ¿Pertenece a este perfil?':'Abriendo proyectos…')}
    {claim&&<div><button onClick={()=>respond(true)}>Migrar a mi perfil</button><button onClick={()=>respond(false)}>Continuar sin importar</button></div>}<button onClick={logout}>Cerrar sesión</button></main>;
  const current=space.projects.find(p=>p.id===space.activeProject);
  return <>{error&&<button className="toast" onClick={()=>err('')}>{error} ×</button>}
    <Lab key={current?.id??'empty'} {...{space,project:current,commit,session:identity.name,logout,profile:identity.profile}}/></>;
}
export function Projects({space,current,commit,locked,M,open}) {
  const [query,search]=useState(''),[edit,setEdit]=useState(null);
  async function submit(e){e.preventDefault();if(locked)return;const f=new FormData(e.currentTarget), data=[...['name','description','objective'].map(k=>String(f.get(k)).trim())];
    try {const p=project(...data);await commit(s=>({...s,projects:edit?s.projects.map(v=>v.id===edit.id?{...v,name:p.name,description:p.description,objective:p.objective}:v):[...s.projects,p],activeProject:s.activeProject??p.id}));setEdit(null);e.target.reset();}catch(e){M(e.message)}}
  async function remove(p){if(locked||!confirm(`¿Eliminar «${p.name}» con todos sus datasets, entrenamientos, modelos y decisiones?`))return;
    try{await commit(s=>dropProject(s,p.id));for(const v of p.versions.filter(v=>!v.legacy))await tf.io.removeModel('indexeddb://kuntur-'+v.id);setEdit(null)}catch(e){M(e.message)}}
  return <><form className="panel" key={edit?.id??'new'} onSubmit={submit}><h3>{edit?'Editar proyecto':'Nuevo proyecto antifraude'}</h3><p>Espacio local de investigación de transferencias simuladas de Kuntur Bank.</p>
    <fieldset disabled={locked}>{[['name','Nombre'],['description','Descripción'],['objective','Objetivo antifraude']].map(([k,label])=><label key={k}>{label}<input name={k} maxLength={k==='name'?80:400} required={k==='name'} defaultValue={edit?.[k]??''}/></label>)}<button className="primary">{edit?'Guardar cambios':'Crear proyecto'}</button>{edit&&<button type="button" onClick={()=>setEdit(null)}>Cancelar edición</button>}</fieldset></form>
    <section className="panel"><label>Buscar proyectos<input value={query} onChange={e=>search(e.target.value)}/></label>{space.projects.filter(p=>(p.name+' '+p.description+' '+p.objective).toLowerCase().includes(query.toLowerCase())).map(p=><article key={p.id} className="version"><h3>{p.name}</h3><span className="badge">{current?.id===p.id?'Activo':'Disponible'}</span><p>{p.description} · {p.objective}</p><small>{new Date(p.date).toLocaleDateString()} · {p.datasets.length} datasets · {p.runs.length} entrenamientos · {p.versions.length+Number(p.demo)} modelos</small><div className="actions"><button disabled={locked||current?.id===p.id} onClick={()=>open(p.id)}>Abrir proyecto</button><button disabled={locked} onClick={()=>setEdit(p)}>Editar</button><button disabled={locked} onClick={()=>remove(p)}>Eliminar proyecto</button></div></article>)}</section></>;
}
