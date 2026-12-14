(() => {
  const byId = id => document.getElementById(id);
  const canvas = byId('canvas');
  const status = byId('status');
  const gameStatus = byId('game-status');
  const retailButton = byId('retail');
  const importButton = byId('import');
  const demoButton = byId('demo');
  const fileInput = byId('file');
  const {t} = CFPhone;
  const datHash = '737387eecaa297e2fb1838ef7a70d74e35be73251ef468b8121b47d29577c817';
  const games = new Map();
  const params = new URLSearchParams(location.search);
  const sequel = byId('sequel');
  const packageKey = part => 'campaign-zip-' + part;
  const lastPartKey = 'cf-last-part';
  let titleURL, installEvent;
  let locked = false;
  let started = false;
  let storageWarning = '';

  async function verifiedBytes(source) {
    if (source.size !== 1204791) throw Error(t('Выберите CF_ENG.DAT из первой Cannon Fodder для DOS CD или GOG.','Choose CF_ENG.DAT from Cannon Fodder, DOS CD or GOG.'));
    const bytes = new Uint8Array(await source.arrayBuffer());
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    if (Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('') !== datHash)
      throw Error(t('Файл отличается от поддерживаемой первой Cannon Fodder для DOS CD или GOG.','Unsupported file. Select Cannon Fodder DOS CD or GOG data.'));
    return bytes;
  }

  function storedData(id, bytes) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('cannon-fodder-files', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('game');
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(Error(t('Хранилище занято в другой вкладке.','Storage is in use on another tab.')));
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction('game', bytes ? 'readwrite' : 'readonly');
        const store = transaction.objectStore('game');
        const operation = bytes ? store.put(bytes, id) : store.get(id);
        transaction.oncomplete = () => { db.close(); resolve(operation.result); };
        transaction.onabort = () => { db.close(); reject(transaction.error); };
      };
    });
  }

  // A package has a fixed layout. Verify it in full before using the offsets.
  // Never use user-supplied paths or unpack an arbitrary ZIP into the engine.
  async function readPackage(bytes) {
    const part = [1, 2].find(i => CFPackages[i].size === bytes.byteLength);
    if (part) {
      const profile = CFPackages[part];
      const hash = await crypto.subtle.digest('SHA-256', bytes);
      const digest = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
      if (digest === profile.sha256) {
        const files = {};
        for (const [name, [start, size]] of Object.entries(profile.files))
          files[name] = bytes.subarray(start, start + size);
        return {part, files, bytes};
      }
    }
    throw Error(t('Выберите исходный ZIP Cannon Fodder, Cannon Fodder 2 или CF_ENG.DAT первой части.','Select the original Cannon Fodder ZIP, Cannon Fodder 2 ZIP or the first game’s CF_ENG.DAT.'));
  }

  function legacy(bytes) {
    return {part: 1, files: {'CF_ENG.DAT': bytes}};
  }

  // Share the public launcher and the chosen game's installed ZIP separately.
  // Never forward a private launch fragment, a save, or a decrypted DAT.
  const publicURL = new URL('./',location.href).href;
  const zip = part => {
    const bytes=games.get(part)?.bytes;
    return bytes ? new File([bytes], CFPackages[part].name+'.zip', {type:'application/zip'}) : null;
  };
  function download(file) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    // A modal makes everything outside it inert, including download links.
    (document.querySelector('dialog[open]') || document.body).append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  }
  function supports(file) {
    try { return !!navigator.share && !!navigator.canShare?.({files:[file]}); }
    catch { return false; }
  }
  async function send(file) {
    try { await navigator.share({files:[file]}); }
    catch (e) { if (e.name !== 'AbortError') throw e; }
  }
  async function link(part) {
    if (navigator.share) {
      try {
        await navigator.share({title:CFPackages[part].name,url:publicURL,
          text:t('Откройте игру и добавьте ZIP.','Open the game and add the ZIP.')});
        return '';
      } catch (e) { if (e.name==='AbortError') return ''; }
    }
    await navigator.clipboard.writeText(publicURL);
    return t('Ссылка скопирована','Link copied');
  }
  globalThis.CFShare={zip,download,supports,send,link,url:publicURL};

  function switchLabel(part) {
    byId('back').textContent=part && games.size===2 ?
      CFPackages[3-part].name : t('К выбору игр','Choose game');
  }
  function refreshLaunch() {
    byId('banner').hidden = games.size > 0;
    retailButton.hidden = !games.has(1);
    sequel.hidden = !games.has(2);
    if (games.has(2)) {
      if (titleURL) URL.revokeObjectURL(titleURL);
      titleURL = URL.createObjectURL(new Blob([games.get(2).files['title.png']], {type: 'image/png'}));
      byId('second-logo').src = titleURL;
    }
    for (const part of [1, 2]) {
      const button = byId('export' + part);
      const file=zip(part);
      button.hidden = !file;
      if (!file) continue;
      const share = supports(file);
      button.textContent = (share ? t('Поделиться ','Share ') : t('Скачать ','Download ')) + file.name;
      button.onclick = () => share ? send(file).catch(()=>download(file)) : download(file);
    }
    demoButton.hidden = games.size > 0;
    importButton.textContent = games.size === 1 ? t('Добавить вторую игру','Add another game') : t('Добавить игру из ZIP','Add game from ZIP');
    importButton.hidden = games.size === 2;
    byId('hint').hidden = games.size > 0;
  }

  function lock(value) {
    locked = value;
    [retailButton, sequel, importButton, demoButton].forEach(button => { button.disabled = value; });
  }

  async function openLinkedCampaign(token) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      throw Error(t('Ссылка на кампанию неполная. Откройте её целиком.','Open the full campaign link.'));
    }
    const raw = Uint8Array.from(atob(token.replace(/-/g, '+').replace(/_/g, '/') + '='), ch => ch.charCodeAt(0));
    const fingerprint = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
    const id = Array.from(fingerprint.subarray(0, 16), b => b.toString(16).padStart(2, '0')).join('');
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const cacheId = 'sealed-' + id;

    async function unpack(packet) {
      if (packet.byteLength !== 1204791 + 12 + 16) throw Error(t('Неполные данные кампании','Incomplete campaign data'));
      const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: packet.slice(0, 12)}, key, packet.slice(12));
      return verifiedBytes(new Blob([plain]));
    }

    // IndexedDB keeps ciphertext. Recover from eviction, unavailable storage or
    // a corrupt cache by loading the same immutable package from Pages.
    try {
      const cached = await storedData(cacheId);
      if (cached) return await unpack(cached);
    } catch { }
    const response = await fetch(new URL('campaigns/' + id + '.bin', document.baseURI));
    if (response.status === 404) throw Error(t('По этой ссылке кампания не найдена. Проверьте, что ссылка скопирована целиком.','Campaign not found. Check the link.'));
    if (!response.ok) throw Error(t('Не удалось загрузить кампанию. Обновите страницу, чтобы повторить.','Campaign download failed. Reload to retry.'));
    const packet = await response.arrayBuffer();
    let bytes;
    try { bytes = await unpack(packet); }
    catch { throw Error(t('Не удалось открыть данные кампании. Проверьте ссылку и обновите страницу.','Could not open campaign data. Check the link and reload.')); }
    try { await storedData(cacheId, packet); } catch { /* This run can continue in memory. */ }
    return bytes;
  }

  async function prepare() {
    lock(true);
    const linked = location.hash.startsWith('#play=');
    let launch = 0;
    status.textContent = '';
    try {
      if (linked) {
        status.textContent = t('Загрузка полной кампании…','Loading campaign…');
        games.set(1, legacy(await openLinkedCampaign(location.hash.slice(6))));
        launch = 1;
      } else {
        for (const part of [1, 2]) {
          try {
            const bytes = await storedData(packageKey(part));
            if (bytes) games.set(part, await readPackage(bytes));
          } catch { status.textContent = t('Не удалось прочитать архив. Выберите его ещё раз.','Could not read the ZIP. Please select it again.'); }
        }
        if (!games.has(1)) {
          const dat = await storedData('dos-cd').catch(() => null);
          if (dat) games.set(1, legacy(await verifiedBytes(new Blob([dat]))));
        }
        if (!games.has(1) && location.hostname === '127.0.0.1' && params.has('local')) {
          const response = await fetch('./_original', {cache: 'no-store'});
          if (response.ok) games.set(1, legacy(await verifiedBytes(await response.blob())));
        }
        if (!params.has('manage')) {
          const requested = Number(params.get('part'));
          if (games.has(requested)) launch = requested;
          else if (!params.has('local') && !status.textContent) {
            if (games.size === 1) launch = games.keys().next().value;
            else {
              let last;
              try { last = Number(localStorage.getItem(lastPartKey)); } catch {}
              if (games.size) launch = games.has(last) ? last : 1;
            }
          }
        }
      }
    } catch (error) { status.textContent = error.message; }
    refreshLaunch();
    lock(false);
    if (launch) start(launch);
    document.documentElement.classList.remove('booting');
  }

  async function importGames(files) {
    if (!files.length || locked) return;
    lock(true);
    status.textContent = t('Проверяем файлы игры…','Checking game files…');
    let launch = 0;
    try {
      if (files.length > 2) throw Error(t('Выберите один или два архива.','Select one or two archives.'));
      const pending = [];
      for (const file of files) {
        if (file.size === 1204791) pending.push(legacy(await verifiedBytes(file)));
        else {
          if (file.size > 2000000) throw Error(t('Нужен ZIP игры или CF_ENG.DAT первой части.','Select a game ZIP or the first game’s CF_ENG.DAT.'));
          pending.push(await readPackage(new Uint8Array(await file.arrayBuffer())));
        }
      }
      if (new Set(pending.map(game => game.part)).size !== pending.length)
        throw Error(t('Вы выбрали одну игру дважды.','You selected the same game twice.'));
      for (const game of pending) {
        try {
          if (game.bytes) await storedData(packageKey(game.part), game.bytes);
          else await storedData('dos-cd', game.files['CF_ENG.DAT']);
        } catch { storageWarning = t('Браузер не сохранил игру. При следующем запуске выберите файл снова.','The browser could not store the game. Select the file again next time.'); }
        games.set(game.part, game);
      }
      navigator.storage?.persist?.().catch(() => {});
      refreshLaunch();
      status.textContent = storageWarning;
      // The first selected ZIP starts immediately. Adding the missing
      // game from camp should take the player straight into that part.
      launch = pending[0].part;
    } catch (error) { status.textContent = error.message; }
    fileInput.value = '';
    lock(false);
    if (launch) start(launch);
  }

  function fail(message) {
    gameStatus.dataset.failed = "1";
    gameStatus.textContent = message + t(' Вернитесь к запуску и повторите попытку.',' Return to the launcher and retry.');
  }

  function start(part) {
    if (locked || (part && !games.has(part))) return;
    if (started) {
      if (part===Module.gameId) return returnToGame();
      const change=()=>location.replace(location.pathname+'?part='+part);
      if (!part || !Module.gameId) return change();
      switchLabel(Module.gameId);
      return CFHub.ask(t('Сменить игру','Switch game'),
        t('Перейти в ','Switch to ')+CFPackages[part].name+'?',change);
    }
    started = true;
    switchLabel(part);
    byId('launcher').hidden = true;
    byId('player').hidden = false;
    gameStatus.textContent = t('Загрузка игры…','Loading game…');
    canvas.focus({preventScroll:true});
    byId('loading').hidden = false;
    if (part === 2 && titleURL) byId('loading').querySelector('img').src = titleURL;
    player.append(byId('options'));
    const args = ['--window', '--window-scale', '1', '--pc', '--alternate-mouse',
      '--campaign', part ? CFPackages[part].name : 'PC Format'];
    if (part) CFRun.prepare(part,args);
    // The left three tile columns belong to the original PC sidebar.
    const rows=part ? CFRun.rows : 40;
    args.push('--columns',String(rows+3),'--rows',String(rows));
    if (!byId('intro').checked && !args.includes('--skipintro')) args.push('--skipintro');
    window.Module = {
      canvas, gameId: part, arguments: args,
      locateFile: name => new URL('engine/' + name + '?v=11', document.baseURI).href,
      preRun: [function (mod) {
        if (!part) return;
        const base = part === 1 ? '/Data/Dos_CD' : '/Data/Dos2_CD';
        mod.FS.mkdirTree(base);
        for (const [name, bytes] of Object.entries(games.get(part).files))
          if (name !== 'title.png') mod.FS.writeFile(base + '/' + name, bytes);
      }],
      print: line => console.info(line),
      printErr: line => console.warn(line),
      setStatus: message => { if (message) gameStatus.textContent = t('Загрузка игры…','Loading game…'); },
      onRuntimeInitialized() {
        if (part && !location.hash.startsWith('#play=')) {
          try { localStorage.setItem(lastPartKey,String(part)); } catch {}
        }
        gameStatus.textContent = storageWarning;
        if (storageWarning) setTimeout(() => {
          if (gameStatus.textContent === storageWarning) gameStatus.textContent = '';
        }, 6500);
        canvas.focus({preventScroll:true});
      },
      onAbort(reason) { console.error(reason); fail(t('Движок остановился.','The game engine stopped.')); }
    };
    const script = document.createElement('script');
    script.src = 'engine/OpenFodder.js?v=11';
    script.onerror = () => fail(t('Не удалось загрузить движок.','Could not load the game engine.'));
    document.body.append(script);
  }

  demoButton.onclick = () => start(0);
  retailButton.onclick = () => start(1);
  sequel.onclick = () => start(2);
  importButton.onclick = () => fileInput.click();
  fileInput.onchange = () => importGames(Array.from(fileInput.files));
  const player = byId('player'), launcher = byId('launcher');
  const returnGame=byId('return-game');
  function returnToGame() {
    if (locked) return;
    launcher.hidden=true;
    byId('shade').hidden=true;
    CFPad.pause(false);
    byId('menu-key').focus({preventScroll:true});
  }
  returnGame.onclick=returnToGame;
  byId('back').onclick=()=>{
    if (gameStatus.dataset.failed) return location.replace(location.pathname+'?manage');
    if (Module.gameId) {
      CFRun.flush();
      if (games.size===2) return start(3-Module.gameId);
    }
    // Keep this engine and its in-memory game available even when only
    // one campaign was imported or this tab used a private launch link.
    player.append(launcher);
    returnGame.hidden=launcher.hidden=false;
    launcher.scrollTop=0;
    returnGame.focus({preventScroll:true});
  };
  const fullscreen = byId('fullscreen');
  if (!player.requestFullscreen && !player.webkitRequestFullscreen) fullscreen.hidden = true;
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        await (player.requestFullscreen || player.webkitRequestFullscreen).call(player);
      }
      canvas.focus({preventScroll:true});
    } catch (error) { console.warn(error); }
  };
  const updateFullscreen = () => { fullscreen.textContent = document.fullscreenElement || document.webkitFullscreenElement ? t('Свернуть','Exit fullscreen') : t('На весь экран','Fullscreen'); };
  let offline = null;
  function storageStatus(value) {
    offline = value;
    byId('offline').textContent = value ? t('Оболочка доступна без сети','Ready to play offline') :
      t('Для запуска может потребоваться сеть','You may need a connection to play');
  }
  updateFullscreen();
  window.addEventListener('cf-language',() => {
    updateFullscreen();
    if (offline !== null) storageStatus(offline);
    switchLabel(window.Module?.gameId);
    if (!launcher.hidden) refreshLaunch();
  });
  document.addEventListener('fullscreenchange', updateFullscreen);
  document.addEventListener('webkitfullscreenchange', updateFullscreen);
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  // Keep the displayed rectangle identical to SDL's surface across screen changes.
  new MutationObserver(() => {
    if (canvas.width && canvas.height) canvas.style.setProperty('--ratio', canvas.width / canvas.height);
  }).observe(canvas, {attributes: true, attributeFilter: ['width','height']});
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    installEvent = e;
    byId('install').hidden = false;
  });
  byId('install').onclick = async () => {
    if (installEvent) await installEvent.prompt();
    byId('install').hidden = true;
    installEvent = null;
  };
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', {updateViaCache: 'none'})
      .then(() => navigator.serviceWorker.ready)
      .then(() => storageStatus(true))
      .catch(() => storageStatus(false));
  }
  prepare();
})();
