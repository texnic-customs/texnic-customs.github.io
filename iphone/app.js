import {connect, readFile, save, remove, details, lyrics, yandexTrack} from './library.js';
import {icon, paintIntro, paintLine} from './draw.js';

const $ = id=>document.getElementById(id);
const audio=$('audio'), sheet=$('sheet'), body=$('body');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let songs=[], current, screen='home', shuffle=false, repeat=0, onlyLikes=false;
let source, request=0, activeLine=-1, lines=[], toastTimer, lastSave=0, restoring=0;
const files=new Map(), covers=new Map();
const press=(elem,value)=>elem.setAttribute('aria-pressed',String(value));
const time=s=>Number.isFinite(s) ? Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0') : '0:00';
const textNode=(tag, value='')=>{const el=document.createElement(tag);el.textContent=value;return el};
const playing=()=>current && !audio.paused && !audio.ended;
const safeLocal=(f, fallback)=>{try{return f()}catch{return fallback}};
const pic=song=>{
  if (!song?.cover) return 'mark.svg';
  if (!covers.has(song.id)) covers.set(song.id,URL.createObjectURL(song.cover));
  return covers.get(song.id);
};
function toast(text) {
  clearTimeout(toastTimer);
  $('toast').textContent=text;
  $('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,text.length>30?4400:1900);
}
function modal(title) {
  $('sheetTitle').textContent=title;
  body.replaceChildren();
  if (!sheet.open) sheet.showModal();
}
function action(text,handler,kind='sheet-button') {
  const b=textNode('button',text);
  b.className=kind;b.onclick=handler;body.append(b);
  return b;
}
function info() {
  modal('ASIS · 2.0.0');
  body.append(textNode('h2','Что нового'),textNode('p','Первая версия для iPhone. Слушайте файлы без сети, отмечайте любимые треки и добавляйте тексты с подсветкой строк. После перезапуска плеер откроет последнюю песню на паузе.'));
  body.append(textNode('h2','Установка'));
  body.append(textNode('p','Версия для Safari. Откройте «Поделиться» → «На экран Домой» и включите «Открывать как веб-приложение». Добавляйте треки после установки.'));
  body.append(textNode('h2','Музыка на устройстве'),textNode('p','ASIS хранит файлы и тексты в браузере. Сохраните оригиналы. Очистка данных сайта или нехватка памяти может удалить локальную копию. При переходе к внешнему поиску выбранный сервис получит запрос.'));
  body.append(textNode('h2','Яндекс Музыка'),textNode('p','Открывайте ссылки через «Поиск». Вход, личная коллекция Яндекса и «Моя волна» доступны на сайте сервиса. В ASIS для Safari пока нет синхронизации с аккаунтом.'));
  const a=textNode('a','Открыть Яндекс Музыку');
  a.href='https://music.yandex.ru/';a.rel='noopener noreferrer';a.target='_blank';a.className='secondary';
  body.append(a);
}
function updateLibrary() {
  $('mini').hidden=screen==='home'||!current;
  $('miniTitle').textContent=current ? current.title+' · '+current.artist:'';
  if(screen==='library') {
    press($('liked'),onlyLikes);press($('all'),!onlyLikes);
    renderRows($('tracks'),songs.filter(song=>!onlyLikes||song.liked),onlyLikes?'Отметьте трек сердцем, и он появится здесь.':'Добавьте треки с устройства кнопкой «+».');
  }
  if(screen==='search') search();
}
function show(next) {
  screen=next;
  for (const id of ['home','library','search']) $(id).hidden=next!==id;
  for(const button of document.querySelectorAll('nav button')) {
    if(button.dataset.view===next) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  if (next!=='search') $('widget').replaceChildren();
  window.scrollTo(0,0);
  updateLibrary();redraw();
  if (next==='home') alignLine(true);
}
function renderRows(list,items,empty) {
  list.replaceChildren();
  if (!items.length && empty) list.append(textNode('p',empty));
  for (const song of items) {
    const row=textNode('div'),select=textNode('button'),more=textNode('button'),image=textNode('img'),label=textNode('span');
    image.loading='lazy';image.alt='';image.src=pic(song);
    image.onerror=()=>{image.onerror=null;image.src='mark.svg'};
    label.append(textNode('b',song.title),textNode('small',song.artist));
    select.append(image,label);
    select.className='song'+(current===song?' selected':'');
    select.onclick=()=>{
      show('home');
      if(song!==current || !source) start(song,true);
    };
    more.className='icon';icon(more,'more','Меню '+song.title);more.onclick=()=>options(song);
    row.append(select,more);list.append(row);
  }
}
function search() {
  const q=$('query').value.trim(), link=yandexTrack(q);
  const external=$('external'),sc=$('soundcloud'),hint=$('sourceHint'),button=$('embed');
  const words=q.toLocaleLowerCase().split(/\s+/);
  const found=q&&!link?songs.filter(x=>words.every(w=>(x.title+' '+x.artist).toLocaleLowerCase().includes(w))):[];
  renderRows($('matches'),found);
  $('widget').replaceChildren();
  const validText=q&&!/^(\w+:|\/\/)/i.test(q);
  const query=validText?encodeURIComponent(q):'';
  external.href=link?.external || 'https://music.yandex.ru/'+(query?'search?text='+query:'');
  sc.href='https://soundcloud.com/'+(query?'search?q='+query:'');
  external.textContent=link?'Перейти к треку':query?'Искать в Яндекс Музыке':'Открыть Яндекс Музыку';
  sc.textContent=query?'Искать в SoundCloud':'Открыть SoundCloud';
  icon(external,'external');icon(sc,'external');
  sc.hidden=!!link;
  button.hidden=!link?.embed;
  hint.textContent=link?.embed?'Встроенный плеер загружается с сайта Яндекса. Доступность полной записи зависит от сервиса.':
    link?'Ссылка на трек откроется у Яндекса.':validText?'Откройте результаты поиска на сайте сервиса.':
    q?'Нужна полная ссылка на трек из ASIS или Яндекс Музыки.':'Вставьте ссылку на трек из ASIS или Яндекс Музыки в строку поиска.';
  button.onclick=()=>{
    if(!link?.embed) return;
    if(!navigator.onLine) { toast('Для плеера Яндекса нужен интернет');return }
    audio.pause();
    const frame=document.createElement('iframe');
    frame.title='Яндекс Музыка';frame.src=link.embed;frame.allow='autoplay';
    $('widget').replaceChildren(frame);button.hidden=true;
  };
}
async function importFiles() {
  const input=$('files'),batch=Array.from(input.files);
  input.value='';
  if (!batch.length) return;
  await ready;
  let added=0, temporary=0, skipped=0, first;
  input.disabled=true;
  try {
    for(const [i,file] of batch.entries()) {
      $('status').textContent='Загрузка '+(i+1)+' / '+batch.length;
      let song;
      try { song=await details(file) } catch { skipped++;continue }
      if(!song || songs.some(x=>x.id===song.id)){skipped++;continue}
      try {
        if(file.size>160*1024*1024) throw Error();
        await save(song,await file.arrayBuffer());
      } catch {
        song.volatile=true;files.set(song.id,file);temporary++;
      }
      songs.push(song);added++;
      if(!first) first=song;
    }
  } finally {input.disabled=false;$('status').textContent=navigator.onLine?'':'Офлайн'}
  if (!current && first) {show('home');await start(first,false)}
  updateLibrary();
  if(temporary) toast('Только до закрытия приложения · '+temporary+'. Не удалось сохранить в памяти браузера.');
  else toast('Добавлено · '+added+(skipped?'   Пропущено · '+skipped:''));
}
function remember() {
  if(!current || current.volatile || !source || audio.readyState<1) return;
  safeLocal(()=>localStorage.setItem('asis:position',JSON.stringify({id:current.id,position:audio.currentTime})));
}
async function play() {
  if(!source && current) return start(current,true);
  try{await audio.play()}catch(err){
    if(err.name!=='AbortError')toast(err.name==='NotAllowedError'?'Нажмите воспроизведение':'Браузер не смог воспроизвести запись');
  }
}
const toggle=()=>playing()?audio.pause():play();
async function start(song,autoplay=false,position=0) {
  const serial=++request;
  remember();
  audio.pause();audio.removeAttribute('src');audio.load();
  if(source) URL.revokeObjectURL(source);
  current=song;source=null;restoring=position;
  $('intro').hidden=!!current;$('deck').hidden=!current;
  $('words').hidden=true;$('art').hidden=false;press($('lyrics'),false);lines=[];
  updateLibrary();redraw();
  if(!song){safeLocal(()=>localStorage.removeItem('asis:position'));if(navigator.mediaSession) navigator.mediaSession.metadata=null;return}
  $('title').textContent=song.title;$('artist').textContent=song.artist;$('cover').src=pic(song);
  press($('favorite'),!!song.liked);icon($('favorite'),'heart','Мне нравится',song.liked);
  if('mediaSession' in navigator && window.MediaMetadata) {
    navigator.mediaSession.metadata=new MediaMetadata({title:song.title,artist:song.artist,artwork:[{src:song.cover?pic(song):'icon.png'}]});
  }
  try{
    const data=files.get(song.id)||await readFile(song.key);
    if(serial!==request) return;
    if(!data) throw Error();
    source=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:song.type}));
    audio.src=source;
    if(autoplay) await play();
  } catch {if(serial===request) toast('Не удалось открыть файл. Добавьте запись заново.')}
}
function move(direction,end=false) {
  if(!current||!songs.length) return;
  let i=songs.indexOf(current)+direction;
  if (end && repeat===2) {audio.currentTime=0;play();return}
  if(shuffle && songs.length>1) i=(songs.indexOf(current)+1+Math.floor(Math.random()*(songs.length-1)))%songs.length;
  if(end && repeat===0 && i>=songs.length) {audio.currentTime=0;remember();return}
  start(songs[(i+songs.length)%songs.length],true);
}
function options(song) {
  modal(song.title);
  body.append(textNode('p',song.artist+' · '+song.ext.toUpperCase()+(song.volatile?' · До закрытия приложения':'')));
  action(song.liked?'Убрать из «Мне нравится»':'Мне нравится',()=>{sheet.close();like(song)});
  action(song.lyrics?'Изменить текст':'Добавить текст',()=>edit(song));
  action('Найти по названию',()=>{sheet.close();$('query').value=song.artist+' '+song.title;show('search')});
  action('Удалить из ASIS',()=>{
    modal('Удалить из ASIS?');body.append(textNode('p',song.title+'. Оригинал в «Файлах» останется.'));
    action('Удалить',async()=>{
      try{if(!song.volatile)await remove(song)}
      catch{sheet.close();toast('Не удалось удалить трек');return}
      sheet.close();
      const i=songs.indexOf(song);if(i<0)return;
      songs.splice(i,1);files.delete(song.id);
      if(song===current)start(songs[i]||songs[0]);
      if(covers.has(song.id)){URL.revokeObjectURL(covers.get(song.id));covers.delete(song.id)}
      updateLibrary();
    },'sheet-button danger');
  },'sheet-button danger');
}
function like(song) {
  song.liked=!song.liked;
  save(song).catch(()=>toast('Изменение только на этот сеанс'));
  if(current===song) {
    press($('favorite'),song.liked);icon($('favorite'),'heart','Мне нравится',song.liked);
  }
  updateLibrary();
}
function edit(song) {
  modal('Текст песни');
  body.append(textNode('p','Вставьте текст или строки LRC с отметками времени вида [00:12.50]. Текст сохранится на устройстве.'));
  const area=textNode('textarea');area.value=song.lyrics||'';area.maxLength=50000;area.setAttribute('aria-label','Текст песни');body.append(area);
  action('Сохранить',()=>{
    song.lyrics=area.value.trim();sheet.close();
    save(song).catch(()=>toast('Изменение только на этот сеанс'));
    if(current===song && screen==='home')showWords(!!song.lyrics);
  },'primary');
}
function showWords(on) {
  if(on && !current.lyrics){edit(current);return}
  const pane=$('words');
  $('art').hidden=on;pane.hidden=!on;press($('lyrics'),on);
  pane.replaceChildren();activeLine=-1;
  lines=on?lyrics(current.lyrics):[];
  if(!on) return;
  for(const entry of lines){
    const button=textNode('button',entry.words);button.onclick=()=>{audio.currentTime=entry.time;alignLine(true)};
    pane.append(button);
  }
  if(!lines.length)pane.append(textNode('p',current.lyrics));
  alignLine(true);
}
function alignLine(force=false) {
  const pane=$('words');
  if (pane.hidden||screen!=='home'||!pane.children.length)return;
  if(force) {
    pane.style.paddingTop=pane.style.paddingBottom=Math.round(pane.clientHeight/2)+'px';
    if(!lines.length)pane.style.paddingTop=pane.style.paddingBottom='25px';
  }
  if (!lines.length)return;
  let i=lines.length-1;
  while(i>0 && lines[i].time>audio.currentTime)i--;
  if(!force && i===activeLine)return;
  pane.children[activeLine]?.classList.remove('active');
  activeLine=i;
  const row=pane.children[i];row.classList.add('active');
  pane.scrollTo({top:row.offsetTop+(row.offsetHeight-pane.clientHeight)/2,behavior:force||motion.matches?'auto':'smooth'});
}
let frame, lastFrame=0;
function redraw(now=performance.now()) {
  cancelAnimationFrame(frame);
  if(document.hidden||screen!=='home')return;
  const animate=!motion.matches && (!current||playing());
  if(!current)paintIntro($('ribbons'),now/3000);
  else paintLine($('seekline'),audio.duration?audio.currentTime/audio.duration:0,now/530);
  if(animate){
    lastFrame=now;
    const step=t=>{if(t-lastFrame>=(current?30:80))redraw(t);else frame=requestAnimationFrame(step)};
    frame=requestAnimationFrame(step);
  }
}
function clock() {
  $('duration').textContent=time(audio.duration);$('elapsed').textContent=time(audio.currentTime);
  $('seek').max=audio.duration||1;$('seek').value=audio.currentTime;
  $('seek').setAttribute('aria-valuetext',time(audio.currentTime));
  if(Date.now()-lastSave>3500) {remember();lastSave=Date.now()}
  if(motion.matches || audio.paused) redraw();
  alignLine();
}
function controls() {
  const isPlaying=playing();
  icon($('play'),isPlaying?'pause':'play',isPlaying?'Пауза':'Воспроизвести');
  $('art').classList.toggle('playing',!!isPlaying);
  if(navigator.mediaSession) navigator.mediaSession.playbackState=isPlaying?'playing':'paused';
  redraw();
}
for (const el of document.querySelectorAll('[data-icon]')) icon(el,el.dataset.icon);
for (const el of document.querySelectorAll('[data-view]')) el.onclick=()=>show(el.dataset.view);
for (const el of document.querySelectorAll('[data-add]')) el.onclick=()=>$('files').click();
for (const event of ['offline','online']) window.addEventListener(event,()=>$('status').textContent=navigator.onLine?'':'Офлайн');
$('brand').onclick=$('mini').onclick=()=>show('home');
$('info').onclick=info;$('close').onclick=()=>sheet.close();
$('files').onchange=importFiles;$('query').oninput=search;
$('all').onclick=()=>{onlyLikes=false;updateLibrary()};
$('liked').onclick=()=>{onlyLikes=true;updateLibrary()};
$('play').onclick=toggle;
$('cover').onerror=()=>{if($('cover').getAttribute('src')!=='mark.svg')$('cover').src='mark.svg'};
$('next').onclick=()=>move(1);$('prev').onclick=()=>move(-1);
$('shuffle').onclick=()=>{shuffle=!shuffle;press($('shuffle'),shuffle)};
$('repeat').onclick=()=>{repeat=(repeat+1)%3;press($('repeat'),repeat>0);$('repeat').classList.toggle('one',repeat===2);toast(['Повтор выключен','Повтор очереди','Повтор трека'][repeat])};
$('favorite').onclick=()=>like(current);$('more').onclick=()=>options(current);
$('lyrics').onclick=()=>showWords($('words').hidden);
$('art').onclick=()=>showWords(true);
$('seek').oninput=()=>{if(audio.duration)audio.currentTime=Number($('seek').value);clock()};
$('top').onclick=()=>window.scrollTo({top:0,behavior:motion.matches?'auto':'smooth'});
window.onscroll=()=>$('top').hidden=window.scrollY<350;
let touch;
$('visual').addEventListener('touchstart',e=>{touch=e.touches[0]},{passive:true});
$('visual').addEventListener('touchend',e=>{
  if(!touch)return;
  const x=e.changedTouches[0].clientX-touch.clientX,y=e.changedTouches[0].clientY-touch.clientY;
  if(Math.abs(x)>60 && Math.abs(x)>Math.abs(y)*1.6){if(e.cancelable)e.preventDefault();move(x<0?1:-1)}
  touch=null;
},{passive:false});
audio.onloadedmetadata=()=>{
  if(restoring>0 && restoring<audio.duration)audio.currentTime=restoring;
  restoring=0;clock();remember();
};
audio.onended=()=>move(1,true);
audio.onerror=()=>{if(source)toast('Не удалось прочитать трек. Проверьте формат файла.')};
audio.ontimeupdate=clock;audio.onpause=()=>{remember();controls()};audio.onplay=controls;
window.addEventListener('resize',()=>alignLine(true));
window.addEventListener('pagehide',remember);
document.addEventListener('visibilitychange',()=>{remember();redraw()});
if(navigator.mediaSession)for(const [event,callback] of Object.entries({
  play,pause:()=>audio.pause(),nexttrack:()=>move(1),previoustrack:()=>move(-1),
  seekto:e=>{if(audio.duration)audio.currentTime=Math.max(0,Math.min(e.seekTime,audio.duration))}
}))try{navigator.mediaSession.setActionHandler(event,callback)}catch{}
const ready=(async()=>{
  try{
    songs=(await connect()).sort((a,b)=>a.added-b.added);
    const previous=safeLocal(()=>JSON.parse(localStorage.getItem('asis:position')),null);
    const selected=songs.find(s=>s.id===previous?.id);
    if(songs.length)await start(selected||songs[0],false,selected?previous.position:0);
  }catch{toast('Нет доступа к хранилищу. Импорт доступен до закрытия приложения.')}
  updateLibrary();
})();
show('home');
$('status').textContent=navigator.onLine?'':'Офлайн';
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('Офлайн-режим недоступен'));


