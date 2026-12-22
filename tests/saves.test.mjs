import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initialState, clone } from '../dist/core.js';
import { prepareState } from '../dist/migrations.js';
import { serializeBackup, parseBackup, checkBackupSize, backupBytes, MAX_BACKUP_BYTES } from '../dist/backups.js';
import { createSaveStore, SaveConflictError, SAVE_KEY } from '../dist/save-store.js';

const catalog = JSON.parse(await readFile(new URL('../dist/data/catalog.json', import.meta.url), 'utf8'));
const preset = rows => ({id:'build',name:'Build',version:'1',description:'',status:'custom',updated:'2026-11-01',sourceIds:[],changelog:[],variants:{general:rows}});
const fresh = () => initialState();
const memoryStorage = () => {
  const data = new Map();
  return { data, getItem:key=>data.get(key)??null, setItem:(key,value)=>data.set(key,value) };
};
const queuedLocks = () => {
  let queue = Promise.resolve();
  return {request(_name, _options, callback) {const result=queue.then(callback);queue=result.catch(()=>{});return result;}};
};

test('a full backup restores every snapshot, compact or pretty-printed', () => {
  const state = fresh();
  state.profile.wave = 12345;
  state.profile.levels['devil-horn'] = 3;
  for(let i=0;i<100;i++)state.snapshots.push({id:String(i),label:`Snapshot ${i}`,createdAt:'2026-11-01T12:00:00Z',profile:clone(state.profile),preset:preset([])});
  const exported=serializeBackup(state),pretty=JSON.stringify(state,null,2);
  assert(exported.length<pretty.length);
  for(const raw of [exported,pretty])assert.deepEqual(prepareState(parseBackup(raw),catalog),{state,notices:[]});
});

test('backup bounds are shared and use UTF-8 bytes, not character count', () => {
  assert.equal(backupBytes('ї'),2);
  checkBackupSize(MAX_BACKUP_BYTES);
  for(const size of [MAX_BACKUP_BYTES+1,-1,Infinity,NaN,1.5])assert.throws(()=>checkBackupSize(size));
  assert.throws(()=>parseBackup('{broken'));
});

test('stale tabs cannot overwrite newer data; explicit reload accepts a new baseline', async () => {
  const storage=memoryStorage(),locks=queuedLocks();
  const first=createSaveStore({storage,locks}),second=createSaveStore({storage,locks});
  const old=serializeBackup(fresh());storage.setItem(SAVE_KEY,old);first.accept(old);second.accept(old);
  const changed=fresh();changed.profile.levels.thor=6000;
  const committed=await first.write(changed);
  assert.equal(changed.saveRevision,undefined);
  assert(committed.saveRevision);
  const latest=storage.getItem(SAVE_KEY);
  const stale=fresh();stale.profile.levels.zeus=100;
  await assert.rejects(second.write(stale),SaveConflictError);
  assert.equal(storage.getItem(SAVE_KEY),latest);
  second.accept(latest);
  const merged=parseBackup(latest);merged.profile.levels.zeus=100;
  const next=await second.write(merged);
  assert.equal(next.profile.levels.thor,6000);
  assert.equal(next.profile.levels.zeus,100);
  assert.notEqual(next.saveRevision,committed.saveRevision);
});

test('two simultaneous writes from the same baseline are serialized and only one wins', async () => {
  const storage=memoryStorage(),locks=queuedLocks();
  const a=createSaveStore({storage,locks}),b=createSaveStore({storage,locks});
  const left=fresh(),right=fresh();left.profile.name='Left';right.profile.name='Right';
  const results=await Promise.allSettled([a.write(left),b.write(right)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert(results.find(r=>r.status==='rejected').reason instanceof SaveConflictError);
  assert.equal(parseBackup(storage.getItem(SAVE_KEY)).profile.name,'Left');
});

test('deletion or replacement by an older client also invalidates the baseline', async () => {
  const storage=memoryStorage(),locks=queuedLocks(),store=createSaveStore({storage,locks});
  const raw=serializeBackup(fresh());storage.setItem(SAVE_KEY,raw);store.accept(raw);
  storage.data.delete(SAVE_KEY);
  await assert.rejects(store.write(fresh()),SaveConflictError);
  assert.equal(storage.getItem(SAVE_KEY),null);
  const older=fresh();older.profile.name='Older app';storage.setItem(SAVE_KEY,JSON.stringify(older));
  await assert.rejects(store.write(fresh()),SaveConflictError);
  assert.equal(parseBackup(storage.getItem(SAVE_KEY)).profile.name,'Older app');
});

test('migration/restore saves a byte-for-byte original before replacing the primary save', async () => {
  const storage=memoryStorage(),store=createSaveStore({storage,locks:queuedLocks()});
  const old='{"schemaVersion":1,"original":"unchanged"}';
  storage.setItem(SAVE_KEY,old);store.accept(old);
  await store.write(fresh(),{backupOriginal:true});
  assert.equal(storage.getItem(SAVE_KEY+':backup-before-change'),old);
  const damaged='{damaged';storage.setItem(SAVE_KEY,damaged);store.accept(damaged);
  await store.write(fresh(),{backupOriginal:true});
  assert.equal(storage.getItem(SAVE_KEY+':backup-before-change'),damaged);
});

test('quota or backup failure leaves the original untouched and does not advance the baseline', async () => {
  for(const failingKey of [SAVE_KEY,SAVE_KEY+':backup-before-change']) {
    const storage=memoryStorage(),old=serializeBackup(fresh());storage.setItem(SAVE_KEY,old);
    const store=createSaveStore({storage,locks:queuedLocks()});store.accept(old);
    const put=storage.setItem;storage.setItem=(key,value)=>{if(key===failingKey)throw new Error('QuotaExceededError');put(key,value);};
    await assert.rejects(store.write(fresh(),{backupOriginal:true}),/QuotaExceeded/);
    assert.equal(storage.getItem(SAVE_KEY),old);
    storage.setItem=put;
    await store.write(fresh(),{backupOriginal:true});
    assert.equal(storage.getItem(SAVE_KEY+':backup-before-change'),old);
  }
});

test('browsers without a safe locking backend keep the primary save unchanged', async () => {
  const storage=memoryStorage(),store=createSaveStore({storage,locks:null,indexedDB:null});
  await assert.rejects(store.write(fresh()),/Safe browser storage is unavailable/);
  assert.equal(storage.getItem(SAVE_KEY),null);
});
