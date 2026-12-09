const cache='triagevoz-pc5-kokoro-inicio-v1-menu-v52-splash-v53-prefs-v54-return-v55-borders-v56-review-v57-fotos-qu-v1'; // PC4-BANDEJA-CINCO-FILAS-V1
// PC4-ANATOMIA-V42
const assets=['/splash-normal.webp','/splash-alto.webp','/menu-paciente.png','/menu-doctora.png','/menu-historia.png','/voice-segments.js','/voice-anatomy.js','/voice-live.js','/voice-pcm-worklet.js','/voice-client.js','/clinical-review.js','/','/index.html','/app.js','/vui.js','/navigation.js','/name-autocomplete.js','/i18n.js','/i18n-dictionary.js','/personality.js','/personality-ui.js','/styles.css','/doctor-avatar.jpg','/icon.svg','/icono-idiomas-aq.png','/manifest.webmanifest'];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cache).then(store=>store.addAll(assets)));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(
    keys.filter(key=>key!==cache).map(key=>caches.delete(key))
  )));
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||new URL(event.request.url).pathname.startsWith('/api/'))return;
  event.respondWith(fetch(event.request).catch(()=>caches.match(event.request)));
});

// PC4-RESPONSIVE-V1

// PC4-RESPONSIVE-V2

// PC4-FOTOS-I18N-V1
