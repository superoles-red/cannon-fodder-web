(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const canvas = el('canvas'), screen = el('screen'), player = el('player');
  const hud = el('hud'), drawer = el('drawer'), roster = el('roster');
  const menu = el('menu-key'), shade = el('shade');
  const weapons = [el('grenade'), el('rocket')];
  const areas = [1.5, 1.6, 1.8, 2];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const save = (key, value) => { try { localStorage.setItem('cf-' + key, value); } catch {} };
  const read = key => { try { return localStorage.getItem('cf-' + key); } catch {} };
  let area = areas.find(v => v === Number(read('area'))) || 1.6;
  let left = read('hand') === 'left';
  let state, view, contact, hold, armed = -1, paused = false, overview = false;
  let screenW = 0, screenH = 0, frameKey = '', nextDraw = 0;
  let touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
  const orders = [];

  const {t, select} = CFPhone;
  function settings() {
    player.classList.toggle('left', left);
    select('hand',left ? 'left' : 'right');
    select('areas',area);
    menu.textContent = state ? t('Пауза','Pause') : t('Меню','Menu');
    el('zoom').textContent = t(area.toFixed(1).replace('.',','),area.toFixed(1)) + '×';
    for (const [id,ru,en] of [['map','Карта','Map'],['zoom','Изменить обзор','Field of view'],
      ['grenade','Граната','Grenade'],['rocket','Ракета','Rocket'],['drawer','Бойцы','Squad']])
      el(id).setAttribute('aria-label',t(ru,en));
  }
  settings();
  window.addEventListener('cf-language',settings);
  for (const button of el('hand').children) button.onclick = () => {
    left = button.value === 'left';
    save('hand',button.value);
    settings();
  };
  function zoom(value) {
    area = value;
    save('area',area);
    settings();
    layout();
  }
  for (const button of el('areas').children) button.onclick = () => zoom(Number(button.value));
  el('zoom').onclick = () => zoom(areas[(areas.indexOf(area)+1) % areas.length]);

  // Follow the leader in world space. The engine can scroll its SDL surface
  // independently, so compensate that integer offset immediately, and only
  // smooth the world target. Never feed the filtered position into simulation.
  let focus, lastTime = 0, animation = 0;
  function follow(now) {
    animation = 0;
    if (!state || paused || overview) return;
    const x = state.cameraX + state.x, y = state.cameraY + state.y;
    const fraction = 1 - Math.exp(-Math.min(65,Math.max(0,now-lastTime))/88);
    lastTime = now;
    const dx = x-focus.x, dy = y-focus.y;
    if (Math.abs(dx) + Math.abs(dy) < 0.04 || Math.hypot(dx,dy) > 125) {
      focus.x = x; focus.y = y;
    } else {
      focus.x += dx * fraction;
      focus.y += dy * fraction;
      animation = requestAnimationFrame(follow);
    }
    layout();
  }
  function track() {
    const x = state.cameraX + state.x, y = state.cameraY + state.y;
    if (!focus) focus = {x,y};
    if (!animation && !paused && !overview && (x !== focus.x || y !== focus.y)) {
      lastTime = performance.now();
      animation = requestAnimationFrame(follow);
    }
    layout();
  }

  // Fill only otherwise empty margins. The source is the current level's
  // tile layer, sampled before sprites. The reflected pixels never accept input.
  const terrainCanvas = document.createElement('canvas'), edges = el('edges');
  const edgeContext = edges.getContext('2d');
  let terrainKey = '', edgeKey = '', lastSample = 0;
  function terrain(heap,base,palette,stride,cx,cy) {
    if (!state || !view || !view.margin || paused || overview) return;
    const w = Math.min(state.size, state.mapW), h = Math.min(state.size, state.mapH);
    const key = [w,h,cx,cy].join();
    const now = performance.now();
    if (key === terrainKey && now-lastSample < 450) return;
    if (terrainCanvas.width !== w) terrainCanvas.width = w;
    if (terrainCanvas.height !== h) terrainCanvas.height = h;
    CFPhone.copy(terrainCanvas,heap,base,palette,stride,48,0);
    terrainKey = key;
    lastSample = now;
    edgeKey = '';
    drawEdges();
  }
  function drawEdges() {
    if (!terrainKey || !view?.margin) { edges.hidden = true; return; }
    edges.hidden = false;
    const {scale,l,t,mw,mh} = view;
    const w = Math.ceil(screenW/scale), h = Math.ceil(screenH/scale);
    const x = Math.round(l/scale), y = Math.round(t/scale);
    const key = [x,y,w,h].join();
    if (edgeKey === key) return;
    edgeKey = key;
    if (edges.width !== w) edges.width = w;
    if (edges.height !== h) edges.height = h;
    edgeContext.imageSmoothingEnabled = false;
    for (let i = Math.floor(-x/mw); i*mw+x < w; ++i) {
      for (let j = Math.floor(-y/mh); j*mh+y < h; ++j) {
        edgeContext.setTransform(i&1 ? -1 : 1,0,0,j&1 ? -1 : 1,
          x+(i+(i&1))*mw, y+(j+(j&1))*mh);
        edgeContext.drawImage(terrainCanvas,0,0,mw,mh);
      }
    }
  }
  function layout() {
    if (!state || !focus || !screenW || !screenH || overview) return;
    const {mapW,mapH,cameraX,cameraY,size} = state;
    const w = screenW, h = screenH;
    const mw = clamp(mapW - cameraX,1,size), mh = clamp(mapH - cameraY,1,size);
    const normal = Math.max(Math.sqrt(w*h / (272*200*area)),w/size,h/size);
    const scale = Math.min(normal*1.23, Math.max(normal,w/mw,h/mh));
    const offset = (length,full,target) => length >= full
      ? (length-full)/2 : clamp(length/2-target*scale,length-full,0);
    const l = offset(w,mw*scale,focus.x-cameraX), top = offset(h,mh*scale,focus.y-cameraY);
    const key = [scale,mw,mh,size,w,h].join();
    const style = canvas.style;
    if (key !== frameKey) {
      frameKey = key;
      style.setProperty('--cw',(size+48)*scale+'px');
      style.setProperty('--ch',size*scale+'px');
      style.clipPath = 'inset(0 '+((size-mw)*scale)+'px '+((size-mh)*scale)+'px '+(48*scale)+'px)';
      screen.classList.add('field');
    } else if (view && view.l === l && view.t === top) return;
    view = {l,t:top,scale,mw,mh,margin:mw*scale<w-0.5 || mh*scale<h-0.5};
    style.setProperty('--cx',(l-48*scale)+'px');
    style.setProperty('--cy',top+'px');
    drawEdges();
  }
  function normalScreen() {
    cancelAnimationFrame(animation);
    animation = 0;
    edges.hidden = true;
    screen.classList.remove('field');
    canvas.style.clipPath = '';
    frameKey = '';
    view = null;
  }
  new ResizeObserver(([entry]) => {
    screenW = entry.contentRect.width;
    screenH = entry.contentRect.height;
    cancel();
    layout();
  }).observe(screen);

  // Draw only when an indexed source pixel or its palette entry changed.
  // The image data belongs to JS. A WASM heap growth cannot invalidate it.
  const images = new WeakMap();
  function panel(target, sx, sy, heap, pixels, palette, height) {
    const w = target.width, h = target.height;
    if (sy < 0 || sy + h > height) return;
    let img = images.get(target);
    if (!img || img.height !== h) {
      img = new ImageData(w, h);
      images.set(target, img);
    }
    const bytes = img.data;
    let dirty = false, i = 0;
    for (let row = 0; row < h; row++) {
      let src = pixels + (sy + row) * 48 + sx;
      for (let col = 0; col < w; col++) {
        const index = heap[src++] % 255; // SDL treats both 0 and 255 as black.
        const c = palette + index * 4;
        const r = index ? heap[c+2] : 0, g = index ? heap[c+1] : 0, b = index ? heap[c] : 0;
        if (bytes[i] !== r || bytes[i+1] !== g || bytes[i+2] !== b || bytes[i+3] !== 255) {
          dirty = true;
          bytes[i] = r; bytes[i+1] = g; bytes[i+2] = b; bytes[i+3] = 255;
        }
        i += 4;
      }
    }
    if (dirty) target.getContext('2d').putImageData(img, 0, 0);
  }
  const label = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  function frame(heap, pixels, palette, size, mapW, mapH, cameraX, cameraY, x, y,
                 team, grenades, rockets, a, b, c, na, nb, nc, hasMap, current, enabled) {
    if (!mapW || !mapH) return;
    const offsets = [a,b,c], counts = [na,nb,nc], ammo = [grenades,rockets];
    if (!state) {
      CFPhone.leave();
      menu.textContent = t('Пауза','Pause');
      hud.hidden = false;
      shade.hidden = true;
      nextDraw = 0;
    }
    if (team !== state?.team || (armed >= 0 && !ammo[armed])) arm(-1);
    state = {size, mapW, mapH, cameraX, cameraY,
      x: x === -1 ? state?.x ?? size/2 : x,
      y: y === -1 ? state?.y ?? size/2 : y, team, offsets, counts, ammo, current, enabled};
    track();
    if (performance.now() < nextDraw) return;
    nextDraw = performance.now() + 65;
    const draw = (node, sx, sy) => panel(node, sx, sy, heap, pixels, palette, size);
    const top = offsets[team] || 0;
    el('map').hidden = !hasMap;
    if (hasMap) draw(el('map').firstElementChild, 0, size - 11);
    draw(el('squad').firstElementChild, 0, top);
    label(el('squad').lastElementChild, t('Бойцы · ','Squad · ') + (counts[team] || 0));
    weapons.forEach((button, i) => {
      draw(button.firstElementChild, i ? 36 : 0, top + 14);
      label(button.lastElementChild, String(ammo[i]));
      button.disabled = !ammo[i] || team < 0 || !enabled;
    });
    if (!drawer.hidden) {
      const rows = Math.max(...counts.map((n,i) => n ? offsets[i] + 34 + 12*n : 0));
      if (rows > 0 && rows < size && roster.height !== rows) roster.height = rows;
      draw(roster, 0, 0);
    }
  }
  function showRoster(open) {
    drawer.hidden = !open;
    el('squad').setAttribute('aria-expanded', String(open));
    if (open) {
      arm(-1); nextDraw = 0;
      drawer.scrollTop = 0;
    }
  }
  // A small thumb movement used to cancel the browser's synthetic click.
  // Accept tap or upward pull on the emblem and suppress the follow-up click.
  const squad = el('squad');
  let grip, ignoreClickUntil = 0;
  squad.addEventListener('pointerdown',e => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    e.preventDefault();
    grip = {id:e.pointerId,y:e.clientY};
    if (e.isTrusted) squad.setPointerCapture(e.pointerId);
  });
  squad.addEventListener('pointercancel',() => { grip = null; });
  squad.addEventListener('pointerup',e => {
    if (grip?.id !== e.pointerId) return;
    e.preventDefault();
    showRoster(e.clientY < grip.y - 12 || drawer.hidden);
    grip = null;
    ignoreClickUntil = performance.now()+600;
  });
  squad.onclick = e => {
    if (!e.detail || performance.now() > ignoreClickUntil) showRoster(drawer.hidden);
  };
  el('drawer-close').onclick = () => showRoster(false);
  window.addEventListener('pointerdown',e => {
    if (!drawer.hidden && !drawer.contains(e.target) && !squad.contains(e.target) && e.target !== canvas)
      showRoster(false);
  },true);
  function arm(index) {
    armed = index;
    weapons.forEach((node,i) => node.setAttribute('aria-pressed', String(i === armed)));
  }

  // One sample per native mouse poll. Keep a released sample between taps.
  // The original special action requires right before both, then right up.
  function queue(point, sequence) {
    for (const buttons of sequence) orders.push({...point, buttons});
  }
  const clickPanel = (x,y) => queue({x,y}, [1,1,0]);
  roster.onclick = e => {
    if (!state) return;
    const box = roster.getBoundingClientRect();
    const x = Math.floor((e.clientX - box.left) * 48 / box.width);
    const y = Math.floor((e.clientY - box.top) * roster.height / box.height);
    clickPanel(x, y);
    canvas.focus({preventScroll:true});
  };
  weapons.forEach((button,i) => button.onclick = () => {
    if (!state || state.team < 0) return;
    showRoster(false);
    if (armed === i) { arm(-1); return; }
    arm(i);
    clickPanel(i ? 41 : 6, state.offsets[state.team] + 20);
  });

  function fieldPoint(t) {
    const {scale, l, t:top, mw, mh} = view;
    return {
      world: true,
      x: state.cameraX + clamp(Math.floor((t.x - l) / scale), 0, mw - 1),
      y: state.cameraY + clamp(Math.floor((t.y - top) / scale), 0, mh - 1)
    };
  }
  function poll() {
    if (!state || paused || overview || !view) return -1;
    const event = orders.shift();
    let point = event;
    if (!point && contact?.firing) point = {...fieldPoint(contact), buttons:2};
    if (!point) {
      if (!touch) return -1;
      point = {x: state.x + 48, y: state.y, buttons:0};
    }
    let {x,y,buttons} = point;
    if (point.world) {
      x = clamp(x - state.cameraX, 0, state.size - 1) + 48;
      y = clamp(y - state.cameraY, 0, state.size - 1);
    }
    return (x | (y << 10) | (buttons << 20));
  }
  function cancel() {
    clearTimeout(hold);
    contact = null;
    orders.length = 0;
  }
  function fire() {
    if (!contact || !state || !view || contact.firing) return;
    contact.firing = true;
    arm(-1);
    queue(fieldPoint(contact), [2]);
  }
  function pointer(e) {
    if (e.target !== canvas) return;
    const field = state && view && !overview && !paused;
    const mouse = e.pointerType === 'mouse';
    if (mouse && !e.isTrusted) return;
    if (e.type === 'pointerdown') {
      if (contact) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      touch = !mouse;
      CFPhone.audio();
    }
    if (mouse && !(field && (armed >= 0 || contact || !drawer.hidden))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'pointerdown') {
      canvas.focus({preventScroll:true});
      if (!drawer.hidden) { showRoster(false); return; }
      if (!shade.hidden || (field && !state.enabled)) return;
      if (e.isTrusted) canvas.setPointerCapture(e.pointerId);
      contact = {id:e.pointerId, x:e.clientX, y:e.clientY, x0:e.clientX, y0:e.clientY,
                 started:performance.now(), field:!!field, moved:false};
      if (field && armed < 0) hold = setTimeout(fire, 190);
      return;
    }
    if (!contact || contact.id !== e.pointerId) return;
    if (e.type === 'pointercancel' || e.type === 'lostpointercapture') { cancel(); return; }
    contact.x = e.clientX; contact.y = e.clientY;
    if (Math.hypot(contact.x-contact.x0, contact.y-contact.y0) > 14) contact.moved = true;
    if (e.type !== 'pointerup') return;
    clearTimeout(hold);
    if (contact.field && field) {
      if (!contact.firing && armed < 0 && performance.now() - contact.started >= 190) fire();
      if (!contact.firing && !contact.moved) {
        queue(fieldPoint(contact), armed < 0 ? [1,1,0] : [2,2,3,3,2,0]);
        arm(-1);
      }
    } else if (!contact.field && !field && !contact.moved) {
      menuClick(e.clientX, e.clientY);
    }
    contact = null;
  }
  for (const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])
    window.addEventListener(type, pointer, {capture:true,passive:false});

  // Send an SDL click to skip a cinematic or return from the map.
  let releaseTimer, release;
  function menuClick(x,y) {
    release?.();
    const send = (type,button,buttons) => canvas.dispatchEvent(new PointerEvent(type, {
      bubbles:true,cancelable:true,view:window,pointerType:'mouse',pointerId:1,
      isPrimary:true,clientX:x,clientY:y,button,buttons
    }));
    send('pointermove',-1,0);
    send('pointerdown',0,1);
    release = () => { clearTimeout(releaseTimer); send('pointerup',0,0); release = null; };
    releaseTimer = setTimeout(release, 85);
  }
  function key(letter) {
    canvas.focus({preventScroll:true});
    for (const type of ['keydown','keyup']) canvas.dispatchEvent(new KeyboardEvent(type,{
      key:letter,code:'Key'+letter.toUpperCase(),keyCode:letter.toUpperCase().charCodeAt(0),
      which:letter.toUpperCase().charCodeAt(0),bubbles:true,cancelable:true
    }));
  }
  function pause(value) {
    cancel();
    showRoster(false);
    if (value && window.Module?.gameId) {
      CFRun.flush();
      CFHub.menu(!!state);
    }
    paused = value;
    shade.hidden = !value;
    if (!value) canvas.focus({preventScroll:true});
  }
  function mapMode(value) {
    cancel();
    showRoster(false);
    overview = value;
    screen.classList.toggle('overview',value);
    menu.hidden = hud.hidden = value;
    el('close-map').hidden = !value;
    if (value) normalScreen();
    else {
      el('overview').hidden = el('backdrop').hidden = true;
      release?.();
      layout();
    }
  }
  function end() {
    cancel();
    arm(-1);
    showRoster(false);
    state = null;
    focus = null; terrainKey = edgeKey = "";
    overview = paused = false;
    screen.classList.remove('overview');
    el('overview').hidden = el('backdrop').hidden = true;
    normalScreen();
    hud.hidden = shade.hidden = el('close-map').hidden = true;
    menu.hidden = false;
    menu.textContent = t('Меню','Menu');
  }
  menu.onclick = () => state ? key('p') : pause(true);
  el('resume').onclick = () => state ? key('p') : pause(false);
  el('map').onclick = () => { cancel(); key('m'); };
  el('plan').onclick = el('close-map').onclick = () => menuClick(screenW/2,screenH/2);
  window.addEventListener('blur', () => { cancel(); release?.(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    cancel();
    if (state?.enabled && !paused && !overview) key('p');
  });
  function center(axis, fallback) {
    if (!view) return fallback;
    return Math.round((axis ? screenH/2 - view.t : screenW/2 - view.l) / view.scale);
  }
  globalThis.CFPad = {frame, terrain, advance: () => menuClick(screenW/2,screenH/2), poll, pause, overview:mapMode, end, center,
    get state() { return state; }, get touch() { return touch; }};
})();
