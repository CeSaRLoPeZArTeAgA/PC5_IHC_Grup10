import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {translateUiText} from '../public/i18n-dictionary.js';
const read=f=>fs.readFile(new URL('../public/'+f,import.meta.url),'utf8');
test('PC5: splash con identidad visual aprobada y transición a preferencias en 3000 ms',async()=>{
 const [html,nav]=await Promise.all([read('index.html'),read('navigation.js')]);
 assert.match(html,/id="startupSplash"[^>]*><img class="splash-art splash-normal" src="\/splash-normal.webp"/);
 assert.match(html,/src="\/splash-alto.webp"/);
 assert.match(html,/class="splash-accessible-title">TriageVoz Rural<\/h1>/);
 assert.match(nav,/render\('splash'\);\s*setTimeout\(\(\)=>\{if\(page==='splash'\)render\('preferences'\);\},3000\)/);
});
test('PC5: preferencias y roles separados, navegación reversible',async()=>{
 const nav=await read('navigation.js');
 const prefs=nav.split('preferences.innerHTML=`')[1].split('`;')[0];
 const home=nav.split('home.innerHTML=`')[1].split('`;')[0];
 for(const id of ['homeLanguage','homeContrast','homeLarge','startupContinue']) assert.ok(prefs.includes(id));
 for(const id of ['entryPatient','entryDoctor','entryReview','startupEdit']) {assert.ok(home.includes(id));assert.ok(!prefs.includes(id));}
 assert.match(nav,/let preferencesReturn='welcome'/);
 assert.match(nav,/render\(destination\)/);
 assert.match(nav,/get\('startupEdit'\).onclick=\(\)=>openPreferences\('welcome'\)/);
});
test('PC5: marca visible, traducciones y caché renovada',async()=>{
 assert.doesNotMatch(await read('index.html'),/PC4/);
 assert.match(await read('sw.js'),/triagevoz-pc5-kokoro-inicio-v1/);
 assert.notEqual(translateUiText('Idioma y accesibilidad','qu'),'Idioma y accesibilidad');
 assert.notEqual(translateUiText('Cambiar preferencias','qu'),'Cambiar preferencias');
});
