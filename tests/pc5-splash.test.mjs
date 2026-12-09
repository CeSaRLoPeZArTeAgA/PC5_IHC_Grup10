import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const read=f=>fs.readFile(new URL('../public/'+f,import.meta.url));
test('PC5 V5.3: splash normal y alto contraste, accesible y disponible offline',async()=>{
 const css=(await read('styles.css')).toString(), sw=(await read('sw.js')).toString(), html=(await read('index.html')).toString();
 const splash=html.split('id="startupSplash"')[1].split('</section>')[0];
 assert.doesNotMatch(splash,/PC5/);
 for(const name of ['normal','alto']){const file='splash-'+name+'.webp';const image=await read(file);assert.equal(image.toString('ascii',0,4),'RIFF');assert.equal(image.toString('ascii',8,12),'WEBP');assert.ok(sw.includes('/'+file));assert.ok(splash.includes('/'+file));}
 assert.match(css,/body\.high #startupSplash \.splash-normal \{display:none;/);
 assert.match(css,/body\.high #startupSplash \.splash-high \{display:block;/);
 assert.match(css,/splash-accessible-title/);
});
