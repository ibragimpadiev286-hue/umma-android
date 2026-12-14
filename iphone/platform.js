'use strict';
(() => {
 const el = id => document.getElementById(id);
 const base = new URL('./',document.baseURI);
 const homepage = new URL('../',base).href;
 const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
 const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
 const key='umma.mobile.v1';
 let started=false, rendered=false, listener, available=false, storageFailed=false;
 const send = (name,val) => {if(listener) listener(name,JSON.stringify(val));};
 const notice = text => send('notice',text);
 const missing = msg => {throw new Error(msg);};
 const copy = async text => {
    try { await navigator.clipboard.writeText(text);return true;}
    catch (_) { window.prompt('Скопируйте текст',text);return false;}
 };
 const share = async data => {
   if(navigator.share) {
     try {await navigator.share(data);return;}
     catch (e) { if(e.name==='AbortError') return;}
   }
   if(await copy(data.url || data.text)) notice('Скопировано');
 };
 function run(){
    if(started) return;
    started=true;
    queueMicrotask(install);
    el('install').hidden=true;el('loading').hidden=false;
    const script=document.createElement('script');
    script.src='flutter_bootstrap.js';script.onerror=window.showRetry;document.head.append(script);
    setTimeout(()=>{if(!rendered) el('status').textContent='Первый запуск может занять немного времени…';},9000);
    setTimeout(()=>{if(!rendered)window.showRetry();},45000);
 }
 window.showRetry=()=>{if(!rendered){el('status').textContent='Загрузка занимает больше времени';el('failed').hidden=false;}};
 function ready(){
    if(rendered)return;
    rendered=true;
    el('cover').hidden=true;
 }
 window.addEventListener('flutter-first-frame', ready, {once:true});
 el('open').onclick=run; el('retry').onclick=()=>location.reload();
 el('copy').onclick=async()=>{if(await copy(base.href))el('copy').textContent='Ссылка скопирована'};
 if(ios && !installed && !location.search.includes('open=1')){el('install').hidden=false;el('loading').hidden=true;}
 else run();
 const sw = navigator.serviceWorker;
 let registration;
 async function offlineCheck(){
   if(!sw || !sw.controller)return false;
   return new Promise(resolve=>{
     const ch = new MessageChannel();
     const t=setTimeout(()=>resolve(false),5000);
     ch.port1.onmessage=e=>{clearTimeout(t);resolve(e.data===true)};
     sw.controller.postMessage('cached',[ch.port2]);
   });
 }
 let notified=false;
 function offlineReady(){
   if(!listener || !available || notified)return;
   notified=true;
   try {
    if(localStorage.getItem('umma.offline.first')==='yes')return;
    localStorage.setItem('umma.offline.first','yes');
   } catch(_){}
   setTimeout(()=>notice('UMMA готова к работе без интернета'),650);
 }
 async function refresh(){
   available=await offlineCheck();
   offlineReady();
 }
 async function install(){
   if(!sw)return;
   sw.addEventListener('controllerchange',refresh);
   try {
     registration=await sw.register('sw.js',{scope:'./',updateViaCache:'none'});
     await sw.ready;await refresh();
   } catch(_){}
 }

 function saveFile(data,type,name){
   const file=new Blob([data],{type});
   const url=URL.createObjectURL(file);
   const a=document.createElement('a');
   a.download=name;a.href=url;
   document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),120000);
 }
 function pick(accept){
   return new Promise((resolve,reject)=>{
    const f=document.createElement('input');f.type='file';if(accept) f.accept=accept;
    f.style.display='none';document.body.appendChild(f);
    f.onchange=()=>{
      const file=f.files[0];f.remove();
      if(file&&file.size>6*1024*1024)reject(new Error('Файл больше 6 МБ'));
      else resolve(file||null);
    };
    f.oncancel=()=>{f.remove();resolve(null);};
    f.click();
   });
 }
 const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
 async function derive(pass,salt){
   const input=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);
   return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},input,
      {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }
 // Same authenticated header and key derivation as the iOS Vault.
 async function backup({pass,text}){
   const head=new Uint8Array(21);head.set(enc.encode('UMMA1'));crypto.getRandomValues(head.subarray(5));
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:head},
     await derive(pass,head.slice(5)),enc.encode(text));
   const bytes=new Uint8Array(33+cipher.byteLength);
   bytes.set(head);bytes.set(iv,21);bytes.set(new Uint8Array(cipher),33);
   saveFile(bytes,'application/octet-stream','UMMA.ummabackup');
 }
 async function restore(pass){
   const file=await pick('');if(!file)return null;
   try{
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(bytes.length<49||dec.decode(bytes.slice(0,5))!=='UMMA1')throw Error();
    const res=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(21,33),additionalData:bytes.slice(0,21)},
     await derive(pass,bytes.slice(5,21)),bytes.slice(33));
    return dec.decode(res);
   }catch(_){missing('Неверный пароль или повреждённая копия');}
 }
 function calendar(items){
   const clean=s=>String(s).replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&');
   const utc=t=>new Date(t).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
   const fold=line=>{
     let n=0,s='';for(const c of line){
       const length=enc.encode(c).length;
       if(n+length>74){s+='\r\n ';n=1;}s+=c;n+=length;
     }return s;
   };
   const rows=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//UMMA//Calendar 1.0//RU','CALSCALE:GREGORIAN','X-WR-CALNAME:UMMA'];
   const stamp=utc(Date.now());
   for(const e of items){
     rows.push('BEGIN:VEVENT','UID:'+String(e.id).replace(/[^a-zA-Z0-9._-]/g,'-')+'@umma.app',
       'DTSTAMP:'+stamp,'DTSTART:'+utc(e.at),'DTEND:'+utc(e.at+300000),
       'SUMMARY:'+clean(e.title),'TRANSP:TRANSPARENT');
     if(e.sound)rows.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:PT0S','DESCRIPTION:'+clean(e.title),'END:VALARM');
     rows.push('END:VEVENT');
   }
   rows.push('END:VCALENDAR');
   saveFile(rows.map(fold).join('\r\n')+'\r\n','text/calendar;charset=utf-8','UMMA.ics');
   notice('Откройте UMMA.ics в Календаре. Событий в файле — '+items.length);
 }
 const sound=new Audio('assets/assets/soft_reminder.wav');
 const player=new Audio();
 let current=null,playToken=0,pending=[],nextTick=0;
 function stop(){
   ++playToken;current=null;player.onended=player.onerror=null;player.pause();player.removeAttribute('src');player.load();
 }
 async function play(data){
   const src=new URL(data.url);
   if(src.origin!=='https://everyayah.com')return false;
   const token=++playToken;
   current=data.id;
   player.onended=()=>{if(playToken===token){current=null;send('ended',data.id);}};
   player.onerror=()=>{if(playToken===token){current=null;send('audioError',data.id);}};
   player.src=src.href;
   player.playbackRate=data.speed;
   try{await player.play();return token===playToken;}
   catch(e){if(token===playToken && current!==null)send('audioError',data.id);return false;}
 }
 function tick(){
   clearTimeout(nextTick);
   const now=Date.now();let alert=false;
   while(pending.length&&pending[0].at<=now){
     const n=pending.shift();
     if(!document.hidden && n.at>now-60000){notice(n.title);if(n.sound)alert=true;}
   }
   if(alert && current===null)sound.play().catch(()=>{});
   if(pending.length)nextTick=setTimeout(tick,Math.min(60000,Math.max(100,pending[0].at-now)));
 }
 document.addEventListener('visibilitychange',tick);
 const actions={
  load(){
    try{const item=localStorage.getItem(key);return item;}
    catch(_){storageFailed=true;return null;}
  },
  save(text){if(storageFailed)throw Error();localStorage.setItem(key,text);},
  ready(){
   ready();offlineReady();
   if(storageFailed)notice('Хранилище недоступно. Записи не будут сохранены.');
   if(installed && navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
  },
  async offline(){
   const ok=await offlineCheck();
   notice(ok?'Приложение и Коран доступны без интернета. Аудио требует сети.':
    'Загрузка ещё не завершена. Оставьте UMMA открытой с интернетом.');
   if(!ok){if(registration)registration.update().catch(()=>{});else install();}
  },
  invite(){return share({url:homepage,title:'UMMA',text:'UMMA для iPhone и Android'});},
  share(text){return share({text});},
  async copy(text){if(await copy(text))notice('Скопировано');},
  url(link){const url=new URL(link);if(url.protocol==='https:'){if(url.hostname==='wa.me')window.location.assign(url.href);else window.open(url.href,'_blank','noopener,noreferrer');}},
  play,stop,backup,restore,calendar,
  schedule(list){pending=list;tick();},
  async table(){const file=await pick('');return file?await file.text():null;},
  sample(text){saveFile(text,'text/csv;charset=utf-8','UMMA.csv');}
 };
 window.umma={
   listen(fn){listener=fn;},
   async call(name,raw){
     try{
       if(!Object.hasOwn(actions,name))return '{}';
       const value=await actions[name](JSON.parse(raw));
       return JSON.stringify({value:value??null});
     }catch(e){
       return JSON.stringify({error:e.message&&/[а-яё]/i.test(e.message)?e.message:'Действие недоступно. Проверьте настройки браузера и свободное место.'});
     }
   }
 };
})();
