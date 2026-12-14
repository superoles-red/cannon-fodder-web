(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const canvas = el('canvas'), screen = el('screen'), player = el('player');
  const hud = el('hud'), drawer = el('drawer');
  const panels = [el('roster'), el('roster-1'), el('roster-2')];
  const squad = el('squad'), others = [el('other-a'), el('other-b')];
  const menu = el('menu-key'), shade = el('shade');
  const weapons = [el('grenade'), el('rocket')];
  // 320x200 PC screen minus the 48px squad panel. Fit the complete
  // reference field, even if the device is much taller than it is wide.
  const fieldWidth=272, fieldHeight=200;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const save = (key, value) => { try { localStorage.setItem('cf-' + key, value); } catch {} };
  const read = key => { try { return localStorage.getItem('cf-' + key); } catch {} };
  let left = read('hand') === 'left';
  let displayed, help = false, shiftX=0, shiftY=0;
  let state, view, contact, hold, armed = -1, paused = false, overview = false;
  let revealSquad = false, mapCommand = 0;
  let screenW = 0, screenH = 0, frameKey = '', nextDraw = 0;
  let touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
  const orders = [];

  const {t, select} = CFPhone;
  function settings() {
    player.classList.toggle('left', left);
    select('hand',left ? 'left' : 'right');
    menu.textContent = state ? t('Пауза','Pause') : t('Меню','Menu');
    for (const [id,ru,en] of [['map','Карта','Map'],['squad-help','Как управлять отрядами','How to manage squads'],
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
  // Follow the leader in world space. The engine can scroll its SDL surface
  // independently, so compensate that integer offset immediately, and only
  // smooth the world target. Never feed the filtered position into simulation.
  let focus, anchor, lastTime = 0, animation = 0;
  function follow(now) {
    animation = 0;
    if (!state || paused || overview) return;
    const {x,y} = anchor;
    const fraction = 1 - Math.exp(-Math.min(65,Math.max(0,now-lastTime))/88);
    lastTime = now;
    const dx = x-focus.x, dy = y-focus.y;
    if (Math.abs(dx) + Math.abs(dy) < 0.2 || Math.hypot(dx,dy) > 125) {
      focus.x = x; focus.y = y;
    } else {
      focus.x += dx * fraction;
      focus.y += dy * fraction;
      animation = requestAnimationFrame(follow);
    }
    layout();
  }
  // frame() prepares the next buffer. Move the DOM only when SDL presents
  // that same buffer. Otherwise an idle native scroll shakes the whole map.
  function present() {
    if (!state || overview) return 0;
    if (paused) return textureShift();
    displayed = state;
    const x = displayed.cameraX + displayed.x, y = displayed.cameraY + displayed.y;
    // Ignore small changes of stance and a leader shuffling in place.
    // A change of squad takes effect immediately, even at close range.
    if (!focus) focus = {x,y};
    if (!anchor || anchor.team !== state.team) anchor = {x,y,team:state.team};
    else {
      anchor.x = clamp(anchor.x,x-3,x+3);
      anchor.y = clamp(anchor.y,y-3,y+3);
    }
    if (!animation && !paused && !overview && (anchor.x !== focus.x || anchor.y !== focus.y)) {
      lastTime = performance.now();
      animation = requestAnimationFrame(follow);
    }
    layout(true);
    return textureShift();
  }
  function textureShift() {
    return shiftX || shiftY ? (shiftX+128) | ((shiftY+128)<<8) : 0;
  }
  // Keep the canvas fixed while the internal origin settles. Only use
  // invisible spare pixels, leaving room for the next tracking frame.
  function align(camera,base,start,length,size,scale) {
    if (!touch || base===undefined) return 0;
    const d = camera-base;
    if (Math.abs(d)>40) return 0;
    const spare = d<0 ? -start : start+size*scale-length;
    return spare >= (Math.abs(d)+6)*scale ? d : 0;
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
  function layout(presenting=false) {
    if (!displayed || !focus || !screenW || !screenH || overview) return;
    const {mapW,mapH,cameraX,cameraY,size} = displayed;
    const w = screenW, h = screenH;
    const mw = clamp(mapW - cameraX,1,size), mh = clamp(mapH - cameraY,1,size);
    const scale = Math.min(w/fieldWidth,h/fieldHeight);
    // Clamp in world space first. Reserve space under the controls only at
    // real map edges, never along a moving edge of the engine's render buffer.
    const offset = (length,full,world,camera,before,after,minimum) => {
      // Spend only the extra space on HUD clearance. Even at a corner
      // reflected terrain must never displace the original field.
      const spare = Math.max(0,length-Math.min(minimum,full)*scale);
      before = Math.min(before,spare);
      after = Math.min(after,spare);
      const far = length - after - full*scale;
      const start = far > before ? (far+before)/2 : clamp(length/2-world*scale,far,before);
      const origin = Math.round(start*devicePixelRatio)/devicePixelRatio;
      // Let the native camera settle by a few pixels without snapping all
      // the way back to the controls on every reversal of its scroll.
      const buffer = (margin,distance) => Math.max(0,margin+(3-Math.abs(3-distance))*scale);
      const lower = camera+size<full ? length-size*scale-buffer(after,full-camera-size) : -Infinity;
      const upper = camera>0 ? buffer(before,camera) : Infinity;
      // A pre-v10 battle or a very long screen may exceed the native
      // surface. Centre the buffer instead of zooming in on both axes.
      if (lower>upper) return (length-size*scale)/2;
      return clamp(origin+camera*scale,lower,upper);
    };
    const l = offset(w,mapW,focus.x,cameraX,pad.left,pad.right,fieldWidth);
    const top = offset(h,mapH,focus.y,cameraY,pad.top,pad.bottom,fieldHeight);
    if (presenting) {
      shiftX=align(cameraX,view?.baseX,l,w,size,scale);
      shiftY=align(cameraY,view?.baseY,top,h,size,scale);
    }
    const key = [scale,mw,mh,size,w,h,shiftX,shiftY].join();
    const style = canvas.style;
    if (key !== frameKey) {
      frameKey = key;
      style.setProperty('--cw',(size+48)*scale+'px');
      style.setProperty('--ch',size*scale+'px');
      const clip = [shiftY,size-mw-shiftX,size-mh-shiftY,48+shiftX];
      style.clipPath = 'inset('+clip.map(n=>Math.max(0,n)*scale+'px').join(' ')+')';
      screen.classList.add('field');
    } else if (view && view.l===l && view.t===top && view.cameraX===cameraX && view.cameraY===cameraY) {
      if (!edgeKey && view.margin) drawEdges();
      return;
    }
    view = {l,t:top,scale,mw,mh,cameraX,cameraY,baseX:cameraX-shiftX,baseY:cameraY-shiftY,
      margin:l>0.5 || top>0.5 || l+mw*scale<w-0.5 || top+mh*scale<h-0.5};
    style.setProperty('--cx',(l-(48+shiftX)*scale)+'px');
    style.setProperty('--cy',(top-shiftY*scale)+'px');
    drawEdges();
  }
  function normalScreen() {
    cancelAnimationFrame(animation);
    animation = 0;
    edges.hidden = true;
    screen.classList.remove('field');
    canvas.style.clipPath = '';
    frameKey = '';
    shiftX=shiftY=0;
    view = null;
  }
  const pad = {top:0,bottom:0,left:0,right:0};
  function measureControls() {
    const compact = screenW>=520 && screenW>screenH;
    // Wide displays have extra room at the sides instead of below the
    // squad. Leave the two corner controls outside the playable edge.
    const side = compact ? Math.min(122,(screenW - fieldWidth*screenH/fieldHeight)/2) : 0;
    pad.left = Math.max(18,side,parseFloat(getComputedStyle(el('map')).left)+6);
    pad.right = Math.max(18,side,parseFloat(getComputedStyle(menu).right)+6);
    pad.top = menu.offsetTop + Math.max(46,menu.offsetHeight) + 12;
    if (hud.hidden) pad.bottom = compact ? 76 : 116;
    else if (drawer.hidden) pad.bottom = Math.max(0,screenH - Math.min(el('groups').offsetTop,el('rocket').offsetTop)) + 10;
    layout();
  }
  const controlSize = new ResizeObserver(measureControls);
  for (const control of [menu,el('groups'),el('rocket')]) controlSize.observe(control);
  new ResizeObserver(([entry]) => {
    screenW = entry.contentRect.width;
    screenH = entry.contentRect.height;
    cancel();
    measureControls();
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
                 team, grenades, rockets, a, b, c, na, nb, nc, hasMap, current, enabled, ready=true) {
    if (!mapW || !mapH) return;
    const offsets = [a,b,c], counts = [na,nb,nc], ammo = [grenades,rockets];
    if (!state) {
      CFPhone.leave();
      menu.textContent = t('Пауза','Pause');
      hud.hidden = !ready;
      shade.hidden = true;
      nextDraw = 0;
    }
    if (team !== state?.team) {
      arm(-1);
      revealSquad=true;
      nextDraw=0;
    } else if (armed >= 0 && !ammo[armed]) arm(-1);
    state = {size, mapW, mapH, cameraX, cameraY,
      x: x === -1 ? state?.x ?? size/2 : x,
      y: y === -1 ? state?.y ?? size/2 : y, team, offsets, counts, ammo, current, enabled, ready};
    if (!displayed) present();
    // A split updates the counts first. Wait for the PC to finish its
    // multi-frame redraw so old names never appear under a new emblem.
    if (!ready || performance.now() < nextDraw) return;
    if (!overview && hud.hidden) hud.hidden=false;
    nextDraw = performance.now() + 65;
    const draw = (node, sx, sy) => panel(node, sx, sy, heap, pixels, palette, size);
    const top = offsets[team] || 0;
    // A sidebar redraw must not leave a one-frame hole over the playfield.
    el('map').hidden = !Module.gameId;
    el('map').disabled = !hasMap;
    if (hasMap) draw(el('map').firstElementChild, 0, size - 11);
    // All emblems are live slices of the original sidebar. Use the engine's
    // actual slot index, including when the middle group has disappeared.
    const active=team>=0 && counts[team] ? team : counts.findIndex(Boolean);
    const spare=[0,1,2].filter(i=>counts[i]>0 && i!==active);
    const badge=(button,i)=>{
      if (i<0 || i===undefined) { button.hidden=true; return; }
      if (button.hidden) button.hidden=false;
      draw(button.firstElementChild,0,offsets[i]);
      label(button.children[1],String(counts[i]));
      const name=t('Отряд ','Squad ')+(i+1)+t(', бойцов ', ', soldiers ')+counts[i];
      const hint=button!==squad ? t('Выбрать. ','Select. ') :
        drawer.hidden ? t('Показать бойцов. ','View squad. ') : t('Закрыть. ','Close. ');
      if (button.getAttribute('aria-label')!==hint+name) button.setAttribute('aria-label',hint+name);
      if (button.dataset.team!==String(i)) {
        button.dataset.team=String(i);
        button.style.order=String(i);
      }
      button.disabled=button!==squad && !enabled;
    };
    badge(squad,active);
    others.forEach((button,k)=>badge(button,spare[k]));
    weapons.forEach((button, i) => {
      draw(button.firstElementChild, i ? 36 : 0, top + 14);
      label(button.lastElementChild, String(ammo[i]));
      button.disabled = !ammo[i] || team < 0 || !enabled;
    });
    if (!drawer.hidden) {
      panels.forEach((panel,i)=>{
        const height=34+12*counts[i];
        panel.hidden=!counts[i] || offsets[i]+height>size;
        if (panel.hidden) return;
        if (panel.height!==height) panel.height=height;
        draw(panel,0,offsets[i]);
      });
      if (revealSquad && active>=0) {
        // After a split keep the new group's emblem within thumb reach.
        const panel=panels[active];
        if (panel.offsetTop<drawer.scrollTop ||
            panel.offsetTop+panel.offsetHeight>drawer.scrollTop+drawer.clientHeight)
          drawer.scrollTop=panel.offsetTop;
        revealSquad=false;
      }
    }
  }
  function showRoster(open) {
    el('squad-help').hidden = drawer.hidden = !open;
    squad.setAttribute('aria-expanded', String(open));
    if (open) {
      arm(-1); nextDraw = 0;
      drawer.scrollTop = 0;
      revealSquad=true;
    }
  }
  // A small thumb movement used to cancel the browser's synthetic click.
  // Accept tap or upward pull on the emblem and suppress the follow-up click.
  let grip, suppressClick = false;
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
    suppressClick = true;
  });
  squad.onclick = () => showRoster(drawer.hidden);
  // Closing the list on pointerup can put another emblem under the finger.
  // Reject that same gesture's compatibility click, even if retargeted by
  // Chromium. A new touch or mouse press is immediately usable.
  window.addEventListener('click',e => {
    if (!suppressClick || !e.detail) return;
    suppressClick=false;
    e.preventDefault();
    e.stopImmediatePropagation();
  },true);
  window.addEventListener('pointerdown',e => {
    suppressClick=false;
    if (!drawer.hidden && !help && !drawer.contains(e.target) && !squad.contains(e.target) &&
        e.target !== el('squad-help') && e.target !== canvas)
      showRoster(false);
  },true);
  function arm(index) {
    armed = index;
    weapons.forEach((node,i) => node.setAttribute('aria-pressed', String(i === armed)));
  }

  // One sample per native mouse poll. Keep a released sample between taps.
  // The original special action requires right before both, then right up.
  function queue(point, sequence) {
    sequence.forEach((buttons,i)=>orders.push({...point,buttons,first:i===0}));
  }
  const clickPanel = (group,x,y) => queue({group,x,y}, [1,1,0]);
  for (const button of others) button.onclick = () => {
    const i=Number(button.dataset.team);
    // The camera briefly disables native input while changing leaders.
    // Keep new selections in the ordered input stream during that fade.
    if (!state?.counts[i] || state.team===i || paused || overview) return;
    arm(-1);
    clickPanel(i,23,6);
    canvas.focus({preventScroll:true});
  };
  panels.forEach((panel,i)=>panel.onclick = e => {
    if (!state?.counts[i] || paused || overview) return;
    const box = panel.getBoundingClientRect();
    const x = clamp(Math.floor((e.clientX-box.left)*48/box.width),0,47);
    const y = clamp(Math.floor((e.clientY-box.top)*panel.height/box.height),0,panel.height-1);
    clickPanel(i,x,y);
    canvas.focus({preventScroll:true});
  });
  weapons.forEach((button,i) => button.onclick = () => {
    if (!state || state.team < 0) return;
    showRoster(false);
    if (armed === i) { arm(-1); return; }
    arm(i);
    clickPanel(state.team,i ? 41 : 6,20);
  });

  function fieldPoint(t) {
    const {scale, l, t:top, mw, mh} = view;
    return {
      world: true,
      x: view.cameraX + clamp(Math.floor((t.x - l) / scale), 0, mw - 1),
      y: view.cameraY + clamp(Math.floor((t.y - top) / scale), 0, mh - 1)
    };
  }
  function poll(ready=true) {
    if (!state || paused || overview || !view) return -1;
    // Delay only the start of a new gesture. Always let the current one
    // release, even when the sidebar is being rebuilt between samples.
    let point = (ready || orders[0]?.first===false) ? orders.shift() : null;
    if (point && point.group!==undefined) {
      const i=point.group;
      if (state.counts[i] && point.y < 34+12*state.counts[i]) point.y+=state.offsets[i];
      else point=null;
    }
    if (!point && ready && contact?.firing) point = {...fieldPoint(contact), buttons:2};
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
      if (!shade.hidden || mapCommand || overview || (field && !state.enabled)) return;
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
  // Only cinematics use an SDL click. The overview has its own command.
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
  el('squad-help').onclick=()=>{
    if (!state || drawer.hidden || paused || overview || help) return;
    help=true;
    key('p');
  };
  function pause(value) {
    cancel();
    if (help) {
      paused=value;
      if (value) {
        if (Module.gameId) CFRun.flush();
        CFHub.squadHelp(()=>{el('hub').close();key('p');});
      } else {
        help=false;
        canvas.focus({preventScroll:true});
        present();
      }
      return;
    }
    showRoster(false);
    el('stage').inert=el('controls').inert=screen.inert=value;
    if (value) {
      mapCommand=0;
      el('resume').hidden=!state;
      el('menu-close').hidden=!!state;
      el('back').hidden=!!state;
      el('fullscreen').hidden=!!state || !(player.requestFullscreen || player.webkitRequestFullscreen);
    }
    if (value && window.Module?.gameId) {
      CFRun.flush();
      CFHub.menu(!!state);
    }
    paused = value;
    shade.hidden = !value;
    if (!value) canvas.focus({preventScroll:true});
    else el(state?'resume':'menu-close').focus({preventScroll:true});
  }
  function mapMode(value) {
    cancel();
    showRoster(false);
    mapCommand=0;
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
    state = displayed = null;
    help=false;
    mapCommand=0;
    anchor = focus = null; terrainKey = edgeKey = "";
    overview = paused = false;
    el('stage').inert=el('controls').inert=screen.inert=false;
    screen.classList.remove('overview');
    el('overview').hidden = el('backdrop').hidden = true;
    normalScreen();
    hud.hidden = shade.hidden = el('close-map').hidden = true;
    menu.hidden = false;
    menu.textContent = t('Меню','Menu');
  }
  menu.onclick = () => state ? key('p') : pause(true);
  el('menu-close').onclick = () => pause(false);
  el('resume').onclick = () => {
    if (!paused || !state) return;
    CFHub.confirm(t('Продолжить','Resume'),t('Вернуться в бой?','Return to battle?'),()=>{
      el('hub').close();
      key('p');
    });
  };
  let press;
  function mapButton(button,action) {
    button.onpointerdown = e => {
      if (!e.isPrimary || e.button!==0 || button.disabled) return;
      e.stopPropagation();
      e.preventDefault();
      cancel();
      if (e.isTrusted) button.setPointerCapture(e.pointerId);
      press={button,id:e.pointerId,x:e.clientX,y:e.clientY};
    };
    button.onpointercancel=()=>{press=null;};
    button.onpointerup=e=>{
      if (press?.id!==e.pointerId || press.button!==button) return;
      e.preventDefault();
      e.stopPropagation();
      const moved=Math.hypot(e.clientX-press.x,e.clientY-press.y);
      press=null;
      suppressClick=true;
      if (moved<28) action();
    };
    button.onclick=action;
  }
  function overviewRequest(open) {
    if (mapCommand || paused || !state || overview===open || (open && el('map').disabled)) return;
    cancel();
    showRoster(false);
    arm(-1);
    mapCommand=open?1:-1;
    canvas.focus({preventScroll:true});
  }
  mapButton(el('map'),()=>overviewRequest(true));
  mapButton(el('close-map'),()=>overviewRequest(false));
  el('plan').onclick=()=>overviewRequest(false);
  // Recheck the painted buttons at both ends of a tap. In particular,
  // WebKit can deliver an old click target after rotating the camp screen.
  let tap;
  function commandAt(e) {
    if (el('hub').open || el('options').open || !el('launcher').hidden || !el('files').hidden) return;
    const selector = shade.hidden ? '#menu-key,#scene-content button,#skip' : '#shade button';
    for (const button of player.querySelectorAll(selector)) {
      if (button.disabled || button.closest('[inert]')) continue;
      const r=button.getBoundingClientRect();
      if (e.clientX>=r.left && e.clientX<r.right && e.clientY>=r.top && e.clientY<r.bottom) return button;
    }
  }
  window.addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.pointerType!=='touch' || state && shade.hidden) return;
    const button=commandAt(e);
    if (!button) return;
    tap={button,id:e.pointerId,x:e.clientX,y:e.clientY};
    e.preventDefault();
    e.stopImmediatePropagation();
  },true);
  window.addEventListener('pointerup',e=>{
    if (tap?.id!==e.pointerId) return;
    const {button,x,y}=tap;
    tap=null;
    suppressClick=true;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (Math.hypot(e.clientX-x,e.clientY-y)<18 && commandAt(e)===button) button.click();
  },true);
  window.addEventListener('pointercancel',()=>{tap=null;},true);
  for (const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])
    window.addEventListener(type, pointer, {capture:true,passive:false});

  function interrupt() {
    for (const [node,point] of [[canvas,contact],[squad,grip],[press?.button,press]]) {
      if (point && node.hasPointerCapture(point.id)) node.releasePointerCapture(point.id);
    }
    tap=grip=press=null;
    suppressClick=true;
    cancel();
    release?.();
  }
  function resize() {
    interrupt();
    screenW=screen.clientWidth;
    screenH=screen.clientHeight;
    frameKey=edgeKey='';
    measureControls();
    requestAnimationFrame(measureControls);
  }
  window.addEventListener('blur',interrupt);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    cancel();
    if (state?.enabled && !paused && !overview) key('p');
  });
  function center(axis, fallback) {
    if (!view) return fallback;
    return Math.round((axis ? screenH/2 - view.t : screenW/2 - view.l) / view.scale);
  }
  globalThis.CFPad = {frame, present, resize, terrain, advance: () => menuClick(screenW/2,screenH/2), poll, pause, overview:mapMode, end, center,
    get view() { return view; },
    get mapCommand() { return mapCommand; }, get state() { return state; }, get touch() { return touch; }};
})();
