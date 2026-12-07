'use strict';
const form = document.querySelector('#settings');
function fill(s) { for (const [k,v] of Object.entries(s)) { const el=form.elements[k]; if (!el) continue; if (el.type==='checkbox') el.checked=v; else el.value=['delay','uiTimeout'].includes(k)?v/1000:v; } }
function read() { return {message:form.message.value, delay:Math.round(Number(form.delay.value)*1000), stopWord:form.stopWord.value, maxIterations:Number(form.maxIterations.value), debug:form.debug.checked, caseSensitive:form.caseSensitive.checked, matchMode:form.matchMode.value, uiTimeout:Number(form.uiTimeout.value)*1000, logLimit:Number(form.logLimit.value)}; }
async function load() { fill({...DEFAULTS,...(await chrome.storage.local.get('settings')).settings}); }
form.addEventListener('submit',async e=>{e.preventDefault(); const s=read(), error=validateSettings(s); const notice=document.querySelector('#notice'); if(error){notice.textContent=error;return;} await chrome.storage.local.set({settings:s}); notice.textContent='Настройки сохранены.';});
document.querySelector('#reset').addEventListener('click',()=>{fill(DEFAULTS);document.querySelector('#notice').textContent='Значения восстановлены. Нажмите «Сохранить».';});
load();
