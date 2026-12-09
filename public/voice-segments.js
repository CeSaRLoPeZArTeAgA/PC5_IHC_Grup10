// PC5-KOKORO: split at sentence boundaries; preserve the spoken text and order.
export function voiceSegments(value,max=120){
 const text=String(value||'').trim();if(!text)return [];
 const sentences=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('es',{granularity:'sentence'}).segment(text)].map(x=>x.segment.trim()).filter(Boolean):[text];
 const out=[];
 for(let sentence of sentences){
  while(sentence.length>max){
   // Avoid splitting numbers, codes or words. Long tokens stay intact up to the service limit.
   let at=sentence.lastIndexOf(' ',max);
   if(at<=0){at=sentence.indexOf(' ',max);if(at<0)break;}
   out.push(sentence.slice(0,at).trim());sentence=sentence.slice(at).trim();
  }
  if(sentence)out.push(sentence);
 }
 return out;
}
