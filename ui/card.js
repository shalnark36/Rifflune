// Calendar buckets stay in local time, including around midnight and DST.
globalThis.PulseStats=($,glass,memory)=>{
  const t=PulseLang.t;
  const index=(value,fallback)=>[0,1,2,3].includes(value)?value:fallback;
  let period=index(memory.period,1),mode=index(memory.ranking,0),revision=0;
  let data,dayStamp,report,download,confirmTimer,exportId=0;
  const dateKey=d=>'day:'+[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
  const pad=n=>String(n).padStart(2,'0');
  function duration(ms){
    const s=Math.floor(ms/1000),m=Math.floor(s/60),h=Math.floor(m/60);
    const [hr,min,sec]=PulseLang.code==='en'?['h','min','s']:['ч','мин','с'];
    return h?h+' '+hr+' '+m%60+' '+min:m?m+' '+min:s+' '+sec;
  }
  function summarize(today){
    const year=today.getFullYear(),month=today.getMonth(),date=today.getDate();
    const day=i=>new Date(year,month,date+i);
    const since=period===3?new Date(year,month-11,1):day(1-[1,7,30][period]);
    const days=[],locale=PulseLang.code;
    const short=d=>d.toLocaleDateString(locale,{day:'numeric',month:'short'}).replace(/\.$/,'');
    for(let d=new Date(since);d<=today;d.setDate(d.getDate()+1))days.push(new Date(d));
    const series=period===0?Array.from({length:24},(_,i)=>({label:pad(i)+':00',tick:pad(i),ms:0})):
      period===3?Array.from({length:12},(_,i)=>{
        const d=new Date(year,month-11+i,1);
        const label=d.toLocaleDateString(locale,{month:'short'}).replace(/\.$/,'');
        return {label,tick:label,ms:0};
      }):days.map(d=>({label:short(d),tick:period===1?d.toLocaleDateString(locale,{weekday:'short'}):pad(d.getDate()),ms:0}));
    const songs=new Map(),artists=new Map();
    const positive=n=>Number.isFinite(n)&&n>0?n:0;
    let total=0,plays=0,streak=0;
    // The active streak spans period boundaries. A day without any play does not count.
    for(let i=0;i<366;i++){
      const row=data[dateKey(day(-i))];
      if(!row||!row.hours?.some(n=>positive(n))&&!Object.values(row.songs||{}).some(s=>s?.plays>0))break;
      streak++;
    }
    days.forEach((d,i)=>{
      const row=data[dateKey(d)];
      if(!row)return;
      const slot=period===3?(d.getMonth()-month+11)%12:i;
      for(let h=0;h<24;h++){
        const ms=positive(row.hours?.[h]);
        total+=ms;series[period?slot:h].ms+=ms;
      }
      for(const [id,n] of Object.entries(row.songs||{})){
        let pair;
        try{pair=JSON.parse(id)}catch{continue}
        if(!Array.isArray(pair)||!n||typeof pair[1]!=='string')continue;
        const [artist,title]=pair,who=artist||t('Без исполнителя');
        const song=songs.get(id)||{name:title,sub:who,plays:0,skips:0,ms:0};
        song.plays+=positive(n.plays);song.skips+=positive(n.skips);song.ms+=positive(n.ms);
        if(song.plays||song.ms||song.skips)songs.set(id,song);
        plays+=positive(n.plays);
        if(artist&&(n.plays||n.ms)){
          const performer=artists.get(artist)||{name:artist,plays:0,ms:0};
          performer.plays+=positive(n.plays);performer.ms+=positive(n.ms);artists.set(artist,performer);
        }
      }
    });
    let rows;
    if(mode===3)rows=(data.recentTracks||[]).filter(r=>r?.time>=since&&r.time<=today.getTime()).slice(0,100).map(r=>({
      name:r.title,sub:r.artist,value:new Date(r.time).toLocaleString(locale,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
    }));
    else{
      const field=mode===2?'skips':'plays';
      rows=[...(mode===1?artists:songs).values()].filter(r=>r[field]>0)
        .sort((a,b)=>b[field]-a[field]||b.ms-a.ms).slice(0,10)
        .map(r=>({name:r.name,sub:mode===1?duration(r.ms):r.sub,value:String(r[field])}));
    }
    const peak=series.reduce((a,b)=>a.ms>b.ms?a:b);
    const marks=[[0,6,12,18,23],null,[0,7,14,21,29],[0,3,6,9,11]][period];
    const ticks=series.map((_,i)=>!marks||marks.includes(i));
    return {period:$('periods').children[period].textContent,date:short(today),total:duration(total),plays,
      unique:[...songs.values()].filter(r=>r.plays||r.ms).length,artists:artists.size,streak,series,ticks,
      peak:peak.ms?peak:null,peakTime:duration(peak.ms),chart:t(['По часам','По дням','По дням','По месяцам'][period]),
      heading:t(['Топ треков','Топ исполнителей','Часто пропускаю','Недавние треки'][mode]),rows};
  }
  function mark(id,n){
    const group=$(id);
    group.style.setProperty('--slide',n*100+'%');
    [...group.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(n===i)));
  }
  const node=(tag,value='')=>{const el=document.createElement(tag);el.textContent=value;return el};
  function render(animate){
    const r=report=summarize(new Date());
    mark('periods',period);mark('ranking',mode);
    for(const k of ['total','plays','streak','unique','artists'])$(k).textContent=r[k];
    $('chartLabel').textContent=r.chart;
    const describe=v=>v?v.label+' · '+duration(v.ms):'';
    const info=v=>$('chartInfo').textContent=describe(v);
    info(r.peak);
    const chart=$('hours');
    chart.onpointerleave=()=>info(r.peak);
    const oldFocus=[...chart.children].indexOf(document.activeElement);
    chart.replaceChildren(...r.series.map((v,i)=>{
      const bar=node('button'),fill=node('i');
      fill.style.height=(v.ms?Math.max(7,v.ms/r.peak.ms*100):4)+'%';
      fill.classList.toggle('empty',!v.ms);
      bar.classList.toggle('peak',r.peak===v);
      bar.setAttribute('aria-label',describe(v));bar.append(fill);
      bar.onpointerenter=bar.onfocus=bar.onclick=()=>info(v);bar.onblur=()=>info(r.peak);
      if(animate&&$('uiMotion').checked)fill.animate([{transform:'scaleY(.05)'},{transform:'none'}],
        {duration:280/(Number(glass.dataset.speed)||1),delay:i*4,fill:'backwards',easing:'cubic-bezier(.2,.8,.24,1)'});
      return bar;
    }));
    if(oldFocus>=0)chart.children[oldFocus]?.focus({preventScroll:true});
    const ticks=$('ticks');
    ticks.style.setProperty('--count',r.series.length);
    ticks.toggleAttribute('data-week',period===1);
    ticks.replaceChildren(...r.series.flatMap((v,i)=>{
      if(!r.ticks[i])return [];
      const label=node('span',v.tick);
      label.style.gridColumn=String(i+1);
      return [label];
    }));
    const rankings=$('rankings'),scroll=rankings.scrollTop;
    rankings.replaceChildren(...r.rows.map(({name,sub,value},i)=>{
      const row=node('div'),label=node('div');row.className='rankRow';
      label.append(node('strong',name),node('small',sub));label.title=[name,sub].filter(Boolean).join(' · ');
      row.append(node('i',pad(i+1)),label,node('b',value));return row;
    }));
    if(!r.rows.length){
      const empty=node('div',t(mode===2?'Нет ранних пропусков':'За этот период записей пока нет'));
      empty.className='emptyList';rankings.append(empty);
    }
    rankings.scrollTop=animate?0:scroll;
    $('share').disabled=false;
  }
  window.refreshStats=async changes=>{
    const today=new Date(),date=dateKey(today);
    if(changes&&dayStamp===date&&data){
      for(const [k,v] of Object.entries(changes))if(k.startsWith('day:')||k==='recentTracks')data[k]=v.newValue;
      render(false);return;
    }
    const rev=++revision;
    const keys=Array.from({length:366},(_,i)=>dateKey(new Date(today.getFullYear(),today.getMonth(),today.getDate()-i)));
    data=null;$('share').disabled=true;
    const fresh=await PulseContext.local.get([...keys,'recentTracks']);
    if(rev!==revision)return;
    data=fresh;dayStamp=date;render(true);
  };
  function choose(id,key,apply){
    [...$(id).children].forEach((button,i)=>button.onclick=()=>{
      apply(i);mark(id,i);window.rememberPanel({[key]:i});
      $('exportStatus').hidden=true;
      if(data){$('rankings').scrollTop=0;render(id==='periods')}
    });
  }
  choose('periods','period',n=>period=n);
  choose('ranking','ranking',n=>mode=n);
  const clear=$('clearStats');
  function resetButton(){clearTimeout(confirmTimer);confirmTimer=0;PulseLang.label(clear,'Очистить статистику')}
  clear.onclick=async()=>{
    if(!confirmTimer){
      PulseLang.label(clear,'Нажми ещё раз для удаления');
      confirmTimer=setTimeout(resetButton,4000);return;
    }
    resetButton();
    if(await PulseContext.message({type:'stats-reset'})){
      ++exportId;$('exportStatus').hidden=true;release();window.refreshStats();
    }
  };
  function release(){if(download)URL.revokeObjectURL(download);download=null}
  window.addEventListener('pagehide',release);
  $('share').onclick=()=>{
    if(!report)return;
    const status=$('exportStatus'),token=++exportId;
    const filename='Rifflune-'+dateKey(new Date()).slice(4)+'-'+[1,7,30,12][period]+(period===3?'m':'d')+'.png';
    status.hidden=true;$('share').disabled=true;
    const fail=()=>{status.textContent=t('Не удалось создать PNG. Повтори попытку.');status.hidden=false;$('share').disabled=false};
    try{
      const snapshot=report;
      savePulseCard(glass,snapshot).toBlob(blob=>{
        if(token!==exportId)return;
        if(!blob){fail();return}
        release();download=URL.createObjectURL(blob);
        const save=node('a',t('Скачать ещё раз')),open=node('a',t('Открыть карточку'));
        open.href=save.href=download;open.target='_blank';open.rel='noopener';
        save.download=filename;
        status.replaceChildren(open,save);status.hidden=false;$('share').disabled=false;
        save.click();
      },'image/png');
    }catch(error){fail();window.reportPulse?.('PNG · '+error.name)}
  };
};
globalThis.savePulseCard=(glass,report)=>{
  const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1350;
  const g=canvas.getContext('2d'),css=getComputedStyle(glass);
  // Registered CSS colours compute to rgb() or an interpolated colour space.
  // Read the intended palette as hex for the logo's RGB mixing code.
  const [a,b,c]=['--a','--b','--c'].map((k,i)=>{
    const value=glass.style.getPropertyValue(k).trim();
    if(/^#[0-9a-f]{6}$/i.test(value))return value;
    g.fillStyle=['#45e5c4','#104a54','#275094'][i];g.fillStyle=css.getPropertyValue(k);
    g.fillRect(i,0,1,1);
    return '#'+[...g.getImageData(i,0,1,1).data.slice(0,3)].map(n=>n.toString(16).padStart(2,'0')).join('');
  });
  const ink=Pulse.mix(a,'#ffffff',.48),t=PulseLang.t;
  const gradient=(x,y,w,h,...colors)=>{
    const fill=g.createLinearGradient(x,y,w,h);
    colors.forEach((v,i)=>fill.addColorStop(i/(colors.length-1),v));return fill;
  };
  function box(x,y,w,h,r,fill,stroke){
    g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill();
    if(stroke){g.strokeStyle=stroke;g.lineWidth=2;g.stroke()}
  }
  function text(value,x,y,size,weight=600,color='white',limit=960,right=false){
    g.font=weight+' '+size+'px "Segoe UI",sans-serif';
    g.fillStyle=color;g.textAlign=right?'right':'left';
    let s=String(value);
    if(g.measureText(s).width>limit){
      const parts=Array.from(s);
      while(parts.length&&g.measureText(parts.join('')+'…').width>limit)parts.pop();
      s=parts.join('')+'…';
    }
    g.fillText(s,x,y);
  }
  const muted='#d4dfef',edge=gradient(0,0,1080,1350,'#ffffffaa','#ffffff1a','#ffffff73');
  box(0,0,1080,1350,0,gradient(0,0,850,1320,b,c,'#090d1c'));
  if(!glass.classList.contains('photo')&&glass.classList.contains('motion')){
    try{window.snapshotFX?.(g,1080,1350)}catch{/* A lost WebGL context still has a palette. */}
  }
  g.fillStyle=gradient(0,0,0,1350,'#05081870','#070b20ba','#030615dd');g.fillRect(0,0,1080,1350);
  const glow=g.createRadialGradient(910,80,0,910,80,700);
  glow.addColorStop(0,a);glow.addColorStop(1,'transparent');
  g.globalAlpha=.37;g.fillStyle=glow;g.fillRect(0,0,1080,820);g.globalAlpha=1;
  const badgeLogo=document.createElement('canvas');
  badgeLogo.width=badgeLogo.height=144;
  Pulse.draw(badgeLogo,a);
  g.drawImage(badgeLogo,60,62,72,72);
  text('Rifflune',152,115,44,700);
  text(report.period+'   /   '+report.date,1014,110,30,600,ink,490,true);
  text(t('ВРЕМЯ ПРОСЛУШИВАНИЯ'),62,222,25,650,muted);
  text(report.total,55,342,112,720,'white',950);
  const metrics=[['Запусков',report.plays],['Треков',report.unique],['Исполнителей',report.artists],['Дней подряд',report.streak]];
  metrics.forEach(([label,n],i)=>{
    text(n,65+245*i,425,41,700,ink,218);
    text(t(label),65+245*i,462,24,500,muted,224);
  });
  box(56,510,968,286,42,gradient(56,510,950,796,'#ffffff17','#111629ab'),edge);
  text(report.chart,98,573,32);
  if(report.peak)text(report.peak.label+' · '+report.peakTime,978,573,27,600,ink,380,true);
  const space=875/report.series.length,bw=Math.min(68,space*.67);
  report.series.forEach((v,i)=>{
    const x=102+space*(i+.5)-bw/2,h=v.ms?Math.max(14,120*v.ms/report.peak.ms):6;
    box(x,711-h,bw,h,Math.min(11,h/2),v.ms?gradient(x,711-h,x,711,v===report.peak?'white':ink,a):'#ffffff36');
    if(report.ticks[i])text(v.tick,x+bw/2-13,757,22,500,muted,74);
  });
  text(report.heading,61,877,41,700);
  if(!report.rows.length)text(t('Пока нет записей'),63,964,34,500,muted);
  report.rows.slice(0,5).forEach(({name,sub,value},i)=>{
    const y=913+i*78;
    box(57,y,966,70,21,i===0?gradient(57,y,1000,y,'#ffffff2e','#ffffff0b'):'#ffffff0c',i===0?edge:null);
    text(String(i+1).padStart(2,'0'),87,y+45,26,700,ink);
    const history=String(value).length>6;
    text([name,sub].filter(Boolean).join(' · '),155,y+45,28,600,'white',history?556:708);
    text(value,986,y+45,history?22:29,620,i===0?ink:muted,history?248:104,true);
  });
  return canvas;
};
