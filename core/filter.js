let current;
// The offscreen document may still be releasing an audio stream on reload.
async function notifyWorker(message){
  try{
    if(chrome.runtime?.id){
      await chrome.runtime.sendMessage(message);
      return;
    }
  }catch(error){
    if(!/extension context invalidated/i.test(error?.message))return;
  }
  if(current)await stop(false);
}
// A side branch only. Never connect the analyser to the speakers or
// transfer audio samples. Suspend sampling when no visual surface is open.
function meter(run,active){
  if(!!run.analyser===!!active)return;
  if(!active){
    clearInterval(run.sample);
    run.pre.disconnect(run.analyser);run.analyser=null;
    notifyWorker({type:'visual-beat',tab:run.tab,bass:0,hit:0});
    return;
  }
  const fft=run.analyser=run.ctx.createAnalyser();
  fft.fftSize=2048;fft.smoothingTimeConstant=.48;
  fft.minDecibels=-85;fft.maxDecibels=-15;
  run.pre.connect(fft);
  const bytes=new Uint8Array(fft.frequencyBinCount);
  const bin=hz=>Math.max(1,Math.round(hz*fft.fftSize/run.ctx.sampleRate));
  const low=bin(40),mid=bin(175),high=Math.min(bytes.length,bin(3100));
  function energy(a,b){
    let sum=0;
    for(let i=a;i<b;i++)sum+=bytes[i]*bytes[i];
    return Math.sqrt(sum/Math.max(1,b-a))/255;
  }
  let mean=0,last='';
  run.sample=setInterval(()=>{
    fft.getByteFrequencyData(bytes);
    const bass=energy(low,mid),total=bass*.68+energy(mid,high)*.32;
    const hit=Math.max(0,Math.min(1,(total-mean)*4.8));
    mean+=.16*(total-mean);
    const b=Math.round(bass*100),h=Math.round(hit*100);
    const key=b+'/'+h;
    if(last===key&&!b&&!h)return;
    last=key;
    notifyWorker({type:'visual-beat',tab:run.tab,bass:b/100,hit:h/100});
  },50);
}
function adjust(run,enabled,hz,bands,reactive){
  meter(run,reactive);
  const values=run.filters.map((node,i)=>Math.max(-12,Math.min(12,Number(bands?.[i])||0)));
  const signature=values.join(',');
  if(signature!==run.signature){
    run.signature=signature;
    const now=run.ctx.currentTime;
    run.filters.forEach((node,i)=>node.gain.setTargetAtTime(values[i],now,.021));
    // Reserve headroom for positive boosts, including adjacent overlapping bands.
    const headroom=Math.max(0,...values)*1.25;
    run.pre.gain.setTargetAtTime(10**(-headroom/20),now,.016);
  }
  const cutoff=Math.max(200,Math.min(6000,Number(hz)||800));
  if(run.enabled===enabled&&run.hz===cutoff)return;
  const time=run.ctx.currentTime;
  for(const [gain,end] of [[run.dry.gain,enabled?0:1],[run.wet.gain,enabled?1:0]]){
    gain.cancelAndHoldAtTime(time);
    gain.linearRampToValueAtTime(end,time+.095);
  }
  run.filter.frequency.setTargetAtTime(cutoff,time,.035);
  run.enabled=enabled;run.hz=cutoff;
}
function connectSource(run,source,enabled,hz,bands){
    const ctx=run.ctx;
    const filter=ctx.createBiquadFilter();
    filter.type='lowpass';filter.Q.value=-3;
    run.dry=ctx.createGain();run.wet=ctx.createGain();run.filter=filter;
    run.wet.gain.value=0;
    run.pre=ctx.createGain();
    run.filters=[60,125,250,500,1000,2000,4000,8000].map((hz,i)=>{
      const node=ctx.createBiquadFilter();
      node.type=i===0?'lowshelf':i===7?'highshelf':'peaking';
      node.frequency.value=hz;node.Q.value=1.38;
      return node;
    });
    let out=source.connect(run.pre);
    for(const node of run.filters)out=out.connect(node);
    out.connect(run.dry).connect(ctx.destination);
    out.connect(filter).connect(run.wet).connect(ctx.destination);
    adjust(run,enabled,hz,bands);
}
async function stop(notify=true){
  const old=current;current=null;
  if(!old)return;
  clearInterval(old.audit);clearInterval(old.sample);
  old.stream?.getTracks().forEach(t=>t.stop());
  await old.ctx.close().catch(()=>{});
  if(notify)notifyWorker({type:'filter-ended',tab:old.tab});
}
async function start({id,tab,enabled,hz,bands,reactive}){
  await stop();
  const ctx=new AudioContext({latencyHint:'interactive'});
  const run=current={ctx,tab};
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:false,audio:{mandatory:{chromeMediaSource:'tab',chromeMediaSourceId:id}}});
    if(current!==run){stream.getTracks().forEach(t=>t.stop());return false}
    run.stream=stream;
    connectSource(run,ctx.createMediaStreamSource(stream),enabled,hz,bands);
    meter(run,reactive);
    run.audit=setInterval(()=>notifyWorker({type:'sync-filter'}),2500);
    stream.getAudioTracks()[0].onended=()=>{if(current===run)stop()};
    await ctx.resume();
    return current===run&&ctx.state==='running';
  }catch{if(current===run)await stop();return false}
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
  if(m.target!=='filter'||s.id!==chrome.runtime.id)return;
  if(m.adjust){
    if(current?.filter&&current.tab===m.tab)adjust(current,m.enabled,m.hz,m.bands,m.reactive);
    reply(true);return;
  }
  if(m.id)start(m).then(reply,()=>reply(false));
  else stop().then(()=>reply(true));
  return true;
});
