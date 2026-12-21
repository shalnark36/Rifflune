(async()=>{
if(!PulseContext.live())return;
const embedded=top!==window;
const key=location.hash.slice(1);
if(embedded){
  if(!/^[a-f0-9-]{36}$/.test(key))return;
  const permit=await PulseContext.session.get(key);
  if(!permit[key] || Date.now()-permit[key]>15000)return;
  await PulseContext.session.remove(key);
}else document.documentElement.classList.add('standalone');
if(!embedded&&location.protocol==='chrome-extension:')document.documentElement.classList.add('popup');
if(embedded){
  const fit=()=>document.documentElement.classList.toggle('compact',window.outerHeight<1000);
  fit();window.addEventListener('resize',fit);
}
await PulseLang.connect();
if(!PulseContext.live())return;
const $=id=>document.getElementById(id);
const popupLayer=document.documentElement.classList.contains('popup')?document.body:$('glass');
const ui=$('uiMotion'),blurSwitch=$('glassBlur');
let opening,closing=false;
let speed=1,radius=30,strength=28;
const send=(event,height)=>parent.postMessage({speed,radius,strength,key,event,height,motion:ui.checked,blur:blurSwitch.checked},'*');
function close(){
  if(embedded)return send('close');
  if(!ui.checked)return window.close();
  if(closing)return;
  closing=true;
  opening?.cancel();
  popupLayer.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(10px) scale(.965)'}],
    {duration:165/speed,easing:'ease-in'}).finished.then(()=>{closing=false;window.close()});
}
$('close').onclick=close;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented)close()});
window.reportPulse=text=>PulseContext.message({type:'dev-log',text});
window.addEventListener('error',e=>{
  if(!PulseContext.invalid(e.error||e.message))window.reportPulse('Ошибка скрипта · строка '+e.lineno+' · '+(e.error?.name||'Error'));
});
window.addEventListener('unhandledrejection',e=>{
  if(!PulseContext.invalid(e.reason))window.reportPulse('Ошибка задачи · '+(e.reason?.name||'Error'));
});
PulseMotion.buttons(()=>ui.checked,ui);
const list = document.querySelector('#commands');
const icons = [
  'M5 5v14M19 5 9 12l10 7Z',
  'M4 5v14l9-7ZM17 6v12M21 6v12',
  'M19 5v14M5 5l10 7-10 7Z',
  'M3 9h4l5-4v14l-5-4H3ZM16 12h6',
  'M3 9h4l5-4v14l-5-4H3ZM16 12h6M19 9v6',
  'M9 17V5l11-2v11M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M20 14a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
  'M3 9v6M7 5v14M12 3v18M17 7v10M21 10v4',
  'M5 4h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM12 11h7v6h-7z',
  'M12 5 2 12l10 7ZM22 5l-10 7 10 7Z',
  'M2 5l10 7-10 7ZM12 5l10 7-10 7Z'
];

function stepControl(id,outputId,key,unit){
  const step=$(id),out=$(outputId);
  function render(){
    PulseLang.label(out,step.value+unit);
    step.parentElement.style.setProperty('--fill',100*(step.valueAsNumber-step.min)/(step.max-step.min)+'%');
  }
  render();
  PulseContext.local.get({[key]:5}).then(prefs=>{
    const value=prefs[key];
    step.value=Number.isInteger(value)&&value>=step.min&&value<=step.max?value:5;
    render();
    step.disabled=false;
  });
  step.addEventListener('input',()=>{
    render();
    PulseContext.local.set({[key]:step.valueAsNumber});
  });
}
stepControl('step','value','volumeStep','%');
stepControl('seekStep','seekStepValue','seekStep',' с');

const ads = document.querySelector('#ads');
PulseContext.local.get({blockAds:true}).then(({blockAds})=>{
  ads.checked = blockAds;
  ads.disabled = false;
});
ads.onchange = () => PulseContext.local.set({blockAds:ads.checked});

