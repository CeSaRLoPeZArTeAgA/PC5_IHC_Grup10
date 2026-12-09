import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'pc5-consulta-'));
process.env.SQLITE_FILE=path.join(tmp,'test.db');
process.env.PC4_LEGACY_CASES_FILE=path.join(tmp,'none.json');
process.env.PC4_LEGACY_PROFILES_FILE=path.join(tmp,'none-profiles.json');
process.env.SEED_DEMO_CASES='0';
const {handler,closeResources}=await import('../server.mjs');
const server=http.createServer(handler);
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
after(async()=>{await new Promise(resolve=>server.close(resolve));closeResources();await fs.rm(tmp,{recursive:true,force:true,maxRetries:5,retryDelay:100});});
const create=async(dni,nombre)=>{const r=await fetch(base+'/api/cases',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({dni,nombre,alias:nombre,region:'Cabeza',answers:{motivo:'Prueba ficticia'}})});assert.equal(r.status,201);return r.json();};
const date=new Date(Date.now()-5*3600000).toISOString().slice(0,10);
const dates={from:date,to:date};
const search=params=>fetch(base+'/api/patient/history?'+new URLSearchParams(params));
test('PC5 V5.7: búsqueda exacta por DNI o código, sin mezclar pacientes',async()=>{
 const a=await create('87654321','PACIENTE FICTICIO A');
 const b=await create('87654321','PACIENTE FICTICIO A');
 const c=await create('87654322','PACIENTE FICTICIO B');
 let r=await search({dni:a.dni,...dates});assert.equal(r.status,200);assert.deepEqual(new Set((await r.json()).map(x=>x.code)),new Set([a.code,b.code]));
 for(const code of [a.code,'SALA-'+a.code,a.code.toLowerCase()]){r=await search({code,...dates});assert.equal(r.status,200);assert.deepEqual((await r.json()).map(x=>x.code),[a.code]);}
 r=await search({code:c.code,...dates});assert.deepEqual((await r.json()).map(x=>x.code),[c.code]);
 r=await search({code:'FFFFFFFFFFFF',...dates});assert.deepEqual(await r.json(),[]);
 r=await search({code:a.code,from:'2000-01-01',to:'2000-01-02'});assert.deepEqual(await r.json(),[]);
 for(const params of [{dni:a.dni,code:a.code,...dates},{...dates},{code:'',...dates},{code:'ABC*',...dates},{code:a.code},{dni:a.dni,from:date},{code:a.code,from:'2020-02-30',to:date},{code:a.code,from:date,to:'2000-01-01'}])assert.equal((await search(params)).status,422,JSON.stringify(params));
});
test('PC5 V5.7: controles excluyentes y acciones de región juntas',async()=>{
 const nav=await fs.readFile(new URL('../public/navigation.js',import.meta.url),'utf8');
 const html=await fs.readFile(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(nav,/name="reviewMode" value="dni" checked/);assert.match(nav,/name="reviewMode" value="code"/);assert.match(nav,/id="reviewCode"[^>]*disabled/);
 assert.match(nav,/field\.disabled=!enabled;field\.required=enabled;if\(!enabled\)field\.value=''/);
 assert.match(nav,/new URLSearchParams\(\{\.\.\.criterion,from,to\}\)/);
 assert.match(html,/class="actions pc5-region-actions"><button[^>]*data-saytarget="region"[^>]*>[^<]*<\/button><button[^>]*data-back="0"[^>]*>[^<]*<\/button><button[^>]*id="zoneNext"/);
});
