// Local, fictitious requests only. Does not create cases or use STT/LLM.
import {writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
const base='http://127.0.0.1:4173';
const config=await (await fetch(base+'/api/assistant/voice-config',{signal:AbortSignal.timeout(3000)})).json();
if(!config.spanishKokoro)throw Error('Kokoro no activado en Node.js');
const prompts=['¿Dónde siente dolor?','¿Desde cuándo siente ese dolor?','¿Ha tenido fiebre o mareos?'];
const rows=[];
async function speak(text,type,index){
 const t=performance.now();let status=0,source='',cacheHit=false,valid=false,reason='',bytes=0;
 try{const r=await fetch(base+'/api/assistant/speak',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({lang:'es',text}),signal:AbortSignal.timeout(10000)});status=r.status;const d=await r.json();source=d.source||'';cacheHit=!!d.cacheHit;const b=Buffer.from(d.audio||'','base64');bytes=b.length;valid=r.ok&&source==='kokoro-onnx'&&d.lang==='es'&&d.mime==='audio/wav'&&b.length>44&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,16)==='WAVEfmt '&&b.readUInt16LE(20)===1&&b.readUInt16LE(22)===1&&b.readUInt32LE(24)===24000&&b.readUInt16LE(34)===16&&b.readUInt32LE(40)===b.length-44;
 if(!valid)reason=d.error||'Contrato WAV inválido';
 if(valid&&type==='dynamic'&&index===1)await writeFile(path.join(tmpdir(),'pc5_kokoro_backend.wav'),b);
 }catch(e){reason=e.name||'Error';}
 const ms=performance.now()-t;rows.push({type,index,status,source,cacheHit,valid,latency_ms:Math.round(ms),bytes,reason});console.log(`${type} #${index} | HTTP ${status} | ${ms.toFixed(0)} ms | ${source} | cache=${cacheHit} | valido=${valid}`);
}
// Do not treat cache hits as dynamic inference measurements.
for(let i=1;i<=30;i++)await speak(prompts[(i-1)%prompts.length],'dynamic',i);
for(let i=1;i<=3;i++)await speak('¿Cuándo comenzó la molestia?','static',i);
const filename=path.join(tmpdir(),'benchmark_pc5_backend.csv');const fields=Object.keys(rows[0]);const csv=[fields.join(','),...rows.map(row=>fields.map(k=>'"'+String(row[k]).replaceAll('"','""')+'"').join(','))].join('\n');await writeFile(filename,'\uFEFF'+csv+'\n','utf8');
for(const type of ['dynamic','static']){const x=rows.filter(r=>r.type===type),ok=x.filter(r=>r.valid),a=ok.map(r=>r.latency_ms).sort((a,b)=>a-b);const mean=a.length?a.reduce((s,v)=>s+v,0)/a.length:NaN;console.log(`${type}: ${ok.length}/${x.length} válidas; media ${mean.toFixed(1)} ms; P95 ${a.length?a[Math.ceil(.95*a.length)-1]:'N/A'} ms`);}
console.log('CSV:',filename);console.log('WAV:',path.join(tmpdir(),'pc5_kokoro_backend.wav'));
if(rows.some(r=>!r.valid)||rows.filter(r=>r.type==='dynamic').some(r=>r.cacheHit)||!rows.filter(r=>r.type==='static').slice(1).every(r=>r.cacheHit))process.exitCode=1;