// Chrome owns both the binding and its scope. Reflect the live values after
// returning from the browser's shortcut editor, including unassigned keys.
let keyRevision=0;
async function refreshShortcuts(){
  const rev=++keyRevision;
  const commands=await PulseContext.call(()=>chrome.commands.getAll(),[]);
  if(rev!==keyRevision)return;
  const rows = commands.filter(c => /^\d+_/.test(c.name))
    .sort((a,b) => parseInt(a.name,10)-parseInt(b.name,10));
  const fragment=document.createDocumentFragment();
  for (const {name,description,shortcut} of rows) {
    const row = document.createElement('button');


    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    const path = document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',icons[parseInt(name,10)-1]);
    svg.append(path);
    const keys = document.createElement('span');
    keys.className = 'keys';
    if(!shortcut)PulseLang.label(keys,'Назначить');
    else for(const part of shortcut.split('+')){
      const key=document.createElement('kbd');key.textContent=part.trim();keys.append(key);
    }
    PulseLang.label(row,'Настроить в Chrome','title');
    row.onclick=()=>PulseContext.call(()=>chrome.tabs.create({url:'chrome://extensions/shortcuts'}));
    const caption=document.createElement('span');
    PulseLang.label(caption,description);
    row.append(svg,caption,keys);
    fragment.append(row);
  }
  list.replaceChildren(fragment);
}
refreshShortcuts();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshShortcuts()});


const glass=$('glass');
const prefs=await PulseContext.local.get({panelMemory:{},autoColor:false,photoTint:35,windowFrame:true,glassBlur:true,uiMotion:!matchMedia('(prefers-reduced-motion: reduce)').matches,theme:'Лагуна',themeColors:{},themeMotion:{},custom:'#45e5c4',motion:true,backgroundImage:null});
// Keep only navigation state, never form contents, account IDs or music data.
const viewNames=['controls','design','discord','stats','settings','diagnostics'];
const memory=window.panelMemory={...prefs.panelMemory};
const offsets={...memory.offsets};
const remember=window.rememberPanel=changes=>{
  Object.assign(memory,changes);
  PulseContext.local.set({panelMemory:{...memory,offsets:{...offsets}}});
};
const windowFrame=$('windowFrame');
windowFrame.checked=prefs.windowFrame;
document.documentElement.classList.toggle('no-frame',!windowFrame.checked);
windowFrame.onchange=()=>{
  document.documentElement.classList.toggle('no-frame',!windowFrame.checked);
  PulseGlass.refresh();
  PulseContext.local.set({windowFrame:windowFrame.checked});
};
blurSwitch.checked=prefs.glassBlur;
glass.classList.toggle('no-blur',!blurSwitch.checked);
blurSwitch.onchange=()=>{
  glass.classList.toggle('no-blur',!blurSwitch.checked);
  if(embedded)send('blur');
  PulseContext.local.set({glassBlur:blurSwitch.checked});
};
ui.checked=prefs.uiMotion;
glass.classList.toggle('ui-motion',ui.checked);
let name=Pulse.old[prefs.theme]||prefs.theme;
const auto=$('autoColor');
auto.checked=prefs.autoColor||name==='По обложке';
if(name==='По обложке'){
  name='Туман';
  PulseContext.local.set({theme:name,autoColor:true});
}
const colors=prefs.themeColors,animations=prefs.themeMotion;
for(const map of [colors,animations])if('Лёд' in map){map['Поток']??=map['Лёд'];delete map['Лёд']}
if(name==='Своя'){name='Туман';colors[name]??=prefs.custom}
if(name!=='Своя'&&!Object.hasOwn(Pulse.palettes,name))name='Лагуна';
$('motion').checked=animations[name]??prefs.motion;
$('color').value=Pulse.colors(name,null,colors)[0];
let logoPrefs={},logoTimer,logoColor,logoVolume=0,playing=false;
const logo=$('logo'),cascade=$('logoCascade');
function renderLogo(){
  const phase=playing&&ui.checked?(Date.now()%2400)*Math.PI/1200:null;
  cascade.setAttribute('d',Pulse.cascadePath(phase,logoVolume,logoPrefs.logoBeat));
}
function syncLogo(){
  if(!PulseContext.live())return;
  if(logoTimer!==undefined)cancelAnimationFrame(logoTimer);
  const tick=()=>{
    if(PulseContext.expired)return;
    renderLogo();
    if(logoPrefs.logoBeat!=="still"&&playing&&logoVolume>0&&ui.checked&&!document.hidden)logoTimer=requestAnimationFrame(tick);
  };
  tick();
}
ui.addEventListener('change',syncLogo);
document.addEventListener('visibilitychange',syncLogo);
PulseContext.watch((changes,area)=>{
  if(area==='session' && (changes.musicPlaying||changes.musicVolume)){
    if(changes.musicPlaying)playing=changes.musicPlaying.newValue===true;
    if(changes.musicVolume)logoVolume=changes.musicVolume.newValue??0;
    syncLogo();
  }
});
const state=await PulseContext.session.get(['musicPlaying','musicVolume','coverPalette']);
Pulse.setCover(state.coverPalette);

