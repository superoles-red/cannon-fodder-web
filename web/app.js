(() => {
  const byId = id => document.getElementById(id);
  const canvas = byId('canvas');
  const status = byId('status');
  const gameStatus = byId('game-status');
  const retailButton = byId('retail');
  const importButton = byId('import');
  const demoButton = byId('demo');
  const fileInput = byId('file');
  const language = byId('language');
  const datHash = '737387eecaa297e2fb1838ef7a70d74e35be73251ef468b8121b47d29577c817';
  let gameBytes;
  let locked = false;
  let started = false;
  let storageWarning = '';

  async function verifiedBytes(source) {
    if (source.size !== 1204791) throw Error('Выберите CF_ENG.DAT из первой Cannon Fodder для DOS CD или GOG.');
    const bytes = new Uint8Array(await source.arrayBuffer());
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    if (Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('') !== datHash)
      throw Error('Файл отличается от поддерживаемой первой Cannon Fodder для DOS CD или GOG.');
    return bytes;
  }

  function storedData(id, bytes) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('cannon-fodder-files', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('game');
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(Error('Хранилище занято в другой вкладке.'));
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

  function refreshLaunch() {
    const available = !!gameBytes;
    retailButton.hidden = !available;
    retailButton.classList.toggle('primary', available);
    demoButton.classList.toggle('primary', !available);
    importButton.hidden = available;
    byId('hint').textContent = available
      ? 'Полная кампания готова. 24 миссии, 72 этапа.'
      : 'Для полной кампании выберите CF_ENG.DAT из первой Cannon Fodder.';
  }

  function lock(value) {
    locked = value;
    [retailButton, importButton, demoButton].forEach(button => { button.disabled = value; });
  }

  async function openLinkedCampaign(token) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      throw Error('Ссылка на кампанию неполная. Откройте её целиком.');
    }
    const raw = Uint8Array.from(atob(token.replace(/-/g, '+').replace(/_/g, '/') + '='), ch => ch.charCodeAt(0));
    const fingerprint = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
    const id = Array.from(fingerprint.subarray(0, 16), b => b.toString(16).padStart(2, '0')).join('');
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const cacheId = 'sealed-' + id;

    async function unpack(packet) {
      if (packet.byteLength !== 1204791 + 12 + 16) throw Error('Неполные данные кампании');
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
    if (response.status === 404) throw Error('По этой ссылке кампания не найдена. Проверьте, что ссылка скопирована целиком.');
    if (!response.ok) throw Error('Не удалось загрузить кампанию. Обновите страницу, чтобы повторить.');
    const packet = await response.arrayBuffer();
    let bytes;
    try { bytes = await unpack(packet); }
    catch { throw Error('Не удалось открыть данные кампании. Проверьте ссылку и обновите страницу.'); }
    try { await storedData(cacheId, packet); } catch { /* This run can continue in memory. */ }
    return bytes;
  }

  async function prepare() {
    lock(true);
    const linked = location.hash.startsWith('#play=');
    let autoStart = false;
    try {
      if (linked) {
        status.textContent = 'Загрузка полной кампании…';
        try {
          gameBytes = await openLinkedCampaign(location.hash.slice('#play='.length));
        } catch (error) {
          if (error instanceof TypeError) throw Error('Не удалось скачать кампанию. Проверьте соединение и обновите страницу.');
          throw error;
        }
        autoStart = true;
      } else {
        try { gameBytes = await storedData('dos-cd'); } catch { /* Manual import still works. */ }
        if (!gameBytes && location.hostname === '127.0.0.1' && new URLSearchParams(location.search).has('local')) {
          const response = await fetch('./_original', {cache: 'no-store'});
          if (response.ok) gameBytes = await verifiedBytes(await response.blob());
        }
        status.textContent = '';
      }
    } catch (error) { status.textContent = error.message; }
    refreshLaunch();
    lock(false);
    if (autoStart) start(true);
    document.documentElement.classList.remove('booting');
  }

  async function importGame(file) {
    if (!file || locked) return;
    lock(true);
    status.textContent = 'Проверяем файл игры…';
    try {
      gameBytes = await verifiedBytes(file);
      try { await storedData('dos-cd', gameBytes); }
      catch { storageWarning = 'Браузер не сохранил файл. При следующем запуске потребуется выбрать его снова.'; }
      refreshLaunch();
      status.textContent = storageWarning;
      lock(false);
      start(true);
    } catch (error) {
      status.textContent = error.message;
      lock(false);
      fileInput.value = '';
    }
  }

  function fail(message) {
    gameStatus.textContent = message + ' Вернитесь к запуску и повторите попытку.';
  }

  function start(retail) {
    if (locked || started || (retail && !gameBytes)) return;
    started = true;
    byId('launcher').hidden = true;
    byId('player').hidden = false;
    gameStatus.textContent = 'Загрузка игры…';
    canvas.focus();
    if (window.CFText) window.CFText.language = language.value;
    const args = ['--window', '--window-scale', '1', '--pc', '--alternate-mouse',
      '--campaign', retail ? 'Cannon Fodder' : 'PC Format'];
    if (!byId('intro').checked) args.push('--skipintro');
    window.Module = {
      canvas, arguments: args,
      locateFile: name => new URL('engine/' + name, document.baseURI).href,
      preRun: [function (mod) {
        if (retail) {
          mod.FS.mkdirTree('/Data/Dos_CD');
          mod.FS.writeFile('/Data/Dos_CD/CF_ENG.DAT', gameBytes);
        }
      }],
      print: line => console.info(line),
      printErr: line => console.warn(line),
      setStatus: message => { if (message) gameStatus.textContent = 'Загрузка игры…'; },
      onRuntimeInitialized() {
        gameStatus.textContent = storageWarning;
        if (storageWarning) setTimeout(() => {
          if (gameStatus.textContent === storageWarning) gameStatus.textContent = '';
        }, 6500);
        canvas.focus();
      },
      onAbort(reason) { console.error(reason); fail('Движок остановился.'); }
    };
    const script = document.createElement('script');
    script.src = 'engine/OpenFodder.js';
    script.onerror = () => fail('Не удалось загрузить движок.');
    document.body.append(script);
  }

  try { if (localStorage.getItem('cf-language') === 'en') language.value = 'en'; } catch { }
  try { byId('intro').checked = localStorage.getItem('cf-intro') === 'on'; } catch { }
  byId('intro').onchange = () => { try { localStorage.setItem('cf-intro', byId('intro').checked ? 'on' : 'off'); } catch { } };
  language.onchange = () => { try { localStorage.setItem('cf-language', language.value); } catch { } };
  demoButton.onclick = () => start(false);
  retailButton.onclick = () => start(true);
  importButton.onclick = () => fileInput.click();
  fileInput.onchange = () => importGame(fileInput.files[0]);
  const back = byId('back');
  let exitTimer;
  back.onclick = () => {
    if (exitTimer || gameStatus.textContent) {
      if (location.hash.startsWith('#play=')) history.replaceState(null, '', location.pathname + location.search);
      location.reload();
      return;
    }
    back.textContent = 'Подтвердить выход';
    back.setAttribute('aria-label', 'Подтвердить выход без сохранения');
    exitTimer = setTimeout(() => {
      back.textContent = 'К запуску';
      back.removeAttribute('aria-label');
      exitTimer = undefined;
    }, 3500);
  };
  const player = byId('player');
  const fullscreen = byId('fullscreen');
  if (!player.requestFullscreen && !player.webkitRequestFullscreen) fullscreen.hidden = true;
  fullscreen.onclick = async () => {
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        await (player.requestFullscreen || player.webkitRequestFullscreen).call(player);
      }
      canvas.focus();
    } catch (error) { console.warn(error); }
  };
  const updateFullscreen = () => { fullscreen.textContent = document.fullscreenElement || document.webkitFullscreenElement ? 'Свернуть' : 'На весь экран'; };
  document.addEventListener('fullscreenchange', updateFullscreen);
  document.addEventListener('webkitfullscreenchange', updateFullscreen);
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  // Keep the displayed rectangle identical to SDL's surface across screen changes.
  new MutationObserver(() => {
    if (canvas.width && canvas.height) canvas.style.setProperty('--ratio', canvas.width / canvas.height);
  }).observe(canvas, {attributes: true, attributeFilter: ['width','height']});
  prepare();
})();
