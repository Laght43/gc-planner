// Real app event handlers with a DOM adapter; browser layout is outside this test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initialState, clone } from '../dist/core.js';
import { SAVE_KEY } from '../dist/save-store.js';
import { serializeBackup } from '../dist/backups.js';

const catalog=JSON.parse(await readFile(new URL('../dist/data/catalog.json',import.meta.url),'utf8'));
const fresh=()=>{const state=initialState();state.profile.name='Initial';state.profile.wave=1000;return state;};
let sequence=0;
async function withApp(raw,run,{locks={request:async(_name,_options,callback)=>callback()}}={}) {
  const keys=['document','window','location','localStorage','fetch','confirm','FormData'];
  const saved=Object.fromEntries(keys.map(k=>[k,globalThis[k]]));
  const storage=new Map(raw===null?[]:[[SAVE_KEY,raw]]),handlers={},windowHandlers={},timers=[];
  const realSetTimeout=globalThis.setTimeout;
  globalThis.setTimeout=(fn,ms,...args)=>{const id=realSetTimeout(fn,ms,...args);timers.push(id);return id;};
  const element=()=>({innerHTML:'',textContent:'',open:false,classList:{add(){},remove(){},toggle(){}},showModal(){this.open=true;},close(){this.open=false;}});
  const nodes=Object.fromEntries(['#app','#page-content','#modal','#toast','.skip','#confirm-import'].map(k=>[k,element()]));
  let download;
  globalThis.document={documentElement:{lang:'en'},title:'',
    querySelector:s=>nodes[s]??null,
    querySelectorAll:()=>[],addEventListener:(type,handler)=>(handlers[type]??=[]).push(handler),
    createElement:()=>({click(){download=saved.fetch(this.href).then(r=>r.json());}})};
  globalThis.window={addEventListener:(type,handler)=>windowHandlers[type]=handler,scrollTo(){},navigator:{locks}};
  globalThis.location={hash:'#data'};globalThis.confirm=()=>true;
  globalThis.localStorage={getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)};
  globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(await readFile(new URL(`../dist/${url.replace('./','')}`,import.meta.url),'utf8'))});
  const tick=()=>new Promise(resolve=>setTimeout(resolve,10));
  const click=async dataset=>{const button={dataset};for(const handler of handlers.click??[])handler({target:{closest:()=>button},preventDefault(){}});await tick();};
  const editAccount=async(account,value,id)=>{for(const handler of handlers.change??[])await handler({target:{dataset:{account,id},value:String(value)}});};
  const submitProfile=async(name,wave,levels={})=>{
    await editAccount('name',name);await editAccount('wave',wave);
    for(const [id,level]of Object.entries(levels))await editAccount('level',level,id);
  };
  const exportData=async()=>{download=undefined;await click({action:'export'});assert(download,'export should trigger a file download');return download;};
  const route=async page=>{location.hash='#'+page;windowHandlers.hashchange();await tick();};
  try {
    await import(`../dist/app.js?save-ui-${++sequence}`);
    for(let i=0;i<100&&!nodes['#page-content'].innerHTML;i++)await tick();
    assert.doesNotMatch(nodes['#app'].innerHTML,/Could not load GC Planner/);
    await run({storage,nodes,handlers,windowHandlers,click,submitProfile,editAccount,exportData,route,tick});
  } finally {
    timers.forEach(clearTimeout);globalThis.setTimeout=realSetTimeout;
    for(const key of keys)if(saved[key]===undefined)delete globalThis[key];else globalThis[key]=saved[key];
  }
}

test('dirty-tab conflict protects the remote save, exports local edits and requires explicit reload',async()=>{
  const raw=serializeBackup(fresh());
  await withApp(raw,async({storage,nodes,windowHandlers,click,submitProfile,exportData})=>{
    await click({action:'level',id:'castle'}); // an open dialog makes this tab dirty
    const remote=fresh();remote.profile.name='Remote';remote.profile.wave=2000;remote.profile.levels.zeus=3000;remote.saveRevision='remote-1';
    const remoteRaw=serializeBackup(remote);storage.set(SAVE_KEY,remoteRaw);
    windowHandlers.storage({key:SAVE_KEY,newValue:remoteRaw});
    assert.match(nodes['#app'].innerHTML,/data-action="load-latest"/);
    await submitProfile('Local edits',1000,{thor:6000});
    assert.equal(storage.get(SAVE_KEY),remoteRaw);
    const local=await exportData();assert.equal(local.profile.name,'Local edits');assert.equal(local.profile.levels.thor,6000);
    globalThis.confirm=()=>false;await click({action:'load-latest'});
    assert.equal((await exportData()).profile.name,'Local edits');
    globalThis.confirm=()=>true;await click({action:'load-latest'});
    assert.equal((await exportData()).profile.name,'Remote');
    await submitProfile('Remote plus new edit',2000,{thor:6001});
    const committed=JSON.parse(storage.get(SAVE_KEY));
    assert.equal(committed.profile.levels.zeus,3000);assert.equal(committed.profile.levels.thor,6001);
    assert.notEqual(committed.saveRevision,'remote-1');
    assert.doesNotMatch(nodes['#app'].innerHTML,/data-action="load-latest"/);
  });
});

