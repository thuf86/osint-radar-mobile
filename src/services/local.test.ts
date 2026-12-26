import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phoneMetadata,localReport,redact } from './local.ts';
import type { AnalysisResult } from './types.ts';
test('phone metadata from synthetic reserved NANP number; offline',()=>{
 const r=phoneMetadata('+1 212 555 0100','en');
 assert.equal(r.callingCode,'1');assert.equal(r.countryCode,'US');assert.equal(r.e164,'+12125550100');assert.throws(()=>phoneMetadata('12345','pt'));
});
test('redacted persistent result strips number, sources and generated report',()=>{
 const r:AnalysisResult={id:'test',kind:'phone',createdAt:'2026-12-25',data:phoneMetadata('+1 212 555 0100','en'),steps:[],sources:[{title:'test',url:'https://example.org/+12125550100',domain:'example.org'}],report:{markdown:'+12125550100',generatedBy:'gemini'}};
 const safe=JSON.stringify(redact(r,'en'));assert(!safe.includes('12125550100'));assert(!safe.includes('212 555'));assert(!safe.includes('example.org'));assert.match(localReport(r,'en'),/does not establish ownership/);
});
test('redacts image text, external URLs and description',()=>{
 const r:AnalysisResult={id:'image',kind:'image',createdAt:'2026-12-25',data:{extractedText:'PRIVATE TEXT',description:'PRIVATE TEXT',containsPeople:null,pages:[],similarImages:[]},steps:[],sources:[],report:{generatedBy:'rules',markdown:'PRIVATE TEXT'}};
 assert(!JSON.stringify(redact(r,'en')).includes('PRIVATE TEXT'));
});
