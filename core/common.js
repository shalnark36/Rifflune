globalThis.Pulse = (() => {
  const palettes={
    'По обложке':['#ffca97','#57395b','#b05747'],
    'Лагуна':['#45e5c4','#104a54','#275094'],
    'Космос':['#bca1ff','#552c87','#284caf'],
    'Закат':['#ffac80','#ac394e','#60288e'],
    'Поток':['#80f2ff','#12667d','#444ca0'],
    'Графит':['#d3d6dc','#484950','#111216'],
    'Туман':['#c6caff','#525590','#506c91'],
    'Снег':['#cceaff','#263a78','#687ebe'],
    'Океан':['#76ecee','#105977','#08305e'],
    'Дождь':['#9be5cf','#173e3a','#447f85'],
    'Сингулярность':['#ffc779','#310e4b','#b54b1a'],
    'Пламя':['#ffac62','#59161c','#bc5319'],
    'Сакура':['#ffc6df','#732e62','#c05c83'],
    'Медуза':['#e6a3ff','#113968','#773db3'],
    'Гроза':['#c1caff','#26295c','#49408c'],
    'Ртуть':['#c1dffe','#364354','#798596'],
    'Неоновый город':['#ff97da','#293179','#ab2078'],
    'Сияние':['#8bf7ff','#146763','#672bad'],
    'Cloud Nine':['#ffe1cf','#455989','#a474a8'],
    'Vinyl':['#ffbc81','#241a1c','#88422b'],
    'Holographic':['#b3ffed','#364396','#b45199']
  };
  const old={'Лёд':'Поток','Мята':'Лагуна','Пульс':'Поток','Сирень':'Космос','Коралл':'Закат'};
  function mix(a,b,t){
    return '#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
  }
  function colors(name,custom,themeColors={},adaptive=false){
    if(adaptive)return hasCover()?palettes["По обложке"]:["#cdcdcd","#161616","#393939"];
    const key=old[name]||name;
    const base=palettes[key]||palettes['Лагуна'];
    const accent=name==='Своя'?custom:(themeColors[key]??(key==='Поток'?themeColors['Лёд']:undefined));
    if(!/^#[a-f0-9]{6}$/i.test(accent))return base;
    if(key==='По обложке')return [accent,base[1],base[2]];
    return [accent,mix(accent,'#080808',.72),mix(accent,'#171717',.40)];
  }
  // The biggest region is often a black sleeve or white paper. Keep its
  // brightness for the background, but group chromatic details by hue.
  function coverPalette(data){
    const tones=Array.from({length:24},()=>({count:0,mass:0,r:0,g:0,b:0}));
    let total=0,light=0,neutral=0,colored=0;
    for(let i=0;i<data.length;i+=4){
      if(data[i+3]<128)continue;
      const r=data[i],g=data[i+1],b=data[i+2];
      const hi=Math.max(r,g,b),lo=Math.min(r,g,b),chroma=hi-lo;
      total++;
      light+=.2126*r+.7152*g+.0722*b;
      if(chroma<14||hi<34){neutral++;continue}
      const h=hi===r?(g-b)/chroma:hi===g?2+(b-r)/chroma:4+(r-g)/chroma;
      const bin=tones[(Math.round(h*4)+24)%24];
      const weight=chroma*chroma*(.35+hi/255);
      bin.count++;bin.mass+=weight;
      bin.r+=r*weight;bin.g+=g*weight;bin.b+=b*weight;
      colored++;
    }
    if(!total)return null;
    const luminance=light/total;
    const chromatic=tones.map((tone,i)=>{
      const left=tones[(i+23)%24],right=tones[(i+1)%24];
      const sum=k=>tone[k]+.6*(left[k]+right[k]);
      const mass=sum('mass');
      const rgb=['r','g','b'].map(k=>sum(k)/(mass||1));
      return {i,rgb,mass,count:tone.count+left.count+right.count};
    }).filter(t=>t.mass&&t.count>=Math.min(total,Math.max(3,total*.0025)))
      .sort((a,b)=>b.mass-a.mass);
    const primary=chromatic[0];
    const hex=rgb=>'#'+rgb.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
    const gray=v=>hex([v,v,v]);
    if(!primary||colored/total<.003||
       (Math.max(...primary.rgb)-Math.min(...primary.rgb)<24&&neutral>total*.7)){
      return [gray(205+luminance*.14),gray(22+luminance*.17),gray(57+luminance*.26)];
    }
    const secondary=chromatic.find(t=>{
      const distance=Math.abs(t.i-primary.i);
      return Math.min(distance,24-distance)>=4&&t.mass>primary.mass*.23;
    });
    function shade(rgb,peak,saturation){
      const hi=Math.max(...rgb);
      return hex(rgb.map(v=>peak*Math.max(.09,1-saturation*(1-v/hi))));
    }
    // A little desaturation keeps the foreground legible. Retain the
    // cover's black point instead of brightening nearly-black RGB noise.
    const dark=luminance<60&&neutral/total>.65;
    const accent=shade(primary.rgb,250,.84);
    const low=shade(primary.rgb,dark?32:55+Math.min(24,luminance*.12),dark ? .61 : .91);
    const high=shade(secondary?.rgb||primary.rgb,dark?94:136,1.08);
    return [accent,low,high];
  }
  const fallback=palettes['По обложке'];
  const hasCover=()=>palettes['По обложке']!==fallback;
  function setCover(colors){
    palettes['По обложке']=Array.isArray(colors)&&colors.length===3&&colors.every(x=>/^#[a-f\d]{6}$/i.test(x))?colors:fallback;
  }
  function barTone(opts,accent){
    if(opts.logoBars==='custom'&&/^#[a-f0-9]{6}$/i.test(opts.barColor))return opts.barColor;
    if(opts.logoBars==='dark')return '#141419';
    if(opts.logoBars==='light')return '#ffffff';
    return [1,3,5].reduce((n,j,i)=>n+parseInt(accent.slice(j,j+2),16)*[.213,.715,.072][i],0)>173?'#141419':'#ffffff';
  }
  const logoRadius=shape=>shape==='circle'?32:shape==='square'?6:18;
  // The same five rounded bars drive the header, toolbar and exported card.
  const heights=[12,28,40,25,11],centers=[34,31,29,28.5,25.5];
  function cascadePath(phase=null,volume=0,style='wave'){
    const power=phase===null||style==='still'?0:Math.min(1,Math.max(0,volume/100));
    return heights.map((base,i)=>{
      const order=style==='pulse'?0:style==='mirror'?Math.abs(i-2):i;
      const beat=.5-.5*Math.cos(2*(phase??0)+order*1.29);
      const h=base*(1-.54*power*beat);
      const y=centers[i]-h/2,rx=3.75,ry=Math.min(rx,h/2);
      const arc='a'+rx+' '+ry+' 0 0 1 ';
      const side=h-2*ry;
      return 'M'+(6+11*i)+' '+(y+ry)+arc+rx+' '+(-ry)+arc+rx+' '+ry+
        'v'+side+arc+(-rx)+' '+ry+arc+(-rx)+' '+(-ry)+'Z';
    }).join('');
  }
  function draw(canvas,accent,phase=null,volume=100){
    const c=canvas.getContext('2d'),n=canvas.width;
    c.clearRect(0,0,n,n);c.save();c.scale(n/64,n/64);
    const gradient=c.createLinearGradient(4,0,45,64);
    gradient.addColorStop(0,accent);gradient.addColorStop(1,mix(accent,'#101010',.54));
    c.beginPath();c.roundRect(0,0,64,64,18);c.fillStyle=gradient;c.fill();
    mark(c,barTone({},accent),phase,volume);c.restore();
  }
  function mark(c,tone,phase,volume,style){
    c.fillStyle=tone;
    c.transform(1,0,-Math.tan(11*Math.PI/180),1,6,0);
    c.fill(new Path2D(cascadePath(phase,volume,style)));
  }
  function toolbar(canvas,accent,phase,volume,opts={}){
    const c=canvas.getContext('2d'),n=canvas.width,k=n/16;
    const tone=barTone(opts,accent);
    const isDark=[1,3,5].reduce((n,j,i)=>n+parseInt(tone.slice(j,j+2),16)*[.213,.715,.072][i],0)<130;
    const g=c.createLinearGradient(0,0,n*.58,n);
    g.addColorStop(0,mix(accent,isDark?'#ffffff':'#24242a',isDark ? .5 : .36));
    g.addColorStop(1,mix(accent,isDark?'#ffffff':'#13131a',isDark ? .17 : .78));
    c.fillStyle=g;c.beginPath();c.roundRect(0,0,n,n,logoRadius(opts.logoShape)*k/4);c.fill();
    c.save();c.scale(n/64,n/64);mark(c,tone,phase,volume,opts.logoBeat);c.restore();
  }
  return {barTone,logoRadius,palettes,old,colors,mix,draw,toolbar,cascadePath,coverPalette,setCover,hasCover};
})();