PulseContext.watch((changes,area)=>{
  if(area!=='session'||!changes.coverPalette)return;
  Pulse.setCover(changes.coverPalette.newValue);
  if(auto.checked)paint();
  PulseMotion.visuals(logoPrefs);
});
playing=state.musicPlaying===true;logoVolume=state.musicVolume??0;
syncLogo();
function paint(){
  if($('backgroundSpeed'))$('backgroundSpeed').disabled=!$('motion').checked;
  const usingCover=auto.checked&&Pulse.hasCover();
  const [a,b,c]=Pulse.colors(name,null,colors,auto.checked);
  $('color').value=a;
  $('color').parentElement.hidden=auto.checked;
  $('themeSliders').hidden=!$('motion').checked;
  $('resetColor').disabled=!Object.hasOwn(colors,name);
  for(const btn of $('themes').children){
    const [,lo,hi]=Pulse.colors(btn.dataset.theme,null,colors);
    btn.style.setProperty('--lo',lo);btn.style.setProperty('--hi',hi);
  }
  for(const [k,v] of Object.entries({a,b,c,ink:Pulse.mix(a,'#ffffff',.42)}))glass.style.setProperty('--'+k,v);
  if(logoColor!==a){
    logoColor=a;
    logo.style.setProperty('--logoShade',Pulse.mix(a,'#101010',.54));
    logo.style.color=Pulse.barTone(logoPrefs,a);
  }
  renderLogo();
  for(const btn of $('themes').children)btn.setAttribute('aria-pressed',String(btn.dataset.theme===name));
  glass.classList.toggle('motion',$('motion').checked);
  window.PulseFX?.(name,$('motion').checked,a,usingCover||Object.hasOwn(colors,name));
}
function save(){
  paint();
  animations[name]=$('motion').checked;
  PulseContext.local.set({theme:name,autoColor:auto.checked,themeColors:colors,themeMotion:animations,motion:animations[name]});
}
auto.onchange=save;
for(const [theme,[accent,b,c]] of Object.entries(Pulse.palettes)){
  if(theme==='По обложке')continue;
  const btn=document.createElement('button');
  btn.dataset.theme=theme;
  PulseLang.label(btn,theme);
  btn.style.setProperty('--lo',b);
  btn.style.setProperty('--hi',c);
  if(theme==='Поток')PulseLang.label(btn,'Водный поток','title');
  if(theme==='Сияние'){for(const attr of ['title','aria-label'])PulseLang.label(btn,'Северное сияние',attr)}
  btn.onclick=()=>{name=theme;$('color').value=Pulse.colors(name,null,colors)[0];$('motion').checked=animations[name]??true;save()};
  $('themes').append(btn);
}
$('color').oninput=()=>{colors[name]=$('color').value;paint()};
$('color').onchange=()=>{colors[name]=$('color').value;save()};
$('resetColor').onclick=()=>{delete colors[name];$('color').value=Pulse.palettes[name][0];save()};
$('motion').onchange=save;
const tabs=Array.from(document.querySelectorAll('nav button'));
const nav=document.querySelector('nav');
let current='controls',running=[],previous;
const panes=Array.from(glass.querySelectorAll('.pane'));
panes.forEach((pane,i)=>pane.dataset.row=String(i));
function paneBox(el){
  let top=0;
  for(let parent=el;parent && parent!==glass;parent=parent.offsetParent)top+=parent.offsetTop;
  return {top:top+'px',height:el.offsetHeight+'px'};
}
function placePanes(){
  const player=current==='controls';
  // In the player both panes share their card's grid track. No delayed
  // measurement or separately animated transform can detach a backdrop.
  const owner=player?$('controls'):glass;
  if(panes[0].parentNode!==owner){
    for(const pane of panes){
      pane.hidden=false;
      pane.style.removeProperty('height');
      pane.style.removeProperty('top');
      if(player)owner.append(pane);
      else owner.insertBefore(pane,$('flakes'));
    }
  }
  if(player)return;
  const cards=$(current).querySelectorAll('section');
  panes.forEach((pane,i)=>{
    const card=cards[i];
    pane.hidden=!card;
    if(!card)return;
    const target=paneBox(card);
    if(pane.style.top!==target.top)pane.style.top=target.top;
    if(pane.style.height!==target.height)pane.style.height=target.height;
  });
}
const viewObserver=new ResizeObserver(()=>placePanes());
for(const card of glass.querySelectorAll('main:not(#controls) section,nav,header'))viewObserver.observe(card);
function settle(){
  for(const a of running)a.cancel();
  running=[];
  if(previous){
    previous.hidden=true;
    previous.inert=false;
    previous.classList.remove('departing');
    previous.style.removeProperty('top');
    previous=null;
  }
}
const scroller=document.documentElement.classList.contains('popup')?document.body:document.scrollingElement;
let restoring=true;
function selectView(next,initial=false){
  if(current===next)return;
  window.settleSound?.();
  if(current==='design')window.finishDesign?.();
  if(!initial&&next==='design')requestAnimationFrame(()=>{
    const grid=$('themes'),button=grid.querySelector('[aria-pressed=true]');
    if(button)grid.scrollTop=button.offsetTop-grid.offsetTop-90;
  });
  settle();
  const outgoing=$(current),incoming=$(next);
  const direction=viewNames.indexOf(next)>viewNames.indexOf(current)?1:-1;
  if(!initial)offsets[current]=scroller.scrollTop;
  current=next;
  if(!initial){
    remember({view:current});
    const y=offsets[current]||0;
    requestAnimationFrame(()=>{if(next===current)scroller.scrollTop=y});
  }
  if(next==='stats')window.refreshStats?.();
  nav.dataset.page=next;
  $('settingsButton').setAttribute('aria-pressed',String(next==='settings'));
  $('devButton').setAttribute('aria-pressed',String(next==='diagnostics'));
  for(const btn of tabs)btn.setAttribute('aria-selected',String(btn.dataset.tab===next));
  if(initial||!ui.checked){
    outgoing.hidden=true;
    incoming.hidden=false;
    placePanes();
    return;
  }
  previous=outgoing;
  outgoing.style.top=outgoing.offsetTop+'px';
  outgoing.classList.add('departing');
  outgoing.inert=true;
  incoming.hidden=false;
  placePanes();
  const [enter,...others]=PulseMotion.slide(outgoing,incoming,direction,speed);
  running.push(enter,...others);
  enter.finished.then(()=>{if(running.includes(enter))settle()},()=>{});
}
$('home').onclick=()=>{selectView('controls');offsets.controls=0;scroller.scrollTop=0};
for(const btn of tabs)btn.onclick=()=>selectView(btn.dataset.tab);
ui.onchange=()=>{
  glass.classList.toggle('ui-motion',ui.checked);
  if(!ui.checked){settle();opening?.cancel()}
  if(embedded)send('motion');
  PulseContext.local.set({uiMotion:ui.checked});
};
const tint=$('photoTint');
tint.value=prefs.photoTint;
function shade(){
  $('photoValue').value=tint.value+'%';
  glass.style.setProperty('--tint',tint.valueAsNumber/100);
}
shade();
tint.oninput=shade;
tint.onchange=()=>PulseContext.local.set({photoTint:tint.valueAsNumber});
let photoUrl;
function photo(value){
  if(photoUrl)URL.revokeObjectURL(photoUrl);
  photoUrl=value instanceof Blob?URL.createObjectURL(value):null;
  const src=photoUrl||value;
  glass.style.setProperty('--photo',src?'url("'+src+'")':'none');
  glass.classList.toggle('photo',!!src);
  glass.classList.toggle('gif',!!photoUrl);
  $('photoControl').hidden=$('reset').hidden=!src;
}
// В IndexedDB хранится исходный GIF со всеми кадрами, без конвертации в JPEG.
function gifStore(action,file){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('vk-pulse-backgrounds',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('images');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      const tx=db.transaction('images',action==='get'?'readonly':'readwrite');
      const images=tx.objectStore('images');
      const op=action==='put'?images.put(file,'gif'):images[action]('gif');
      tx.oncomplete=()=>{db.close();resolve(op.result)};
      tx.onabort=()=>{db.close();reject(tx.error)};
    };
  });
}
let hasGif=prefs.backgroundImage==='gif';
paint();
if(hasGif){
  try{
    const blob=await gifStore('get');
    if(blob)photo(blob);else throw Error();
  }catch{
    PulseLang.label($('warning'),'Не удалось открыть сохранённый GIF. Выберите его заново.');
    $('warning').hidden=false;
  }
}else photo(prefs.backgroundImage);
$('picture').onchange=async()=>{
  $('warning').hidden=true;
  const file=$('picture').files[0];
  if(!file)return;
  $('picture').disabled=$('reset').disabled=true;
  try{
    if(file.size>20000000)throw Error();
    const header=await file.slice(0,6).text();
    const gif=header==='GIF87a'||header==='GIF89a';
    const image=await createImageBitmap(file);
    try{
      if(gif){
        const blob=file.slice(0,file.size,'image/gif');
        await gifStore('put',blob);
        await PulseContext.local.set({backgroundImage:'gif'});
        photo(blob);
      }else{
        const canvas=document.createElement('canvas');
        const k=Math.min(1,1200/Math.max(image.width,image.height));
        canvas.width=Math.max(1,Math.round(image.width*k));canvas.height=Math.max(1,Math.round(image.height*k));
        canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
        const backgroundImage=canvas.toDataURL('image/jpeg',.88);
        await PulseContext.local.set({backgroundImage});photo(backgroundImage);
        if(hasGif)await gifStore('delete');
      }
      hasGif=gif;
    }finally{image.close()}
  }catch{
    PulseLang.label($('warning'),'Выберите исправный GIF, PNG, JPEG или WebP до 20 МБ.');
    $('warning').hidden=false;
  }finally{
    $('picture').value='';
    $('picture').disabled=$('reset').disabled=false;
  }
};
$('reset').onclick=async()=>{
  await PulseContext.local.remove('backgroundImage');photo(null);
  if(hasGif){hasGif=false;await gifStore('delete')}
  $('warning').hidden=true;
};
const log=$('journal');
const dev=$('devMode');
const showLog=events=>{
  PulseLang.label(log,()=>events?.length?PulseLang.log(events.slice().reverse().join('\n\n')):PulseLang.t('Журнал пока пуст'));
  log.scrollTop=0;
};
async function refreshDev(){
  $('debugTools').hidden=!dev.checked;
  $('devButton').classList.toggle('enabled',dev.checked);
  showLog((await PulseContext.session.get('events')).events);
}
dev.checked=(await PulseContext.local.get('developer')).developer===true;
await refreshDev();
dev.onchange=async()=>{
  await PulseContext.local.set({developer:dev.checked});
  if(!dev.checked)await PulseContext.session.remove('events');
  await refreshDev();
  if(dev.checked)window.reportPulse('Диагностика включена');
};
PulseContext.watch((changes,area)=>{
  if(area==='session' && changes.events)showLog(changes.events.newValue);
});
$('probe').onclick=async()=>{
  $('probe').disabled=true;
  try{await PulseContext.call(()=>chrome.runtime.sendMessage({type:'probe'}))}
  finally{$('probe').disabled=false}
};
$('clearLog').onclick=async()=>{await PulseContext.session.remove('events');showLog([])};
$('copyLog').onclick=async()=>{
  const text='Rifflune '+PulseContext.sync(()=>chrome.runtime.getManifest().version,'')+'\n'+log.textContent;
  try{await navigator.clipboard.writeText(text);PulseLang.label($('copyLog'),'Скопировано')}
  catch{
    const range=document.createRange();range.selectNodeContents(log);
    getSelection().removeAllRanges();getSelection().addRange(range);
    PulseLang.label($('copyLog'),'Ctrl+C');
  }
  setTimeout(()=>PulseLang.label($('copyLog'),'Скопировать'),2000);
};
$('settingsButton').onclick=()=>selectView(current==='settings'?'controls':'settings');
$('devButton').onclick=()=>{
  if(current==='diagnostics')selectView('controls');
  else{selectView('diagnostics');refreshDev()}
};
const rpc=$('rpcEnabled'),appId=$('rpcId');
const labels={
  paused:'На паузе · показ выключен',off:'Активность выключена',idle:'Жду воспроизведения в VK',metadata:'Жду данные трека от VK',
  timer:'Трек с таймером',testing:'Тест · только текст',reduced:'Discord принял только текст',connecting:'Подключаюсь к Discord…',live:'Клиент Discord принял трек',
  missing:'Подключи модуль Windows',offline:'Запусти настольный Discord',
  timeout:'Discord не ответил',rejected:'Discord отклонил запрос. Проверь диагностику.'
};
function rpcLabel(status){
  PulseLang.label($('rpcStatus'),labels[status]||labels.off);
  $('rpcStatus').dataset.state=status;
  if(status==='missing')$('setup').open=true;
  PulseLang.label($('rpcSave'),rpc.checked?'Сохранить':'Подключить');
}
$('rpcChrome').textContent=PulseContext.sync(()=>chrome.runtime.id,'');
for(const item of document.querySelectorAll('#discord section+section details')){
  item.addEventListener('toggle',()=>{
    if(restoring||!item.open||item.hasAttribute('data-closing')||$('discord').hidden)return;
    const container=item.closest('section');
    container.scrollTo({top:container.scrollTop+item.getBoundingClientRect().top-container.getBoundingClientRect().top-10,behavior:ui.checked?'smooth':'instant'});
  });
}
$('copyExtension').onclick=async()=>{
  try{
    if(!PulseContext.live())return;
    await navigator.clipboard.writeText($('rpcChrome').textContent);
    PulseLang.label($('copyExtension'),'Скопировано');
  }catch{
    const range=document.createRange();range.selectNodeContents($('rpcChrome'));
    const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
    PulseLang.label($('copyExtension'),'Нажми Ctrl+C');
  }
  setTimeout(()=>PulseLang.label($('copyExtension'),'Скопировать ID расширения'),2000);
};
const config=await PulseContext.local.get({rpcEnabled:false,rpcId:''});
rpc.checked=config.rpcEnabled;
// Сохранённый ID не помещается в поле целиком даже при фокусе.
let pendingId=config.rpcId;
const maskId=id=>/^\d{17,20}$/.test(id)?id.slice(0,4)+'*'.repeat(id.length-8)+id.slice(-4):id;
function maskField(){appId.value=maskId(pendingId)}
maskField();
appId.onfocus=()=>{if(appId.value.includes('*'))appId.select()};
appId.onclick=()=>{if(appId.value.includes('*'))appId.select()};
appId.oninput=()=>{
  pendingId=appId.value.replace(/\D/g,'').slice(0,20);
  appId.value=pendingId;
};
appId.onblur=maskField;
appId.onpaste=e=>{
  const id=e.clipboardData.getData('text').trim();
  if(!/^\d{17,20}$/.test(id))return;
  e.preventDefault();pendingId=id;maskField();appId.select();
};
rpcLabel(rpc.checked?(await PulseContext.session.get('rpcStatus')).rpcStatus||'idle':'off');
PulseContext.watch((c,area)=>{
  if(area==='session'&&c.rpcStatus)rpcLabel(c.rpcStatus.newValue);
});
$('rpcPortal').onclick=()=>PulseContext.call(()=>chrome.tabs.create({url:'https://discord.com/developers/applications'}));
async function saveRpc(){
  const rpcId=pendingId;
  maskField();
  if(!/^\d{17,20}$/.test(rpcId)){
    rpc.checked=config.rpcEnabled;
    PulseLang.label($('rpcStatus'),'Вставь числовой Application ID из Discord');
    appId.focus();return;
  }
  const same=config.rpcId===rpcId&&config.rpcEnabled===rpc.checked;
  Object.assign(config,{rpcId,rpcEnabled:rpc.checked});
  await PulseContext.local.set({rpcId,rpcEnabled:rpc.checked});
  PulseLang.label($('rpcSave'),'Сохранить');
  if(same&&rpc.checked)PulseContext.message({type:'rpc-retry'});
  if(!rpc.checked)PulseLang.label($('rpcStatus'),'ID сохранён · активность выключена');
}
rpc.onchange=()=>{
  if(rpc.checked)return saveRpc();
  config.rpcEnabled=false;rpcLabel('off');
  PulseContext.local.set({rpcEnabled:false});
};
$('rpcSave').onclick=()=>{rpc.checked=true;saveRpc()};
appId.onkeydown=e=>{if(e.key==='Enter')$('rpcSave').click()};
await PulseStudio($,glass,opts=>{
  logoPrefs=opts;
  logo.querySelector('rect').setAttribute('rx',Pulse.logoRadius(opts.logoShape));
  logo.style.color=Pulse.barTone(opts,logoColor||'#ffffff');
  syncLogo();
  PulseMotion.visuals(opts);
  speed=opts.speed/100;radius=opts.radius;strength=opts.strength;
  if(embedded)send('motion');
});
const details=[...document.querySelectorAll('details[id]:not(.group)')];
for(const item of details){
  if(typeof memory.details?.[item.id]==='boolean'&&!(item.id==='setup'&&$('rpcStatus').dataset.state==='missing'))
    item.open=memory.details[item.id];
  item.addEventListener('toggle',()=>{
    if(!restoring)remember({details:Object.fromEntries(details.map(d=>[d.id,d.open]))});
  });
}
PulseInputs.install($);
window.restoreSound?.(memory.drawer);
if(viewNames.includes(memory.view))selectView(memory.view,true);
if(!PulseContext.live())return;
document.documentElement.hidden=false;
placePanes();
const scrollAreas={themes:$('themes'),tuning:$('tuning'),discordPane:document.querySelector('#discord section+section'),
  rankings:$('rankings'),journal:$('journal'),attempts:$('attempts')};
