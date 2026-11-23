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

  function storedData(bytes) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('cannon-fodder-files', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('game');
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(Error('Хранилище занято в другой вкладке.'));
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction('game', bytes ? 'readwrite' : 'readonly');
        const store = transaction.objectStore('game');
        const operation = bytes ? store.put(bytes, 'dos-cd') : store.get('dos-cd');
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

  async function prepare() {
    lock(true);
    try {
      try { gameBytes = await storedData(); } catch { /* The file can still be used in memory. */ }
      if (!gameBytes && location.hostname === '127.0.0.1' && new URLSearchParams(location.search).has('local')) {
        const response = await fetch('./_original', {cache: 'no-store'});
        if (response.ok) gameBytes = await verifiedBytes(await response.blob());
      }
    } catch (error) { status.textContent = error.message; }
    refreshLaunch();
    lock(false);
  }

  async function importGame(file) {
    if (!file || locked) return;
    lock(true);
    status.textContent = 'Проверяем файл игры…';
    try {
      gameBytes = await verifiedBytes(file);
      try { await storedData(gameBytes); }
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
    if (exitTimer || gameStatus.textContent) { location.reload(); return; }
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
