import test from 'node:test';
import assert from 'node:assert/strict';
import {synthesizeVoice,wavFromPCM,kokoroEnabled,isStaticVoice} from '../voice-service.mjs';
import {voiceSegments} from '../public/voice-segments.js';
const sample=wavFromPCM(Buffer.alloc(2400).toString('base64'));
const keys=['VOICE_ES_KOKORO_URL','VOICE_QU_TTS_URL','VOICE_ES_MMS_FALLBACK','GEMINI_API_KEY'];
const mockWav=(voice='ef_dora',wav=sample)=>new Response(wav,{headers:{'content-type':'audio/wav','x-voice':voice}});
async function isolated(fn){const old=Object.fromEntries(keys.map(k=>[k,process.env[k]])),fetch=globalThis.fetch;try{for(const k of keys)delete process.env[k];process.env.VOICE_ES_KOKORO_URL='http://127.0.0.1:8766/speak';await fn();}finally{globalThis.fetch=fetch;for(const k of keys){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}}}
test('PC5: Kokoro tiene prioridad incluso sobre audios españoles históricos y cachea solo frases permitidas',()=>isolated(async()=>{
 let calls=0;globalThis.fetch=async(url,opt)=>{assert.equal(url,process.env.VOICE_ES_KOKORO_URL);assert.equal(JSON.parse(opt.body).lang,'es');calls++;return mockWav();};
 assert.equal(kokoroEnabled(),true);const text='¿Cuándo comenzó la molestia?';assert.ok(isStaticVoice('es',text));
 const first=await synthesizeVoice({lang:'es',text}),second=await synthesizeVoice({lang:'es',text});assert.equal(first.source,'kokoro-onnx');assert.equal(second.cacheHit,true);assert.equal(calls,1);
 const dynamic='Texto clínico ficticio para verificar ausencia de caché PC5';assert.equal(isStaticVoice('es',dynamic),false);await synthesizeVoice({lang:'es',text:dynamic});await synthesizeVoice({lang:'es',text:dynamic});assert.equal(calls,3);
}));
test('PC5: rechaza voz distinta, WAV incorrecto y falla sin recurrir a voz anterior',()=>isolated(async()=>{
 process.env.GEMINI_API_KEY='no-real';process.env.VOICE_ES_MMS_FALLBACK='1';let calls=0;
 for(const response of [()=>mockWav('wrong'),()=>mockWav('ef_dora',wavFromPCM(Buffer.alloc(2400).toString('base64'),16000)),()=>new Response('error',{status:503})]){
  globalThis.fetch=async url=>{assert.equal(url,process.env.VOICE_ES_KOKORO_URL);calls++;return response();};const r=await synthesizeVoice({lang:'es',text:'Prueba dinámica de rechazo PC5'});assert.equal(r.error,'VOICE_TTS_UNAVAILABLE');assert.equal(r.audio,undefined);
 }assert.equal(calls,3);
}));
test('PC5: quechua conserva MMS dedicado aun con Kokoro activado',()=>isolated(async()=>{
 process.env.VOICE_QU_TTS_URL='http://127.0.0.1:8765/speak';globalThis.fetch=async(url,opt)=>{assert.equal(url,process.env.VOICE_QU_TTS_URL);assert.equal(JSON.parse(opt.body).lang,'qu');return new Response(sample);};const r=await synthesizeVoice({lang:'qu',text:'Texto quechua ficticio PC5 no cacheado'});assert.equal(r.source,'quechua-dedicated');
}));
test('PC5: segmentación conserva palabras, signos, código y orden; backend concatena PCM para texto largo',()=>isolated(async()=>{
 const text='Gracias por responder. Su código es SALA-ABC123. ¿Puede confirmar la información?';assert.equal(voiceSegments(text).join(' '),text);const long=('Esta es una frase ficticia de prueba. ').repeat(17).trim();const parts=[];globalThis.fetch=async(url,opt)=>{const {text}=JSON.parse(opt.body);parts.push(text);assert.ok(text.length<=500);return mockWav();};const r=await synthesizeVoice({lang:'es',text:long});assert.equal(r.source,'kokoro-onnx');assert.equal(parts.join(' '),long);assert.equal(Buffer.from(r.audio,'base64').readUInt32LE(40),parts.length*2400);
}));
test('PC5: el navegador solicita siguiente segmento al comenzar reproducción, conserva orden y mide primer audio una vez',async()=>{
 const oldFetch=globalThis.fetch,oldAudio=globalThis.Audio;const events=[];let count=0,played=0;const text='Gracias por proporcionar esta información. Ahora necesito hacerte una pregunta adicional. ¿Puedes responder?';
 try{globalThis.fetch=async(url,opt)=>{if(url.endsWith('voice-config'))return Response.json({spanishKokoro:true,staticTexts:[]});events.push('request'+(++count));return Response.json({lang:'es',mime:'audio/wav',audio:sample.toString('base64'),source:'kokoro-onnx'});};
 globalThis.Audio=class{constructor(){this.index=++played;}play(){events.push('play'+this.index);this.onplaying?.();setTimeout(()=>{events.push('end'+this.index);this.onended?.();},5);return Promise.resolve();}pause(){}removeAttribute(){}load(){}};
 const {playVoice}=await import('../public/voice-client.js?pc5-test');let first=0;await playVoice(text,'es',{onPlaying:()=>first++});assert.equal(first,1);assert.deepEqual(events,['request1','play1','request2','end1','play2','request3','end2','play3','end3']);
 }finally{globalThis.fetch=oldFetch;if(oldAudio===undefined)delete globalThis.Audio;else globalThis.Audio=oldAudio;}
});
