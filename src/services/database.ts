import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';
import { secure } from './secure';
import type { Conversation } from './chat-types';
import type { AnalysisResult } from './types';

const NAME = 'radar-history.db';
const LIMIT = 50;
let db: Promise<SQLite.SQLiteDatabase> | undefined;

/** Apagar um banco que nunca existiu não é falha: é o estado de quem nunca ativou o recurso. */
export async function deleteFile(name: string): Promise<void> {
  await SQLite.deleteDatabaseAsync(name).catch((e: unknown) => {
    if (!/not found|not exist/i.test(String(e))) throw e;
  });
}

/** Abre um banco SQLCipher com chave própria guardada no Keystore. */
export async function openCipher(name: string, keyName: 'dbKey' | 'basesKey', schema: string): Promise<SQLite.SQLiteDatabase> {
  let key = await secure.get(keyName);
  if (!key || !/^[a-f0-9]{64}$/.test(key)) {
    // Sem a chave antiga, um arquivo que tenha sobrado é ilegível para sempre e impediria o uso do recurso.
    await deleteFile(name);
    key = Array.from(await Crypto.getRandomBytesAsync(32), (x) => x.toString(16).padStart(2, '0')).join('');
    await secure.set(keyName, key);
  }
  const d = await SQLite.openDatabaseAsync(name);
  try {
    await d.execAsync(`PRAGMA key = '${key}';`);
    // SQLite comum ignora PRAGMA key em silêncio e gravaria tudo em texto puro.
    const cipher = await d.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version;');
    if (!cipher?.cipher_version) throw new Error('SQLCIPHER_UNAVAILABLE');
    await d.execAsync(`PRAGMA secure_delete = ON; ${schema}`);
    return d;
  } catch (e) {
    await d.closeAsync();
    throw e;
  }
}

const open = (): Promise<SQLite.SQLiteDatabase> => openCipher(NAME, 'dbKey', 'CREATE TABLE IF NOT EXISTS history(id TEXT PRIMARY KEY, created TEXT NOT NULL, payload TEXT NOT NULL); CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY, created TEXT NOT NULL, payload TEXT NOT NULL);');

const database = (): Promise<SQLite.SQLiteDatabase> =>
  (db ??= open().catch((e: unknown) => { db = undefined; throw e; }));

type Table = 'history' | 'chats';

async function load<T>(table: Table): Promise<T[]> {
  const d = await database();
  const rows = await d.getAllAsync<{ payload: string }>(`SELECT payload FROM ${table} ORDER BY created DESC LIMIT ?`, LIMIT);
  return rows.flatMap((r) => {
    try { return [JSON.parse(r.payload) as T]; } catch { return []; }
  });
}

async function save(table: Table, id: string, date: string, value: unknown): Promise<void> {
  const d = await database();
  await d.runAsync(`INSERT OR REPLACE INTO ${table} VALUES (?,?,?)`, id, date, JSON.stringify(value));
  await d.runAsync(`DELETE FROM ${table} WHERE id NOT IN (SELECT id FROM ${table} ORDER BY created DESC LIMIT ?)`, LIMIT);
}

export const loadHistory = (): Promise<AnalysisResult[]> => load('history');
export const saveHistory = (r: AnalysisResult): Promise<void> => save('history', r.id, r.createdAt, r);
export const loadChats = (): Promise<Conversation[]> => load('chats');
export const saveChat = (c: Conversation): Promise<void> => save('chats', c.id, c.updatedAt, c);
export async function removeChat(id: string): Promise<void> { await (await database()).runAsync('DELETE FROM chats WHERE id = ?', id); }

/** Apaga só uma das listas quando a outra continua em uso; sem nenhuma, some o arquivo inteiro e a chave. */
export async function forget(table: Table, keepOther: boolean): Promise<void> {
  if (!keepOther) return wipeHistory();
  await (await database()).execAsync(`DELETE FROM ${table};`);
}

export async function wipeHistory(): Promise<void> {
  const old = db;
  db = undefined;
  await (await old?.catch(() => undefined))?.closeAsync();
  await deleteFile(NAME);
  await secure.remove('dbKey');
}
