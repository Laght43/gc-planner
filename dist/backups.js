import { getLang } from './i18n.js';

// Full account backups include historical catalogs. The old 5 MiB limit was
// smaller than files produced by our own exporter. Catalog-only imports retain
// their independent 5 MiB bound.
export const MAX_BACKUP_BYTES = 128 * 1024 * 1024;
export const backupBytes = text => new TextEncoder().encode(text).byteLength;
export function checkBackupSize(bytes) {
  if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > MAX_BACKUP_BYTES)
    throw new Error(getLang() === 'uk'
      ? 'Резервна копія перевищує 128 МіБ. Зменште історію та повторіть експорт.'
      : 'Backup exceeds 128 MiB. Reduce the history and export again.');
}
export function serializeBackup(state) {
  const raw = JSON.stringify(state);
  checkBackupSize(backupBytes(raw));
  return raw;
}
export function parseBackup(raw) {
  checkBackupSize(backupBytes(raw));
  return JSON.parse(raw);
}
