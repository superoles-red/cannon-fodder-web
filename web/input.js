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

  function settings() {
    player.classList.toggle('left', left);
    el('hand').textContent = left ? 'Управление левой рукой' : 'Управление правой рукой';
    el('zoom').textContent = area.toFixed(1).replace('.', ',') + '×';
  }
  settings();
  el('hand').onclick = () => {
    left = !left;
    save('hand', left ? 'left' : 'right');
    settings();
  };
  el('zoom').onclick = () => {
    area = areas[(areas.indexOf(area) + 1) % areas.length];
    save('area', area);
    settings();
    layout();
  };

  // The PC panel takes 48 of 320 columns. Measure zoom by visible world
  // area, keeping exactly the same pixel scale in either orientation.
  function layout() {
    if (!state || !screenW || !screenH || overview) return;
    const {mapW, mapH, cameraX, cameraY, x, y, size} = state;
    const w = screenW, h = screenH;
    const mw = clamp(mapW - cameraX, 1, size), mh = clamp(mapH - cameraY, 1, size);
    const normal = Math.max(Math.sqrt(w * h / (272 * 200 * area)), w / size, h / size);
    // Some first stages are only 304x240. Keep the extra room black rather
    // than revealing the renderer's padding or magnifying a tiny strip.
    const scale = Math.min(normal * 1.23, Math.max(normal, w / mw, h / mh));
    const offset = (length, full, focus) => Math.round(length >= full
      ? (length - full) / 2 : clamp(length / 2 - focus * scale, length - full, 0));
    const l = offset(w, mw * scale, x), t = offset(h, mh * scale, y);
    const key = [l,t,scale,mw,mh].join('/');
    if (key === frameKey) return;
    frameKey = key;
    view = {l,t,scale,mw,mh};
    const style = canvas.style;
    style.setProperty('--cw', (size + 48) * scale + 'px');
    style.setProperty('--ch', size * scale + 'px');
    style.setProperty('--cx', (l - 48 * scale) + 'px');
    style.setProperty('--cy', t + 'px');
    style.clipPath = 'inset(0 ' + ((size - mw) * scale) + 'px ' +
      ((size - mh) * scale) + 'px ' + (48 * scale) + 'px)';
    screen.classList.add('field');
  }
  function normalScreen() {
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
      menu.textContent = 'Пауза';
      hud.hidden = false;
      shade.hidden = true;
      nextDraw = 0;
    }
    if (team !== state?.team || (armed >= 0 && !ammo[armed])) arm(-1);
    state = {size, mapW, mapH, cameraX, cameraY,
      x: x === -1 ? state?.x ?? size/2 : x,
      y: y === -1 ? state?.y ?? size/2 : y, team, offsets, counts, ammo, current, enabled};
    layout();
    if (performance.now() < nextDraw) return;
    nextDraw = performance.now() + 65;
    const draw = (node, sx, sy) => panel(node, sx, sy, heap, pixels, palette, size);
    const top = offsets[team] || 0;
    el('map').hidden = !hasMap;
    if (hasMap) draw(el('map').firstElementChild, 0, size - 11);
    draw(el('squad').firstElementChild, 0, top);
    label(el('squad').lastElementChild, 'Бойцы · ' + (counts[team] || 0));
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
    if (open) { arm(-1); nextDraw = 0; }
  }
  el('squad').onclick = () => showRoster(drawer.hidden);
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
      const audio = window.Module?.SDL3?.audioContext;
      if (audio && audio.state !== 'running') audio.resume().catch(() => {});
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

  // SDL still handles the original camp, save dialog, briefings and overview.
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
    else { release?.(); layout(); }
  }
  function end() {
    cancel();
    arm(-1);
    showRoster(false);
    state = null;
    overview = paused = false;
    screen.classList.remove('overview');
    normalScreen();
    hud.hidden = shade.hidden = el('close-map').hidden = true;
    menu.hidden = false;
    menu.textContent = 'Меню';
  }
  menu.onclick = () => state ? key('p') : pause(true);
  el('resume').onclick = () => state ? key('p') : pause(false);
  el('map').onclick = () => { cancel(); key('m'); };
  el('close-map').onclick = () => menuClick(screenW/2,screenH/2);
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
  globalThis.CFPad = {frame, poll, pause, overview:mapMode, end, center,
    get state() { return state; }, get touch() { return touch; }};
})();
