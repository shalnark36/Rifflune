// UI labels only. Theme keys, track metadata and text entered by the user
// stay in their original form, including when a song is called "Пауза".
globalThis.PulseLang=(()=>{
  const en={
    "Полоски волны":"Wave bars",
    "Блик под курсором":"Artwork glare on hover",
    "События":"Events",
    "Перемотка клавишами":"Seek shortcuts",
    "Назад":"Back",
    "Вперёд":"Forward",
    "Смена трека":"Track change",
    "Пауза и продолжение":"Pause and resume",
    "Добавление и удаление":"Add or remove track",
    "Перемотать назад":"Seek backward",
    "Перемотать вперёд":"Seek forward",
    "Шаг перемотки":"Seek interval",
    "1 с":"1 s","60 с":"60 s",
    "Фильтр выключен":"Filter off",

    "Для анимации фона включи её в разделе «Темы».":"Enable background animation in Themes to see these effects.",
    "Обложка и свет":"Artwork and light",
    "Живая обложка":"Live artwork",
    "Жидкий фон обложки":"Liquid artwork",
    "Подсветка от обложки":"Artwork lighting",
    "Плавная смена цвета":"Color transitions",
    "Фон в ритме музыки":"Audio reactive",
    "Логотип":"Logo",
    "Форма":"Shape",
    "Скруглённая":"Rounded",
    "Круг":"Circle",
    "Квадрат":"Square",
    "Цвет полосок":"Bar color",
    "Автоконтраст":"Auto contrast",
    "Белый":"White",
    "Чёрный":"Black",
    "Свой цвет":"Custom color",
    "Движение":"Movement",
    "Волна":"Wave",
    "Симметрия":"Mirror",
    "Пульс":"Pulse",
    "Без движения":"Still",
    "Толщина":"Thickness",
    "Преломление":"Refraction",
    "Блики":"Highlights",
    "Открой вкладку VK с музыкой и включи эффект ещё раз.":"Open the VK music tab and enable the effect again.",
    "Добавлено в мою музыку":"Added to my music",
    "Удалено из моей музыки":"Removed from my music",
    "Гц":"Hz",

    "Таймер трека":"Track timer",
    "Цвет по обложке": "Colors from artwork",
  "Обложка в активности": "Activity artwork",
  "Скрыть кнопки плеера": "Hide player buttons",
  "Показать кнопки плеера": "Show player buttons",
  "Трек с таймером": "Track with timer",
    "Настроить в Chrome":"Configure in Chrome",
    "Формат статуса":"Activity type","Играет":"Playing","Слушает":"Listening",
    "По обложке":"Adaptive",
    "Тест · только текст":"Test · text only",
    "Только текст на 60 секунд":"Text only for 60 seconds",
    "Только текст":"Text only",
    "Завершить тест":"End test",
    "Discord принял только текст":"Discord accepted text only",
    "Discord отклонил запрос. Проверь диагностику.":"Discord rejected the request. Check diagnostics.",
    "Тонировка":"Photo tint",
    "Клиент Discord принял трек":"Discord client accepted the track",
    "Эквалайзер": "Equalizer",
    "Громкость": "Volume",
    "Выключить или вернуть звук": "Mute or unmute",
    "Сброс": "Reset",
    "Бас": "Bass",
    "Вокал": "Vocals",
    "Рок": "Rock",
    "Ночь": "Night",
    "Открой Rifflune на вкладке с музыкой и включи эквалайзер там.": "Open Rifflune on the VK music tab and enable the equalizer there.",
    "Умная пауза · YouTube": "Smart pause · YouTube",
    "Подключить другой браузер": "Connect another browser",
    "YouTube воспроизводит видео": "YouTube video playing",
    "Ожидание YouTube · модуль Windows подключён": "Waiting for YouTube · Windows bridge connected",
    "Ожидание YouTube в Chrome": "Waiting for YouTube in Chrome",
    "Нужен доступ к YouTube. Открой настройки расширения и разреши доступ.": "Allow YouTube access in the extension settings.",
    "Подключить": "Connect",
    "Скопировать ID расширения": "Copy extension ID",
    "Нажми Ctrl+C": "Press Ctrl+C",
    "PowerShell запретил запуск?": "Scripts disabled in PowerShell?",
    "В основном Chrome включи умную паузу. Если модуль Windows не подключён, запусти discord/Discord.cmd с ID основного расширения.": "Enable Smart pause in the main Chrome profile. If the Windows bridge is disconnected, run discord/Discord.cmd with the main extension ID.",
    "Edge, Brave, Vivaldi, Opera и другие браузеры Chromium — в режиме разработчика загрузи распакованную папку youtube внутри расширения. Обнови вкладки YouTube.": "Edge, Brave, Vivaldi, Opera and other Chromium browsers \u2014 enable developer mode, load the youtube folder inside the extension and refresh YouTube tabs.",
    "Firefox — в about:debugging#/runtime/this-firefox загрузи временное дополнение youtube-firefox/manifest.json. После перезапуска повтори.": "Firefox \u2014 open about:debugging#/runtime/this-firefox and load youtube-firefox/manifest.json as a temporary add-on. Repeat after restarting Firefox.",
    "Передаётся только сигнал воспроизведения. Название и адрес видео остаются в браузере.": "Only a playback signal is shared. Video titles and URLs stay in the browser.",
    "Закрой Chrome после копирования ID. В папке расширения запусти discord/Discord.cmd от обычного пользователя и вставь ID расширения Chrome.": "Copy the ID below and close Chrome. Run discord/Discord.cmd from Rifflune as a regular user and paste this Chrome extension ID.",
    "Открой настольный Discord. Нажми «Создать приложение», задай имя Rifflune и скопируй Application ID из General Information.": "Open the Discord desktop app. Click Create app, name it Rifflune and copy the Application ID from General Information.",
    "Вставь числовой Application ID в поле выше, включи Rich Presence и запусти музыку в VK.": "Paste the numeric Application ID above, turn on Rich Presence and play music in VK.",
    "Проверь источник и содержимое файлов. Если доверяешь архиву, открой его свойства, выбери «Разблокировать», если доступно, и распакуй заново. Запусти обновлённый Discord.cmd.": "Check the source and contents of the files. If you trust the archive, open its properties, select Unblock if available and extract again. Run the updated Discord.cmd.",
    "Если ошибка осталась, открой PowerShell и выполни Get-ExecutionPolicy -List. Если сценарии запрещены политикой организации, обратись к администратору.": "If it still fails, open PowerShell and run Get-ExecutionPolicy -List. Contact your administrator if your organization blocks scripts.",

    "Настройки звука и рекламы": "Sound and ads",
    "Диагностика": "Diagnostics",
    "Закрыть": "Close",
    "Плеер": "Player",
    "Оформление": "Appearance",
    "Статистика":"Stats",
    "Личная статистика":"Listening stats",
    "Настройки статистики":"Stats settings",
    "Очистить статистику":"Clear stats",
    "Списки":"Rankings","Период":"Period","12 мес.":"12 mo.",
    "Время прослушивания":"Listening time","Треков":"Tracks","Исполнителей":"Artists",
    "Треки":"Tracks","Артисты":"Artists","Пропуски":"Skips","История":"History",
    "По часам":"By hour","По дням":"By day","По месяцам":"By month",
    "Не удалось создать PNG. Повтори попытку.":"Could not create the PNG. Try again.",
    "Открыть карточку":"Open card","Скачать ещё раз":"Download again",
    "Запись статистики выключена":"Tracking is off",
    "Звук и реклама": "Sound and ads",
    "Приглушает высокие частоты всей вкладки VK": "Reduce high frequencies across the VK tab",
    "Мягкий звук": "Soft sound",
    "Частота среза": "Cutoff frequency",
    "Шаг громкости": "Volume step",
    "Блокировать рекламу": "Block ads",
    "Режим разработчика": "Developer mode",
    "Проверить без добавления": "Test without adding a track",
    "Нажмите горячую клавишу и проверьте, появилась ли запись «Получена команда».": "Press a shortcut and look for “Command received” in the log.",
    "Скопировать": "Copy",
    "Скопировано": "Copied",
    "Очистить": "Clear",
    "Последние 100 событий хранятся до закрытия браузера. Выключение режима очищает журнал.": "The last 100 events are kept until you close Chrome. Turning off developer mode clears the log.",
    "Показывать на паузе": "Show while paused",
    "ID приложения Discord": "Discord application ID",
    "Создать приложение ↗": "Create app ↗",
    "Сохранить": "Save",
    "Своя активность": "Custom activity",
    "Название трека": "Track title",
    "Исполнитель": "Artist",
    "Фото или GIF с компьютера": "Choose a photo or GIF",
    "Убрать": "Remove",
    "Ссылка или ключ Discord": "Image URL or Discord asset key",
    "Обложка": "Cover art",
    "Ключ Discord или https://…/cover.gif": "Discord key or https://…/cover.gif",
    "Открыть Art Assets ↗": "Open Art Assets ↗",
    "Применить": "Apply",
    "Подстановки — {artist}, {album}, {title}": "Variables — {artist}, {album}, {title}",
    "Диагностика подключения": "Connection diagnostics",
    "Переподключить": "Reconnect",
    "Как подключить": "Setup guide",
    "Открой настольный Discord. Создай приложение Rifflune и скопируй Application ID из General Information.": "Open Discord on your desktop. Create a Rifflune app and copy the Application ID from General Information.",
    "Вставь ID и включи Rich Presence. В твоей активности появятся трек, исполнитель, обложка и время воспроизведения, если они доступны в VK.": "Paste the ID and enable Rich Presence. Your activity shows the song, artist, artwork and playback time when available from VK.",
    "Запусти discord/Discord.cmd из папки Rifflune и вставь этот ID расширения Chrome.": "Run discord/Discord.cmd from the Rifflune folder and enter this Chrome extension ID.",
    "Перемотка": "Seek",
    "Плавающий плеер": "Floating player",
    "Закрыть плавающий плеер": "Close floating player",
    "Включи музыку в VK": "Play a song in VK",
    "Предпросмотр": "Preview",
    "Ожидание трека": "Waiting for a track",
    "VK Музыка": "VK Music",
    "Предыдущий трек": "Previous track",
    "Пауза / воспроизведение": "Play / pause",
    "Воспроизвести": "Play",
    "Пауза": "Pause",
    "Следующий трек": "Next track",
    "Громче": "Volume up",
    "Тише": "Volume down",
    "Добавить / убрать трек": "Add / remove track",
    "В мою музыку · добавить или убрать": "Add to or remove from My Music",
    "Добавить в мою музыку или убрать трек": "Add to or remove from My Music",
    "Добавить в мою музыку": "Add to My Music",
    "Убрать из моей музыки": "Remove from My Music",
    "Сейчас играет": "Now playing",
    "На паузе": "Paused",
    "Горячие клавиши": "Keyboard shortcuts",
    "Назначить": "Assign",
    "День": "Day",
    "7 дней": "7 days",
    "30 дней": "30 days",
    "Год": "Year",
    "Время": "Time",
    "Запусков": "Plays",
    "Дней подряд": "Day streak",
    "Топ треков": "Top tracks",
    "Топ исполнителей": "Top artists",
    "Часто пропускаю": "Most skipped",
    "История · 100": "History · 100",
    "Сохранить карточку PNG": "Save stats as PNG",
    "Локальная статистика": "Local stats",
    "Очистить историю и итоги": "Clear history and stats",
    "Нажми ещё раз для удаления": "Click again to delete",
    "Нет ранних пропусков": "No early skips",
    "За этот период записей пока нет": "No plays in this period yet",
    "Без исполнителя": "Unknown artist",
    "Сегодня": "Today",
    "ВРЕМЯ ПРОСЛУШИВАНИЯ": "LISTENING TIME",
    "запусков": "plays",
    "Активность по часам": "Hourly activity",
    "Пик в": "Peak at",
    "Недавние треки": "Recent tracks",
    "Пока нет записей": "No plays yet",
    "Темы": "Themes",
    "Интерфейс": "Interface",
    "Цвет темы": "Theme color",
    "Вернуть исходный цвет": "Restore original color",
    "Сбросить": "Reset",
    "Анимация фона": "Animate background",
    "Фон окна": "Background",
    "Изображение или GIF": "Image or GIF",
    "Окно и стекло": "Window and glass",
    "Рамка окна": "Window border",
    "Размытие": "Blur",
    "Сила размытия": "Blur intensity",
    "Прозрачность": "Transparency",
    "Скругление": "Corner radius",
    "Анимации": "Animations",
    "Анимации интерфейса": "Interface animations",
    "Движение иконок": "Icon motion",
    "Движение обложки": "Cover motion",
    "Скорость меню": "Menu speed",
    "Скорость фона": "Scene speed",
    "Оптимизация при сворачивании": "Save power when minimized",
    "Мини-плеер": "Mini player",
    "Масштаб": "Scale",
    "Капсула Windows": "Windows island",
    "Показывать капсулу": "Show island",
    "Внизу экрана": "Bottom of screen",
    "Показ": "Duration",
    "Размер": "Size",
    "Показать пример": "Preview",
    "Выкл.": "Off",
    "Лагуна": "Lagoon",
    "Космос": "Space",
    "Закат": "Sunset",
    "Поток": "Flow",
    "Графит": "Graphite",
    "Туман": "Fog",
    "Снег": "Snow",
    "Океан": "Ocean",
    "Дождь": "Rain",
    "Сингулярность": "Singularity",
    "Пламя": "Flame",
    "Сакура": "Sakura",
    "Медуза": "Jellyfish",
    "Гроза": "Storm",
    "Ртуть": "Mercury",
    "Неоновый город": "Neon City",
    "Сияние": "Aurora",
    "Водный поток": "Water flow",
    "Северное сияние": "Northern lights",
    "Не удалось открыть сохранённый GIF. Выберите его заново.": "Could not load the saved GIF. Select it again.",
    "Выберите исправный GIF, PNG, JPEG или WebP до 20 МБ.": "Choose a valid GIF, PNG, JPEG or WebP up to 20 MB.",
    "Журнал пока пуст": "No events yet",
    "На паузе · показ выключен": "Paused · activity hidden",
    "Активность выключена": "Activity disabled",
    "Жду воспроизведения в VK": "Waiting for playback in VK",
    "Жду данные трека от VK": "Waiting for track details from VK",
    "Подключаюсь к Discord…": "Connecting to Discord…",
    "Discord принял активность": "Discord accepted your activity",
    "Подключи модуль Windows": "Connect the Windows module",
    "Запусти настольный Discord": "Start the Discord desktop app",
    "Discord не ответил": "Discord did not respond",
    "Discord отклонил запрос. Проверь Application ID.": "Discord rejected the request. Check the Application ID.",
    "Вставь числовой Application ID из Discord": "Enter your numeric Discord application ID",
    "ID сохранён · активность выключена": "ID saved · activity disabled",
    "Нужна прямая HTTPS-ссылка или ключ картинки Discord.": "Enter a direct HTTPS link or a Discord asset key.",
    "Сохранено": "Saved",
    "Своя обложка сохранена": "Custom cover saved",
    "Используется обложка VK": "Using VK cover art",
    "Выключено": "Off",
    "Жду музыку": "Waiting for music",
    "Жду сведения от VK": "Waiting for details from VK",
    "Подключение": "Connecting",
    "Активность принята": "Activity accepted",
    "Нет ответа": "No response",
    "Запрос отклонён": "Request rejected",
    "Модуль недоступен": "Module unavailable",
    "Нет соединения": "Offline",
    "Подключений пока нет": "No connections yet",
    "Не удалось сохранить данные. Проверь свободное место в Chrome.": "Could not save stats. Check available storage in Chrome.",
    "Открой Rifflune на вкладке VK с музыкой и повтори. Проверь разрешение Chrome на захват звука вкладки.": "Open Rifflune on the VK music tab and try again. Check Chrome tab capture permissions.",
    "Открой вкладку VK с музыкой и повтори сочетание": "Open the VK music tab and press the shortcut again",
    "Проверь модуль Windows версии 4.5.0": "Check the Rifflune 4.5.0 Windows module",
    "Ошибка WebView2. Проверь модуль Windows 4.5.0 и Microsoft Edge WebView2 Runtime.": "WebView2 error. Check the Windows module 4.5.0 and Microsoft Edge WebView2 Runtime.",
    "Rifflune · Обложка Discord": "Rifflune · Discord cover",
    "Обложка активности": "Activity cover",
    "Выбрать фото или GIF": "Choose a photo or GIF",
    "Выбрать другой файл": "Choose another file",
    "PNG, JPEG, GIF или WebP до 10 МБ": "PNG, JPEG, GIF or WebP up to 10 MB",
    "Оригинал с метаданными будет доступен всем по ссылке Catbox. Удаление обложки из Rifflune не удалит файл с хостинга.": "Anyone with the Catbox link can access the original file and its metadata. Removing the cover from Rifflune leaves the file on Catbox.",
    "Опубликовать на Catbox и применить": "Publish to Catbox and apply",
    "Применить без повторной публикации": "Apply without uploading again",
    "Ссылка на изображение": "Image link",
    "Вернуть прежнюю обложку": "Restore previous cover",
    "Выбери непустой файл до 10 МБ.": "Choose a nonempty file up to 10 MB.",
    "Этот файл уже опубликован. Можно использовать сохранённую ссылку.": "Already uploaded. You can reuse the saved link.",
    "Предпросмотр на компьютере. Файл ещё не отправлен.": "Local preview. No file has been sent.",
    "Не удалось прочитать файл. Выбери PNG, JPEG, GIF или WebP.": "Could not read the file. Choose PNG, JPEG, GIF or WebP.",
    "Обложка сохранена. Включи Discord Rich Presence в Rifflune.": "Cover saved. Enable Discord Rich Presence in Rifflune.",
    "Обложка сохранена для Discord. Доступность файла в Chrome проверяется отдельно.": "Cover saved for Discord. Checking the link in Chrome…",
    "Обложка сохранена. Проверь активность во время воспроизведения.": "Cover saved. Check your activity during playback.",
    "Ссылка сохранена для Discord. Chrome не открыл файл с Catbox. Если в Discord обложки тоже нет, верни прежнюю или укажи другую ссылку.": "Link saved for Discord. Chrome could not open the Catbox file. If Discord also fails to display it, restore the previous cover or use another link.",
    "Обложка уже изменена в другом окне.": "Cover already changed in another window.",
    "Прежняя обложка восстановлена. Файл остался на Catbox.": "Previous cover restored. The file remains on Catbox.",
    "Файл уже опубликован на Catbox. Повторный выбор этого файла не требует новой загрузки.": "Already published on Catbox. Selecting this file again reuses its link.",
    "Не удалось вернуть обложку. Повтори попытку.": "Could not restore the cover. Try again.",
    "Доступ не предоставлен. Файл остался на компьютере.": "Permission denied. The file stays on your computer.",
    "Отправляю файл на Catbox…": "Uploading to Catbox…",
    "Ссылка доступна всем, у кого она есть. Смена обложки не удаляет файл с Catbox.": "Anyone with the link can access the file. Changing the cover leaves it on Catbox.",
    "Catbox не ответил за минуту. Статус публикации неизвестен.": "Catbox did not respond within a minute. Upload status unknown."
  };
  const terms={
    'Получена команда':'Command received','Клавиша не назначена':'No shortcut assigned','Проверка без добавления':'Test without adding',
    'Диагностика включена':'Diagnostics enabled','Панель':'Panel','вкладок VK':'VK tabs','выполнение скрипта':'script execution',
    'Быстрый повтор пропущен':'Ignored rapid repeat','звук':'audible','активная':'active','фоновая':'background',
    'нет ответа':'no response','нет подтверждения RPC':'no RPC confirmation','попытка':'attempt','код':'code',
    'трек':'track','аудио':'audio','панелей':'panels','есть':'yes','нет':'no','открытых shadow DOM':'open shadow roots',
    'Областей':'Areas','Методы':'Methods','не найдены':'not found','Добавить на странице':'Add controls on page',
    'Разметка':'Markup','строк':'rows','совпадение':'match','по состоянию или названию':'by state or title',
    'подходящих':'matching','нет однозначного совпадения':'ambiguous match','кнопок':'buttons','убрать':'remove','добавить':'add',
    'Доступно удаление из медиатеки':'Can remove from library','VK показывает, что запись уже добавлена':'VK reports the track is already saved',
    'Кнопка доступна':'Button available','Резервный метод':'Fallback method','Проверьте после наведения или через меню':'Try hovering or opening the menu',
    'Неоднозначные кнопки':'Ambiguous controls','После проверки':'After check','строка':'row','кнопка':'button',
    'Открываю меню':'Opening menu','Меню не найдено':'Menu not found','Найден пункт добавления':'Add action found',
    'Трек сменился':'Track changed','Кнопка недоступна':'Button unavailable','Кнопка изменилась':'Button changed',
    'Уже добавлено, обратное действие не определено':'Already saved, removal unavailable','Убираю из медиатеки':'Removing from library',
    'Нажимаю добавить':'Clicking Add','Трек изменился после клика':'Track changed after click',
    'VK подтвердил удаление из медиатеки':'VK confirmed removal','VK подтвердил добавление':'VK confirmed addition',
    'Смена состояния не подтверждена':'Change not confirmed','Нет однозначной кнопки':'No unique button',
    'Не найдена кнопка удаления из медиатеки':'Remove button not found','Плеер отклонил действие':'Player rejected action',
    'Плеер подтвердил добавление':'Player confirmed addition','Ответ плеера без подтверждения':'Player replied without confirmation',
    'Кнопка добавления не найдена':'Add button not found','строка трека':'track row','исполнитель и название':'artist and title',
    'управление плеером':'player controls','панель плеера':'player panel','Плеер':'Player','Исключение':'Exception',
    'Команда':'Command','Проверка':'Test','Вкладка закрыта':'Tab closed','Нет доступа к вкладке':'Tab access denied',
    'Фоновая задача':'Background task','Фоновый скрипт':'Background script','Ошибка задачи':'Task error','Ошибка скрипта':'Script error',
    'включён':'on','выключен':'off','Мягкий звук':'Soft sound','ошибка переключения':'toggle failed'
  };
  const diagnostics=new RegExp(Object.keys(terms).sort((a,b)=>b.length-a.length).join('|'),'g');
  const log=line=>language==='ru'?line:line.replace(/повтор через (\d+) с/g,'retry in $1 s').replace(diagnostics,k=>terms[k]);
  let language='ru';
  const bindings=new Map();
  function t(value){
    if(language!=='en'||!value)return value;
    if(Object.hasOwn(en,value))return en[value];
    return value.replace(/^(\d+) Гц$/,'$1 Hz').replace(/^(\d+) с$/,'$1 s')
      .replace(/ КБ$/,' KB').replace('Catbox вернул HTTP ','Catbox returned HTTP ')
      .replace('Подожди перед повтором.','Wait before retrying.')
      .replace('Проверь доступ к сервису.','Check your connection to Catbox.')
      .replace('Catbox не вернул прямую ссылку.','Catbox did not return a direct URL.')
      .replace('Ошибка на этапе «','Error during “').replace('». ','”. ')
      .replace('доступ к Catbox','Catbox access').replace('соединение с Catbox','Catbox connection')
      .replace('сохранение в Chrome','saving to Chrome').replace('Неверная ссылка Catbox','Invalid Catbox URL');
  }
  function display(el,key,ru){
    const value=typeof ru==='function'?ru():t(ru);
    if(key)el.setAttribute(key,value);
    else el.textContent=value;
  }
  // Update text nodes, never replace a label's nested input or change a form value.
  function label(el,ru,key=''){
    if(!bindings.has(el))bindings.set(el,new Map());
    bindings.get(el).set(key,ru);
    display(el,key,ru);
  }
  function staticLabels(){
    const walker=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){
      const node=walker.currentNode,raw=node.data,phrase=raw.trim();
      if(Object.hasOwn(en,phrase))label(node,()=>raw.replace(phrase,t(phrase)));
    }
    for(const key of ['title','aria-label','placeholder']){
      for(const el of document.querySelectorAll('['+key+']')){
        const value=el.getAttribute(key);
        if(Object.hasOwn(en,value))label(el,value,key);
      }
    }
  }
  const button=document.getElementById('languageButton');
  function set(code){
    language=code==='en'?'en':'ru';
    document.documentElement.lang=language;
    for(const [el,fields] of bindings){
      if(!el.isConnected){bindings.delete(el);continue}
      for(const [key,ru] of fields)display(el,key,ru);
    }
    if(button){
      button.title=language==='en'?'Switch to Russian':'Переключить на английский';
      button.setAttribute('aria-label',button.title);
    }
    document.dispatchEvent(new Event('pulse-language'));
  }
  staticLabels();
  async function connect(){
    let changed=false;
    PulseContext.watch((changes,area)=>{
      if(area==='local'&&changes.language){
        changed=true;
        const code=changes.language.newValue||'ru';
        if(code!==language)set(code);
      }
    });
    const data=await PulseContext.local.get({language:'ru'});
    if(!changed)set(data.language);
    if(button)button.onclick=async()=>{
      const next=language==='ru'?'en':'ru';
      set(next);
      try{await PulseContext.local.set({language:next})}
      catch{set((await PulseContext.local.get({language:'ru'})).language)}
    };
  }
  return {get code(){return language},t,set,label,connect,log};
})();
