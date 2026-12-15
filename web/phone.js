// DOM presentation for non-combat screens. The game owns progression, saves
// and the original artwork. Requests return to its current modal loop only.
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const read = key => { try { return localStorage.getItem('cf-' + key); } catch {} };
  const write = (key, value) => { try { localStorage.setItem('cf-' + key, value); } catch {} };
  const stage = el('stage'), files = el('files'), options = el('options');
  const input = el('touch-save-name'), list = el('save-list'), submit = el('file-submit');
  const t = (ru,en) => CFText.language === 'en' ? en : ru;
  const text = key => key && CFText.language === 'ru' ? CFText.translate(key) ?? key : key;
  CFText.language = read('language') === 'en' ? 'en' : 'ru';
  const labels = Array.from(document.querySelectorAll('[data-en]'), node => [node,node.textContent]);
  let current = '', mission = 0, phase = 0;
  let command = 0, pending = false, campaign, selected = -1, name = '', writing, rows;
  let lastHill = 0, skipRequested = false;
  const sound = el('sound');
  sound.value = read('volume') ?? (read('sound') === 'off' ? 0 : 100);
  const showVolume = () => {
    sound.style.setProperty('--level',sound.value+'%');
    sound.setAttribute('aria-valuetext',sound.value+'%');
  };
  showVolume();
  el('intro').checked = read('intro') === 'on';
  // SDL creates a new output node when it reopens the audio device.
  // Route only this game's mixer through the volume control.
  let mixer, gain;
  function audio() {
    const sdl = window.Module?.SDL3;
    const ctx = sdl?.audioContext, source = sdl?.audio_playback?.scriptProcessorNode;
    if (!ctx || ctx.state === 'closed') return;
    if (source && source !== mixer) {
      gain?.disconnect();
      gain = ctx.createGain();
      gain.gain.value = sound.valueAsNumber / 100;
      source.disconnect();
      source.connect(gain);
      gain.connect(ctx.destination);
      mixer = source;
    }
    if (sound.valueAsNumber && ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  sound.oninput = () => {
    showVolume();
    write('volume', sound.value);
    audio();
    if (gain) gain.gain.setTargetAtTime(sound.valueAsNumber / 100, gain.context.currentTime, 0.012);
  };
  el('intro').onchange = () => write('intro',el('intro').checked ? 'on' : 'off');
  window.addEventListener('pointerup',audio,true);
  // Some devices reconnect their audio route after the app was backgrounded.
  document.addEventListener('visibilitychange',()=>{if (!document.hidden) audio();});

  function select(group,value) {
    for (const b of el(group).children) b.setAttribute('aria-pressed',String(b.value === String(value)));
  }
  function language(code) {
    CFText.language = document.documentElement.lang = code;
    for (const [node,ru] of labels) node.textContent = t(ru,node.dataset.en);
    select('language',code);
    el('menu-close').setAttribute('aria-label',t('Закрыть','Close'));
    el('menu-layer').setAttribute('aria-label',t('Меню','Menu'));
    render();
    window.dispatchEvent(new Event('cf-language'));
  }
  for (const b of el('language').children) b.onclick = () => {
    write('language',b.value);
    language(b.value);
  };
  function settings() {
    if (options.open) return;
    el('manual').open = false;
    options.showModal();
    options.querySelector('.settings-body').scrollTop = 0;
  }
  el('game-options').onclick = settings;
  el('settings-done').onclick = () => options.close();

  // iOS WebKit has its own pinch gesture. Chromium synthesizes a context menu
  // on a long press. Preserve caret editing and native list scrolling.
  for (const type of ['gesturestart','gesturechange','gestureend','contextmenu','selectstart','dragstart'])
    document.addEventListener(type, e => { if (e.target !== input) e.preventDefault(); }, {capture:true,passive:false});
  const block = e => { if (e.cancelable) e.preventDefault(); };
  for (const type of ['touchstart','touchmove']) {
    window.addEventListener(type, e => {
      if (e.touches.length > 1 || e.target.closest?.('#screen, #map, #close-map, #squad')) block(e);
    }, {capture:true,passive:false});
  }
  // Safari can recognise a second tap before dispatching dblclick. Don't
  // cancel either field command: those use pointer events, not a click.
  let lastTap;
  window.addEventListener('touchend',e=>{
    if (e.touches.length || !e.changedTouches.length) return;
    if (e.target.closest?.('button,summary,input,label,a,#drawer,#plan')) {
      lastTap=null;
      return;
    }
    const {clientX:x,clientY:y}=e.changedTouches[0];
    if (lastTap && e.timeStamp-lastTap.at<300 && Math.hypot(x-lastTap.x,y-lastTap.y)<22) block(e);
    lastTap={x,y,at:e.timeStamp};
  },{capture:true,passive:false});
  window.addEventListener('dblclick',e=>{if (e.target!==input) block(e);},true);
  window.addEventListener('wheel',e=>{if(e.ctrlKey) block(e);},{passive:false});
  window.addEventListener('keydown',e=>{
    if ((e.ctrlKey || e.metaKey) && ['+','-','=','0'].includes(e.key)) block(e);
  },true);
  for (const type of ['keydown','keyup','keypress']) {
    window.addEventListener(type,e => {
      if (e.target === input || options.open || el('hub').open || !files.hidden) {
        e.stopImmediatePropagation();
        if (!options.open && !files.hidden && e.key === 'Escape' && type === 'keydown') send(1);
      }
    },true);
  }

  // Read the same indexed pixels and XRGB palette as the SDL renderer.
  const buffers = new WeakMap();
  function copy(target,heap,base,palette,stride,sx,sy) {
    const {width:w,height:h} = target;
    let pixels = buffers.get(target);
    if (!pixels || pixels.width !== w || pixels.height !== h) {
      pixels = new ImageData(w,h);
      buffers.set(target,pixels);
    }
    const rgba = pixels.data;
    let i = 0;
    for (let y=0; y<h; ++y) {
      let src = base + (16+sy+y)*stride + 16 + sx;
      for (let x=0; x<w; ++x) {
        const index = heap[src++];
        const c = index > 0 && index < 255 ? palette + index*4 : 0;
        rgba[i++] = c ? heap[c+2] : 0;
        rgba[i++] = c ? heap[c+1] : 0;
        rgba[i++] = c ? heap[c] : 0;
        rgba[i++] = 255;
      }
    }
    target.getContext('2d').putImageData(pixels,0,0);
  }
  function hill(heap,base,palette,stride) {
    if (current !== 'camp' || pending || performance.now()-lastHill < 32) return;
    lastHill = performance.now();
    const draw = (selector,x,y) => copy(document.querySelector(selector),heap,base,palette,stride,x,y);
    draw('#hill',0,24);
    if (performance.now() > startTime+550 && !CFRun.badges.length) {
      CFRun.palette(heap,palette);
      if (CFRun.badges.length) CFHub.insignia();
    }
    // Keep the complete score and its native HOME / AWAY lettering.
    // Only the two floppy disk buttons sit outside these 288 pixels.
    draw('#score',16,0);
    if (!stage.classList.contains('painted') || lastHill < startTime+800) {
      draw('#scenery',48,24);
      stage.classList.add('painted');
    }
  }

  let startTime = 0, backdropTime = 0;
  function backdrop(heap,base,palette,stride) {
    if (!['flight','intro','service','victory'].includes(current)) return;
    const now = performance.now();
    if (now - backdropTime < 120) return;
    backdropTime = now;
    copy(el('backdrop'),heap,base,palette,stride,0,24);
    el('backdrop').hidden = false;
  }

  function plan(heap,base,palette,stride,left,top,width,height,first) {
    const map = el('plan'), bg = el('backdrop');
    if (first) {
      map.width = width;
      map.height = height;
      const part = campaign?.[mission-1]?.Phases?.[phase-1];
      const orders = el('orders');
      orders.hidden = !part;
      const title = document.createElement('strong');
      title.textContent = text(part?.Name) || '';
      orders.replaceChildren(title);
      for (const objective of part?.Objectives || []) {
        const p = document.createElement('p');
        p.textContent = text(objective);
        orders.append(p);
      }
      orders.scrollTop = 0;
      el('overview').hidden = false;
    }
    // Overview surfaces have no 16px overscan. Copy the engine's marker,
    // but take the decorative background only once, before it appears.
    copy(map,heap,base,palette,stride,left-16,top-16);
    if (first) {
      // WebKit can defer drawImage(map) until the map already contains
      // the flashing marker. Sample the unmarked pixels synchronously.
      const src = new Uint32Array(buffers.get(map).data.buffer);
      const snapshot = new ImageData(bg.width,bg.height);
      const dest = new Uint32Array(snapshot.data.buffer);
      const ratio = Math.min(width/bg.width,height/bg.height);
      const sx = (width-bg.width*ratio)/2, sy = (height-bg.height*ratio)/2;
      for (let y=0; y<bg.height; y++) {
        const row = Math.floor(sy+(y+.5)*ratio)*width;
        for (let x=0; x<bg.width; x++)
          dest[y*bg.width+x] = src[row+Math.floor(sx+(x+.5)*ratio)];
      }
      bg.getContext('2d').putImageData(snapshot,0,0);
      bg.hidden = false;
    }
  }

  function missionLabel(n) { return t('Миссия ','Mission ')+n; }
  function phaseLabel(n) { return t('Этап ','Phase ')+n; }
  function render() {
    if (!current) return;
    const item = campaign?.[mission-1], part = item?.Phases?.[phase-1];
    const brief = current === 'brief';
    const title = text(item?.Name) || (window.Module?.gameId === 2 ? 'Cannon Fodder 2' : 'Cannon Fodder');
    const head = mission ? missionLabel(mission) : '';
    if (brief || current === 'camp') {
      const steps = item?.Phases.length || 1;
      el('mission').textContent = head + (steps>1 ? ' · '+phaseLabel(phase)+'/'+steps : '');
      el('mission-name').textContent = brief && part ? text(part.Name) : title;
      el('camp-actions').hidden = brief || !Module.gameId;
      const goals = el('objectives');
      goals.hidden = !brief;
      if (brief) {
        goals.replaceChildren();
        for (const objective of part?.Objectives || []) {
          const p = document.createElement('p');
          p.textContent = text(objective);
          goals.append(p);
        }
      }
      el('advance').removeAttribute('aria-label');
      el('advance').textContent = brief ? t('Вперёд!','Go for it!') : t('К заданию','Start mission');
      if (!brief) {
        el('camp-title').src=el('loading').querySelector('img').src;
        if (Module.gameId) CFHub.camp(mission,phase);
      }
    } else {
      el('caption').textContent = current === 'intro' ? (window.Module?.gameId === 2 ? 'Cannon Fodder 2' : 'Cannon Fodder') :
        current === 'service' ? t('Итоги миссии','Mission report') :
        current === 'victory' ? t('Кампания завершена','Campaign complete') : title;
      el('skip').textContent = ['service','victory'].includes(current) ? t('Дальше','Continue') : t('Пропустить','Skip');
    }
  }
  function leave() {
    skipRequested = false;
    current = '';
    command = 0;
    el('backdrop').hidden = true;
    stage.hidden = files.hidden = el('cinema').hidden = el('loading').hidden = true;
    el('menu-key').hidden = false;
    delete el('player').dataset.scene;
    delete el('player').dataset.roll;
  }
  function scene(kind, number, step, detail, _remaining, canSave) {
    if (!campaign) {
      const mod = window.Module;
      const name = mod.arguments[mod.arguments.indexOf('--campaign')+1];
      campaign = JSON.parse(mod.FS.readFile('/Campaigns/'+name+'.ofc',{encoding:'utf8'})).Missions;
    }
    leave();
    audio();
    pending = false;
    // Recruitment still runs in the engine. A confirmed continuation
    // proceeds to the next briefing without flashing a second camp menu.
    if (kind==='camp' && CFRun.route?.auto && (CFRun.mode==='replay' || !CFRun.data?.complete)) {
      CFRun.route.auto=false;
      el('menu-key').hidden=true;
      if (CFRun.resume) CFHub.restoring(true);
      send(1);
      return;
    }
    current = kind;
    mission = number; phase = step;
    startTime = performance.now();
    const panel = kind === 'camp' || kind === 'brief';
    el('player').dataset.scene = kind;
    if (kind==='service') el('player').dataset.roll=detail;
    el('menu-key').hidden = kind==='service' || kind==='victory';
    el('skip').disabled=false;
    stage.hidden = !panel;
    el('scene-content').hidden = false;
    el('cinema').hidden = panel;
    el('save-game').disabled = !canSave;
    if (kind === 'camp') stage.classList.remove('painted');
    render();
  }
  function send(action) {
    if (pending) return;
    pending = true;
    command = action;
  }
  function take() {
    const action = command;
    command = 0;
    if (action && !files.hidden) {
      input.blur();
      files.hidden = true;
    }
    return action;
  }
  el('advance').onclick = () => {
    if (pending || el('hub').open || !el('shade').hidden) return;
    if (current!=='camp' || !Module.gameId) return send(1);
    if (CFRun.mode==='story' && CFRun.data?.complete) return CFHub.missions();
    const destination=missionLabel(mission)+' · '+phaseLabel(phase);
    CFHub.confirm(el('advance').textContent, destination+' · '+text(campaign[mission-1].Phases[phase-1].Name), () => {
      el('hub').close();
      if (CFRun.resume) CFHub.restoring(true);
      send(1);
    });
  };
  el('load-game').onclick = () => send(2);
  el('save-game').onclick = () => send(3);
  el('skip').onclick = () => {
    // A short synthetic click can fall entirely inside a native fade.
    if (current==='flight' || current==='intro') skipRequested=true;
    else if (current==='service' || current==='victory') {
      el('skip').disabled=true;
      send(1);
    }
  };

  // File names are display strings only. The engine chooses the real path
  // from its filtered save list and also handles overwrite confirmation.
  function filesBegin(save, initial) {
    writing = !!save;
    name = initial;
    rows = [];
    selected = -1;
    pending = false;
    command = 0;
  }
  function file(label,number,step,troops,time,title) {
    rows.push({label,number,step,troops,time,title});
  }
  const clean = s => s.normalize('NFC').toUpperCase().replace(/[^A-ZА-ЯЁ0-9 ]/g,'').slice(0,12);
  function syncFile() {
    if (writing) name = clean(input.value).trim();
    submit.disabled = writing ? !name : selected < 0;
    el('file-delete').disabled = selected < 0;
    for (const [i,row] of Array.from(list.querySelectorAll('button')).entries())
      row.setAttribute('aria-pressed',String(i === selected));
  }
  function filesShow() {
    stage.hidden = false;
    el('scene-content').hidden = el('menu-key').hidden = true;
    files.hidden = false;
    el('file-field').hidden = !writing;
    el('file-delete').hidden = false;
    el('files-title').textContent = writing ? t('Сохранение','Save game') : t('Загрузка','Load game');
    submit.textContent = writing ? t('Сохранить','Save') : t('Загрузить','Load');
    input.value = name;
    list.replaceChildren();
    rows.forEach((row,i) => {
      const button = document.createElement('button');
      button.type = 'button';
      const title = document.createElement('strong'), detail = document.createElement('small');
      title.textContent = row.label;
      const date = row.time ? new Date(row.time*1000).toLocaleString(t('ru-RU','en-GB'),{dateStyle:'short',timeStyle:'short'}) : '';
      detail.textContent = [missionLabel(row.number),phaseLabel(row.step),date].filter(Boolean).join(' · ');
      button.append(title,detail);
      button.onclick = () => {
        selected = i;
        if (writing) input.value = row.label;
        syncFile();
      };
      list.append(button);
    });
    if (!rows.length) list.textContent = t('Нет сохранений','No saved games');
    list.scrollTop = 0;
    syncFile();
  }
  function confirmFile(key,subject) {
    pending = false;
    command = 0;
    files.hidden = false;
    const remove = key === 'DELETE SAVE';
    el('file-field').hidden = el('file-delete').hidden = true;
    el('files-title').textContent = remove ? t('Удалить запись?','Delete save?') : t('Заменить запись?','Overwrite save?');
    list.textContent = subject;
    submit.textContent = remove ? t('Удалить','Delete') : t('Заменить','Overwrite');
    submit.disabled = false;
  }
  input.oninput = e => { if (!e.isComposing) input.value = clean(input.value); syncFile(); };
  input.oncompositionend = () => { input.value = clean(input.value); syncFile(); };
  el('file-form').onsubmit = e => { e.preventDefault(); if (!submit.disabled) send(2); };
  el('file-cancel').onclick = () => send(1);
  el('file-delete').onclick = () => { if (selected >= 0) send(7); };
  // Size the stage and its hit targets from one viewport. Safari may send
  // several intermediate sizes and settle after the orientation event.
  const vv = window.visualViewport, player = el('player');
  let settle, request, bounds = '';
  function fit() {
    const keyboard = !files.hidden && document.activeElement===input;
    const visual = vv && Math.abs(vv.scale-1)<.01 && !keyboard;
    const w = visual ? vv.width : innerWidth, h = visual ? vv.height : innerHeight;
    if (!w || !h) return;
    files.style.height = (vv?.height || h)+'px';
    files.style.top = (vv?.offsetTop || 0)+'px';
    if (keyboard) return;
    const next = [w,h].join();
    if (bounds!==next) {
      bounds=next;
      lastTap=null;
      player.style.width=w+'px';
      player.style.height=h+'px';
      el('scene-content').scrollTop=0;
      window.CFPad?.resize();
    }
    if (!player.hidden && (scrollX || scrollY)) window.scrollTo(0,0);
  }
  function changed(e) {
    if (e.type==='orientationchange' || e.type==='change' || e.type==='pageshow') bounds='';
    fit();
    cancelAnimationFrame(request);
    request=requestAnimationFrame(fit);
    clearTimeout(settle);
    settle=setTimeout(fit,280);
  }
  vv?.addEventListener('resize',changed);
  vv?.addEventListener('scroll',changed);
  window.screen.orientation?.addEventListener('change',changed);
  for (const event of ['resize','orientationchange','pageshow']) window.addEventListener(event,changed);
  fit();
  language(CFText.language);
  globalThis.CFPhone = {scene,hill,backdrop,plan,take,filesBegin,file,filesShow,confirmFile,select,t,copy,leave,audio,
    get skipRequested() { return skipRequested; },
    leaving() { pending = true; }, get selected() { return selected; }, get name() { return name; }};
})();
