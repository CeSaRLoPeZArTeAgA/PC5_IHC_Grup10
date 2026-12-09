import {startLiveCapture} from './voice-live.js';
import {voiceSegments} from './voice-segments.js';
export {liveOrRest} from './voice-live.js';
// Captura/reproducción solamente: ningún motor lingüístico del navegador.
export function audioMime(Recorder=globalThis.MediaRecorder){
 return ['audio/webm;codecs=opus','audio/mp4','audio/webm','audio/ogg;codecs=opus'].find(t=>Recorder?.isTypeSupported?.(t))||'';
}
export async function voicePost(endpoint,body,signal){
 const r=await fetch('/api/assistant/'+endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal});
 const data=await r.json();if(!r.ok||data.error){const e=new Error(data.error||'VOICE_STT_UNAVAILABLE');e.code=data.error;e.status=r.status;e.attempts=data.attempts;throw e;}return data;
}
export function blobBase64(blob){return new Promise((resolve,reject)=>{const rd=new FileReader();rd.onload=()=>resolve(String(rd.result).split(',')[1]);rd.onerror=reject;rd.readAsDataURL(blob)});}
export async function transcribeBlob(blob,lang,signal){const start=performance.now();const data=await voicePost('transcribe',{audio:await blobBase64(blob),mime:blob.type,lang},signal);console.info('[voice:timing]',{lang,model:data.model,normalizeMs:data.normalizeMs,sttMs:data.sttMs,totalMs:Math.round(performance.now()-start)});return data;}
export function voiceErrorMessage(e){if(e?.code==='VOICE_STT_UNAVAILABLE'||e?.code==='VOICE_STT_AUTH'||e?.status===503)return 'El servicio de voz está temporalmente ocupado o no disponible. Intenta nuevamente o escribe.';if(e?.name==='NotAllowedError'||e?.name==='NotFoundError')return 'No fue posible iniciar el micrófono. Usa el teclado.';return 'El dictado no fue reconocido. Puedes continuar por escrito.';}
export function prefetchVoice(text,lang){return voicePost('speak',{text,lang}).catch(()=>null);}
export function guidedSilenceMs(rhythm){return rhythm==='pausado'?950:650;}

