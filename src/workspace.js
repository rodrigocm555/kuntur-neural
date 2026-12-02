import { generate, split } from './engine.js';

export const initialName = 'Detección de fraude transaccional';
const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
export function project(name, description = '', objective = '') {
  if (!name?.trim()) throw Error('Introduce un nombre de proyecto.');
  return { id: uid(), name: name.trim(), description, objective, date: now(), datasets: [],
    activeVersion: null, active: null, demo: false, versions: [], runs: [], ops: [],
    arch: [12,6], cfg: { epochs:30, batch:32, lr:.001, weighted:true }, thresholds:[30,70] };
}
export function revision(data = {}) {
  return { seed:1107, count:2000, fraud:10, ratios:[70,15,15], source:'Sintético', ...data, id:uid(), date:now() };
}
export function addData(p, name, version, datasetId, description = '') {
  if (!name?.trim()) throw Error('Introduce un nombre de dataset.');
  if (datasetId && !p.datasets.some(d => d.id === datasetId)) throw Error('Dataset desconocido.');
  const datasets = datasetId ? p.datasets.map(d => d.id !== datasetId ? d : {...d, versions:[...d.versions,version]}) :
    [...p.datasets,{id:uid(), name:name.trim(), description, versions:[version]}];
  return {...p, datasets, activeVersion:version.id};
}
export function locate(p, id = p.activeVersion) {
  for (const dataset of p.datasets) {
    const index = dataset.versions.findIndex(v => v.id === id);
    if (index !== -1) return {dataset, version:dataset.versions[index], number:index+1};
  }
  return null;
}
export function selectData(p,id) {
  const found = locate(p,id);
  if (!found || found.version.evaluationOnly) throw Error('Versión no disponible para entrenamiento.');
  return {...p, activeVersion:id};
}
export function removeData(p,id) {
  const d = p.datasets.find(d=>d.id===id);
  if (!d) throw Error('Dataset desconocido.');
  const ids = new Set(d.versions.map(v=>v.id));
  if (ids.has(p.demoVersion) || [...p.runs,...p.versions].some(r=>ids.has(r.datasetVersionId)))
    throw Error('Este dataset tiene entrenamientos o modelos asociados.');
  return {...p,datasets:p.datasets.filter(d=>d.id!==id),activeVersion:ids.has(p.activeVersion)?null:p.activeVersion};
}
export function updateProject(space,id,fn) {
  if (!space.projects.some(p=>p.id===id)) throw Error('Proyecto desconocido.');
  return {...space,projects:space.projects.map(p=>p.id===id?fn(p):p)};
}
export function dropProject(space,id) {
  const p=space.projects.find(p=>p.id===id);
  if (!p) throw Error('Proyecto desconocido.');
  const projects=space.projects.filter(p=>p.id!==id);
  return {...space,projects, activeProject:space.activeProject===id?(projects[0]?.id??null):space.activeProject};
}
export function originalProfile(name, accounts) {
  const matches=Object.entries(accounts).filter(([,a])=>a.name===name);
  if(name==='Analista demo' && !matches.length) return 'demo';
  return name && name!=='Analista demo' && matches.length===1 ? 'account:'+matches[0][0] : null;
}
export const rowsFor = v => v.rows ?? generate(v.seed,v.count,v.fraud);
export async function initialSpace(legacy = {}, readImported = async()=>null) {
  let p=project(initialName,'Laboratorio antifraude de Kuntur Bank.','Evaluar transferencias simuladas.');
  p=addData(p,'Operaciones de ejemplo',revision());
  p.demo=true; p.demoVersion=p.activeVersion; p.active=legacy.active??'demo';
  const source = legacy.dataset;
  if(source && (source.rows || source.seed!==1107))
    p=addData(p,source.source??'Dataset original',revision(source));
  const selected=p.activeVersion;
  for(const k of ['arch','cfg','ops','thresholds']) if(legacy[k]!=null)p[k]=legacy[k];
  for(const v of legacy.versions??[]) {
    const imported=v.source && v.source!=='Sintético';
    const importedRows=imported?await readImported(v.id):null;
    const candidate=revision({seed:v.seed,source:v.source,rows:importedRows});
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    let match=p.datasets.flatMap(d=>d.versions).find(d=>d.seed===v.seed &&
      (!imported ? !d.rows && !d.evaluationOnly : importedRows && same(d.rows,importedRows)) && same(split(rowsFor(d),v.seed)[2],v.test));
    if(!match){
      const verified=(!imported || importedRows) && same(split(rowsFor(candidate),v.seed)[2],v.test);
      match=verified?candidate:revision({seed:v.seed,evaluationOnly:true,source:v.source,rows:v.test??[]});
      p=addData(p,v.source==='Sintético'?`Histórico · semilla ${v.seed}`:(v.source??'Datos históricos'),match);
    }
    const run={id:uid(),projectId:p.id,datasetVersionId:match.id,date:v.date,arch:v.arch,cfg:v.cfg,
      status:'Registro migrado',epochs:v.epochs,metrics:v.metrics};
    p.runs.push(run); p.versions.push({...v,projectId:p.id,datasetVersionId:match.id,runId:run.id,legacy:true});
  }
  p.activeVersion=selected;
  return {revision:0,activeProject:p.id,projects:[p]};
}