test('saving is protected even when the external storage event was never delivered',async()=>{
  await withApp(serializeBackup(fresh()),async({storage,nodes,submitProfile,exportData})=>{
    const remote=fresh();remote.profile.name='Missed event';const raw=serializeBackup(remote);storage.set(SAVE_KEY,raw);
    await submitProfile('Local without event',1001,{thor:7000});
    assert.equal(storage.get(SAVE_KEY),raw);
    assert.equal((await exportData()).profile.levels.thor,7000);
    assert.match(nodes['#app'].innerHTML,/data-action="load-latest"/);
  });
});

test('an adjusted save backs up the original browser bytes; an import backs up the save it replaces',async()=>{
  const older=fresh();older.profile.levels['retired-hero']=200;older.profile.levels.worm=100;
  const raw=JSON.stringify(older,null,2);
  await withApp(raw,async({storage,nodes,handlers,exportData})=>{
    assert.equal(storage.get(SAVE_KEY+':backup-before-change'),raw);
    assert.deepEqual(JSON.parse(storage.get(SAVE_KEY)).profile.levels,{worm:100});
    for(const handler of handlers.change)await handler({target:{id:'import-file',dataset:{},files:[{size:new Blob([raw]).size,text:async()=>raw}],value:'old.json'}});
    assert.match(nodes['#modal'].innerHTML,/retired-hero/); // the restore dialog names what will be skipped
    assert.equal(typeof nodes['#confirm-import'].onclick,'function');
    const beforeRestore=storage.get(SAVE_KEY);await nodes['#confirm-import'].onclick();
    assert.equal(storage.get(SAVE_KEY+':backup-before-change'),beforeRestore);
    assert.deepEqual((await exportData()).profile.levels,{worm:100});
  });
});

test('a v2 save is not touched: it can be downloaded and the page says why it does not open',async()=>{
  const raw=JSON.stringify({...fresh(),schemaVersion:2,catalog});
  await withApp(raw,async({storage,nodes,submitProfile})=>{
    assert.match(nodes['#app'].innerHTML,/older GC Planner/);
    assert.match(nodes['#page-content'].innerHTML,/data-action="export-corrupt"/);
    await submitProfile('Typed over',1);
    assert.equal(storage.get(SAVE_KEY),raw);
  });
});

test('a backup with history passes the actual file input handler and restores all snapshots',async()=>{
  const backup=fresh();
  const preset={id:'history',name:'History',version:'1',description:'',status:'custom',updated:'2026-11-01',sourceIds:[],changelog:[],variants:{general:[]}};
  for(let i=0;i<100;i++)backup.snapshots.push({id:String(i),label:'Snapshot',createdAt:'2026-11-01T00:00:00Z',profile:clone(backup.profile),preset:clone(preset)});
  const raw=JSON.stringify(backup,null,2);
  await withApp(serializeBackup(fresh()),async({nodes,handlers,exportData})=>{
    for(const handler of handlers.change)await handler({target:{id:'import-file',dataset:{},files:[{size:new Blob([raw]).size,text:async()=>raw}],value:'large.json'}});
    assert.equal(typeof nodes['#confirm-import'].onclick,'function');await nodes['#confirm-import'].onclick();
    assert.equal((await exportData()).snapshots.length,100);
  });
});

test('invalid import never replaces the original browser save',async()=>{
  const raw=serializeBackup(fresh());
  await withApp(raw,async({storage,nodes,handlers})=>{
    const invalid=fresh();invalid.profile.levels.thor='bad';
    for(const handler of handlers.change)await handler({target:{id:'import-file',dataset:{},files:[{size:1000,text:async()=>JSON.stringify(invalid)}],value:'bad.json'}});
    assert.equal(storage.get(SAVE_KEY),raw);
    assert.notEqual(typeof nodes['#confirm-import'].onclick,'function');
  });
});

test('a delayed inline save warns on tab close and keeps edits typed meanwhile',async()=>{
  let release;
  const locks={request:(_name,_options,callback)=>new Promise(resolve=>{release=()=>resolve(callback());})};
  await withApp(serializeBackup(fresh()),async({storage,windowHandlers,editAccount,tick})=>{
    const first=editAccount('name','First save');await tick();
    assert.equal(typeof release,'function');
    let prevented=false;
    windowHandlers.beforeunload({preventDefault(){prevented=true;}});
    assert.equal(prevented,true);
    // The second edit lands in memory while the first write still holds the lock.
    const second=editAccount('level','5000','thor');await tick();
    assert.equal(JSON.parse(storage.get(SAVE_KEY)).profile.name,'Initial');
    let commit=release;release=undefined;commit();await tick();
    assert.equal(typeof release,'function','the queued edit needs its own write');
    assert.equal(JSON.parse(storage.get(SAVE_KEY)).profile.name,'First save');
    commit=release;commit();await Promise.all([first,second]);
    const saved=JSON.parse(storage.get(SAVE_KEY));
    assert.equal(saved.profile.name,'First save');assert.equal(saved.profile.levels.thor,5000);
    prevented=false;windowHandlers.beforeunload({preventDefault(){prevented=true;}});
    assert.equal(prevented,false);
  },{locks});
});

