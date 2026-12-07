'use strict';
(() => {
  const INSTANCE = '__chatgptAutoContinueController_v1__';
  if (globalThis[INSTANCE]) return;
  const S = {
    form:'form[data-chatgpt-composer]', editor:'[data-composer-markdown][contenteditable="true"]',
    thread:'[data-chatgpt-conversation-selection-target]', map:'[data-map-composer-conversation]',
    turn:'[data-turn-key]', state:'[data-talvt-turn-state]',
    body:'[data-final-response] [data-response-body], [data-final-response][data-response-body]',
    send:'button[type="submit"]',
    stop:'[data-testid="stop-button"], button[aria-label="Остановить"], button[aria-label="Stop"], button[aria-label="Stop generating"], button[aria-label="Остановить генерацию"]',
    modal:'[aria-modal="true"], [role="alertdialog"], dialog[open], [role="dialog"][data-state="open"]:not([aria-modal="false"])',
    notice:'[role="alert"], [role="status"], [aria-live="assertive"]'
  };
  const interrupted = new Set(['cancelled','canceled','error','failed','interrupted','blocked','incomplete']);
  const serviceNotice = /rate limit|usage limit|message limit|try again|something went wrong|network error|error generating|confirm (?:this|the) action|лимит|попробуйте (?:снова|позже|ещё раз)|произошла ошибка|ошибка (?:сети|генерации)|подтвердите действие/i;
  const action = /^(?:allow(?: once| always)?|always allow|deny|approve|reject|confirm|retry|try again|разрешить(?: один раз| всегда)?|отклонить|подтвердить|повторить попытку)(?:[.!…])?$/i;
  let mode='stopped', reason='Запуск ещё не выполнялся', phase='Остановлено', iterations=0, settings={...DEFAULTS};
  let moving=false, token=null, route=null, observer=null, abort=null, timer=null, generation=null, pending=null, attempt=null, manual=null, creation=null, runningRefresh=false, again=false, verified=false;
  const logs=[], localThreads=new Map();
  const visible = el => Boolean(el?.isConnected && !el.closest('[hidden], [inert], [aria-hidden="true"]') && el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
  const all = (root, selector) => Array.from(root.querySelectorAll(selector)).filter(visible);
  function path() { const pathname=location.pathname.replace(/\/+$/,'') || '/'; const raw=pathname.match(/\/c\/([^/]+)$/)?.[1]; let id=raw || null; try { if(raw) id=decodeURIComponent(raw); } catch {} return {path:pathname,id}; }
  function allowed(p) { return p === '/' || /^\/c\/[^/]+$/.test(p) || /^\/g\/[^/]+(?:\/c\/[^/]+)?$/.test(p); }
  function keyFor(r) { return r.id ? `chat:${r.id}` : `new:${token}`; }
  function context() {
    const r=path(), area=document.querySelector('[data-app-shell-active-page="true"]') || document;
    const forms=all(area,S.form), threads=all(area,S.thread); let id=r.id;
    if (r.id && !threads.some(n=>n.getAttribute('data-chatgpt-conversation-selection-target')===id)) {
      id=localThreads.get(r.path);
      if (!id && creation?.path===r.path && Date.now()<creation.expires) {
        const local=threads.map(n=>n.getAttribute('data-chatgpt-conversation-selection-target')).filter(v=>v?.startsWith('local-chatgpt:') && !creation.previous.has(v));
        if(local.length===1 && forms.some(f=>f.closest(S.map)?.getAttribute('data-map-composer-conversation')===local[0])) { id=local[0]; localThreads.set(r.path,id); }
      }
    }
    const matchingThreads=id ? threads.filter(n=>n.getAttribute('data-chatgpt-conversation-selection-target')===id) : [];
    const matchingForms=id ? forms.filter(f=>f.closest(S.map)?.getAttribute('data-map-composer-conversation')===id) : forms.filter(f=>!f.closest(S.map));
    const thread=matchingThreads.length===1?matchingThreads[0]:null, form=matchingForms.length===1?matchingForms[0]:null;
    const editors=form?all(form,S.editor):[], turn=thread && all(thread,S.turn).at(-1);
    const states=turn?[turn,...turn.querySelectorAll(S.state)].map(n=>n.getAttribute('data-talvt-turn-state')).filter(Boolean):[];
    return {route:r,id,thread,form,editor:editors.length===1?editors[0]:null,turn,key:turn?.getAttribute('data-turn-key') || null,state:states.length===1?states[0]:null,busy:Boolean(form && all(form,S.stop).length)};
  }
  function text(editor) { return (editor?.textContent || '').replace(/[\u200B\uFEFF]/g,''); }
  function draft(editor) { return Boolean(text(editor) || editor?.querySelector('[contenteditable="false"], img, video, audio, [data-type="mention"]')); }
  function blocked(ctx) {
    if (all(document,S.modal).length) return 'Открыто окно, требующее внимания. Закройте его и запустите снова.';
    if (all(document,S.notice).some(n=>serviceNotice.test(n.innerText))) return 'Обнаружена ошибка, ограничение сервиса или запрос подтверждения. Проверьте чат.';
    if (ctx.turn && all(ctx.turn,'button, input, select, textarea, [role="button"]').some(n=>n.matches('input, select, textarea, button[type="submit"]') || action.test((n.getAttribute('aria-label') || n.innerText || '').trim()))) return 'Ответ требует действия пользователя или повторной попытки. Проверьте чат.';
    return null;
  }
  function add(message, detail=false) { if(detail && !settings.debug)return; logs.push({time:Date.now(),message}); while(logs.length>settings.logLimit)logs.shift(); }
  function setPhase(value) { phase=value; }
  function clock() { clearTimeout(timer); timer=null; }
  function schedule(when) { clock(); timer=setTimeout(refresh,Math.max(0,when-Date.now())); }
  function same(a,b) { return a.route.path===b.route.path && a.key===b.key && (a.id===b.id || (a.id?.startsWith('local-chatgpt:') && b.id===b.route.id)); }
  function releaseAttempt() {
    const a=attempt; attempt=null;
    if(a?.phase!=='editing' || a.userEdited || !a.inserted || !visible(a.editor) || text(a.editor)!==settings.message || document.activeElement!==a.editor)return;
    const sel=window.getSelection(); if(!sel)return;
    const range=document.createRange(); range.selectNodeContents(a.editor); sel.removeAllRanges();sel.addRange(range); document.execCommand('delete');
  }
  function releaseLease(old) { try { chrome.runtime.sendMessage({type:'LOCK_RELEASE',token:old}).catch(()=>{}); } catch {} }
  function stop(why='Остановлено пользователем') {
    if(mode==='stopped')return; const old=token; moving=false; mode='stopped';reason=why;phase='Остановлено';
    observer?.disconnect();observer=null;abort?.abort();abort=null;clock();pending=generation=manual=creation=null;releaseAttempt();add(why);
    if(old) releaseLease(old);
    token=null;
  }
  function checks(ctx=context()) {
    const problem=blocked(ctx), supported=location.hostname==='chatgpt.com' && allowed(ctx.route.path);
    return [
      {label:'Страница ChatGPT',state:supported?'ok':'bad',detail:supported?'Поддерживаемый адрес':'Откройте обычный чат или чат проекта на chatgpt.com.'},
      {label:'Текущий диалог',state:!supported?'bad':ctx.route.id?(ctx.thread?'ok':'bad'):'wait',detail:ctx.route.id?(ctx.thread?'Диалог определён':'Не удалось однозначно определить диалог. Дождитесь загрузки.'):'Новый чат: ожидается первое сообщение.'},
      {label:'Поле ввода',state:!ctx.editor?'bad':draft(ctx.editor)?'bad':'ok',detail:!ctx.editor?'Поле не найдено или недоступно. Дождитесь загрузки.':draft(ctx.editor)?'В поле есть черновик или вложение. Сохраните или отправьте его самостоятельно.':'Пустое поле найдено.'},
      {label:'Состояние генерации',state:ctx.state || ctx.busy?'ok':'wait',detail:ctx.state?`Обнаружено состояние: ${ctx.state}.`:ctx.busy?'Обнаружена кнопка остановки.':'Пока не подтверждено; проверится во время ответа.'},
      {label:'Финальный ответ',state:ctx.turn && all(ctx.turn,S.body).length?'ok':'wait',detail:ctx.turn && all(ctx.turn,S.body).length?'Область ответа найдена.':'Пока не обнаружен завершённый ответ.'},
      {label:'Ошибки и подтверждения',state:problem?'bad':'ok',detail:problem || 'Видимых блокировок не обнаружено.'}
    ];
  }
  function status() { let ctx;try{ctx=context();}catch{} return {mode,phase,reason,iterations,maxIterations:settings.maxIterations,verified,logs:[...logs],route:ctx?.route.path || location.pathname,checks:ctx?checks(ctx):[], settings:{message:settings.message,delay:settings.delay,stopWord:settings.stopWord}, attemptUncertain:attempt?.phase==='submitted'}; }
  async function begin(s) {
    if(mode!=='stopped') return status();
    settings={...DEFAULTS,...s}; const err=validateSettings(settings);if(err){reason=err;return status();}
    const ctx=context(); if(location.hostname!=='chatgpt.com' || !allowed(ctx.route.path)){reason='Откройте поддерживаемый чат на chatgpt.com.';return status();}
    if(!ctx.editor || draft(ctx.editor) || (ctx.route.id && !ctx.thread) || blocked(ctx)){reason='Проверка чата не пройдена. Посмотрите подробности ниже.';return status();}
    token=crypto.randomUUID(); const own=token; mode='starting';phase='Проверка'; reason=null; route=ctx.route; iterations=0;verified=false;logs.length=0;
    let lease;try{lease=await chrome.runtime.sendMessage({type:'LOCK_ACQUIRE',key:keyFor(route),token:own});}catch{lease={ok:false};}
    if(token!==own || mode!=='starting') { if(lease?.ok) releaseLease(own); return status(); }
    if(!lease?.ok){stop(lease?.reason || 'Не удалось получить блокировку чата.');return status();}
    // Re-check after the asynchronous lock acquisition.
    const fresh=context(); if(fresh.route.path!==route.path || !fresh.editor || draft(fresh.editor) || blocked(fresh) || (route.id&&!fresh.thread)){stop('Чат изменился во время запуска. Проверьте его и запустите снова.');return status();}
    mode='running';phase='Ожидание генерации';abort=new AbortController();const options={capture:true,signal:abort.signal};
    document.addEventListener('click',click,options);document.addEventListener('beforeinput',edit,options);document.addEventListener('compositionstart',edit,options);
    document.addEventListener('keydown',e=>{if(e.isTrusted && e.key==='Enter' && !e.isComposing && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && e.target.closest?.(S.editor) && draft(e.target.closest(S.editor))) manualSubmit(e.target.closest(S.form));},options);
    document.addEventListener('submit',e=>{if(e.isTrusted && attempt?.phase!=='submitted')manualSubmit(e.target);},options);
    window.addEventListener('popstate',refresh,options);window.navigation?.addEventListener('currententrychange',refresh,options);window.addEventListener('pagehide',()=>stop('Страница закрыта или перезагружена.'),options);
    observer=new MutationObserver(refresh);observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-talvt-turn-state','data-turn-key','data-final-response','data-response-body','data-chatgpt-conversation-selection-target','data-map-composer-conversation','data-app-shell-active-page','data-state','aria-modal','aria-disabled','aria-hidden','aria-label','role','disabled','type','hidden','inert','open','contenteditable']});
    add('Запуск. Ожидание генерации.');refresh();return status();
  }
  function manualSubmit(form) { const ctx=context();if(form!==ctx.form)return;clock();pending=null; manual={path:ctx.route.path,key:ctx.key,expires:Date.now()+settings.uiTimeout,previous:new Set(all(document,S.thread).map(n=>n.getAttribute('data-chatgpt-conversation-selection-target')))}; }
  function click(e) { if(!e.isTrusted)return;const target=e.target.closest?.('button, a[href], [role="link"]');if(!target)return;
    if(target.matches('a[href], [role="link"]')){if(creation)creation=null;if(manual&&!route.id)manual=null;return;}
    const form=target.closest(S.form);if(target.matches(S.stop)&&form&&(form===context().form||creation)) stop('Генерация остановлена пользователем.');else if(form&&target.matches(S.send))manualSubmit(form);
  }
  function edit(e) { if(!e.isTrusted || !e.target.closest?.(S.editor))return;if(attempt?.phase==='editing')attempt.userEdited=true;if(attempt?.phase==='editing'||pending)stop('Вы начали редактировать сообщение. Черновик сохранён.'); }
  async function moveRoute(next) {
    const own=token, old=route;
    const now=Date.now();
    const first=!old.id && next.id && manual?.path===old.path && manual.key===null && now<manual.expires;
    const sameProject=old.path.split('/c/')[0]===next.path.split('/c/')[0];
    const localId=old.id?.startsWith('local-chatgpt:') ? old.id : null;
    const area=document.querySelector('[data-app-shell-active-page="true"]') || document;
    const threads=all(area,S.thread), forms=all(area,S.form);
    const connected=localId && threads.length===1 && threads[0].getAttribute('data-chatgpt-conversation-selection-target')===localId && forms.length===1 && forms[0].closest(S.map)?.getAttribute('data-map-composer-conversation')===localId;
    const candidate=localId && next.id && !next.id.startsWith('local-chatgpt:') && sameProject && creation?.path===old.path && now<creation.expires;
    if(candidate && !connected){setPhase('Проверка нового чата');schedule(Math.min(now+200,creation.expires));return;}
    const canonical=candidate && connected;
    if(!first && !canonical){stop('Диалог изменился. Запустите расширение в новом чате вручную.');return;}
    moving=true;
    if(first) creation={...manual,path:next.path};
    else { creation={...creation,path:next.path}; localThreads.set(next.path,localId); }
    manual={...creation,path:next.path};clock();pending=generation=null;releaseAttempt();route=next;phase='Проверка нового чата';
    let lease;try{lease=await chrome.runtime.sendMessage({type:'LOCK_MOVE',key:keyFor(next),token:own});}catch{lease={ok:false};}
    if(token!==own || mode==='stopped') { if(lease?.ok)releaseLease(own);return; }
    if(!lease?.ok){stop(lease?.reason || 'Не удалось подтвердить новый чат.');return;}
    moving=false;add('Адрес нового чата обновлён.',true);refresh();
  }
  function send(ctx) {
    if(!ctx.editor || draft(ctx.editor)){stop('В поле есть черновик или поле недоступно. Проверьте чат.');return;}
    const waiting=pending;pending=null;attempt={...ctx,waiting,phase:'editing',expires:Date.now()+settings.uiTimeout,inserted:false,userEdited:false};ctx.editor.focus({preventScroll:true});
    const current=context();if(!same(attempt,current)||current.editor!==ctx.editor||current.state!=='complete'||current.busy||blocked(current)||draft(ctx.editor)){stop('Форма или диалог изменились перед вводом.');return;}
    const sel=window.getSelection();if(!sel||document.activeElement!==ctx.editor){stop('Не удалось установить фокус в редакторе.');return;}
    const range=document.createRange();range.selectNodeContents(ctx.editor);range.collapse(false);sel.removeAllRanges();sel.addRange(range);
    document.execCommand('insertText',false,settings.message);attempt.inserted=text(ctx.editor)===settings.message;
    if(!attempt.inserted){stop('Редактор не принял сообщение. Проверьте поле ввода.');return;}queueMicrotask(refresh);
  }
  function advance(ctx, now) {
    if(attempt.phase==='submitted') {
      if(ctx.state==='in_progress' || (ctx.key && ctx.key!==attempt.key)) {
        iterations++;verified=true;add(`Отправка подтверждена интерфейсом: ${iterations}/${settings.maxIterations}.`);
        manual={path:ctx.route.path,key:attempt.key,expires:now+settings.uiTimeout}; releaseAttempt();clock();return false;
      }
    } else {
      if(mode!=='running'||!same(attempt,ctx)||ctx.editor!==attempt.editor||ctx.state!=='complete'||ctx.busy||attempt.userEdited||text(ctx.editor)!==settings.message){stop('Поле ввода или состояние диалога изменилось перед отправкой.');return true;}
      const buttons=all(ctx.form,S.send).filter(b=>b.matches(':enabled')&&!b.closest('[aria-disabled="true"]'));
      if(buttons.length===1){attempt.phase='submitted';attempt.expires=now+settings.uiTimeout;setPhase('Подтверждение отправки');add('Сообщение передано интерфейсу; ожидаем подтверждение.',true);buttons[0].click();}
    }
    if(now>=attempt.expires)stop(attempt.phase==='submitted'?'Отправка не подтверждена. Проверьте чат перед повторным запуском.':'Кнопка отправки недоступна.');else schedule(attempt.expires);
    return true;
  }
  function inspect() {
    if(!['running','paused'].includes(mode) || moving)return;
    try { chrome.runtime.getManifest(); } catch { stop('Расширение обновлено или отключено. Запустите его снова.'); return; }
    const next=path();if(next.path!==route.path){moveRoute(next);return;}
    const ctx=context(), now=Date.now(); const barrier=blocked(ctx);if(barrier){stop(barrier);return;}
    if(interrupted.has(ctx.state)){stop(`Генерация прервана: ${ctx.state}. Проверьте чат.`);return;}
    if(attempt && advance(ctx,now))return;
    if(ctx.key && ctx.state==='in_progress') { if(!generation||!same(generation,ctx)){generation=ctx;add('Началась генерация.',true);}pending=null;clock();setPhase(mode==='paused'?'Пауза':'Генерация');return; }
    if(generation&&!same(generation,ctx)){if(!ctx.key)return;stop('Ход диалога изменился во время генерации.');return;}
    if(ctx.state==='complete'&&!ctx.busy&&(generation||(manual?.path===ctx.route.path&&now<manual.expires&&ctx.key!==manual.key))){generation=manual=null;pending={...ctx,text:'',readyAt:null,expires:now+settings.uiTimeout};add('Генерация завершена.',true);}
    if(!pending){if(mode==='running')setPhase('Ожидание генерации');return;}
    if(!same(pending,ctx)||ctx.state!=='complete'||ctx.busy){if((!ctx.key||(same(pending,ctx)&&!ctx.state))&&now<pending.expires){schedule(pending.expires);return;}stop('Не удалось подтвердить завершённый ответ.');return;}
    const response=all(ctx.turn,S.body).map(b=>b.innerText.trim()).filter(Boolean).join('\n');
    if(!response){if(now>=pending.expires)stop('В завершённом ходе не найден видимый финальный ответ.');else schedule(pending.expires);return;}
    if(pending.text!==response||pending.readyAt===null){pending.text=response;pending.readyAt=now+settings.delay;}
    if(mode==='paused'){clock();setPhase('Пауза');return;}
    if(now<pending.readyAt){setPhase('Задержка перед продолжением');schedule(pending.readyAt);return;}
    if(matchesStop(response,settings)){stop(`Найдено стоп-слово «${settings.stopWord}» в последней строке.`);return;}
    if(iterations>=settings.maxIterations){stop('Достигнут лимит автоматических отправок.');return;}
    if(!ctx.editor){if(now>=pending.expires)stop('Поле ввода не появилось после ответа.');else schedule(pending.expires);return;}
    setPhase('Подготовка отправки');send(ctx);
  }
  function refresh(){if(runningRefresh){again=true;return;}runningRefresh=true;try{do{again=false;inspect();}while(again);}catch(e){console.error('[Auto Continue]',e);stop('Ошибка автоматизации. Проверьте чат.');}finally{runningRefresh=false;}}
  function pause(){if(mode!=='running')return status();mode='paused';if(attempt?.phase==='editing'){pending=attempt.waiting;releaseAttempt();}clock();setPhase('Пауза');add('Пауза.');refresh();return status();}
  function resume(){if(mode!=='paused')return status();mode='running';if(pending)pending.readyAt=null;add('Работа возобновлена.');refresh();return status();}
  chrome.runtime.onMessage.addListener((m,_sender,respond)=>{
    if(m?.type==='LEASE_PING'){respond({alive:token===m.token && mode!=='stopped'});return;}
    if(m?.type==='STATUS'){respond(status());return;}
    if(m?.type==='START'){begin(m.settings).then(respond,()=>{stop('Не удалось запустить автоматизацию.');respond(status());});return true;}
    if(m?.type==='STOP'){stop();respond(status());return;}
    if(m?.type==='PAUSE'){respond(pause());return;}
    if(m?.type==='RESUME'){respond(resume());return;}
    if(m?.type==='CLEAR_LOG'){logs.length=0;respond(status());}
  });
  globalThis[INSTANCE]=true;
})();
