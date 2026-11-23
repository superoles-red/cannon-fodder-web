(() => {
  const canvas = document.getElementById('canvas');
  const fireButton = document.getElementById('fire-toggle');
  const pauseButton = document.getElementById('menu-key');
  let fire = false;
  let contact = null;
  let active = null;
  let timer = 0;
  let lastRelease = -Infinity;
  const waiting = [];

  // The original engine polls the mouse once per logic tick. Keep even a very
  // quick tap down for a tick, and retain the release between consecutive taps.
  const sampleTime = 80;

  function mouse(type, gesture, button, buttons) {
    canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, view: window,
      pointerType: 'mouse', pointerId: 1, isPrimary: true,
      clientX: gesture.x, clientY: gesture.y,
      button, buttons
    }));
  }

  function pump() {
    clearTimeout(timer);
    const now = performance.now();
    if (active) {
      if (!active.ended && !active.grenades && !active.leftDown) return;
      const remaining = active.changed + sampleTime - now;
      if (remaining > 0) {
        timer = setTimeout(pump, remaining);
        return;
      }
      // Cannon Fodder's special weapon needs the right button already sampled
      // on the tick before the left one is pressed at the same target.
      if (active.leftDown || active.grenades) {
        if (active.leftDown) {
          active.leftDown = false;
          mouse('pointerup', active, 0, 2);
        } else {
          active.grenades--;
          active.leftDown = true;
          mouse('pointerdown', active, 0, 3);
        }
        active.changed = now;
        timer = setTimeout(pump, sampleTime);
        return;
      }
      mouse('pointerup', active, active.button, 0);
      active = null;
      lastRelease = now;
    }
    if (!waiting.length) return;
    const gap = lastRelease + sampleTime - now;
    if (gap > 0) {
      timer = setTimeout(pump, gap);
      return;
    }
    active = waiting.shift();
    active.changed = now;
    mouse('pointermove', active, -1, 0);
    mouse('pointerdown', active, active.button, active.button === 2 ? 2 : 1);
    if (active.ended || active.grenades) timer = setTimeout(pump, sampleTime);
  }

  function cancel() {
    clearTimeout(timer);
    if (active?.leftDown) mouse('pointerup', active, 0, 2);
    if (active) mouse('pointerup', active, active.button, 0);
    lastRelease = -Infinity;
    active = contact = null;
    waiting.length = 0;
  }

  function position(gesture, touch) {
    const rect = canvas.getBoundingClientRect();
    gesture.x = Math.max(rect.left, Math.min(rect.right - 0.5, touch.clientX));
    gesture.y = Math.max(rect.top, Math.min(rect.bottom - 0.5, touch.clientY));
  }

  function touchInput(event) {
    if (event.target !== canvas || event.pointerType === 'mouse') return;
    // SDL uses Pointer Events too. It must receive only the converted mouse
    // action, otherwise every shot would issue an extra left click.
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === 'pointerdown' || event.type === 'pointerup') {
      const audio = window.Module?.SDL3?.audioContext;
      if (audio && (audio.state === 'suspended' || audio.state === 'interrupted')) {
        audio.resume().catch(() => {});
      }
    }
    if (event.type === 'pointerdown') {
      canvas.focus({preventScroll: true});
      if (canvas.hasPointerCapture(event.pointerId) === false && event.isTrusted) {
        canvas.setPointerCapture(event.pointerId);
      }
      if (!contact) {
        contact = {id: event.pointerId, button: fire ? 2 : 0, ended: false, grenades: 0};
        position(contact, event);
        waiting.push(contact);
      } else if (contact.button === 2 && contact.id !== event.pointerId) {
        contact.grenades++;
      }
      pump();
      return;
    }
    if (!contact || event.pointerId !== contact.id) return;
    if (event.type === 'pointercancel' || event.type === 'lostpointercapture') {
      cancel();
      return;
    }
    position(contact, event);
    if (event.type === 'pointermove' && contact === active) {
      const buttons = contact.button === 2 ? (contact.leftDown ? 3 : 2) : 1;
      mouse('pointermove', active, -1, buttons);
    }
    if (event.type === 'pointerup') {
      contact.ended = true;
      contact = null;
      pump();
    }
  }

  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture']) {
    window.addEventListener(type, touchInput, {capture: true, passive: false});
  }
  window.addEventListener('blur', cancel);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancel();
  });
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  fireButton.addEventListener('click', () => {
    fire = !fire;
    fireButton.setAttribute('aria-pressed', String(fire));
    canvas.focus({preventScroll: true});
  });
  pauseButton.addEventListener('click', () => {
    canvas.focus({preventScroll: true});
    for (const type of ['keydown', 'keyup']) {
      canvas.dispatchEvent(new KeyboardEvent(type, {
        key: 'p', code: 'KeyP', keyCode: 80, which: 80, bubbles: true, cancelable: true
      }));
    }
  });
})();