test('a delayed dialog save rejects duplicate submissions',async()=>{
  let release;
  const locks={request:(_name,_options,callback)=>new Promise(resolve=>{release=()=>resolve(callback());})};
  await withApp(serializeBackup(fresh()),async({storage,handlers,windowHandlers})=>{
    const submitLevel=async level=>{
      globalThis.FormData=class {get(key){return key==='level'?String(level):null;}};
      for(const handler of handlers.submit??[])await handler({target:{id:'level-form',dataset:{id:'thor'},querySelector:()=>null},preventDefault(){}});
    };
    const pending=submitLevel(5000);
    assert.equal(typeof release,'function');
    let prevented=false;
    windowHandlers.beforeunload({preventDefault(){prevented=true;}});
    assert.equal(prevented,true);
    await submitLevel(9999);
    release();await pending;
    assert.equal(JSON.parse(storage.get(SAVE_KEY)).profile.levels.thor,5000);
  },{locks});
});

test('a queued storage event adopts the actual latest save and uses the common preparation',async()=>{
  await withApp(serializeBackup(fresh()),async({storage,windowHandlers,exportData})=>{
    const latest=fresh();latest.profile.name='Latest';latest.profile.levels={worm:100,'retired-hero':5};
    storage.set(SAVE_KEY,serializeBackup(latest));
    windowHandlers.storage({key:SAVE_KEY,newValue:serializeBackup(fresh())});
    const exported=await exportData();
    assert.equal(exported.profile.name,'Latest');assert.deepEqual(exported.profile.levels,{worm:100});
  });
});

test('failed startup validation preserves the original and a later restore backs it up',async()=>{
  const invalid=fresh();invalid.profile.levels.thor='invalid';const raw=serializeBackup(invalid);
  await withApp(raw,async({storage,nodes,handlers})=>{
    assert.equal(storage.get(SAVE_KEY),raw);
    assert.match(nodes['#page-content'].innerHTML,/data-action="export-corrupt"/);
    assert.doesNotMatch(nodes['#page-content'].innerHTML,/data-action="restore-previous"/);
    const valid=serializeBackup(fresh());
    for(const handler of handlers.change)await handler({target:{id:'import-file',dataset:{},files:[{size:valid.length,text:async()=>valid}],value:'valid.json'}});
    await nodes['#confirm-import'].onclick();
    assert.equal(storage.get(SAVE_KEY+':backup-before-change'),raw);
    assert.match(nodes['#page-content'].innerHTML,/data-action="restore-previous"/);
    assert.equal(JSON.parse(storage.get(SAVE_KEY)).profile.name,'Initial');
  });
});

test('previous data comes back with one confirmed button, and pressing it again undoes that',async()=>{
  const current=serializeBackup({...fresh(),profile:{...fresh().profile,name:'Current'}}),previous=serializeBackup({...fresh(),profile:{...fresh().profile,name:'Previous'}});
  await withApp(current,async({storage,nodes,click,route})=>{
    const name=key=>JSON.parse(storage.get(key)).profile.name,BACKUP=SAVE_KEY+':backup-before-change';
    storage.set(BACKUP,previous);await route('account');await route('data');
    await click({action:'restore-previous'});
    assert.match(nodes['#modal'].innerHTML,/Previous/);
    assert.equal(storage.get(SAVE_KEY),current);assert.equal(storage.get(BACKUP),previous); // nothing changes before the answer
    await nodes['#confirm-import'].onclick();
    assert.equal(name(SAVE_KEY),'Previous');assert.equal(storage.get(BACKUP),current);
    await click({action:'restore-previous'});await nodes['#confirm-import'].onclick();
    assert.equal(name(SAVE_KEY),'Current');assert.equal(name(BACKUP),'Previous');
  });
});

test('a previous copy that cannot be opened is offered as a file and changes nothing',async()=>{
  const current=serializeBackup(fresh());
  for(const bad of [JSON.stringify({...fresh(),schemaVersion:2}),'{broken'])await withApp(current,async({storage,nodes,click})=>{
    storage.set(SAVE_KEY+':backup-before-change',bad);
    await click({action:'restore-previous'});
    assert.match(nodes['#modal'].innerHTML,/data-action="export-previous"/);
    assert.equal(nodes['#confirm-import'].onclick,undefined);
    assert.equal(storage.get(SAVE_KEY),current);assert.equal(storage.get(SAVE_KEY+':backup-before-change'),bad);
  });
});
