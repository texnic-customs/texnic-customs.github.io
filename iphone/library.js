// Audio bytes are kept apart from metadata so browsing never reads entire songs.
let database;
export async function connect() {
  database = await new Promise((ok, no) => {
    const req = indexedDB.open('asis-player', 1);
    req.onupgradeneeded = () => {
      for (const name of ['songs','audio']) req.result.createObjectStore(name);
    };
    req.onblocked = req.onerror = () => no(req.error);
    req.onsuccess = () => ok(req.result);
  });
  return transaction(['songs'], 'readonly', tx => tx.objectStore('songs').getAll());
}
function transaction(stores, mode, action) {
  return new Promise((ok, no) => {
    const tx = database.transaction(stores, mode);
    const request = action(tx);
    tx.oncomplete = () => ok(request?.result);
    tx.onabort = tx.onerror = () => no(tx.error);
  });
}
export const readFile = id => transaction(['audio'], 'readonly', tx => tx.objectStore('audio').get(id));
export function save(song, file) {
  if (!database || song.volatile) return Promise.reject();
  return transaction(file ? ['songs','audio'] : ['songs'], 'readwrite', tx => {
    tx.objectStore('songs').put(song, song.id);
    // Store an ArrayBuffer for consistent playback in Safari and private windows.
    if (file) tx.objectStore('audio').put(file, song.key);
  });
}
export const remove = song => transaction(['songs','audio'], 'readwrite', tx => {
  tx.objectStore('songs').delete(song.id);
  tx.objectStore('audio').delete(song.key);
});
const text = (arr, encoding = 'utf-8') => new TextDecoder(encoding).decode(arr).split('\0')[0].trim();
const number = (arr, base = 256) => arr.reduce((n, b) => n * base + b, 0);
function art(arr) {
  if (!arr.length || arr.length > 3e6) return null;
  const type = arr[0] === 255 && arr[1] === 216 ? 'image/jpeg' :
    arr[0] === 137 && arr[1] === 80 && arr[2] === 78 ? 'image/png' : null;
  return type && new Blob([arr], { type });
}
function id3(data, song) {
  const end = Math.min(data.length, 10 + number(data.subarray(6,10),128));
  const sizeBase = data[3] === 4 ? 128 : 256;
  let p = 10;
  while (p + 10 <= end) {
    const tag = text(data.subarray(p,p+4));
    const size = number(data.subarray(p+4,p+8),sizeBase);
    p += 10;
    if (!tag || !size || p + size > end) break;
    const frame = data.subarray(p,p+size);
    p += size;
    const encoding = ['windows-1252','utf-16','utf-16be','utf-8'][frame[0]];
    if (tag === 'TIT2' || tag === 'TPE1') {
      const field = tag === 'TIT2' ? 'title' : 'artist';
      song[field] = text(frame.subarray(1),encoding).slice(0,320) || song[field];
    } else if (tag === 'APIC') {
      const start = frame.findIndex((byte,i) => i>4 && (byte===255 || byte===137) && (frame[i+1]===216 || frame[i+1]===80));
      if (start > 0) song.cover = art(frame.subarray(start));
    } else if (tag === 'USLT' && frame[4]===0) {
      song.lyrics = text(frame.subarray(frame[0]===3 ? 5 : 6),encoding).slice(0,50000);
    }
  }
}
function flac(data, song) {
  const read = new DataView(data.buffer,data.byteOffset,data.length);
  let p = 4;
  while (p+4 <= data.length) {
    const kind = data[p] & 127, last = data[p] & 128;
    const end = p+4+number(data.subarray(p+1,p+4));
    p += 4;
    if (end > data.length) break;
    if (kind === 4) {
      p += 4+read.getUint32(p,true);
      const n = Math.min(256,read.getUint32(p,true));
      p += 4;
      for (let j=0; j<n && p+4<end; j++) {
        const size = read.getUint32(p,true);
        p += 4;
        if (p+size>end) break;
        const entry = text(data.subarray(p,p+Math.min(size,50007))), eq = entry.indexOf('=');
        const key = entry.slice(0,eq).toLowerCase();
        if (['artist','title','lyrics'].includes(key) && eq>=0) song[key] = entry.slice(eq+1).slice(0,key==='lyrics'?50000:320);
        p += size;
      }
    } else if (kind===6 && !song.cover) {
      p += 4;
      for (let i=0;i<2;i++) p += 4+read.getUint32(p);
      p += 16;
      const length = read.getUint32(p);
      if (p+4+length<=end) song.cover = art(data.subarray(p+4,p+4+length));
    }
    if (last) break;
    p = end;
  }
}
export async function details(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  const types = {flac:'audio/flac',mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4',aac:'audio/aac',ogg:'audio/ogg',opus:'audio/ogg',aiff:'audio/aiff'};
  const type = types[ext] || file.type;
  if (!type.startsWith('audio/')) return null;
  const name = file.name.replace(/\.[^.]+$/, '').replace(/^\d+[. ]+\s*/,'');
  const chunks = name.split(/\s[-–—]\s/);
  const artist = chunks.length>1 ? chunks.shift() : 'Моя музыка';
  const key = Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  const song = {key, id:[file.name,file.size,file.lastModified].join('|'), title:chunks.join(' - ')||file.name, artist, type, ext:ext.slice(0,6), added:Date.now()};
  const data = new Uint8Array(await file.slice(0,4e6).arrayBuffer());
  try {
    if (text(data.subarray(0,3))==='ID3') id3(data,song);
    else if (text(data.subarray(0,4))==='fLaC') flac(data,song);
  } catch { /* Missing or malformed tags leave the file name available. */ }
  return song;
}
export function lyrics(text) {
  const entries = [];
  let offset = 0;
  for (const line of text.split(/\r?\n/)) {
    const delay = line.match(/^\[offset:([+-]?\d+)\]/i);
    if(delay) offset = Number(delay[1]) / 1000;
    const words = line.replace(/^(\[\d+:\d+(?:[.:]\d+)?\])+/,'').trim();
    if (!words) continue;
    for (const [,min,sec,ms] of line.matchAll(/\[(\d+):(\d+)(?:[.:](\d+))?\]/g)) {
      entries.push({time:Number(min)*60+Number(sec)+Number('0.'+(ms||0)),words});
      if (entries.length>=3000) break;
    }
    if (entries.length>=3000) break;
  }
  return entries.map(x=>({...x,time:Math.max(0,x.time-offset)})).sort((a,b)=>a.time-b.time);
}
export function yandexTrack(input) {
  try {
    const url = new URL(input);
    if (url.protocol!=='https:') return null;
    let album,track;
    if (/^music\.yandex\.(ru|com|by|kz|uz)$/.test(url.hostname)) {
      [,album,track] = url.pathname.match(/^\/(?:album\/(\d+)\/)?track\/(\d+)\/?$/)||[];
    } else if (['asis-music.pages.dev','texnic-customs.github.io'].includes(url.hostname)) {
      track=url.searchParams.get('track');
      album=url.searchParams.get('album');
      const path=url.pathname.match(/^\/(?:t|track)\/(\d+)(?:\/(\d+))?\/?$/);
      if(path) { track=path[1];album=path[2]||album }
    }
    if (!/^[1-9]\d{0,9}$/.test(track) || (album && !/^[1-9]\d{0,9}$/.test(album))) return null;
    return {
      external:'https://music.yandex.ru/'+(album?'album/'+album+'/':'')+'track/'+track,
      embed:album?'https://music.yandex.ru/iframe/#track/'+track+'/'+album:null
    };
  } catch { return null }
}
