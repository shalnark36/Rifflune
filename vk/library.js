// Shared by the VK observer and the injected command. Never retain a row across songs.
(()=>{
  const slot=Symbol.for('vk-pulse.library');
  const safe=f=>{try{return f()}catch{}};
  const get=(p,k)=>safe(()=>typeof p?.[k]==='function'?p[k]():p?.[k]);
  function decode(s){
    return String(s??'').replace(/&amp;/g,'&').replace(/&#(x[\da-f]+|\d+);/gi,(m,n)=>{
      const v=parseInt(n.replace(/^x/i,''),/^x/i.test(n)?16:10);
      return v>=32&&v<=0x10ffff&&(v<0xd800||v>0xdfff)?String.fromCodePoint(v):m;
    }).replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
  }
  const norm=s=>decode(s).toLowerCase().replace(/[‐‑–—]/g,'-');
  const full=value=>String(value??'').match(/^(?:audio)?(-?\d{1,15}_\d{1,15})(?:_|$)/)?.[1]||'';
  function identify(a){
    if(!a)return '';
    return Array.isArray(a)?full(a[1]+'_'+a[0]):full(a.fullId)||full(a.full_id)||full(a.id)||
      full((a.owner_id??a.ownerId)+'_'+(a.id??a.audio_id??a.audioId));
  }
  function current(){
    const primary=safe(()=>window.getAudioPlayer?.()),other=window.ap;
    const meta=navigator.mediaSession?.metadata;
    const audio=p=>get(p,'getCurrentAudio')||p?._currentAudio;
    let p=primary||other,a=audio(p);
    if(other&&other!==p){
      const alt=audio(other);
      const match=item=>meta?.title&&norm(item?.title||item?.[3])===norm(meta.title);
      if(alt&&(!a||get(other,'isPlaying')&&!get(p,'isPlaying')||!match(a)&&match(alt))){
        p=other;a=alt;
      }
    }
    const title=decode(a?.title||a?.[3]||meta?.title),artist=decode(a?.artist||a?.[4]||meta?.artist);
    const id=identify(a),key=id||JSON.stringify([title,artist].map(v=>Array.from(v).slice(0,120).join('')));
    return {p,a,id,key,title,artist};
  }
  const rowSel='.audio_row,[data-testid="audio_row"],[data-testid="music_track"],[data-testid="audio_track"],[class*="AudioRow__root"],[class*="AudioTrackRow__root"],[data-full-id],[data-audio-id],[data-track-id],[data-audio^="["],[data-audio^="{"],[id^="audio-"][id*="_"]';
  const playerSel='.top_audio_player,.audio_page_player,.audio_layer_player,[class*="AudioPlayer" i],[class*="MusicPlayer" i],[class*="audio_player" i],[data-testid*="player" i]';
  const addSel='.audio_row__action_add,._audio_row__action_add,.top_audio_player_add,.audio_page_player_ctrl_add,.audio_page_player_add,.audio_layer_player_add,.top_audio_player_btn_add,[data-testid="audio_player_add"],[data-testid="music_player_add"]';
  const activeSel='.audio_row__current,.audio_row__playing,.playing,.current,._audio_row_current,[aria-current=true],[data-playing=true]';
  const plus='svg.vkuiIcon--add_24,svg.vkuiIcon--add_20,svg path[d="M13 11h6.5a1 1 0 0 1 0 2H13v6.5a1 1 0 0 1-2 0V13H4.5a1 1 0 0 1 0-2H11V4.5a1 1 0 0 1 2 0z"]';
  const check='svg.vkuiIcon--done_outline_24,svg.vkuiIcon--done_outline_20,svg.vkuiIcon--done_24,svg.vkuiIcon--check_circle_on_24,svg.vkuiIcon--check_24';
  const reject=/плейлист|playlist|создать|create|очеред|queue|друга|подпис|альбом|album|истори|загрузить|upload|навсегда|permanent|delete forever/i;
  const add=/добавить (?:эту |этот )?(?:трек |песню |аудиозапись )?в (?:мою музыку|мои аудиозаписи|коллекцию|медиатеку|свою музыку|библиотеку)|add to (?:my music|library)|сохранить в мою музыку|восстановить аудиозапись/i;
  const remove=/(?:удалить|убрать) (?:трек |аудиозапись |песню )?из (?:моей музыки|моих аудиозаписей|коллекции|медиатеки)|remove from (?:my music|library)|уже в моей музыке/i;
  const hint=b=>decode([b.ariaLabel,b.title,b.dataset.title,b.dataset.tooltipText,b.textContent?.slice(0,110)].join(' '));
  const all=(root,sel)=>[...root.querySelectorAll(sel)];
  function rowId(el){
    const d=el.dataset;
    const direct=full(d.fullId)||full(d.audioId)||full(d.trackId)||full(d.id)||full(el.id);
    if(direct)return direct;
    if(d.audio?.startsWith('[')||d.audio?.startsWith('{'))return safe(()=>identify(JSON.parse(d.audio)))||'';
    return full((d.ownerId??d.audioOwnerId)+'_'+(d.audioId??d.trackId));
  }
  function apiValue({p,a}){
    for(const k of ['isCurrentAudioAdded','isCurrentTrackAdded']){
      const value=get(p,k);
      if(typeof value==='boolean')return value;
    }
    const flag=a?.isAdded??a?.is_added;
    return [true,false,1,0].includes(flag)?!!flag:null;
  }
  function buttonValue(btn,strict=false){
    if(!btn?.isConnected||btn.closest('[hidden],[inert],[aria-hidden=true]'))return null;
    const text=hint(btn);
    if(reject.test(text))return null;
    if(remove.test(text))return true;
    if(add.test(text))return false;
    if(strict)return null;
    const done=!!btn.querySelector(check),available=!!btn.querySelector(plus);
    if(!btn.matches(addSel)&&!done&&!available)return null;
    if(text&&!/убрать|удалить|remove|добав|сохранить|моей музыке|save|added|library|music|audio|track|done|add|^\+$|^plus$/i.test(text))return null;
    if(btn.matches('[aria-pressed=true],[data-added=true],.added,.audio_row__action_added,.audio_row__action_add_active,.top_audio_player_added,.audio_page_player_added,.audio_row__action_add.active'))return true;
    if(done!==available)return done;
    return btn.matches(addSel)?false:null;
  }
  // A playlist and its queue can render the same song twice, updating one copy first.
  let touched;
  function mark(btn,track){
    touched={key:track.key,btn,row:btn.closest(rowSel),at:Date.now()};
  }
  document.addEventListener('click',event=>{
    const button=event.target?.closest?.('button,[role=button],a[tabindex],'+addSel);
    if(button&&buttonValue(button)!==null)mark(button,current());
  },true);
  function inspect(t,deep=false){
    if(touched&&(touched.key!==t.key||Date.now()-touched.at>30000))touched=null;
    const scopes=[document];
    if(deep)for(const root of scopes)for(const el of all(root,'*'))if(el.shadowRoot)scopes.push(el.shadowRoot);
    const query=sel=>scopes.flatMap(root=>all(root,sel));
    const title=norm(t.title),artist=norm(t.artist);
    const scoped=t.id?rowSel+',[data-id="'+t.id+'"],[id="audio'+t.id+'"]':rowSel;
    const matches=box=>{
      if(!title||!artist)return false;
      const text=norm(box.textContent);
      if(text.length>800||!text.includes(title)||!text.includes(artist))return false;
      const name=box.querySelector('.audio_row__title_inner,.audio_row__title,[data-testid="audio_title"],[data-testid="track_title"]');
      if(name)return norm(name.textContent)===title;
      return [...box.querySelectorAll('span,a,strong,div')].some(n=>norm(n.textContent)===title)||
        [artist+title,title+artist,artist+' '+title,title+' '+artist].includes(text);
    };
    const exact=[],fallback=[];
    for(const row of query(scoped)){
      const id=rowId(row);
      if(id&&t.id){if(id===t.id)exact.push(row);continue}
      const partial=row.dataset.trackId||row.dataset.audioId;
      if(t.id&&/^\d+$/.test(partial)&&partial!==t.id.split('_')[1])continue;
      if(row.querySelector(scoped))continue;
      if(matches(row)||row.matches(activeSel)&&title&&norm(row.textContent).includes(title))fallback.push(row);
    }
    const rows=exact.length?exact:fallback;
    if(deep&&!rows.length&&title&&artist){
      const loose=query('[role="row"],[role="listitem"],[role="option"],[data-testid*="track" i],.vkuiSimpleCell,.vkuiCell');
      for(const row of loose){
        if(!row.closest(scoped)&&!row.querySelector(scoped)&&matches(row))rows.push(row);
      }
    }
    const visible=b=>b.getClientRects().length>0;
    rows.sort((a,b)=>Number(b.matches(activeSel))-Number(a.matches(activeSel))||Number(visible(b))-Number(visible(a)));
    const candidates=[],seen=new Set(),groups=new Set(rows);
    function consider(btn,rank,reason){
      if(!btn||seen.has(btn)||btn.matches('html,body,header,nav,main')||btn.closest('video,[class*="VideoPlayer" i]'))return;
      const value=buttonValue(btn);
      if(value===null)return;
      seen.add(btn);
      const disabled=btn.matches('[disabled],[aria-disabled=true]');
      const recent=touched&&(touched.btn===btn||touched.row?.contains(btn));
      const score=rank+(recent?44:0)+(visible(btn)?3:0)+(disabled?-3:0)+(add.test(hint(btn))||remove.test(hint(btn))?2:0);
      candidates.push({btn,score,value,reason,disabled});
    }
    const buttons='button,[role=button],a[tabindex],[tabindex="0"],[data-action],[onclick],'+addSel;
    const selector=plus+','+check+','+addSel+',[aria-label*="музык"],[title*="музык"],[aria-label*="music" i],[title*="music" i],[aria-label*="library" i]';
    for(const node of query(selector)){
      const svg=node.closest('svg');
      const btn=(svg||node).closest(buttons)||svg?.parentElement;
      if(!btn||seen.has(btn))continue;
      const row=btn.closest(scoped);
      if(row){
        if(!rows.includes(row))continue;
        consider(btn,(exact.length?80:50)+(row.matches(activeSel)?10:0),'строка трека');
        continue;
      }
      for(let box=btn.parentElement,k=0;box&&box!==document.body&&k<9;k++,box=box.parentElement||box.getRootNode()?.host){
        if(box.querySelector(scoped)||box.querySelectorAll('button,[role=button]').length>34)break;
        const player=box.matches(playerSel)||box.querySelector('.vkuiIcon--next_24,.vkuiIcon--next_28,.vkuiIcon--skip_forward_24,[aria-label*="следующий трек" i],[aria-label*="next track" i]')&&
          box.querySelector('.vkuiIcon--play_24,.vkuiIcon--pause_24,.vkuiIcon--prev_24,.vkuiIcon--play_28,.vkuiIcon--pause_28,[aria-label*="пауза" i]');
        const named=matches(box);
        if(named||player){
          if(!named&&box.querySelector('[data-testid="audio_title"],.top_audio_player_title,.audio_row__title')&&!norm(box.textContent).includes(title))break;
          if(!named&&!btn.matches(addSel)&&!add.test(hint(btn))&&!remove.test(hint(btn))&&
            !box.querySelector('.vkuiIcon--next_24,.vkuiIcon--next_28,.vkuiIcon--skip_forward_24,[aria-label*="следующий трек" i],[aria-label*="next track" i]'))continue;
          if(!player&&box.querySelectorAll(plus+','+check).length>2)break;
          groups.add(box);consider(btn,named?(player?75:60):35,named?'исполнитель и название':'управление плеером');break;
        }
        if(box.matches('nav,aside,main,header,footer'))break;
      }
    }
    for(const row of rows)for(const b of all(row,buttons)){
      if(!seen.has(b)&&(!b.closest(scoped)||b.closest(scoped)===row)&&buttonValue(b,true)!==null)consider(b,exact.length?80:50,'строка трека');
    }
    const sorted=candidates.sort((a,b)=>b.score-a.score);
    const top=sorted[0];
    const conflict=top&&sorted.some(c=>c.score===top.score&&c.value!==top.value);
    const api=apiValue(t);
    const choice=conflict?sorted.find(c=>c.score===top.score&&c.value===api):top;
    const same=choice&&sorted.find(c=>!c.disabled&&c.value===choice.value);
    const value=choice?.value??api??(rows.some(r=>r.matches('.audio_row__added,[data-added=true]'))?true:null);
    return {value,choice:same,groups,rows,conflict:!!conflict&&!choice,count:sorted.length,query};
  }
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  async function toggle(probe,expected,trace){
    const t=current(),same=()=>current().key===t.key;
    if(!t.title&&!t.id)return 'missing';
    if(expected&&expected!==t.key){trace('Трек сменился');return 'no-add'}
    let state=inspect(t);
    if(!state.choice)state=inspect(t,true);
    const report=()=>trace('Строк '+state.rows.length+' · кнопок '+state.count+' · '+(state.choice?.reason||'нет однозначного совпадения'));
    report();
    if(probe)return 'probe';
    if(!state.choice){
      for(const row of [...state.groups].slice(0,4))for(const type of ['mouseover','mouseenter','mousemove']){
        row.dispatchEvent(new MouseEvent(type,{bubbles:type!=='mouseenter',view:window}));
      }
      for(let i=0;i<5&&!state.choice;i++){
        await wait(85);if(!same())return 'no-add';
        state=inspect(t,i===4);
      }
    }
    let choice=state.choice;
    if(!choice&&!state.conflict&&state.rows.length){
      const row=state.rows[0];
      const menu=all(row,'button,[role=button],.audio_row__action_more').find(b=>/ещё|еще|действия|more actions/i.test(hint(b))||b.matches('.audio_row__action_more'));
      if(menu&&same()){
        const items=()=>state.query('[role=menuitem],.ui_actions_menu_item,[role=menu] button,.vkuiActionSheetItem').filter(b=>b.getClientRects().length);
        const old=new Set(items());
        menu.click();
        for(let i=0;i<8;i++){
          await wait(75);
          if(!same())break;
          const btn=items().find(b=>!old.has(b)&&buttonValue(b,true)!==null);
          if(btn){choice={btn,value:buttonValue(btn,true),reason:'меню'};break}
        }
        if(!choice&&menu.ariaExpanded==='true')menu.click();
      }
    }
    if(!same()||state.conflict)return 'no-add';
    const removing=choice?.value??state.value;
    if(choice){
      if(buttonValue(choice.btn)!==removing||choice.btn.matches('[disabled],[aria-disabled=true]'))return 'no-add';
      trace(choice.reason);mark(choice.btn,t);choice.btn.click();
    }else{
      const names=removing?['removeCurrentAudioFromMyMusic','removeCurrentTrackFromLibrary']:
        ['addCurrentAudioToMyMusic','addCurrentTrackToLibrary','addCurrentAudio','addCurrentTrack'];
      const method=names.find(k=>typeof t.p?.[k]==='function'&&!t.p[k].length)||
        (!removing&&['addAudioToMyMusic','addTrackToLibrary'].find(k=>typeof t.p?.[k]==='function'&&t.p[k].length===1));
      if(!t.id||!method||!t.a)return 'no-add';
      trace('Плеер · '+method);
      const result=await Promise.race([Promise.resolve(method.startsWith('addCurrent')||method.startsWith('removeCurrent')?t.p[method]():t.p[method](t.a)),wait(3500)]);
      if(result===false||result?.error)return 'failed';
    }
    for(let i=0;i<14;i++){
      await wait(i<4?70:160);
      if(!same()){trace('Трек изменился после клика');return 'unconfirmed'}
      const next=inspect(current(),i===12);
      if(!next.conflict&&next.value===!removing){
        document.dispatchEvent(new Event('vkpulse:request'));
        return removing?'removed':'added';
      }
    }
    return 'unconfirmed';
  }
  window[slot]={current,inspect,toggle,decode};
})();
