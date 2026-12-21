// Два слоя: рельефный свет на стекле и снежинки перед ним.
globalThis.PulseFX = (()=>{
  const canvas=document.getElementById('light');
  const flakes=document.getElementById('flakes');
  const panel=document.getElementById('glass');
  const scene=document.getElementById('scene');
  const ctx=flakes.getContext('2d');
  const vs='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const fs=`
  precision highp float;
  uniform vec2 size,sceneSize,lens;
  uniform vec4 bounds;
  uniform float lensBend;
  ${PulseGlass.field}
  // Bend the theme's own coordinates, never the controls, lyrics or cover.
  vec2 refractScene(vec2 uv){
    if(lens.y<=0.)return uv;
    vec2 pos=vec2(uv.x,1.-uv.y)*sceneSize-bounds.xy;
    vec3 surface=profile(pos,bounds.zw,lens.x);
    float d=surface.z;
    if(d<0.||d>=lens.y)return uv;
    float slope=1.-d/lens.y;
    float offset=lensBend*lens.y*slope*slope*(1.85-.40*slope);
    return uv-surface.xy*vec2(1.,-1.)*offset/sceneSize;
  }
  uniform float t,mode;
  uniform vec3 tint,shadeA,shadeB;
  uniform sampler2D forestTex;
  float hash(vec2 p){
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float noise(vec2 p){
    vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),
      mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);
  }
  float cloud(vec2 p){
    float f=0.,w=.52;
    for(int i=0;i<5;i++){
      f+=noise(p)*w;
      p=mat2(1.64,1.22,-1.22,1.64)*p+4.8;
      w*=.49;
    }
    return f;
  }
  uniform float custom;
  vec3 tone(vec3 col){
    if(custom<.5)return col;
    float l=dot(col,vec3(.27,.58,.15));
    vec3 base=mix(tint,vec3(1.),.08);
    return mix(base*l*1.35+vec3(l*.045),vec3(1.),smoothstep(.64,1.19,l)*.73);
  }
  float stars(vec2 p,float seed){
    vec2 grid=floor(p);
    vec2 off=vec2(hash(grid+seed),hash(grid-4.3*seed))*.74+.13;
    vec2 r=fract(p)-off;
    float light=hash(grid+seed*3.);
    float d=length(r);
    return step(.78,light)*(.72+.28*sin(t*1.6+light*304.))*(1.-smoothstep(.01,.055,d)+.24*exp(-19.*d));
  }
  // Coordinates are measured in panel widths, with the origin at the lower left.
  float disk(float d,float r){return 1.-smoothstep(r-.003,r+.003,d);}
  vec2 aspect(vec2 uv){return uv*vec2(1.,size.y/size.x);}
  vec3 sunset(vec2 uv){
    float h=uv.y-.57,x=uv.x-.69;
    vec2 p=aspect(vec2(x,h-.16));
    float d=length(p);
    vec3 col=mix(vec3(1.,.57,.29),vec3(.85,.24,.31),smoothstep(.0,.24,h));
    col=mix(col,vec3(.155,.12,.32),smoothstep(.18,.47,h));
    float haze=cloud(vec2(uv.x*2.+t*.024,uv.y*26.));
    col+=vec3(.42,.27,.15)*smoothstep(.46,.79,haze)*smoothstep(.05,.4,h);
    col+=vec3(.8,.42,.14)*exp(-6.*d)+vec3(.75,.73,.6)*disk(d,.105);
    for(int i=0;i<3;i++){
      float k=float(i);
      float ridge=.11-.04*k+.12*(cloud(vec2(uv.x*3.+k*8.,5.))- .5)-.08*exp(-9.*abs(x));
      col=mix(col,mix(vec3(.64,.26,.31),vec3(.16,.10,.22),k*.47),smoothstep(-.002,.002,ridge-h));
    }
    if(h<0.){
      float z=1./(.05-h);
      float wave=noise(vec2(x*z*3.,z*8.-t*.82));
      float glint=exp(-abs(x)*8.)*(.25+smoothstep(.4,.78,wave));
      col=mix(vec3(.06,.046,.15),vec3(.76,.27,.31),exp(h*5.))+
        (vec3(1.,.62,.26)*glint+.14*wave)*exp(h*3.5);
    }
    return col;
  }
  vec3 cosmos(vec2 uv){
    vec2 p=aspect(uv-vec2(.78,.68));
    float v=t*.018;
    vec3 col=vec3(.016,.017,.065);
    float n=cloud(p*3.+v);
    col+=vec3(.19,.12,.38)*n*n+vec3(.15,.16,.35)*exp(-6.*abs(p.x+.62*p.y+.4*n+.29))*n;
    col+=vec3(.84,.9,1.)*(stars(p*18.,13.)+stars(p*41.,7.)*.6);
    vec2 q=mat2(.93,.367,-.367,.93)*p;
    float r=length(q),orb=.288;
    float ring=length(q*vec2(1.,4.));
    float band=smoothstep(.35,.38,ring)*(1.-smoothstep(.51,.55,ring));
    float a=atan(q.y,q.x+.00001);
    float light=pow(max(0.,cos(a-2.45)),3.);
    col+=vec3(.28,.48,.94)*exp(-34.*abs(r-orb))*light;
    float z=sqrt(max(0.,orb*orb-r*r));
    float sun=max(0.,dot(vec3(q,z)/orb,vec3(-.72,.52,-.42)));
    vec3 planet=vec3(.033,.025,.089)+vec3(.53,.44,.88)*sun*(.57+.54*cloud(q*vec2(3.,16.)+vec2(v,z)))+
       vec3(.56,.78,1.)*light*exp(-90.*abs(r-orb));
    col=mix(col,planet,disk(r,orb));
    if(q.y<0.||r>orb)col+=vec3(.64,.57,.88)*band*(.18+.62*noise(vec2(ring*160.,3.)))*(1.-.85*disk(abs(ring-.461),.005));
    return col;
  }
  vec3 waterFlow(vec2 uv){
    vec2 p=vec2(uv.x,uv.y*1.72);
    float t0=t*.29;
    float bend=.22*sin(p.x*3.4+t0)+.16*sin(p.y*4.3-p.x*2.-t0*.75);
    vec2 stream=vec2(p.x+.14*sin(3.1*p.y+t0),p.y+bend-.43*p.x);
    float drift=noise(stream*vec2(2.,3.2)+vec2(-t0*.82,.2*t0));
    stream.y+=.21*(drift-.5);
    float swell=.5+.5*cos(stream.y*8.+t0+drift*2.);
    vec3 col=mix(vec3(.006,.065,.185),vec3(.012,.43,.65),swell);
    col=mix(col,vec3(.01,.72,.72),.46*smoothstep(.22,.96,drift));
    for(int i=0;i<5;i++){
      float k=float(i);
      float x=stream.x-t0*(.18+.035*k);
      float phase=stream.y-.035-.35*k+.095*sin(x*4.7+k*1.8+t0*.34);
      phase+=.052*sin(x*9.+drift*3.+k*1.35);
      float speed=.5+.5*sin(6.*x+3.4*k-t0);
      float d=abs(phase);
      float crest=exp(-92.*d)*.52+exp(-19.*d)*.51;
      float thread=exp(-170.*abs(phase+.019+.014*sin(6.*x+k)));
      float refraction=exp(-10.*d)*(.5+.5*cos(132.*phase+1.7*sin(x*13.+k)));
      col*=1.-.52*exp(-16.*abs(phase-.078));
      col+=mix(vec3(.13,.96,1.),vec3(.84,.95,1.),speed)*
            (crest+.43*thread+.11*refraction)*(.41+.58*speed);
    }
    vec2 caustic=p*3.8+vec2(-t0*.21,t0*.32);
    float a=noise(caustic+drift),b=noise(caustic.yx+vec2(.4,t0*.4));
    col+=vec3(.19,.62,.75)*exp(-45.*abs(a+b-.94))*.31*swell;
    return col;
  }
  vec3 lagoon(vec2 uv){
    vec2 p=uv*vec2(6.,8.)+vec2(.1*t,.07*t);
    float n=cloud(p+cloud(p*.6+t*.04));
    float lines=pow(1.-abs(sin(11.*n+t*.13)),5.);
    return mix(vec3(.015,.09,.26),vec3(.03,.85,.72),n)+vec3(.32,.68,.59)*lines*.58;
  }
  // Изогнутые листы тёмного металла с узким движущимся отражением.
  vec3 graphite(vec2 uv){
    vec2 p=vec2(uv.x*.58,uv.y);
    float speed=t*.28;
    float grain=(hash(floor(gl_FragCoord.xy))-.5)*.032;
    float light=.036+grain;
    for(int i=0;i<5;i++){
      float k=float(i);
      float bend=.16*sin(p.y*6.4+speed+.47*k)+.047*cos(p.y*11.-speed*.63);
      float line=k*.184-.19+.32*p.y+bend;
      float d=(p.x-line)*4.7;
      float glint=.5+.5*cos(p.y*11.+speed*2.1-k*1.35);
      float reflection=.23*exp(-abs(d-.22-.115*sin(speed+p.y*9.+k))*9.);
      float chrome=(.42+.42*glint)*exp(-abs(d)*68.)+.25*exp(-abs(d)*14.);
      float fine=.026*sin(300.*d)*exp(-abs(d)*6.);
      float sheet=.044+.109*exp(-abs(d)*3.)+reflection*(.3+.7*glint)+fine+grain;
      light=mix(light,sheet,smoothstep(-.032,0.,d))+chrome;
    }
    return vec3(.96,.98,1.04)*light + vec3(.055,.058,.068)*smoothstep(.5,1.,uv.y);
  }
  float pineLine(vec2 uv,float ground,float density,float height,float seed){
    float cell=uv.x*density;
    float rnd=hash(vec2(floor(cell),seed));
    float x=abs(fract(cell)-.5+.18*(rnd-.5));
    float y=(uv.y-ground)/(height*(.45+.55*rnd));
    float twigs=fract(5.5*y+rnd*.35);
    float radius=(1.-y)*(.54-.21*twigs)+.014*noise(uv*380.);
    return 1.-smoothstep(radius-.018,radius+.018,x);
  }
  vec3 winter(vec2 uv){
    vec2 q=uv*vec2(.52,1.);
    vec3 col=mix(vec3(.48,.65,.89),vec3(.035,.076,.24),smoothstep(.48,1.,uv.y));
    col+=.59*stars(q*56.,6.);
    float r=length(q-vec2(.33,.947));
    col+=vec3(.32,.54,.8)*exp(-r*22.);
    col=mix(col,vec3(.96,.985,1.)-.085*noise(q*235.),1.-smoothstep(.022,.024,r));
    float wisps=cloud(vec2(uv.x*2.7+.045*t,uv.y*13.));
    col+=vec3(.17,.18,.27)*smoothstep(.34,.75,wisps);
    float x=uv.x+.012*sin(t*.12);
    float ridge=.563+.124*(1.-abs(fract(x*2.35+.32)-.5)*2.)+.057*noise(vec2(x*13.,1.))+.024*noise(vec2(x*54.,3.));
    if(uv.y<ridge){
      float slope=.5+.5*sin(x*17.+uv.y*18.+cloud(uv*13.)*4.);
      float iceCap=smoothstep(.57,.71,uv.y+.04*slope);
      col=mix(vec3(.16,.27,.54),vec3(.72,.86,1.),iceCap*(.34+.66*slope));
    }
    float veil=cloud(vec2(uv.x*3.-t*.047,uv.y*17.));
    col=mix(col,vec3(.67,.8,.97),exp(-abs(uv.y-.548)*11.)*veil);
    for(int i=0;i<3;i++){
      float k=float(i);
      vec2 u=uv+vec2(.007*(1.+k)*sin(t*.19),0.);
      float base=.482-.104*k+.036*cos(u.x*4.+k*3.)+.029*noise(vec2(u.x*6.,k));
      float forest=max(1.-smoothstep(base-.004,base+.003,u.y),pineLine(u,base,39.-k*12.,.076+k*.046,k+1.));
      vec3 trees=mix(vec3(.155,.28,.48),vec3(.013,.052,.145),k*.49);
      trees+=vec3(.18,.28,.37)*smoothstep(base,base+.1,u.y)*noise(u*240.);
      col=mix(col,trees,forest);
      col+=vec3(.13,.25,.44)*exp(-abs(u.y-base+.047)*15.)*veil;
    }
    return col;
  }
uniform vec2 cursor;
  // Looking up through wave crests. Project a rippling surface above the camera.
  vec3 deepSea(vec2 uv){
    float depth=1.-uv.y,clock=t*.28;
    float x=uv.x-.64-.044*sin(clock*.57);
    float h=max(.04,.62-depth);
    vec2 sea=vec2(x/h,1.12/h)*2.1;
    vec2 warp=vec2(noise(sea*.8+clock),noise(sea*.74-clock));
    vec2 q=sea+1.18*warp;
    float ridges=sin(q.x*4.+sin(q.y*3.+clock)*1.6-clock*2.3)+sin(q.y*5.+sin(q.x*2.-clock)*1.33+clock);
    float water=cloud(q*1.35+clock*.45);
    float sparkle=exp(-abs(ridges)*5.5)*smoothstep(.42,.86,water);
    float surface=(1.-smoothstep(.08,.51,depth))*(.4*water+.7*sparkle);
    vec2 ray=vec2(x/(.19+depth),depth);
    float bend=sin(ray.x*6.+clock)*.045+noise(ray*3.+clock*.34)*.1;
    float shaft=noise(vec2((ray.x+bend)*12.,clock*.6));
    shaft=.6*shaft*shaft+.4*noise(vec2((ray.x-bend)*32.,clock*.75));
    float glow=exp(-length(vec2(x,depth-.08)*vec2(2.4,3.8))*1.6);
    vec3 col=mix(vec3(.015,.66,.72),vec3(.006,.036,.13),pow(depth,.64));
    col+=vec3(.14,.69,.78)*shaft*exp(-depth*2.)*smoothstep(.0,.13,depth);
    col+=vec3(.41,.89,.92)*surface+vec3(.88,1.,.96)*glow*(.72+water*.48);
    col+=vec3(.29,.64,.76)*stars(aspect(uv)*16.-vec2(.17*sin(clock),clock*.53),9.);
    for(int i=0;i<3;i++){
      float k=float(i);
      vec2 p=aspect(uv);
      p.y-=clock*(.09+.055*k);
      p.x+=.016*sin(uv.y*8.+clock+k);
      p*=5.+k*3.;
      vec2 cell=floor(p);
      float n=hash(cell+k*13.);
      vec2 offset=fract(p)-.5+(vec2(n,hash(cell-2.))-.5)*.81;
      float r=.012+.05*n;
      float rim=exp(-abs(length(offset)-r)*170.)*step(.89,n);
      col+=vec3(.37,.84,.97)*rim*(.37+.52*smoothstep(-r,r,offset.y));
    }
    return col;
  }
  float rain(vec2 p,float seed){
    vec2 q=p*vec2(34.,4.);
    float a=hash(vec2(floor(q.x),seed));
    q.y+=t*(1.+a*1.3)+a*81.;
    vec2 d=fract(q)-.5;
    return a*exp(-d.x*d.x*95.-d.y*d.y*20.);
  }
  // Rain on glass: a curved meniscus, a trail of beads, and a refracted forest.
  vec4 beads(vec2 p,float density,float speed,float seed){
    vec2 grid=p*density;
    float lane=hash(vec2(floor(grid.x),seed));
    float clock=t*speed*(.42+.58*lane)+lane*67.;
    grid.y+=clock-.135*sin(clock*5.7);
    vec2 cell=floor(grid);
    float n=hash(cell+seed);
    vec2 d=fract(grid)-.5;
    d.x-=.15*sin(p.y*8.+lane*39.)+.057*sin(p.y*26.+lane*18.);
    d.y+=.13*(n-.5);
    float tail=exp(-abs(d.x)*47.)*smoothstep(.0,.13,d.y)*(1.-smoothstep(.24,.45,d.y));
    d.y*=mix(.78,1.,step(speed,.03));
    d.x*=1.+max(0.,d.y)*1.95;
    float r=.045+.109*n*n;
    vec2 v=d/r;
    float dist=length(v);
    float a=(1.-smoothstep(.82,1.,dist))*step(.26,n);
    float light=exp(-21.*dot(v-vec2(-.33,.43),v-vec2(-.33,.43)));
    float rim=smoothstep(.57,.98,dist)*max(0.,-v.y+.16);
    return vec4(v*a,a*(.92*light+.74*rim)+.13*tail,a+.35*tail);
  }
  float downpour(vec2 p,float density,float rate,float salt){
    float slope=.108+.022*sin(t*.71);
    float lane=(p.x-p.y*slope)*density;
    float n=hash(vec2(floor(lane),salt));
    vec2 q=vec2(lane,p.y*4.6+t*rate*(.68+.54*n)+n*46.);
    vec2 d=fract(q)-.5;
    float b=hash(floor(q)+salt);
    d.x+=.45*(b-.5);
    return exp(-d.x*d.x*88.-d.y*d.y*mix(18.,76.,n))*b;
  }
  float rings(vec2 p){
    vec2 q=p*vec2(7.,23.);
    float n=hash(floor(q));
    float age=fract(t*.92+n*42.);
    vec2 d=fract(q)-.5+.24*(vec2(n,hash(floor(q)+7.))-.5);
    float dist=length(d);
    float wave=sin((dist-age*.39)*66.);
    return wave*exp(-abs(dist-age*.39)*18.)*(1.-age)*smoothstep(.0,.08,age);
  }
  vec3 forestRain(vec2 uv){
    vec2 p=aspect(uv);
    vec4 drop=beads(p,6.6,.89,3.)+beads(p,13.,.32,12.)*.75+beads(p,31.,.012,18.)*.56;
    vec2 v=uv-drop.xy*vec2(.047,.024);
    float pond=smoothstep(.13,.21,v.y)*(1.-smoothstep(.32,.373,v.y))*
      (1.-smoothstep(.16,.38,abs(v.x-.5)));
    float ring=pond*(rings(p)+.62*rings(p*1.41+.38));
    vec2 coord=vec2(v.x,1.-v.y+ring*.014);
    vec3 col=texture2D(forestTex,coord).rgb;
    float mist=noise(vec2(uv.x*3.-t*.078,uv.y*11.))*.65+noise(vec2(uv.x*7.+t*.05,uv.y*22.))*.35;
    col=mix(col,vec3(.55,.78,.79),.24*mist*smoothstep(.29,.83,uv.y));
    float rainLight=.245*downpour(p,78.,7.6,4.)+.18*downpour(p,139.,5.2,9.)+.36*downpour(p,37.,10.7,12.);
    col+=vec3(.78,.93,1.)*(rainLight+.20*ring);
    col=col*(1.-.24*drop.w)+drop.z*vec3(.86,.99,1.);
    return col*1.06+vec3(.006,.013,.024);
  }
  vec3 stormSky(vec2 uv){
    vec2 p=aspect(uv);
    float age=mod(t,7.6);
    float flash=exp(-age*8.)+.7*exp(-abs(age-.26)*28.);
    float seed=floor(t/7.6);
    float fog=cloud(p*2.7+vec2(t*.06,0.));
    float ridge=.31+.23*cloud(vec2(p.x*4.,1.));
    vec3 col=vec3(.03,.033,.095)+vec3(.39,.42,.75)*fog*fog;
    float x=.24+.54*hash(vec2(seed,7.))+.18*(uv.y-.5);
    float path=x+.3*(cloud(vec2(uv.y*8.,seed))-.5);
    float d=abs(p.x-path);
    float fork=abs(p.x-path+.55*(uv.y-.69));
    if(uv.y<.69)d=min(d,fork+.002);
    col+=vec3(.73,.79,1.)*flash*(1.65*exp(-d*240.)+.56*exp(-d*23.)+.19);
    col=mix(vec3(.026,.036,.087),col,smoothstep(ridge,ridge+.003,uv.y));
    return col+.155*rain(vec2(p.x-.32*p.y,p.y),5.);
  }
  vec3 blackHole(vec2 uv){
    vec2 q=(uv-vec2(.5,.62))*vec2(1.,1.9);
    q=mat2(.95,.31,-.31,.95)*q;
    float r=length(q),a=atan(q.y,q.x);
    vec3 col=vec3(.055,.014,.12)+.48*stars(q*22.,3.)+vec3(.21,.055,.35)*cloud(q*4.+.02*t);
    float ring=abs(r-.225);
    float band=abs(q.y+.028*sin(6.*q.x+t*.3))+.16*abs(r-.34);
    float v=.55+.65*noise(vec2(r*138.,cos(a*3.-t)*2.+r*13.));
    col+=vec3(1.,.32,.08)*v*(1.9*exp(-ring*38.)+1.6*exp(-band*14.));
    col+=vec3(1.,.83,.56)*(1.7*exp(-ring*140.)+1.7*exp(-band*28.));
    return mix(vec3(.006,.002,.025),col,smoothstep(.193,.219,r));
  }
  vec3 firelight(vec2 uv){
    vec2 q=uv*vec2(4.,4.8)-vec2(0.,t*.74);
    float n=cloud(q+vec2(cloud(q*1.5)*2.,0.));
    float f=max(0.,n*1.45-uv.y+.2);
    return vec3(.12,.018,.055)+vec3(1.42*f*f,.42*f*f*f,.06*f)+vec3(1.,.61,.14)*stars(q*4.,8.);
  }
  vec3 petals(vec2 uv){
    vec2 p=aspect(uv);
    vec3 col=mix(vec3(.13,.064,.21),vec3(.86,.43,.54),uv.y)+.12*cloud(p*3.);
    col+=vec3(.54,.44,.28)*disk(length(aspect(uv-vec2(.78,.77))),.139);
    for(int i=0;i<3;i++){
      float k=float(i);
      float branch=uv.y-.82+.21*p.x-.035*sin(8.*p.x+k)-k*.085;
      float limb=max(.0,1.-p.x*1.45-k*.17);
      col=mix(col,vec3(.17,.055,.12),disk(abs(branch),limb*.023-.002));
      vec2 q=p*(10.+k*2.)+.07*sin(t*.58+k);
      vec2 id=floor(q);
      vec2 d=fract(q)-.5;
      float a=hash(id+k);
      float blossom=.30+.076*cos(5.*atan(d.y,d.x+.0001)+a*6.);
      if(abs(branch)<.13*limb+.025&&a>.16&&limb>.0)
        col=mix(col,mix(vec3(.56,.14,.29),vec3(1.,.8,.84),a),disk(length(d),blossom));
      q=(p+vec2(.098*sin(t*.46+p.y*4.+k),t*(.069+.048*k)))*(4.+k*2.);
      id=floor(q);d=fract(q)-.5;a=hash(id);
      float w=t*1.3+a*26.;
      d=mat2(cos(w),sin(w),-sin(w),cos(w))*d;
      d.x*=1.3+1.6*abs(cos(w*.65));
      float shape=length(d)+.022*cos(atan(d.y,d.x+.00001)*3.);
      col=mix(col,vec3(1.,.74,.81),step(.54,a)*disk(shape,.114-.013*k)*.83);
    }
    return col;
  }
  vec3 jellies(vec2 uv){
    vec2 p=aspect(uv);
    vec3 col=vec3(.012,.036,.115)+vec3(.036,.14,.24)*uv.y+stars(p*13.,3.)*.25;
    for(int i=0;i<3;i++){
      float k=float(i),v=t*1.45+k*3.;
      vec2 center=vec2(.73-.48*mod(k,2.)+.06*sin(v*.25),.74-.245*k+.027*sin(v*.62));
      vec2 q=aspect(uv-center)/(.216-.038*k);
      q.x+=.12*sin(q.y*3.+v)*max(.0,-q.y);
      q.x*=1.+.065*sin(v);q.y*=1.48-.12*sin(v);
      vec3 glow=mix(vec3(.22,.72,1.),vec3(.99,.31,.76),k*.45+.22);
      float r=length(q);
      float lip=q.y+.08*sin(q.x*13.+v)+.16-.17*q.x*q.x;
      float rim=exp(-abs(r-1.)*24.)+.7*exp(-abs(lip)*23.);
      float ribs=pow(.5+.5*cos(q.x*17./max(.36,sqrt(max(.0,1.-q.y*q.y)))),5.);
      col+=glow*(.35*exp(-r*r)+(.16+.27*ribs+rim)*disk(r,1.05)*smoothstep(-.06,.02,lip));
      if(lip<0.&&q.y> -4.){
        float u=q.x+.12*sin(v+q.y*2.);
        float trail=pow(.5+.5*cos(30.*u+sin(q.y*3.+v+u*5.)),7.);
        col+=glow*(.075+.64*trail)*exp(q.y*.82)*(1.-smoothstep(.43,.88,abs(u)));
      }
    }
    return col;
  }
  vec3 mercury(vec2 uv){
    vec2 q=uv*vec2(3.,4.);
    q+=.29*sin(4.*length(uv-cursor)-t*.55);
    for(int j=1;j<=4;j++){float k=float(j);q+=.45*vec2(sin(q.y*k+t*.24),cos(q.x*k-t*.18))/sqrt(k);}
    float a=sin(3.*q.x+q.y);
    return vec3(.06,.085,.15)+vec3(.42,.51,.65)*(.5+.5*a)+vec3(.79,.89,1.)*pow(max(0.,cos(3.*q.x+q.y)),14.);
  }
  vec3 skyline(vec2 uv){
    float y=uv.y-.44;
    float x=uv.x+(cursor.x-.5)*.045;
    float wave=noise(vec2(x*19.,uv.y*240.+t*1.3));
    if(y<0.)x+=(wave-.5)*(.03-y*.23);
    float h=abs(y);
    vec3 col=mix(vec3(.85,.18,.37),vec3(.043,.023,.174),smoothstep(.08,.51,h));
    col+=vec3(.99,.42,.13)*disk(length(aspect(vec2(x-.32,h-.22))),.145);
    for(int i=0;i<3;i++){
      float k=float(i);
      float q=x*(17.-k*5.)+k*14.;
      float id=floor(q),a=hash(vec2(id,k+7.));
      float roof=.035+(.085+.25*a)*(1.-k*.21);
      float dx=fract(q);
      vec3 neon=mix(vec3(.1,.77,1.),vec3(1.,.086,.47),step(.45,a));
      if(dx<.9&&h<roof){
        col=vec3(.045,.037,.14)*(1.55-.5*k);
        vec2 windowPos=vec2(q*6.,h*80.);
        float light=step(.73,hash(floor(windowPos)+k));
        col+=neon*(.55*light*step(.4,fract(windowPos.x))*step(.55,fract(windowPos.y))+
           step(.54,a)*exp(-abs(dx-.09)*28.)+.72*exp(-320.*abs(h-roof)));
      }
      if(a>.78&&abs(dx-.45)<.014&&h<roof+.053)col=neon*.63;
    }
    col+=vec3(.45,.085,.38)*exp(-42.*h);
    if(y<0.)col=col*(.4+wave)*exp(3.*y)+vec3(.024,.022,.085);
    return col;
  }
  // Backlit banks of cumulus. Nearer cloud edges travel faster.
  vec3 cloudNine(vec2 uv){
    vec2 p=aspect(uv);
    vec2 sun=aspect(uv-vec2(.74,.768));
    float glow=exp(-3.3*length(sun));
    vec3 col=mix(vec3(.96,.57,.53),vec3(.11,.18,.43),smoothstep(.59,1.03,uv.y));
    col+=vec3(.66,.36,.15)*glow+vec3(.56,.64,.43)*disk(length(sun),.064);
    col+=vec3(.85,.77,1.)*stars(p*22.,3.)*smoothstep(.8,1.,uv.y);
    for(int j=0;j<4;j++){
      float k=float(j);
      float drift=t*(.012+k*.007);
      vec2 q=vec2(p.x+drift,p.y+.011*t)*vec2(2.9-.38*k,4.2-.45*k)+k*12.;
      float haze=noise(q*3.1)*.52+noise(q*6.4)*.26+noise(q*12.7)*.14+noise(q*25.)*.08;
      // Rounded cloud tops at two scales. Edge noise stays attached as the wind moves them.
      float cx=q.x*1.65;
      float lobes=sqrt(max(0.,1.-pow(abs(fract(cx)-.5)*2.,2.)));
      float scallop=sqrt(max(0.,1.-pow(abs(fract(cx*2.7+.3)-.5)*2.,2.)));
      float crest=.72-.158*k+.092*sin(uv.x*4.4+k*3.6+drift)+.082*(noise(q)-.5);
      crest+=.058*(lobes-.56)+.024*(scallop-.58);
      float d=(crest-uv.y)*4.3+.44*(haze-.45);
      vec3 shadow=mix(vec3(.35,.34,.64),vec3(.072,.095,.25),k*.31);
      vec3 blush=mix(vec3(.97,.64,.73),vec3(.39,.42,.76),k*.28);
      vec3 layer=mix(shadow,blush,smoothstep(.02,.85,haze)*exp(-max(d,0.)*1.9));
      layer+=vec3(1.,.79,.65)*(.13+.69*glow)*exp(-abs(d)*14.);
      layer+=vec3(.13,.115,.18)*haze;
      layer+=vec3(.22,.15,.15)*lobes*exp(-max(0.,d)*4.)*smoothstep(.2,.8,haze);
      col=mix(col,layer,smoothstep(-.022,.035,d));
    }
    return col+.015*(hash(gl_FragCoord.xy)-.5);
  }
  // Concentric grooves, fixed light cones and a rotating paper label.
  vec3 vinyl(vec2 uv){
    vec2 p=aspect(uv-vec2(.68,.677));
    float r=length(p);
    vec3 walnut=mix(vec3(.12,.052,.04),vec3(.59,.245,.097),uv.y);
    walnut*=.8+.28*noise(vec2(uv.x*105.,uv.y*1.2));
    walnut+=.08*noise(vec2(uv.x*260.,uv.y*3.));
    float edge=.684;
    walnut*=.32+.68*smoothstep(edge,edge+.042,length(p+vec2(.016,.03)));
    if(r>edge+.004)return walnut;
    float a=atan(p.y,p.x+.00001),rot=a+t*.52;
    float cones=pow(abs(cos(a-.94+.09*sin(t*.4))),6.);
    float shine=pow(abs(cos(a-.94+.09*sin(t*.4))),68.);
    float bands=.65+.35*sin(76.*r+1.6*sin(rot*2.));
    float grooves=.5+.5*cos(r*726.+sin(rot*3.)*.45);
    float trackGap=smoothstep(.91,.995,cos(74.*r+1.36));
    vec3 disc=vec3(.042,.038,.049)+vec3(.044,.045,.054)*grooves;
    disc+=vec3(.85,.73,.61)*(.4*cones+.3*shine)*(.7+.3*grooves)*(.72+.28*bands);
    disc+=vec3(.14,.16,.22)*pow(abs(cos(a+.64)),10.)*bands;
    disc*=1.-.33*trackGap;
    disc+=vec3(.48,.33,.2)*exp(-abs(r-edge+.006)*430.);
    if(r<.213){
      vec2 paper=r*vec2(cos(rot),sin(rot));
      float ink=smoothstep(.001,.004,abs(paper.y+.02*sin(paper.x*31.)));
      vec3 label=mix(vec3(.87,.285,.12),vec3(.99,.74,.36),smoothstep(-.13,.1,paper.y));
      label*=.56+.44*ink;
      label=mix(label,vec3(.22,.066,.049),.74*disk(abs(r-.186),.0025));
      label+=.043*(hash(floor(paper*380.))-.5);
      label=mix(label,vec3(.1,.065,.044),disk(r,.026));
      label+=vec3(.82,.79,.69)*disk(length(p+vec2(.002,-.002)),.012);
      disc=mix(disc,label,disk(r,.209));
    }
    return mix(walnut,disc,disk(r,edge));
  }
  // Thin film colours move along the normals of two broad satin folds.
  vec3 foil(vec2 uv){
    vec2 p=aspect(uv-.5);
    float phase=t*.29;
    float x=2.95*p.x+1.95*p.y+.48*sin(3.2*p.y+phase)+.23*sin(4.7*p.x-phase*.7);
    float y=2.75*p.y-1.6*p.x+.62*cos(2.1*p.x+phase*.6);
    float fold=sin(x)+.45*sin(y+sin(x*1.55+phase))+.27*cos(2.8*x-y+phase);
    float film=fold*1.65+.65*sin(1.7*y+phase*.74)+.35*phase;
    vec3 spectrum=.54+.46*cos(film*2.55+vec3(.45,2.4,4.55));
    float ridge=exp(-4.3*abs(fold-.23));
    float rim=exp(-20.*abs(fold-.23));
    float sheen=pow(.5+.5*cos(y*2.7+.55*x+phase),6.);
    vec3 base=vec3(.055,.058,.17)+vec3(.14,.09,.19)*(.5+.5*sin(film));
    vec3 color=base+spectrum*(.21+.53*ridge+.23*sheen);
    color+=vec3(.56,.66,.82)*(.41*ridge+.52*rim+.19*sheen);
    color+=.026*cos(film*60.+vec3(.0,1.2,2.4))*ridge;
    return color+.018*(hash(gl_FragCoord.xy)-.5);
  }
  void main(){
    vec2 uv=refractScene(gl_FragCoord.xy/size);
    vec2 p=uv*vec2(2.5,3.8);
    float v=t*.09;
    if(mode>17.5){
      vec3 rgb;
      if(mode<18.5)rgb=cloudNine(uv);
      else if(mode<19.5)rgb=vinyl(uv);
      else rgb=foil(uv);
      gl_FragColor=vec4(tone(rgb),1.);
    }else if(mode>16.5){
      vec2 q=vec2(uv.x,1.-uv.y);
      float bend=.16*sin(q.x*4.+t*.32)+.07*sin(8.*q.y-t*.24);
      vec2 a=q-vec2(.21+.21*sin(t*.23),.32+bend);
      vec2 b=q-vec2(.75+.19*cos(t*.27),.5-.65*bend);
      float wash=exp(-3.8*dot(a,a));
      float bloom=exp(-5.1*dot(b,b));
      float silk=exp(-35.*pow(abs(q.y-.48+.33*(q.x-.5)+bend),2.));
      vec3 rgb=vec3(.026)+shadeA*(.45+.84*wash)+shadeB*bloom*.8;
      rgb+=tint*(.085*silk+.04*wash)+.014*(hash(gl_FragCoord.xy)-.5);
      gl_FragColor=vec4(rgb,1.);
    }else if(mode>1.5){
      vec3 rgb;
      if(mode<2.5)rgb=waterFlow(uv);
      else if(mode<3.5)rgb=sunset(uv);
      else if(mode<4.5)rgb=cosmos(uv);
      else if(mode<5.5)rgb=lagoon(uv);
      else if(mode<6.5)rgb=graphite(uv);
      else if(mode<7.5)rgb=winter(uv);
      else if(mode<8.5)rgb=deepSea(uv);
      else if(mode<9.5)rgb=forestRain(uv);
      else if(mode<10.5)rgb=blackHole(uv);
      else if(mode<11.5)rgb=firelight(uv);
      else if(mode<12.5)rgb=petals(uv);
      else if(mode<13.5)rgb=jellies(uv);
      else if(mode<14.5)rgb=stormSky(uv);
      else if(mode<15.5)rgb=mercury(uv);
      else rgb=skyline(uv);
      gl_FragColor=vec4(tone(rgb),.96);
    }else if(mode<.5){
      vec2 warp=vec2(cloud(p+v),cloud(p.yx-v+7.));
      float m=cloud(p+2.35*warp-vec2(v,.48*v));
      float n=cloud(p*.89-1.6*warp+vec2(v*.6,.2));
      float h=smoothstep(.22,.91,.66*m+.48*n);
      vec3 color=mix(tint,vec3(.8,.92,1.),smoothstep(.42,.93,m));
      gl_FragColor=vec4(custom>.5?mix(tint,vec3(1.),smoothstep(.42,.93,m)):color,h*.67);
    }else{
      vec3 color=vec3(.015,.045,.15);
      for(int i=0;i<3;i++){
        float k=float(i);
        float x=uv.x+uv.y*.14+.06*sin(uv.y*8.+v);
        float z=x*5.+v+k*3.;
        float edge=.19+.21*k+.12*sin(z)+.055*sin(2.1*z-v)+.1*noise(vec2(x*7.,v+k));
        float d=uv.y-edge;
        float stripes=.43+.57*noise(vec2(x*105.+sin(v),v+k));
        float ray=exp(-max(0.,d)*6.5)*smoothstep(-.045,.025,d)*stripes;
        float line=exp(-abs(d)*36.)*.51;
        vec3 hue=mix(vec3(.12,1.,.71),vec3(.47,.27,1.),.5+.47*sin(x*5.+k+v));
        color+=hue*(ray+line)*.95;
      }
      vec2 cell=uv*vec2(42.,62.);
      float spark=step(.939,hash(floor(cell)))*(1.-smoothstep(.0,.11,length(fract(cell)-.5)));
      color+=spark*(.6+.3*sin(t+cell.x));
      gl_FragColor=vec4(tone(color),.93);
    }
  }`;
  let personalized=false;
  let gl,program,frame=0,last=0,mode='Туман',active=false,tint=[1,1,1],w=1,h=1,time=0;
  let seed=1271;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const snow=Array.from({length:143},(_,i)=>({x:random(),y:random(),z:random(),q:i*7.31}));
  const themes=({'По обложке':17,'Сияние':1,'Поток':2,'Закат':3,'Космос':4,'Лагуна':5,'Графит':6,'Снег':7,'Океан':8,'Дождь':9,'Сингулярность':10,'Пламя':11,'Сакура':12,'Медуза':13,'Гроза':14,'Ртуть':15,'Неоновый город':16,'Cloud Nine':18,'Vinyl':19,'Holographic':20});
  let compiled='',vertices,forestTexture,forestImage;
  const programs=new Map();
  function setupForest(){
    if(forestTexture)return;
    forestTexture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,forestTexture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([19,60,65,255]));
    function ready(){
      if(!gl||gl.isContextLost()||!forestTexture)return;
      gl.bindTexture(gl.TEXTURE_2D,forestTexture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,forestImage);
      if(active&&mode==='Дождь'&&panel.dataset.sleep!=='1')draw();
    }
    if(forestImage?.naturalWidth){ready();return}
    forestImage=new Image();
    forestImage.onload=ready;
    forestImage.onerror=()=>{window.reportPulse?.('Не удалось открыть фон леса')};
    forestImage.src=window.forestSource||'forest.jpg';
  }
  function init(){
    gl=canvas.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:false,powerPreference:'low-power'});
    if(!gl)throw Error('WebGL');
    const compile=(kind,text)=>{
      const s=gl.createShader(kind);gl.shaderSource(s,text);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);gl.deleteShader(s);
    };
    if(programs.has(mode)){
      program=programs.get(mode);
      programs.delete(mode);
    }else{
    program=gl.createProgram();compile(gl.VERTEX_SHADER,vs);// A constant lets ANGLE discard every other scene before GPU compilation.
    compile(gl.FRAGMENT_SHADER,fs.replace('uniform float t,mode;', 'uniform float t;const float mode='+(themes[mode]||0)+'.0;'));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('GL link');
    }
    programs.set(mode,program);
    if(programs.size>4){
      const oldest=programs.keys().next().value;
      gl.deleteProgram(programs.get(oldest));programs.delete(oldest);
    }
    compiled=mode;
    panel.classList.remove('soft-fallback');
    gl.useProgram(program);
    if(!vertices)vertices=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const pos=gl.getAttribLocation(program,'p');
    gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
    for(const k of ['sceneSize','bounds','lens','lensBend','cursor','size','mode','t','tint','shadeA','shadeB','custom'])uniforms[k]=gl.getUniformLocation(program,k);
    if(mode==='Дождь')setupForest();
  }
  const uniforms={};
  // Запись в canvas.width или height очищает кадр даже при том же размере.
  function resize(){
    if((panel.dataset.drawer||panel.dataset.fold)&&!document.documentElement.classList.contains('desktop'))return;
    const width=scene.clientWidth,height=scene.clientHeight;
    const resolution=mode==='Дождь'||mode==='Vinyl'?1:mode==='Поток'?.68:.72;
    if(!width||!height||(w===width&&h===height&&canvas.width===Math.ceil(width*resolution)))return;
    w=width;h=height;
    if(canvas.width!==Math.ceil(w*resolution))canvas.width=Math.ceil(w*resolution);
    if(canvas.height!==Math.ceil(h*resolution))canvas.height=Math.ceil(h*resolution);
    if(flakes.width!==w*2)flakes.width=w*2;
    if(flakes.height!==h*2)flakes.height=h*2;
    ctx.setTransform(2,0,0,2,0,0);
    if(active && !document.hidden)draw();
  }
  new ResizeObserver(resize).observe(scene);
  new MutationObserver(()=>{if(!panel.dataset.drawer&&!panel.dataset.fold)resize()}).observe(panel,{attributes:true,attributeFilter:['data-drawer','data-fold']});
  function snowfall(){
    ctx.clearRect(0,0,w,h);
    const rgb=tint.map(x=>Math.round(130+125*x)).join(',');
    ctx.fillStyle=ctx.strokeStyle='rgb('+rgb+')';
    for(const {x,y,z,q} of snow){
      const size=.47+z*z*2.35;
      const wind=12*Math.sin(time*.25+q*.17)+z*18*Math.sin(time*.72+q);
      const left=x*(w+54)-27+wind;
      const top=(y*(h+26)+time*(10+z*z*47))%(h+26)-13;
      ctx.globalAlpha=(.29+z*.55)*(.84+.16*Math.sin(q+time*1.6));
      if(z>.91){
        ctx.lineWidth=.85;ctx.beginPath();
        for(let i=0;i<6;i++){
          const a=i*Math.PI/3+time*.36+q;
          const dx=Math.cos(a)*size*1.95,dy=Math.sin(a)*size*1.95;
          ctx.moveTo(left,top);ctx.lineTo(left+dx,top+dy);
          for(const s of [-1,1]){
            ctx.moveTo(left+dx*.53,top+dy*.53);
            ctx.lineTo(left+dx*.75+s*dy*.23,top+dy*.75-s*dx*.23);
          }
        }
        ctx.stroke();
      }else{
        ctx.beginPath();ctx.arc(left,top,size,0,Math.PI*2);ctx.fill();
        if(z>.75){ctx.globalAlpha*=.18;ctx.beginPath();ctx.arc(left,top,size*2.3,0,Math.PI*2);ctx.fill()}
      }
    }
    ctx.globalAlpha=1;
  }
  let pointer=[.5,.5];
  panel.addEventListener('pointermove',e=>{
    const rect=scene.getBoundingClientRect();
    pointer=[(e.clientX-rect.x)/rect.width,1-(e.clientY-rect.y)/rect.height];
  });
  const center=()=>{pointer=[.5,.5]};
  panel.addEventListener('pointerleave',center);
  window.addEventListener('blur',center);
  const epoch=Math.floor(Date.now()/3600000)*3600000;
  let phase=0,lastPace;
  function tick(now){
    if(!active||document.hidden||panel.dataset.sleep==="1")return;
    frame=requestAnimationFrame(tick);
    if(now-last<(panel.classList.contains("eco")?82:15))return;
    const pace=Math.max(.25,Math.min(2,Number(panel.dataset.backgroundSpeed)||1));
    if(!last||lastPace!==pace){
      // Change the slope of the clock without resetting the scene.
      phase=last?time-(performance.timeOrigin+last-epoch)*pace/1000:0;
      lastPace=pace;
    }
    const elapsed=(performance.timeOrigin+now-epoch)/1000;
    time=phase+elapsed*pace;last=now;
    draw();
  }
  let shades=[],from=[],blendStart=0;
  const parseColor=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255);
  let oldTint=null,tintStart=0;
  function smoothTint(){
    if(!oldTint||!panel.classList.contains('ui-motion')||panel.classList.contains('cut-color'))return tint;
    const u=Math.min(1,(performance.now()-tintStart)*(Number(panel.dataset.speed)||1)/650);
    if(u>=1){oldTint=null;return tint}
    return tint.map((v,i)=>oldTint[i]+(v-oldTint[i])*u*u*(3-2*u));
  }
  function draw(flat=false){
    if(mode==='Снег')snowfall();

    if(!gl||!program||gl.isContextLost())return;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform2f(uniforms.sceneSize,w,h);
    gl.uniform4fv(uniforms.bounds,PulseGlass.bounds);
    gl.uniform1f(uniforms.lensBend,PulseGlass.bend);
    gl.uniform2fv(uniforms.lens,flat?[0,0]:PulseGlass.lens);
    gl.uniform2f(uniforms.cursor,...pointer);
    gl.uniform2f(uniforms.size,canvas.width,canvas.height);
    gl.uniform1f(uniforms.t,time);
    gl.uniform1f(uniforms.custom,personalized?1:0);
    if(mode==='По обложке'){
      const u=Math.min(1,(performance.now()-blendStart)/650),k=u*u*(3-2*u);
      const palette=shades.map((rgb,j)=>rgb.map((x,i)=>from[j][i]+(x-from[j][i])*k));
      gl.uniform3fv(uniforms.tint,palette[0]);
      gl.uniform3fv(uniforms.shadeA,palette[1]);
      gl.uniform3fv(uniforms.shadeB,palette[2]);
    }else gl.uniform3fv(uniforms.tint,smoothTint());
    // Only shade the visible strip in the desktop windows. Keep the same
    // scene coordinates and pixel density as the full browser panel.
    const crop=document.documentElement.classList.contains('desktop');
    if(crop&&!flat){
      const top=Math.max(0,-scene.offsetTop),bottom=Math.min(h,top+panel.offsetHeight+2);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0,Math.floor((h-bottom)*canvas.height/h),canvas.width,Math.ceil((bottom-top)*canvas.height/h)+1);
    }
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(crop)gl.disable(gl.SCISSOR_TEST);
  }
  window.snapshotFX=(dest,width,height)=>{
    if(!gl||!active||gl.isContextLost())return;
    draw(true);
    const crop=Math.min(canvas.height,canvas.width*height/width);
    dest.drawImage(canvas,0,0,canvas.width,crop,0,0,width,height);
  };
  function start(){
    cancelAnimationFrame(frame);
    canvas.hidden=!active;
    flakes.hidden=!active||mode!=='Снег';
    if(!canvas.hidden && (!program||compiled!==mode)){

      try{init()}catch{gl=null;program=null;panel.classList.add('soft-fallback');window.reportPulse?.('WebGL недоступен. Включён запасной эффект.')}
    }
    if(active && !document.hidden && (gl||mode==='Снег')){
      resize();
      if(w>1 && h>1)draw();
      if(panel.dataset.sleep!=="1")frame=requestAnimationFrame(tick);
    }
  }
  window.sleepFX=asleep=>{
    if((panel.dataset.sleep==='1')===asleep)return;
    panel.dataset.sleep=asleep?'1':'0';
    if(asleep)cancelAnimationFrame(frame);else start();
  };
  document.addEventListener('visibilitychange',start);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();panel.classList.add('soft-fallback')});
  canvas.addEventListener('webglcontextrestored',()=>{programs.clear();program=null;vertices=null;forestTexture=null;panel.classList.remove('soft-fallback');start()});
  return (name,enabled,color,custom=false)=>{
    if(enabled&&name!==mode&&panel.classList.contains('ui-motion')&&!document.documentElement.hidden){
      scene.querySelector('.previous-fx')?.remove();
      const previous=document.createElement('canvas');
      previous.className='previous-fx';
      previous.width=canvas.width;previous.height=canvas.height;
      if(active&&gl){draw();previous.getContext('2d').drawImage(canvas,0,0)}
      else previous.style.background=getComputedStyle(scene,'::before').backgroundImage;
      scene.append(previous);
      const fade=previous.animate([{opacity:.95},{opacity:0}],{duration:680/(Number(panel.dataset.speed)||1),easing:'ease-in-out'});
      fade.onfinish=()=>previous.remove();
    }
    PulseGlass.invalidate();
    personalized=custom;
    panel.classList.toggle('custom-color',custom);
    if(name==='По обложке'){
      const next=[color,panel.style.getPropertyValue('--b'),panel.style.getPropertyValue('--c')].map(parseColor);
      from=mode===name&&shades.length&&panel.classList.contains('ui-motion')?shades:next;
      shades=next;blendStart=performance.now();
    }
    const nextTint=parseColor(color);
    if(nextTint.some((v,i)=>v!==tint[i])){
      oldTint=mode===name&&active?smoothTint():null;
      tintStart=performance.now();
    }
    mode=name;
    active=!!enabled;
    if(!active){
      last=0;
      scene.querySelector('.previous-fx')?.remove();
    }
    tint=nextTint;
    panel.dataset.fx=name;
    start();
  };
})();

