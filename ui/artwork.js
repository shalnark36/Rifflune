(()=>{
  PulseLang.connect();
  const $=id=>document.getElementById(id);
  const picker=$('file'),image=$('preview'),publish=$('publish'),choose=$('choose'),status=$('status'),link=$('link');
  const hostLink=/^https:\/\/files\.catbox\.moe\/[a-z0-9_-]+\.(gif|jpe?g|png|webp)$/i;
  const undo=$('undo');
  let file=null,local='',busy=false,digest='',saved='',previous='',previousCustom=false;
  async function fingerprint(blob){
    const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
    return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
  }
  PulseContext.local.get({theme:'Лагуна',themeColors:{}}).then(s=>{
    const hex=s.themeColors?.[s.theme];
    if(/^#[\da-f]{6}$/i.test(hex))document.documentElement.style.setProperty('--accent',hex);
  });
  const button=()=>{
    publish.disabled=busy||!file;
    choose.disabled=busy||!!saved;
    $('done').disabled=busy;
    PulseLang.label(publish,link.value?'Применить без повторной публикации':'Опубликовать на Catbox и применить');
  };
  $('done').onclick=()=>window.close();
  choose.onclick=()=>picker.click();
  link.onclick=()=>link.select();
  picker.onchange=async()=>{
    const selected=picker.files[0];
    if(!selected||busy)return;
    picker.value='';
    PulseLang.label($('privacy'),'Оригинал с метаданными будет доступен всем по ссылке Catbox. Удаление обложки из Rifflune не удалит файл с хостинга.');
    if(local)URL.revokeObjectURL(local);
    image.hidden=link.hidden=true;
    link.value='';digest='';file=null;
    PulseLang.label($('label'),'Выбрать фото или GIF');
    PulseLang.label($('info'),'PNG, JPEG, GIF или WebP до 10 МБ');
    button();
    if(!selected.size||selected.size>10485760){PulseLang.label(status,'Выбери непустой файл до 10 МБ.');return}
    busy=true;button();
    try{
      const head=new Uint8Array(await selected.slice(0,12).arrayBuffer());
      const magic=String.fromCharCode(...head);
      const type=/^GIF8[79]a/.test(magic)?'gif':magic.startsWith('\x89PNG\r\n\x1a\n')?'png':
        magic.startsWith('\xff\xd8\xff')?'jpeg':magic.startsWith('RIFF')&&magic.slice(8)==='WEBP'?'webp':'';
      if(!type)throw Error();
      const blob=selected.slice(0,selected.size,'image/'+type);
      local=URL.createObjectURL(blob);image.src=local;
      await image.decode();
      if(!image.naturalWidth||!image.naturalHeight)throw Error();
      digest=await fingerprint(blob);
      const {rpcLastUpload}=await PulseContext.local.get('rpcLastUpload');
      const reuse=rpcLastUpload?.digest===digest&&hostLink.test(rpcLastUpload?.url);
      if(reuse){link.value=rpcLastUpload.url;link.hidden=false}
      image.hidden=false;file=blob;
      PulseLang.label($('info'),type.toUpperCase()+' · '+image.naturalWidth+' × '+image.naturalHeight+' · '+Math.ceil(file.size/1024)+' КБ');
      PulseLang.label($('label'),'Выбрать другой файл');
      PulseLang.label(status,reuse?'Этот файл уже опубликован. Можно использовать сохранённую ссылку.':'Предпросмотр на компьютере. Файл ещё не отправлен.');
    }catch{PulseLang.label(status,'Не удалось прочитать файл. Выбери PNG, JPEG, GIF или WebP.')}
    finally{busy=false;button()}
  };
  // Only Discord can confirm displaying an external asset. Local CDN access is optional.
  function showResult(rpcEnabled){
    if(!rpcEnabled){PulseLang.label(status,'Обложка сохранена. Включи Discord Rich Presence в Rifflune.');return}
    PulseLang.label(status,'Обложка сохранена для Discord. Доступность файла в Chrome проверяется отдельно.');
    const target=saved;
    const probe=new Image();
    let finished=false;
    const finish=ok=>{
      if(finished||saved!==target)return;
      finished=true;clearTimeout(timer);
      PulseLang.label(status,ok?'Обложка сохранена. Проверь активность во время воспроизведения.':
        'Ссылка сохранена для Discord. Chrome не открыл файл с Catbox. Если в Discord обложки тоже нет, верни прежнюю или укажи другую ссылку.');
    };
    const timer=setTimeout(()=>finish(false),12000);
    probe.referrerPolicy='no-referrer';
    probe.onload=()=>finish(true);
    probe.onerror=()=>finish(false);
    probe.src=target;
  }
  undo.onclick=async()=>{
    undo.disabled=true;
    try{
      const current=await PulseContext.local.get('rpcImage');
      if(current.rpcImage!==saved){PulseLang.label(status,'Обложка уже изменена в другом окне.');return}
      await PulseContext.local.set({rpcImage:previous,rpcCustom:previousCustom});
      saved='';undo.hidden=true;choose.disabled=false;
      PulseLang.label(status,'Прежняя обложка восстановлена. Файл остался на Catbox.');
      publish.hidden=false;
      PulseLang.label($('privacy'),'Файл уже опубликован на Catbox. Повторный выбор этого файла не требует новой загрузки.');
      button();
      PulseLang.label($('label'),'Выбрать другой файл');
    }catch{PulseLang.label(status,'Не удалось вернуть обложку. Повтори попытку.')}
    finally{undo.disabled=false}
  };
  publish.onclick=async()=>{
    if(!file||busy)return;
    busy=true;button();
    let stage='доступ к Catbox';
    try{
      if(!link.value){
        const allowed=await PulseContext.call(()=>chrome.permissions.request({origins:['https://catbox.moe/*']}));
        if(!allowed){PulseLang.label(status,'Доступ не предоставлен. Файл остался на компьютере.');return}
        stage='соединение с Catbox';
        PulseLang.label(status,'Отправляю файл на Catbox…');
        const data=new FormData();
        data.append('reqtype','fileupload');
        data.append('fileToUpload',file,'cover.'+file.type.split('/')[1].replace('jpeg','jpg'));
        const response=await fetch('https://catbox.moe/user/api.php',{method:'POST',body:data,credentials:'omit',
          referrerPolicy:'no-referrer',signal:AbortSignal.timeout(60000)});
        const address=(await response.text()).trim();
        if(!response.ok){PulseLang.label(status,'Catbox вернул HTTP '+response.status+'. '+(response.status===429?'Подожди перед повтором.':'Проверь доступ к сервису.'));return}
        if(!hostLink.test(address)||address.length>512){
          PulseLang.label(status,'Catbox не вернул прямую ссылку. '+address.replace(/<[^>]*>/g,'').slice(0,96));return;
        }
        link.value=address;link.hidden=false;
      }
      stage='сохранение в Chrome';
      const prefs=await PulseContext.local.get({rpcImage:'',rpcCustom:null,rpcText:'',rpcEnabled:false});
      previous=prefs.rpcImage;previousCustom=prefs.rpcCustom??!!prefs.rpcText;
      const address=link.value;
      if(!hostLink.test(address)||address.length>512)throw Error('Неверная ссылка Catbox');
      await PulseContext.local.set({rpcImage:address,rpcCustom:true,rpcLastUpload:{digest,url:address}});
      saved=address;
      if(previous===saved&&prefs.rpcEnabled)PulseContext.message({type:'rpc-retry'});
      undo.hidden=previous===saved&&previousCustom;
      PulseLang.label($('privacy'),'Ссылка доступна всем, у кого она есть. Смена обложки не удаляет файл с Catbox.');
      publish.hidden=true;
      showResult(prefs.rpcEnabled);
    }catch(e){PulseLang.label(status,e.name==='TimeoutError'?'Catbox не ответил за минуту. Статус публикации неизвестен.':'Ошибка на этапе «'+stage+'». '+(e.message||'').slice(0,100))}
    finally{busy=false;button();if(publish.hidden)choose.disabled=true}
  };
})();
