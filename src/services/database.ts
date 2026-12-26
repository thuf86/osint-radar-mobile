import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import { secure } from './secure';
import type { AnalysisResult } from './types';
let db:Promise<SQLite.SQLiteDatabase>|undefined;
async function open(){
  let key=await secure.get('dbKey');
  if(!key){key=Array.from(await Crypto.getRandomBytesAsync(32),x=>x.toString(16).padStart(2,'0')).join('');await secure.set('dbKey',key);}
  if(!/^[a-f0-9]{64}$/.test(key))throw Error('DB_KEY');
  const d=await SQLite.openDatabaseAsync('radar-history.db');
  try{await d.execAsync("PRAGMA key = '"+key+"';");
    const cipher=await d.getFirstAsync<{cipher_version:string}>('PRAGMA cipher_version;');
    if(!cipher?.cipher_version)throw Error('SQLCIPHER_UNAVAILABLE');
    await d.execAsync('PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS history(id TEXT PRIMARY KEY, created TEXT NOT NULL, payload TEXT NOT NULL);');return d;
  }catch(e){await d.closeAsync();throw e;}
}
function database(){return db??=open().catch(e=>{db=undefined;throw e;});}
export async function loadHistory():Promise<AnalysisResult[]>{const d=await database();return (await d.getAllAsync<{payload:string}>('SELECT payload FROM history ORDER BY created DESC LIMIT 50')).map(r=>JSON.parse(r.payload));}
export async function saveHistory(r:AnalysisResult){const d=await database();await d.runAsync('INSERT OR REPLACE INTO history VALUES (?,?,?)',r.id,r.createdAt,JSON.stringify(r));await d.runAsync('DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY created DESC LIMIT 50)');}
export async function wipeHistory(){const old=db;db=undefined;if(old){const d=await old.catch(()=>undefined);if(d) await d.closeAsync();}await SQLite.deleteDatabaseAsync('radar-history.db').catch(e=>{if(!String(e).includes('not exist'))throw e;});await secure.remove('dbKey');}
