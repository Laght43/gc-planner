import { getLang } from './i18n.js';

// A safety bound for files; what the browser can actually keep is its localStorage quota.
export const MAX_BACKUP_BYTES = 128 * 1024 * 1024;
export const backupBytes = text => new TextEncoder().encode(text).byteLength;
export function checkBackupSize(bytes) {
  if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > MAX_BACKUP_BYTES)
    throw new Error(getLang() === 'uk'
      ? 'Файл завеликий.'
      : 'The file is too large.');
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
