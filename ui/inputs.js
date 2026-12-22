// Shared, scoped to the visible extension/player document.
globalThis.PulseInputs=(()=>{
  function commit(range,next){
    const was=range.value;
    range.value=String(next);
    if(was===range.value)return;
    for(const name of ['input','change'])range.dispatchEvent(new Event(name,{bubbles:true}));
  }
  function install($){
    const panel=$('glass'),native=window.chrome?.webview;
    let edit=null,carry=0,last=0,previous;
    panel.addEventListener('wheel',e=>{
      const range=e.target.closest('input[type=range]');
      if(!range||range.disabled||range.id==='volume'||e.ctrlKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
      e.preventDefault();
      const now=performance.now();
      if(previous!==range||now-last>180||carry*e.deltaY<0)carry=0;
      last=now;previous=range;
      let ticks=Math.sign(e.deltaY);
      if(!e.deltaMode&&Math.abs(e.deltaY)<40){
        carry+=e.deltaY;ticks=Math.trunc(carry/40);carry-=ticks*40;
      }else carry=0;
      if(ticks)commit(range,range.valueAsNumber-ticks*(range.id==='seek'?5:Number(range.step)||1));
    },{passive:false});
    function bind(range,out){
      if(!range||!out)return;
      out.classList.add('editable');
      out.tabIndex=0;
      out.setAttribute('role','button');
      const open=e=>{
        e.preventDefault();e.stopPropagation();
        if(range.disabled||edit?.out===out)return;
        edit?.finish(true);
        const box=document.createElement('input');
        box.type='text';box.className='valueEdit';box.inputMode='decimal';box.maxLength=8;
        box.setAttribute('aria-label',range.getAttribute('aria-label')||range.id);
        const a=out.getBoundingClientRect(),b=panel.getBoundingClientRect(),zoom=b.width/panel.offsetWidth;
        const w=Math.max(46,a.width/zoom);
        box.style.width=w+'px';
        box.style.left=Math.max(4,Math.min(panel.offsetWidth-w-4,(a.left+a.width/2-b.left)/zoom-w/2))+'px';
        box.style.top=((a.top+a.height/2-b.top)/zoom-13)+'px';
        box.value=range.value;
        panel.append(box);
        const finish=save=>{
          if(edit?.box!==box)return;
          edit=null;
          const text=box.value.trim().replace(',','.');
          const value=Number(text);
          box.remove();
          if(save&&text&&Number.isFinite(value))commit(range,value);
          native?.postMessage({command:'numeric',active:false});
        };
        edit={box,out,finish};
        box.onkeydown=ev=>{
          ev.stopPropagation();
          if(ev.key==='Enter'||ev.key==='Escape'){ev.preventDefault();finish(ev.key==='Enter')}
        };
        box.onblur=()=>finish(true);
        native?.postMessage({command:'numeric',active:true});
        box.focus({preventScroll:true});box.select();
      };
      out.addEventListener('click',open);
      out.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')open(e)});
    }
    for(const [id,output] of Object.entries({step:'value',seekStep:'seekStepValue',cutoff:'hzValue',photoTint:'photoValue',volume:'volumeValue'})){
      bind($(id),$(output));
    }
    for(const input of document.querySelectorAll('.sliders input[type=range],#bands input[type=range]'))
      bind(input,input.parentElement.querySelector('output,span'));
    window.addEventListener('blur',()=>edit?.finish(true));
    window.addEventListener('resize',()=>edit?.finish(true));
    document.addEventListener('scroll',()=>edit?.finish(true),true);
    const guide=$('guideList');
    if(guide&&!native){
      const rows=[...guide.querySelectorAll(':scope > details')];
      let selected=rows.find(row=>row.open),frame,follow=false;
      function settle(){
        cancelAnimationFrame(frame);
        for(const row of rows){
          row.open=row===selected;
          row.removeAttribute('data-closing');
          row.style.removeProperty('height');
        }
      }
      settle();
      $('uiMotion').addEventListener('change',()=>{if(!$('uiMotion').checked)settle()});
      for(const name of ['wheel','touchstart','pointerdown'])
        guide.addEventListener(name,()=>{follow=false},{passive:true});
      for(const row of rows)row.querySelector('summary').addEventListener('click',e=>{
        if(e.target.closest('button,a,input'))return;
        e.preventDefault();
        cancelAnimationFrame(frame);
        selected=selected===row?null:row;
        if(!$('uiMotion').checked){settle();return}
        // Retarget from the current pixels, even halfway through another switch.
        const scroll=guide.scrollTop;
        const active=rows.filter(r=>r.open||r===selected);
        const sizes=active.map(r=>({r,from:r.getBoundingClientRect().height}));
        for(const r of active){
          r.style.removeProperty('height');
          r.toggleAttribute('data-closing',r!==selected);
          r.open=true;
        }
        let target=row.getBoundingClientRect().top-guide.getBoundingClientRect().top+scroll;
        for(const item of sizes){
          const r=item.r,box=r.getBoundingClientRect();
          item.to=r===selected?box.height:r.querySelector('summary').getBoundingClientRect().bottom-box.top;
          if(rows.indexOf(r)<rows.indexOf(row))target-=box.height-item.to;
        }
        const viewport=parseFloat(getComputedStyle(guide).maxHeight)||guide.clientHeight;
        const reveal=Math.min(viewport,sizes.find(t=>t.r===row).to);
        const end=Math.max(0,Math.min(target,Math.max(scroll,target+reveal-viewport)));
        const duration=335/(Number(panel.dataset.speed)||1);
        let start;
        follow=true;
        function draw(k){
          for(const {r,from,to} of sizes)r.style.height=(from+(to-from)*k)+'px';
          if(follow)guide.scrollTop=scroll+(end-scroll)*k;
        }
        function tick(time){
          start??=time;
          const t=Math.min(1,(time-start)/duration);
          draw(1-(1-t)**3*(1+2*t));
          if(t<1)frame=requestAnimationFrame(tick);
          else settle();
        }
        draw(0);
        frame=requestAnimationFrame(tick);
      });
    }
    if(!native)for(const d of document.querySelectorAll('details:not(.group,#islandEvents)')){
      const summary=d.querySelector(':scope > summary');
      if(!summary)continue;
      let transition,goal;
      if(d.parentElement===guide)continue;
      $('uiMotion')?.addEventListener('change',()=>{
        if(transition&&!$('uiMotion').checked)transition.finish();
      });
      summary.addEventListener('click',e=>{
        if(e.target.closest('button,a,input'))return;
        if(!panel.classList.contains('ui-motion')&&!transition)return;
        e.preventDefault();
        const from=d.getBoundingClientRect().height;
        goal=transition?!goal:!d.open;
        transition?.cancel();
        d.toggleAttribute('data-closing',!goal);
        d.open=goal;
        const to=d.offsetHeight;
        d.open=true;d.style.overflow='clip';
        const a=transition=d.animate([{height:from+'px'},{height:to+'px'}],
          {duration:255/(Number(panel.dataset.speed)||1),easing:'cubic-bezier(.22,.74,.24,1)',fill:'both'});
        a.finished.then(()=>{
          if(transition!==a)return;
          transition=null;d.open=goal;d.removeAttribute('data-closing');d.style.removeProperty('overflow');a.cancel();
          if(goal)summary.scrollIntoView({block:'nearest'});
        },()=>{});
      });
    }
  }
  return {install};
})();
