import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';
import { secure } from './secure';
import type { AnalysisResult } from './types';

const NAME = 'radar-history.db';
const LIMIT = 50;
let db: Promise<SQLite.SQLiteDatabase> | undefined;

/** Apagar um banco que nunca existiu não é falha: é o estado de quem nunca ativou o histórico cifrado. */
async function deleteFile(): Promise<void> {
  await SQLite.deleteDatabaseAsync(NAME).catch((e: unknown) => {
    if (!/not found|not exist/i.test(String(e))) throw e;
  });
}

async function open(): Promise<SQLite.SQLiteDatabase> {
  let key = await secure.get('dbKey');
  if (!key || !/^[a-f0-9]{64}$/.test(key)) {
    // Sem a chave antiga, um arquivo que tenha sobrado é ilegível para sempre e impediria o uso do histórico.
    await deleteFile();
    key = Array.from(await Crypto.getRandomBytesAsync(32), (x) => x.toString(16).padStart(2, '0')).join('');
    await secure.set('dbKey', key);
  }
  const d = await SQLite.openDatabaseAsync(NAME);
  try {
    await d.execAsync(`PRAGMA key = '${key}';`);
    // SQLite comum ignora PRAGMA key em silêncio e gravaria tudo em texto puro.
    const cipher = await d.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version;');
    if (!cipher?.cipher_version) throw new Error('SQLCIPHER_UNAVAILABLE');
    await d.execAsync('PRAGMA secure_delete = ON; CREATE TABLE IF NOT EXISTS history(id TEXT PRIMARY KEY, created TEXT NOT NULL, payload TEXT NOT NULL);');
    return d;
  } catch (e) {
    await d.closeAsync();
    throw e;
  }
}

const database = (): Promise<SQLite.SQLiteDatabase> =>
  (db ??= open().catch((e: unknown) => { db = undefined; throw e; }));

export async function loadHistory(): Promise<AnalysisResult[]> {
  const d = await database();
  const rows = await d.getAllAsync<{ payload: string }>('SELECT payload FROM history ORDER BY created DESC LIMIT ?', LIMIT);
  return rows.flatMap((r) => {
    try { return [JSON.parse(r.payload) as AnalysisResult]; } catch { return []; }
  });
}

export async function saveHistory(r: AnalysisResult): Promise<void> {
  const d = await database();
  await d.runAsync('INSERT OR REPLACE INTO history VALUES (?,?,?)', r.id, r.createdAt, JSON.stringify(r));
  await d.runAsync('DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY created DESC LIMIT ?)', LIMIT);
}

export async function wipeHistory(): Promise<void> {
  const old = db;
  db = undefined;
  await (await old?.catch(() => undefined))?.closeAsync();
  await deleteFile();
  await secure.remove('dbKey');
}
