import React,{useState,useEffect,useRef} from 'react';
import Login from './Login';
import {get,put} from './store';
import {project,dropProject,openSpace,saveSpace,originalProfile,needsLegacyClaim} from './workspace.js';
import {tf} from './engine';
import { Plus, FolderOpen, Database, Activity, Layers3, Search, Target, CalendarDays, Pencil, Trash2, ArrowRight, X } from 'lucide-react';
import './projects.css';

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
  const [query,search]=useState(''),[filter,setFilter]=useState('Todos'),[edit,setEdit]=useState(null),[saving,setSaving]=useState(false),[failure,setFailure]=useState('');
  const dialog=useRef(null);
  function editor(p){setEdit(p);setFailure('');dialog.current.showModal()}
  async function submit(e){e.preventDefault();if(locked||saving)return;const f=new FormData(e.currentTarget), data=['name','description','objective'].map(k=>String(f.get(k)).trim());
    setSaving(true);
    try {const p=project(...data);await commit(s=>({...s,projects:edit?s.projects.map(v=>v.id===edit.id?{...v,name:p.name,description:p.description,objective:p.objective}:v):[...s.projects,p],activeProject:s.activeProject??p.id}));dialog.current?.close();}catch(e){setFailure(e.message)}finally{setSaving(false)}}
  async function remove(p){if(locked||!confirm(`¿Eliminar «${p.name}» con todos sus datasets, entrenamientos, modelos y decisiones?`))return;
    try{await commit(s=>dropProject(s,p.id));for(const v of p.versions.filter(v=>!v.legacy))await tf.io.removeModel('indexeddb://kuntur-'+v.id);setEdit(null)}catch(e){M(e.message)}}
  const projects=space.projects, sum=fn=>projects.reduce((n,p)=>n+fn(p),0);
  const status=p=>p.id===current?.id?'Activo':'Disponible';
  const visible=projects.filter(p=>(filter==='Todos'||status(p)===filter)&&[p.name,p.description,p.objective].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const counts=p=>[['Datasets',p.datasets.length],['Entrenamientos',p.runs.length],['Modelos',p.versions.length+Number(p.demo)]];
  const createButton=<button className="primary" disabled={locked} onClick={()=>editor(null)}><Plus size={16}/> Crear proyecto</button>;
  return <div className="projects-view">
    <header className="pj-heading"><div><div className="eyebrow"><i/>Espacio de trabajo</div><h1>Proyectos</h1><p>Gestiona tus investigaciones antifraude de Kuntur Bank.</p></div>{createButton}</header>
    <dl className="pj-summary">{[[FolderOpen,'Proyectos totales',projects.length],[Database,'Datasets',sum(p=>p.datasets.length)],[Activity,'Entrenamientos',sum(p=>p.runs.length)],[Layers3,'Modelos registrados',sum(p=>p.versions.length)]].map(([Icon,label,n])=><div key={label}><Icon size={19}/><dt>{label}</dt><dd>{n}</dd></div>)}</dl>
    <section aria-label="Directorio de proyectos"><div className="pj-tools"><label className="pj-search"><Search size={17}/><input type="search" aria-label="Buscar proyectos" placeholder="Buscar proyectos…" value={query} onChange={e=>search(e.target.value)}/></label><label className="pj-filter">Estado<select value={filter} onChange={e=>setFilter(e.target.value)}>{['Todos','Activo','Disponible'].map(s=><option key={s}>{s}</option>)}</select></label></div>
    <div className="pj-grid">{visible.map(p=><article className="pj-card" data-active={p.id===current?.id} key={p.id}>
      <div className="pj-row"><span className="pj-icon"><FolderOpen size={21}/></span><span className="pj-status">{status(p)}</span></div>
      <h2>{p.name}</h2><p>{p.description||'Sin descripción.'}</p><div className="pj-goal"><Target size={15}/><div><small>Objetivo antifraude</small>{p.objective||'Aún no definido.'}</div></div>
      <dl className="pj-counts">{counts(p).map(([label,n])=><div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}</dl>
      <small className="pj-date"><CalendarDays size={14}/> Creado el <time dateTime={p.date}>{new Date(p.date).toLocaleDateString('es',{day:'numeric',month:'short',year:'numeric'})}</time></small>
      <footer><button disabled={locked||p.id===current?.id} onClick={()=>open(p.id)}>{p.id===current?.id?'Proyecto abierto':'Abrir proyecto'}<ArrowRight size={15}/></button><span/><button title="Editar proyecto" aria-label={`Editar ${p.name}`} disabled={locked} onClick={()=>editor(p)}><Pencil size={16}/></button><button title="Eliminar proyecto" aria-label={`Eliminar ${p.name}`} disabled={locked} onClick={()=>remove(p)}><Trash2 size={16}/></button></footer>
    </article>)}</div>
    {!visible.length&&<div className="pj-empty"><FolderOpen size={30}/><h2>{projects.length?'No se encontraron proyectos':'Tu espacio de proyectos está listo'}</h2><p>{projects.length?'Prueba otro nombre o cambia el filtro de estado.':'Crea tu primera investigación antifraude para organizar datos y entrenamientos.'}</p>{projects.length?<button onClick={()=>{search('');setFilter('Todos')}}>Limpiar filtros</button>:createButton}</div>}</section>
    <dialog ref={dialog} aria-labelledby="pj-editor-title" className="pj-dialog" onClose={e=>{e.currentTarget.querySelector('form')?.reset();setEdit(null)}} onCancel={e=>{if(saving)e.preventDefault()}}>
      <form key={edit?.id??'new'} onSubmit={submit}><div className="pj-row"><span className="pj-icon"><FolderOpen size={21}/></span><button type="button" aria-label="Cerrar ventana" disabled={saving} onClick={()=>dialog.current.close()}><X size={18}/></button></div>
      <h2 id="pj-editor-title">{edit?'Editar proyecto':'Crear proyecto'}</h2><p>Define el contexto de la investigación y su objetivo antifraude.</p>
      <fieldset disabled={locked||saving}><label>Nombre del proyecto<input autoFocus name="name" required maxLength={80} defaultValue={edit?.name??''}/></label>
      {[["description","Descripción"],["objective","Objetivo antifraude"]].map(([key,label])=><label key={key}>{label}<textarea name={key} rows={2} maxLength={400} defaultValue={edit?.[key]??''}/></label>)}</fieldset>
      {failure&&<p role="alert">{failure}</p>}<footer><button type="button" disabled={saving} onClick={()=>dialog.current.close()}>Cancelar</button><button className="primary" disabled={locked||saving}>{saving?'Guardando…':edit?'Guardar cambios':'Crear proyecto'}</button></footer></form>
    </dialog></div>;
}
