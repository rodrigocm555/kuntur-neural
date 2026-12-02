import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {generate,split,experiment,create,train,predict,release,scores,metrics,tf} from '../src/engine.js';
import {project,revision,addData,selectData,removeData,dropProject,updateProject,locate,originalProfile,openSpace,saveSpace,rowsFor} from '../src/workspace.js';

test('Migración atómica una sola vez; conserva originales y no duplica registros entre perfiles',async()=>{
  const seed=412,sets=split(generate(seed),seed),ver={id:'antiguo',arch:[3],cfg:{},seed,source:'Sintético',test:sets[2],date:'2025-01-01',epochs:2};
  const legacy={dataset:{seed:99,rows:null},ops:[{id:'op',state:'Aprobada por analista'}],active:ver.id,versions:[ver],thresholds:[12,88]};
  const backup=structuredClone(legacy);
  const [left,right]=await Promise.all([openSpace('migration-a',legacy,true),openSpace('migration-b',legacy,true)]);
  const owner=left.projects[0].active===ver.id?'migration-a':'migration-b',p=(owner==='migration-a'?left:right).projects[0],other=(owner==='migration-a'?right:left).projects[0];
  assert.equal(p.name,'Detección de fraude transaccional');assert.equal(locate(p).version.seed,99);
  assert.deepEqual(p.ops,legacy.ops);assert.deepEqual(p.thresholds,[12,88]);assert.equal(p.demo,true);
  assert.deepEqual(locate(p,p.versions[0].datasetVersionId).version.seed,seed);
  assert.deepEqual(p.versions[0].test,ver.test);assert.equal(p.versions[0].runId,p.runs[0].id);
  assert.deepEqual(legacy,backup);assert.equal(other.versions.length,0);assert.equal(other.ops.length,0);
  assert.deepEqual((await openSpace(owner,{},false)).projects,[p]);
  assert.equal(originalProfile('Ana',{'a@test':{name:'Ana'},'b@test':{name:'Ana'}}),null);
});

test('Generación configurable, particiones reproducibles y validación por clase',()=>{
  const a=generate(71,400,25),b=generate(71,400,25);assert.deepEqual(a,b);
  const sets=split(a,71,[60,20,20]);assert.deepEqual(sets.map(s=>s.length),[240,80,80]);
  assert.deepEqual(sets.map(s=>s.filter(r=>r.y).length),[60,20,20]);
  assert.equal(new Set(sets.flat().map(r=>r.id)).size,400);
  for(const args of [[0,10001,10],[0,20,5],[0,100,100],[1.5,100,10]])assert.throws(()=>generate(...args));
  for(const proportions of [[70,20,15],[90,0,10],[1,1,98]])assert.throws(()=>split(a.slice(0,50),71,proportions));
});

test('Una nueva versión no modifica sus predecesoras; protección por run o modelo',()=>{
  let p=addData(project('Fraude comercio'),'Muestra',revision({seed:10}));const id=p.datasets[0].id,v1=p.activeVersion;
  p=addData(p,'Muestra',revision({seed:11}),id);const v2=p.activeVersion;
  assert.equal(locate(selectData(p,v1)).version.seed,10);assert.equal(locate(p).version.seed,11);
  for(const key of ['versions','runs'])assert.throws(()=>removeData({...p,[key]:[{datasetVersionId:v1}]},id),/asociados/);
  assert.equal(removeData(p,id).activeVersion,null);assert.equal(p.activeVersion,v2);assert.throws(()=>selectData(p,'ajeno'));
});

test('Persistencia por proyecto: ajustes, modelos, evaluación, decisiones y borrado sin afectar al vecino',async()=>{
  let space=await openSpace('workflow',{},false);
  const make=async(name,hidden,seed)=>{
    let p=addData(project(name),'Transferencias',revision({seed,count:100,fraud:20}));
    p.arch=hidden;p.cfg={batch:16,epochs:1,lr:.01,weighted:true};const v=locate(p).version,sets=split(rowsFor(v),seed),m=create(hidden,.01,seed);
    try{
      await train(m,sets,p.cfg,{},()=>{});const snapshot=experiment(v,sets,hidden,p.cfg);
      const risk=predict(m,sets[2][0].x).risk;
      let bytes;await m.save(tf.io.withSaveHandler(async d=>{bytes=d;return {modelArtifactsInfo:tf.io.getModelArtifactsInfoForJSON(d)}}));
      const loaded=await tf.loadLayersModel(tf.io.fromMemory(bytes));try{assert.equal(predict(loaded,sets[2][0].x).risk,risk)}finally{release(loaded)}
      const run={id:crypto.randomUUID(),datasetVersionId:v.id,projectId:p.id,metrics:metrics(sets[2],scores(m,sets[2]))};
      const model={...snapshot,projectId:p.id,datasetVersionId:v.id,runId:run.id,id:crypto.randomUUID()};
      return {...p,active:model.id,runs:[run],versions:[model],thresholds:[20,85],ops:[{risk,state:'Pendiente',modelId:model.id}]};
    }finally{release(m)}
  };
  const a=await make('Norte',[4],55),b=await make('Sur',[8,3],57);
  space=await saveSpace('workflow',space,{...space,projects:[a,b],activeProject:a.id});
  let next=updateProject(space,a.id,p=>({...p,name:'Norte II',ops:p.ops.map(o=>({...o,state:'Aprobada por analista'}))}));
  next=updateProject(next,b.id,p=>({...p,name:'Sur II',thresholds:[30,70]}));
  const saved=await saveSpace('workflow',space,{...next,activeProject:b.id});
  await assert.rejects(saveSpace('workflow',space,space),/otra pestaña/);
  const recovered=await openSpace('workflow');assert.deepEqual(recovered,saved);
  assert.deepEqual(recovered.projects[0].arch,[4]);assert.deepEqual(recovered.projects[1].arch,[8,3]);
  assert.equal(recovered.projects[1].ops[0].state,'Pendiente');assert.equal(recovered.projects[0].ops[0].state,'Aprobada por analista');
  const reduced=await saveSpace('workflow',saved,dropProject(saved,b.id));assert.equal(reduced.activeProject,a.id);assert.deepEqual(reduced.projects,[saved.projects[0]]);
});
