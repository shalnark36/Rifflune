// The scene and its specular layer use the same signed distance and normal.
// Coordinates are in CSS pixels, with the origin at the top left.
globalThis.PulseGlass=(()=>{
  const root=document.documentElement,panel=document.getElementById('glass');
  const edge=document.createElement('canvas');
  edge.id='crystal';
  edge.setAttribute('aria-hidden','true');
  const field=`
    vec3 profile(vec2 xy,vec2 extent,float radius){
      vec2 p=xy-extent*.5;
      vec2 q=abs(p)-(extent*.5-radius);
      vec2 v=max(q,0.);
      float l=length(v);
      vec2 n=l>.0001?v/l:(q.x>q.y?vec2(1.,0.):vec2(0.,1.));
      return vec3(sign(p)*n,radius-l-min(max(q.x,q.y),0.));
    }
  `;
  const fragment=`
    precision highp float;
    uniform vec2 extent,bufferSize;
    uniform vec3 light,accent;
    uniform float radius,depth,visiblePart,shine;
    ${field}
    float bell(float x){return exp(-x*x);}
    void main(){
      vec2 uv=gl_FragCoord.xy/bufferSize;
      uv.y=(1.-uv.y)/visiblePart;
      if(uv.y>1.)discard;
      vec2 xy=uv*extent;
      vec3 f=profile(xy,extent,radius);
      float d=f.z;
      if(d<-.6||d>depth*1.65)discard;
      vec2 n=f.xy;
      float u=d/depth;
      // Two broad reflected sources. Their brightness rolls off along
      // the flats and peaks where the surface turns toward the light.
      vec2 v=uv*2.-1.;
      vec2 pointer=light.xy/extent*2.-1.;
      vec2 axis=normalize(vec2(.64,.77)+.25*pointer*light.z);
      float l=dot(axis,n);
      float corner=pow(abs(l),10.);
      float key=bell((v.x+v.y+1.57)*1.95);
      float rim=bell((v.x+v.y-1.6)*2.1);
      float side=bell((v.x-v.y-.95)*3.1);
      float pool=bell((v.x-v.y+1.2)*2.4);
      float dist=length(xy-light.xy);
      float lamp=light.z*bell(dist/82.);
      float hard=light.z*bell(dist/38.);
      float catchLight=.075+.61*key+.52*rim+.17*side+.13*pool+
                       .45*corner+.14*abs(l)+.75*lamp;
      // The bright reflection is slightly inside the silhouette.
      // A dark meniscus and a second, defocused caustic give it depth.
      float line=bell((d-1.22)/(.62+.23*corner+.18*lamp));
      float fresnel=bell((d-.55)/.76);
      float haze=bell((u-.24)*4.7);
      float caustic=bell((u-.57-.085*l)*6.7);
      float shadow=.44*bell((d-.14)/.65)+.39*bell((u-.39)*6.)+
                   .13*bell((u-.84)*3.5);
      float gloss=catchLight*(.72*line+.18*fresnel+.13*haze)+hard*.22*line;
      float bounce=(.045+.25*corner+.21*lamp+.072*abs(l))*caustic*
                   mix(.63,1.,smoothstep(42.,135.,extent.y));
      float spill=(.13*catchLight+.11*lamp)*bell(u*1.8);
      vec3 tint=mix(vec3(1.),accent,.58);
      gloss*=shine; bounce*=shine; spill*=shine;
      float alpha=clamp(gloss+bounce+spill,0.,.97);
      vec3 rgb=vec3(gloss)+tint*bounce+accent*spill;
      float a=alpha+shadow*(1.-alpha);
      gl_FragColor=vec4(min(rgb,vec3(alpha)),a)*smoothstep(-.5,.5,d);
    }
  `;
  let revealHeight=null;
  let gl,uniforms,queued=0,dirty=true,last=0;
  let width=0,height=0,radius=0,depth=0,ratio=1,desktop=false,fixed=false;
  let x=0,y=0,power=0,aim=null,accent=[1,1,1],bounds=[0,0,0,0],lens=[0,0];
  function init(){
    gl=edge.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:true,powerPreference:'low-power'});
    if(!gl)return false;
    const program=gl.createProgram();
    function attach(type,src){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}');
    attach(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const pos=gl.getAttribLocation(program,'p');
    gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
    uniforms={};
    for(const k of ['extent','bufferSize','light','accent','radius','depth','visiblePart','shine'])uniforms[k]=gl.getUniformLocation(program,k);
    return true;
  }
  function queue(){
    if(!queued&&!document.hidden&&revealHeight===null)queued=requestAnimationFrame(frame);
  }
  function invalidate(){dirty=true;queue()}
  function refresh(){
    cancelAnimationFrame(queued);
    dirty=true;
    frame(performance.now());
  }
  function resize(){
    dirty=false;
    desktop=root.classList.contains('desktop');
    fixed=!root.classList.contains('standalone')||desktop||root.classList.contains('popup');
    const parent=fixed?document.body:panel;
    if(edge.parentNode!==parent)parent.append(edge);
    edge.style.position=fixed?'fixed':'absolute';
    const pin=desktop&&!root.classList.contains('capsule');
    const pw=panel.offsetWidth,ph=panel.offsetHeight;
    width=fixed&&!desktop?Math.min(pw,innerWidth):desktop?innerWidth:pw;
    height=fixed&&!desktop?Math.min(ph,innerHeight,document.body.clientHeight):desktop?innerHeight:ph;
    if(pin)height=Math.min(height,revealHeight===null?panel.getBoundingClientRect().height:revealHeight*width/pw);
    edge.style.width=width+'px';
    edge.style.height=(pin?innerHeight:height)+'px';
    const active=width&&height&&pw&&ph&&!root.classList.contains('no-frame');
    edge.hidden=!active;
    const sx=desktop?width/pw:1,sy=desktop?height/(revealHeight??ph):1;
    const r=parseFloat(root.style.getPropertyValue('--radius'))||30;
    radius=Math.min(width/2,height/2,r*Math.min(sx,sy));
    depth=Math.min(8.5,Math.max(5.5,height*.104))*thickness;
    const offset=desktop?-document.getElementById('scene').offsetTop:fixed?scrollY+document.body.scrollTop:0;
    bounds=[0,offset,desktop?pw:width,desktop?(revealHeight??ph):height];
    lens=active?[Math.min(r,bounds[2]/2,bounds[3]/2),depth/Math.min(sx,sy)]:[0,0];
    if(!active){power=0;aim=null;return}
    const hex=panel.style.getPropertyValue('--a').trim();
    accent=/^#[\da-f]{6}$/i.test(hex)?[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255):[1,1,1];
    ratio=Math.min(2,window.devicePixelRatio||1);
    const w=Math.round(width*ratio),h=Math.round((pin?innerHeight:height)*ratio);
    if(edge.width!==w)edge.width=w;
    if(edge.height!==h)edge.height=h;
    edge.style.borderRadius=radius+'px';
    if(!uniforms&&!edge.classList.contains('fallback')){
      try{if(!init())edge.classList.add('fallback')}
      catch(e){edge.classList.add('fallback');window.reportPulse?.('Стекло · '+e.message)}
    }
  }
  function frame(now){
    queued=0;
    if(dirty)resize();
    if(panel.dataset.sleep==='1'){power=0;aim=null;return}
    if(edge.hidden||!uniforms||gl.isContextLost())return;
    const moving=panel.classList.contains('ui-motion');
    if(!moving){aim=null;power=0}
    const k=1-Math.exp(-Math.max(0,Math.min(now-last,40))/46);
    last=now;
    let delta=0;
    if(aim){
      const tx=aim[0]*width,ty=aim[1]*height;
      if(power<.01){x=tx;y=ty}
      x+=(tx-x)*k;y+=(ty-y)*k;
      delta=Math.abs(tx-x)+Math.abs(ty-y);
    }
    const target=aim?1:0;
    power+=(target-power)*k;
    if(Math.abs(target-power)<.004)power=target;
    gl.viewport(0,0,edge.width,edge.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniforms.extent,width,height);
    gl.uniform2f(uniforms.bufferSize,edge.width,edge.height);
    gl.uniform3f(uniforms.light,x,y,power);
    gl.uniform3fv(uniforms.accent,accent);
    gl.uniform1f(uniforms.radius,radius);
    gl.uniform1f(uniforms.depth,depth);
    gl.uniform1f(uniforms.shine,shine);
    gl.uniform1f(uniforms.visiblePart,desktop?Math.min(1,height/innerHeight):1);
    if(desktop&&revealHeight!==null){
      // The unexposed part of the fixed WebView surface is already clear.
      const rows=Math.min(edge.height,Math.ceil(edge.height*height/innerHeight)+2);
      gl.enable(gl.SCISSOR_TEST);gl.scissor(0,edge.height-rows,edge.width,rows);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.disable(gl.SCISSOR_TEST);
    }else gl.drawArrays(gl.TRIANGLES,0,3);
    if(delta>.12||target!==power)queue();
  }
  function reveal(h){
    revealHeight=h;
    if(h===null){invalidate();return}
    if(!dirty&&desktop&&bounds[2]){
      height=Math.min(innerHeight,h*width/bounds[2]);
      bounds[3]=h;
    }
    cancelAnimationFrame(queued);
    frame(performance.now());
  }
  function point(nx,ny){
    const dx=Math.max(0,Math.abs(nx-.5)*width-width/2+radius);
    const dy=Math.max(0,Math.abs(ny-.5)*height-height/2+radius);
    aim=nx>=0&&nx<=1&&ny>=0&&ny<=1&&dx*dx+dy*dy<=radius*radius?[nx,ny]:null;
    queue();
  }
  function reset(){point(-1,-1)}
  function move(e){
    if(fixed&&!desktop)point(e.clientX/width,e.clientY/height);
    else{
      const rect=panel.getBoundingClientRect();
      point((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
    }
  }
  edge.addEventListener('webglcontextlost',e=>{e.preventDefault();edge.classList.add('fallback')});
  edge.addEventListener('webglcontextrestored',()=>{uniforms=null;edge.classList.remove('fallback');invalidate()});
  // Opening a drawer can resize the document behind a fixed-height popup.
  // Leave the frame alone while its visible bounds stay unchanged.
  new ResizeObserver(()=>{
    if(desktop&&!root.classList.contains('capsule')&&panel.dataset.sleep!=='1'){
      // ResizeObserver runs before paint. Draw this frame synchronously
      // so the bottom highlight cannot trail the moving pane.
      refresh();
      return;
    }
    if(!fixed||desktop||width!==Math.min(panel.offsetWidth,innerWidth)||
      height!==Math.min(panel.offsetHeight,innerHeight,document.body.clientHeight))invalidate();
  }).observe(panel);
  const changes=new MutationObserver(invalidate);
  changes.observe(root,{attributes:true,attributeFilter:['class','style','hidden']});
  changes.observe(panel,{attributes:true,attributeFilter:['class','data-sleep']});
  window.addEventListener('resize',invalidate);
  for(const area of [window,document.body]){
    area.addEventListener('scroll',()=>{if(fixed&&!desktop)invalidate()},{passive:true});
  }
  document.addEventListener('visibilitychange',invalidate);
  let thickness=1,shine=1,bend=1;
  function optics(d=100,s=100,b=100){
    if(d/100===thickness&&s/100===shine&&b/100===bend)return;
    thickness=d/100;shine=s/100;bend=b/100;
    edge.style.setProperty('--line',2*thickness+'px');
    edge.style.setProperty('--shine',Math.min(1,shine*.85));
    invalidate();
  }
  return {field,optics,refresh,get bend(){return bend},reveal,invalidate,move,point,reset,get bounds(){return bounds},get lens(){return lens}};
})();
