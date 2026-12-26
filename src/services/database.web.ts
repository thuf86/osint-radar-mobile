import type { AnalysisResult } from './types';
export async function loadHistory():Promise<AnalysisResult[]>{return [];}
export async function saveHistory(_r:AnalysisResult){throw Error('NATIVE_ONLY');}
export async function wipeHistory(){}