let dbPromise;
function database(){
  return dbPromise??=new Promise((resolve,reject)=>{
    const r=indexedDB.open('kuntur-workspaces',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('spaces');
    r.onsuccess=()=>resolve(r.result); r.onerror=()=>{dbPromise=null;reject(r.error)};
  });
}
async function readSpace(key){
  const db=await database();
  return new Promise((ok,no)=>{const r=db.transaction('spaces').objectStore('spaces').get(key);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
}
async function legacyRows(id){
  return new Promise((ok,no)=>{const r=indexedDB.open('kuntur-datasets-v1',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onerror=()=>no(r.error);
    r.onsuccess=()=>{const db=r.result;const q=db.transaction('files').objectStore('files').get(id);
      q.onsuccess=()=>{db.close();ok(q.result)};q.onerror=()=>{db.close();no(q.error)};};});
}
export async function openSpace(profile,legacy,claim){
  const key='profile:'+profile, prior=await readSpace(key);if(prior)return prior;
  const canClaim=claim && !(await readSpace('legacy-owner'));
  const normal=await initialSpace(), migrated=canClaim?await initialSpace(legacy,legacyRows):normal;
  const db=await database();return new Promise((ok,no)=>{
    const tx=db.transaction('spaces','readwrite'),s=tx.objectStore('spaces'),existing=s.get(key),owner=s.get('legacy-owner');let value;
    owner.onsuccess=()=>{value=existing.result;if(value)return;
      const migrate=canClaim&&!owner.result;value=migrate?migrated:normal;
      if(migrate)s.add(profile,'legacy-owner');s.add(value,key);};
    tx.oncomplete=()=>ok(value);tx.onabort=()=>no(tx.error);
  });
}
export async function saveSpace(profile, previous, next){
  const db=await database();return new Promise((ok,no)=>{
    const tx=db.transaction('spaces','readwrite'),s=tx.objectStore('spaces'),key='profile:'+profile,r=s.get(key);
    const value={...next,revision:previous.revision+1};let conflict=false;
    r.onsuccess=()=>{if(r.result?.revision!==previous.revision){conflict=true;tx.abort()}else s.put(value,key)};
    tx.oncomplete=()=>ok(value);tx.onabort=()=>no(conflict?Error('El espacio cambió en otra pestaña. Recarga antes de continuar.'):tx.error);
  });
}
export async function needsLegacyClaim(profile){return !(await readSpace('profile:'+profile)) && !(await readSpace('legacy-owner'))}
