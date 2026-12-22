// RFL1 is a fixed, portable schema. Change the prefix before reordering fields.
globalThis.RiffProfiles=(()=>{
  const defaults={
    theme:'Поток',autoColor:true,motion:true,themeColors:{},themeMotion:{'Поток':true},
    backgroundSpeed:60,radius:36,reflection:40,refraction:100,transparency:0,
    strength:10,speed:100,dynamicLight:false,logoShape:'soft',logoBeat:'wave',
    floatSize:80,islandDuration:6,islandSize:80,language:'ru',hideButtons:false,cutoff:900,
    volumeStep:5,seekStep:5,photoTint:35,glassDepth:100,windowFrame:true,glassBlur:true,
    uiMotion:true,iconMotion:true,animatedCover:true,artGlint:true,colorFade:true,eco:false,
    logoBars:'auto',barColor:'#ffffff',islandEnabled:true,islandBars:8,islandBottom:false,
    islandTrack:true,islandPause:true,islandVolume:true,islandLibrary:true,islandFocus:true,
    islandSeek:true,blockAds:true,smartPause:true,eqBands:[0,0,0,0,0,0,0,0],
    rpcListening:true,rpcCover:true,rpcTimer:true,rpcPause:false
  };
  const names=['Лагуна','Космос','Закат','Поток','Графит','Туман','Снег','Океан','Дождь',
    'Сингулярность','Пламя','Сакура','Медуза','Гроза','Ртуть','Неоновый город','Сияние',
    'Cloud Nine','Vinyl','Holographic'];
  const enums={theme:names,logoShape:['soft','circle','square'],logoBars:['auto','light','dark','custom'],
    logoBeat:['wave','mirror','pulse','still'],language:['ru','en']};
  const ranges={backgroundSpeed:[25,200],radius:[16,42],reflection:[0,180],refraction:[0,200],
    transparency:[0,65],strength:[0,40],speed:[50,200],floatSize:[60,100],islandDuration:[1,10],
    islandSize:[60,135],cutoff:[200,6000,50],volumeStep:[1,20],seekStep:[1,60],
    photoTint:[0,100],glassDepth:[50,175],islandBars:[3,16]};
  const flags=Object.keys(defaults).filter(k=>typeof defaults[k]==='boolean');
  flags.splice(2,0,null); // RFL1 reserves bit 2 for compatibility with older keys.
  const youtube={origins:['https://www.youtube.com/*','https://m.youtube.com/*']};
  function valid(ok){if(!ok)throw Error('Invalid Rifflune profile')}
  const color=v=>typeof v==='string'&&/^#[a-fA-F0-9]{6}$/.test(v);
  function number(v,[lo,hi,step=1]){
    valid(Number.isInteger(v)&&v>=lo&&v<=hi&&(v-lo)%step===0);
    return v;
  }
  // Check for mistakes when copying. This is not a signature.
  function checksum(text){
    let h=0x811c9dc5;
    for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),0x01000193);
    return (h>>>0).toString(16).padStart(8,'0');
  }
  function encode(input){
    const p={...defaults,...input};
    const values=[flags.map(k=>k&&p[k]?'1':'0').join(''),
      Object.entries(enums).map(([k,list])=>list.indexOf(p[k])),
      Object.keys(ranges).map(k=>p[k]),p.eqBands,p.barColor,
      names.map(n=>p.themeColors[n]??'').join(' '),
      names.map(n=>p.themeMotion[n]===undefined?'-':p.themeMotion[n]?'1':'0').join('')];
    if(p.islandBrowser===true)values.push(true);
    const raw=btoa(JSON.stringify(values)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    const key='RFL1.'+raw+'.'+checksum(raw);
    decode(key);
    return key;
  }
  function decode(text){
    valid(typeof text==='string'&&text.length<=2048);
    const match=/^RFL1\.([A-Za-z0-9_-]+)\.([0-9a-f]{8})$/.exec(text.replace(/\s/g,''));
    valid(match&&checksum(match[1])===match[2]);
    const values=JSON.parse(atob(match[1].replaceAll('-','+').replaceAll('_','/')));
    valid(Array.isArray(values)&&(values.length===7||values.length===8&&values[7]===true));
    const [bits,opts,nums,bands,bar,palette,motion]=values;
    valid(typeof bits==='string'&&bits.length===flags.length&&/^[01]+$/.test(bits));
    valid(Array.isArray(opts)&&opts.length===Object.keys(enums).length);
    valid(Array.isArray(nums)&&nums.length===Object.keys(ranges).length);
    valid(Array.isArray(bands)&&bands.length===8&&color(bar)&&typeof palette==='string');
    const colors=palette.split(' ');
    valid(colors.length===names.length&&typeof motion==='string'&&motion.length===names.length&&/^[01-]+$/.test(motion));
    const out={islandBrowser:values.length===8,barColor:bar,eqBands:bands.map(v=>number(v,[-12,12])),themeColors:{},themeMotion:{}};
    flags.forEach((k,i)=>{if(k)out[k]=bits[i]==='1'});
    Object.entries(enums).forEach(([k,list],i)=>out[k]=list[number(opts[i],[0,list.length-1])]);
    Object.entries(ranges).forEach(([k,r],i)=>out[k]=number(nums[i],r));
    names.forEach((n,i)=>{
      if(colors[i]){valid(color(colors[i]));out.themeColors[n]=colors[i]}
      if(motion[i]!=='-')out.themeMotion[n]=motion[i]==='1';
    });
    return out;
  }
  // The optional browser flag extends the original 7-field key.
  const preset=decode('RFL1.WyIxMTAwMDEwMTExMTEwMTAxMTExMTExMTExMTEiLFszLDAsMCwwLDBdLFszNiwzNiw0MCwxMDAsMCwxMCwxMDAsODAsNiw4MCw5MDAsNSw1LDM1LDEwMCw1XSxbMCwwLDAsMCwwLDAsMCwwXSwiI2ZmZmZmZiIsIiAgICAgICAgICAgICAgICAgICAiLCIxMTExMTExMTExMTExMTEtMTExMSJd.dba1804f');
  return {defaults:{...preset,islandBrowser:false},encode,decode,youtube};
})();