let saveTimer;
function saveScroll(key,node){
  if(restoring||!node.clientHeight)return;
  offsets[key]=node.scrollTop;
  clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>remember({}),85);
}
for(const [id,node] of Object.entries(scrollAreas)){
  if(node)node.addEventListener('scroll',()=>saveScroll(id,node),{passive:true});
}
(scroller===document.body?document.body:window).addEventListener('scroll',()=>saveScroll(current,scroller),{passive:true});
window.addEventListener('pagehide',()=>{
  clearTimeout(saveTimer);
  if(!restoring&&PulseContext.live()){offsets[current]=scroller.scrollTop;remember({})}
});
function restoreScroll(){
  scroller.scrollTop=offsets[current]||0;
  for(const [id,node] of Object.entries(scrollAreas))if(node&&offsets[id])node.scrollTop=offsets[id];
}
restoreScroll();
requestAnimationFrame(()=>requestAnimationFrame(()=>{restoreScroll();restoring=false}));

if(embedded){
  // The host knows the available VK viewport. The frame's own innerHeight
  // is the current animated height, so using it as a limit prevents growth.
  window.addEventListener('message',e=>{
    if(e.source!==parent||e.data?.key!==key||e.data.event!=='panel-limit'||!Number.isFinite(e.data.height))return;
    document.documentElement.style.setProperty('--panel-limit',Math.max(300,Math.floor(e.data.height))+'px');
  });
  let lastHeight=0;
  function fit(){
    const height=glass.offsetHeight;
    if(height && height!==lastHeight){lastHeight=height;send('size',height)}
  }
  fit();
  new ResizeObserver(fit).observe(glass);
}else if(ui.checked){
  opening=popupLayer.animate([
    {opacity:0,transform:'translateY(14px) scale(.95)'},
    {opacity:1,transform:'none'}
  ],{duration:300/speed,easing:'cubic-bezier(.18,.8,.26,1)'});
}
})();