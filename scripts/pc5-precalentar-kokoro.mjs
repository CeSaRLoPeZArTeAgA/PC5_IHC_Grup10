// Only the server's explicit static allowlist; no patient data or disk cache.
const base='http://127.0.0.1:4173';
const config=await (await fetch(base+'/api/assistant/voice-config',{signal:AbortSignal.timeout(3000)})).json();
if(!config.spanishKokoro||!Array.isArray(config.staticTexts))throw Error('Kokoro no está activado en Node.js');
const texts=[...new Set(config.staticTexts)];let ok=0;
for(const text of texts){
 try{const start=performance.now();const r=await fetch(base+'/api/assistant/speak',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({lang:'es',text}),signal:AbortSignal.timeout(10000)});const data=await r.json();if(!r.ok||data.source!=='kokoro-onnx'||!data.audio)throw Error(data.error||'Audio incorrecto');ok++;console.log(`${ok}/${texts.length} | ${(performance.now()-start).toFixed(0)} ms | cacheHit=${!!data.cacheHit}`);}catch(e){console.warn('Error precarga:',e.message);}
}
console.log(`Precarga: ${ok}/${texts.length} frases genéricas. Se conserva solo en RAM de Node.js.`);if(ok!==texts.length)process.exitCode=1;