// PC5-KOKORO: request one sentence ahead while the preceding WAV is playing.
let voiceConfigPromise;
function getVoiceConfig(){
 if(!voiceConfigPromise)voiceConfigPromise=fetch('/api/assistant/voice-config',{cache:'no-store',signal:AbortSignal.timeout(1500)}).then(r=>{if(!r.ok)throw Error('voice-config');return r.json();}).catch(()=>{voiceConfigPromise=null;return {spanishKokoro:false,staticTexts:[]};});
 return voiceConfigPromise;
}
async function requestVoice(text,lang,signal){
 const requestSignal=AbortSignal.any([signal,AbortSignal.timeout(9000)]);
 let data;try{data=await voicePost('speak',{text,lang},requestSignal)}catch(e){if(!signal.aborted)console.warn('[voice:tts]',{lang,status:e.status,code:e.code||e.name});throw e;}
 if(signal.aborted)throw new DOMException('Aborted','AbortError');
 if(data.lang!==lang||data.mime!=='audio/wav'||!data.audio)throw Error('Respuesta de voz inválida');
 const allowed=['gemini','validated-recording',...(lang==='es'?['neural-static-es','spanish-mms','kokoro-onnx']:['quechua-dedicated','neural-static-qu'])];
 if(!allowed.includes(data.source)){const e=Error('VOICE_NON_NEURAL');e.code='VOICE_NON_NEURAL';throw e;}
 return data;
}
async function playWav(data,lang,signal,rate,onPlaying){
 const bytes=Uint8Array.from(atob(data.audio),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:data.mime}));
 try{await new Promise((resolve,reject)=>{
   const a=new Audio(url);a.playbackRate=rate;let settled=false;
   const finish=err=>{if(settled)return;settled=true;clearTimeout(timer);signal.removeEventListener('abort',abort);a.pause();a.removeAttribute('src');a.load();err?reject(err):resolve();};
   const abort=()=>finish(new DOMException('Aborted','AbortError'));const timer=setTimeout(()=>finish(Error('Tiempo de reproducción agotado')),120000);
   a.onplaying=()=>onPlaying?.();a.onended=()=>finish();a.onerror=()=>finish(Error('Audio no reproducible'));signal.addEventListener('abort',abort,{once:true});if(signal.aborted)return abort();a.play().catch(finish);
  });}finally{URL.revokeObjectURL(url);}
}
export async function playVoice(text,lang,{signal,onPlaying,onFirstPlaying,rate=1}={}){
 const started=performance.now(),controller=new AbortController();const active=AbortSignal.any([controller.signal,...(signal?[signal]:[])]);
 try{
  const config=lang==='es'?await getVoiceConfig():{spanishKokoro:false,staticTexts:[]};
  if(active.aborted)throw new DOMException('Aborted','AbortError');
  const normalized=String(text||'').trim();
  const segmented=lang==='es'&&config.spanishKokoro&&!config.staticTexts?.includes(normalized);
  const parts=segmented&&normalized.length>80?voiceSegments(normalized):[normalized];
  let first=true,previousEnd=null;
  // Capture errors immediately, including a prefetch rejected during playback.
  const request=part=>requestVoice(part,lang,active).then(data=>({data}),error=>({error}));
  let next=request(parts[0]);
  for(let i=0;i<parts.length;i++){
   const result=await next;if(result.error)throw result.error;const data=result.data;
   if(config.spanishKokoro&&data.source!=='kokoro-onnx'){const e=Error('VOICE_NON_NEURAL');e.code='VOICE_NON_NEURAL';throw e;}
   console.info('[voice:source]',{lang,source:data.source,cacheHit:!!data.cacheHit,segment:i+1,segments:parts.length});
   // Launch the next request only once the current WAV actually starts.
   let requested=false;
   await playWav(data,lang,active,rate,()=>{
    if(!requested){requested=true;if(i+1<parts.length)next=request(parts[i+1]);}
    if(first){first=false;console.info('[voice:tts-latency]',{lang,source:data.source,cacheHit:!!data.cacheHit,startMs:Math.round(performance.now()-started)});onPlaying?.();onFirstPlaying?.();}
    else if(previousEnd!==null)console.info('[voice:segment-gap]',{lang,segment:i+1,gapMs:Math.round(performance.now()-previousEnd)});
   });
   previousEnd=performance.now();
  }
 }finally{controller.abort();}
}
// Captura con VAD acústico, parada manual y límite de duración; libera pistas siempre.
export function captureVoice({lang="qu",silenceMs=650,maxMs=45000,onState=()=>{},onBlob,onError}){
 let stream,ctx,rec,interval,timeout,closed=false,stopping=false,parts=[],live=null,heard=false,last=0;
 const release=()=>{clearInterval(interval);clearTimeout(timeout);stream?.getTracks().forEach(t=>t.stop());if(ctx)void ctx.close().catch(()=>{});};
 const fail=e=>{if(closed)return;closed=true;live?.cancel();release();onError?.(e);};
 const cancel=()=>{closed=true;live?.cancel();if(rec?.state==='recording')rec.stop();release();};
 const stop=()=>{if(closed||stopping)return;stopping=true;if(rec?.state==='recording')rec.stop();else cancel();};
 const ready=(async()=>{try{
  if(!navigator.mediaDevices?.getUserMedia||!globalThis.MediaRecorder)throw Error('Micrófono no disponible');
  const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});if(closed){s.getTracks().forEach(t=>t.stop());return;}stream=s;
  const mime=audioMime();rec=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),audioBitsPerSecond:48000});
  rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};rec.onerror=e=>fail(e.error||Error('Error de captura'));
  rec.onstop=()=>{if(closed)live?.cancel();release();if(closed)return;closed=true;const blob=new Blob(parts,{type:rec.mimeType||parts[0]?.type});if(blob.size<100){live?.cancel();return onError?.(Error('Audio vacío'));}onBlob?.(blob,live);};
  try{const AC=globalThis.AudioContext||globalThis.webkitAudioContext;if(!AC)throw Error('AudioContext no disponible');ctx=new AC();await ctx.resume();if(closed)return;live=startLiveCapture(ctx,stream,lang);await live.attached;if(closed)return;const source=ctx.createMediaStreamSource(stream),analyser=ctx.createAnalyser();analyser.fftSize=1024;source.connect(analyser);const samples=new Float32Array(analyser.fftSize);interval=setInterval(()=>{analyser.getFloatTimeDomainData(samples);const rms=Math.sqrt(samples.reduce((a,v)=>a+v*v,0)/samples.length);const now=performance.now();if(rms>=0.012){heard=true;last=now;}else if(heard&&now-last>=silenceMs)stop();},50);}catch{/* La parada manual sigue disponible. */}
  if(closed)return;rec.start(100);onState('recording');timeout=setTimeout(stop,maxMs);
 }catch(e){fail(e);}})();return {ready,stop,cancel};
}
