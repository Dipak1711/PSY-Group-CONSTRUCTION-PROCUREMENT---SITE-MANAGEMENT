import { useSyncExternalStore } from 'react';
import type { DB } from '../types';

export const SCHEMA_VERSION = 1;
const KEY = 'psy-erp.db';
const FILE_PREFIX = 'psy-erp.file.';
const COLLECTIONS = ['users', 'sites', 'materials', 'vendors', 'contractors', 'rates', 'requests', 'quotations', 'orders', 'receipts', 'stock', 'issues', 'bills', 'payments', 'works', 'notifications', 'activity'] as const;

export function parseDB(raw: string | null): DB | null {
  try {
    const d = JSON.parse(raw ?? 'null') as DB;
    return d && d.version === SCHEMA_VERSION && COLLECTIONS.every((k) => Array.isArray(d[k])) ? d : null;
  } catch { return null; }
}

let cache: DB | null = null;
let seeder: () => DB;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function initStorage(seed: () => DB) {
  seeder = seed;
  const raw = localStorage.getItem(KEY);
  cache = parseDB(raw);
  if (!cache) {
    if (raw) localStorage.setItem(KEY + '.unreadable', raw); // never silently destroy data we cannot read
    cache = seeder();
    persist(cache);
  }
  // Keep tabs in step (e.g. vendor quotation page open beside the Purchase Manager).
  window.addEventListener?.('storage', (e) => { if (e.key === KEY) { cache = parseDB(e.newValue) ?? cache; emit(); } });
}
function persist(db: DB) {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch { throw new Error('Browser storage is full. Remove large attachments or export a backup and reset.'); }
}
export const getDB = () => cache!;
/** All-or-nothing: the change is applied to a copy and saved only if it completes without error. */
export function commit<T>(fn: (db: DB) => T): T {
  const next = structuredClone(cache!);
  const result = fn(next);
  persist(next);
  cache = next;
  emit();
  return result;
}
export const useDB = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, getDB);

/* Attachments live under their own keys so the main record stays small. */
export const saveFile = (id: string, dataUrl: string) => {
  try { localStorage.setItem(FILE_PREFIX + id, dataUrl); }
  catch { throw new Error('Not enough browser storage for this attachment.'); }
};
export const getFile = (id: string) => localStorage.getItem(FILE_PREFIX + id);
export const removeFile = (id: string) => localStorage.removeItem(FILE_PREFIX + id);
const fileKeys = () => Object.keys(localStorage).filter((k) => k.startsWith(FILE_PREFIX));

export function exportBackup() {
  return JSON.stringify({ db: cache, files: Object.fromEntries(fileKeys().map((k) => [k, localStorage.getItem(k)])) });
}
export function importBackup(text: string) {
  const data = JSON.parse(text) as { db: unknown; files?: Record<string, string> };
  const db = parseDB(JSON.stringify(data.db));
  if (!db) throw new Error('This is not a valid PSY ERP backup file.');
  fileKeys().forEach((k) => localStorage.removeItem(k));
  Object.entries(data.files ?? {}).forEach(([k, v]) => k.startsWith(FILE_PREFIX) && localStorage.setItem(k, v));
  persist(db); cache = db; emit();
}
export function resetDemo() {
  fileKeys().forEach((k) => localStorage.removeItem(k));
  cache = seeder(); persist(cache); emit();
}
