import type { SQLiteDatabase } from 'expo-sqlite';
import { deleteFile, openCipher } from './database';
import { searchable } from './bases-import';
import { secure } from './secure';

/** Bases da pessoa em um banco cifrado só delas, separado das conversas: apagar um não mexe no outro. */
const NAME = 'radar-bases.db';
const BATCH = 100;
let db: Promise<SQLiteDatabase> | undefined;
const database = (): Promise<SQLiteDatabase> => (db ??= openCipher(NAME, 'basesKey',
  'CREATE TABLE IF NOT EXISTS lines(base TEXT NOT NULL, n INTEGER NOT NULL, search TEXT NOT NULL, cells TEXT NOT NULL, PRIMARY KEY(base, n)) WITHOUT ROWID;',
).catch((e: unknown) => { db = undefined; throw e; }));
/** Gravação e exclusão nunca se cruzam. */
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(fn: () => Promise<T>): Promise<T> => { const next = queue.then(fn, fn); queue = next.catch(() => undefined); return next; };

export interface Line { n: number; cells: string[] }

export const storeBase = (id: string, rows: string[][], onProgress: (done: number) => void): Promise<void> => serial(async () => {
  const d = await database();
  // Uma transação só: ou a base entra inteira, ou nada fica gravado.
  await d.execAsync('BEGIN');
  try {
    for (let i = 0; i < rows.length; i += BATCH) {
      const part = rows.slice(i, i + BATCH);
      await d.runAsync(`INSERT INTO lines VALUES ${part.map(() => '(?,?,?,?)').join(',')}`, part.flatMap((r, k) => [id, i + k + 1, searchable(r), JSON.stringify(r)]));
      if (i % (BATCH * 10) === 0) onProgress(i / rows.length);
    }
    await d.execAsync('COMMIT');
  } catch (e) {
    await d.execAsync('ROLLBACK').catch(() => undefined);
    throw e;
  }
});

/** Linhas que têm todas as palavras; `total` conta até 1.000 para não percorrer bases enormes à toa. */
export async function searchBase(id: string, terms: string[], limit: number): Promise<{ total: number; lines: Line[] }> {
  if (!terms.length) return { total: 0, lines: [] };
  const d = await database();
  const where = `base = ? ${terms.map(() => "AND search LIKE ? ESCAPE '\\'").join(' ')}`;
  const args = [id, ...terms.map((w) => `%${w.replace(/[\\%_]/g, '\\$&')}%`)];
  const lines = await d.getAllAsync<{ n: number; cells: string }>(`SELECT n, cells FROM lines WHERE ${where} ORDER BY n LIMIT ${limit}`, args);
  const count = lines.length < limit ? lines.length : (await d.getFirstAsync<{ c: number }>(`SELECT count(*) AS c FROM (SELECT 1 FROM lines WHERE ${where} LIMIT 1000)`, args))?.c ?? lines.length;
  return { total: count, lines: lines.map((l) => ({ n: l.n, cells: JSON.parse(l.cells) as string[] })) };
}

export const removeBase = (id: string, last: boolean): Promise<void> => serial(async () => {
  if (!last) { await (await database()).runAsync('DELETE FROM lines WHERE base = ?', id); return; }
  const old = db;
  db = undefined;
  await (await old?.catch(() => undefined))?.closeAsync();
  await deleteFile(NAME);
  await secure.remove('basesKey');
});
