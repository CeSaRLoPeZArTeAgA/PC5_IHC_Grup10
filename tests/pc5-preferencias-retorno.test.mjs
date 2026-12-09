import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
test('PC5 V5.5: preferencias compartidas vuelven al origen sin pasar por bienvenida',async()=>{
 const nav=await fs.readFile(new URL('../public/navigation.js',import.meta.url),'utf8');
 const handlers=nav.slice(nav.indexOf('function openPreferences(returnPage)'),nav.indexOf("get('entryPatient').onclick"));
 const controls=Object.fromEntries(['startupContinue','startupEdit','choicePrefsToggle'].map(id=>[id,{}]));
 const calls=[];
 vm.runInNewContext(nav.match(/let preferencesReturn='welcome';/)[0]+handlers,{get:id=>controls[id],render:page=>calls.push(page)});
 controls.startupContinue.onclick();
 controls.choicePrefsToggle.onclick();controls.startupContinue.onclick();
 controls.choicePrefsToggle.onclick();controls.startupContinue.onclick();
 controls.startupEdit.onclick();controls.startupContinue.onclick();
 assert.deepEqual(calls,['welcome','preferences','options','preferences','options','preferences','welcome']);
 assert.match(nav,/if\(next==='welcome'\)patientIdentity=null/);
 assert.doesNotMatch(handlers,/patientIdentity|reset|cancel/);
});
