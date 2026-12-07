'use strict';
let tabId, busy=false, latest=null, settings={...DEFAULTS};
const $=s=>document.querySelector(s);
function render(s) {
  latest=s; $('#phase').textContent=s.phase;$('#route').textContent=s.route ? `Страница: ${s.route}`:'';$('#reason').textContent=s.reason || '';
  $('#count').textContent=`Подтверждённых отправок: ${s.iterations} / ${s.maxIterations}`;
  $('#confidence').textContent=s.verified?'Отправка подтверждена интерфейсом в этом запуске.':'Предварительная проверка не гарантирует отправку.';
  const active=s.mode!=='stopped', paused=s.mode==='paused';
  $('#start').disabled=busy||active||s.checks.some(c=>c.state==='bad');$('#pause').disabled=busy||!['running','paused'].includes(s.mode);$('#pause').textContent=paused?'Продолжить':'Пауза';$('#stop').disabled=busy||!active;
  $('#params').textContent=`«${settings.message}» · ${settings.delay/1000} с · стоп: ${settings.stopWord} · лимит: ${settings.maxIterations}`;
  const list=$('#checks');list.replaceChildren();for(const c of s.checks){const li=document.createElement('li'),head=document.createElement('strong');head.className=c.state==='ok'?'good':c.state==='bad'?'warn':'';head.textContent=(c.state==='ok'?'✓ ':c.state==='bad'?'! ':'… ')+c.label+': ';li.append(head,document.createTextNode(c.detail));list.append(li);}
  const log=$('#log');log.replaceChildren();for(const entry of [...s.logs].reverse()){const li=document.createElement('li');li.textContent=`${new Date(entry.time).toLocaleTimeString()} — ${entry.message}`;log.append(li);}if(!s.logs.length){const li=document.createElement('li');li.textContent='Событий пока нет.';log.append(li);}
}
function fail(message) {$('#phase').textContent='Недоступно';$('#reason').textContent=message;$('#start').disabled=$('#pause').disabled=$('#stop').disabled=true;}
async function send(type,extra={}) {if(!tabId)return;return chrome.tabs.sendMessage(tabId,{type,...extra});}
async function update(){if(!tabId||busy)return;try{render(await send('STATUS'));}catch{fail('Страница обновилась или расширение отключено. Откройте значок расширения снова.');}}
async function command(type,extra={}) {busy=true;if(latest)render(latest);try{const s=await send(type,extra);busy=false;render(s);}catch{busy=false;fail('Не удалось связаться со страницей. Откройте расширение снова.');}}
async function init() {
  settings={...DEFAULTS,...(await chrome.storage.local.get('settings')).settings};
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!tab?.id || !tab.url || !/^https:\/\/chatgpt\.com(?:\/|$)/.test(tab.url)){fail('Откройте обычный чат или чат проекта на chatgpt.com.');return;}
  tabId=tab.id;
  try { await chrome.scripting.executeScript({target:{tabId},files:[chrome.runtime.getManifest().background.service_worker.startsWith('apps/extension/dist/') ? 'apps/extension/dist/content.js' : 'content.js']});render(await send('STATUS')); }
  catch {fail('Не удалось подключиться к странице. Обновите её и откройте расширение снова.');}
}
$('#start').addEventListener('click',()=>command('START',{settings}));$('#pause').addEventListener('click',()=>command(latest?.mode==='paused'?'RESUME':'PAUSE'));$('#stop').addEventListener('click',()=>command('STOP'));$('#clear').addEventListener('click',()=>command('CLEAR_LOG'));$('#options').addEventListener('click',()=>chrome.runtime.openOptionsPage());$('#edit-settings').addEventListener('click',()=>chrome.runtime.openOptionsPage());
init().catch(()=>fail('Не удалось прочитать настройки или открыть вкладку.'));setInterval(update,1000);
