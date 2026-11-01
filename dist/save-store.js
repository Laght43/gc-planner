import { createId } from './ids.js';
import { serializeBackup } from './backups.js';
import { getLang } from './i18n.js';

export const SAVE_KEY = 'gc-planner:v1';
export class SaveConflictError extends Error {
  constructor() { super('Save changed in another tab.'); this.name = 'SaveConflictError'; }
}

// Safari versions without Web Locks can serialize the same critical section
// with an IndexedDB readwrite transaction. No account data is stored here.
async function withDatabaseLock(indexedDB, key, commit) {
  const db = await new Promise((resolve, reject) => {
    let blocked = false;
    const request = indexedDB.open('gc-planner-write-lock', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('locks');
    request.onsuccess = () => blocked ? request.result.close() : resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => {blocked=true;reject(new Error(getLang()==='uk' ? 'Закрийте інші вкладки планера та повторіть збереження.' : 'Close other planner tabs and retry saving.'));};
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('locks', 'readwrite');
      let result, failure;
      transaction.objectStore('locks').get(key).onsuccess = () => {
        try { result = commit(); } catch (error) { failure = error; transaction.abort(); }
      };
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = transaction.onerror = () => reject(failure ?? transaction.error);
    });
  } finally { db.close(); }
}

// The exact persisted value is the baseline, including saves from older clients
// without revision metadata. Web Locks serialize the compare-and-write across
// tabs on HTTPS/localhost. A stale baseline is never accepted implicitly.
export function createSaveStore({ storage, key = SAVE_KEY, locks = globalThis.navigator?.locks, indexedDB = globalThis.indexedDB } = {}) {
  let baseline = null;
  return {
    current: () => storage.getItem(key),
    accept(raw) { baseline = raw; },
    async write(candidate, { backupOriginal = false } = {}) {
      const expected = baseline;
      const next = structuredClone(candidate);
      next.updatedAt = new Date().toISOString();
      next.saveRevision = createId();
      const raw = serializeBackup(next);
      const commit = () => {
        if (storage.getItem(key) !== expected) throw new SaveConflictError();
        // Fail closed if the recovery copy cannot be stored. Never replace the
        // only original during migration or explicit account restoration.
        if (backupOriginal && expected !== null) {
          storage.setItem(key + ':backup-before-change', expected);
          let version;
          try { version = JSON.parse(expected).schemaVersion; } catch { /* Damaged originals are still backed up. */ }
          if (version === 1) storage.setItem(key + ':backup-v1', expected);
        }
        if (storage.getItem(key) !== expected) throw new SaveConflictError();
        storage.setItem(key, raw);
        baseline = raw;
        return next;
      };
      if (locks?.request) return locks.request(key + ':write', { mode: 'exclusive' }, commit);
      if (indexedDB) return withDatabaseLock(indexedDB, key, commit);
      throw new Error(getLang()==='uk'
        ? 'Безпечне збереження у браузері недоступне. Експортуйте дані перед закриттям вкладки.'
        : 'Safe browser storage is unavailable. Export your data before closing this tab.');
    }
  };
}
