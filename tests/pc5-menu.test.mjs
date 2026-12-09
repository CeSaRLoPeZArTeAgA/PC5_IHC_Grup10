import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const read=f=>fs.readFile(new URL('../public/'+f,import.meta.url));
test('PC5 V5.2: tres ilustraciones locales, accesibles y disponibles en PWA',async()=>{
 const nav=(await read('navigation.js')).toString();const sw=(await read('sw.js')).toString();
 const home=nav.split('home.innerHTML=`')[1].split('`;')[0];
 for(const [id,name] of [['entryPatient','paciente'],['entryDoctor','doctora'],['entryReview','historia']]){
 const button=home.split('id="'+id+'"')[1].split('</button>')[0];
 assert.ok(button.includes('/menu-'+name+'.png'));assert.ok(button.includes('alt=""'));assert.ok(button.includes('menu-role-label'));
 assert.ok(sw.includes('/menu-'+name+'.png'));assert.equal((await read('menu-'+name+'.png')).subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 }
 assert.ok(!home.split('id="startupEdit"')[1].split('</button>')[0].includes('<img'));
});
