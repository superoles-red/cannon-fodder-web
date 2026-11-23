(() => {
  const field = document.getElementById('touch-save-name');
  const screen = document.getElementById('screen');
  const canvas = document.getElementById('canvas');
  const coarse = matchMedia('(any-pointer: coarse)');
  const encoder = new TextEncoder();
  let pending;
  let previous;
  let action = 0;

  function placeField() {
    if (field.hidden) return;
    const view = canvas.getBoundingClientRect();
    const frame = screen.getBoundingClientRect();
    // The DOS save dialog's name rectangle starts at (160,52) in 320x200.
    field.style.left = view.left - frame.left + view.width * 159 / 320 + 'px';
    field.style.top = view.top - frame.top + view.height * 50 / 200 + 'px';
    field.style.width = view.width * 150 / 320 + 'px';
    field.style.height = view.height * 18 / 200 + 'px';
  }
  new ResizeObserver(placeField).observe(canvas);
  window.visualViewport?.addEventListener('resize', placeField);
  window.visualViewport?.addEventListener('scroll', placeField);

  function update() {
    const name = field.value.normalize('NFC').toUpperCase().replace(/[^A-ZА-ЯЁ0-9 ]/g, '').slice(0, 12);
    if (name !== field.value) field.value = name;
    pending = name;
    action = 1;
  }

  field.addEventListener('input', update);
  for (const type of ['keydown', 'keypress', 'keyup']) {
    window.addEventListener(type, event => {
      if (event.target !== field) return;
      // Keep SDL's document-level keyboard listener out of native text entry.
      event.stopImmediatePropagation();
      if (type === 'keydown' && event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        update();
        if (pending.trim()) action = 2;
        field.blur();
        canvas.focus({preventScroll: true});
      }
    }, true);
  }

  globalThis.CFSaveName = {
    show(name) {
      if (!coarse.matches && !navigator.maxTouchPoints) return;
      if (field.hidden || (previous !== name && !action)) field.value = name;
      previous = name;
      field.hidden = false;
      placeField();
    },
    hide() {
      field.hidden = true;
      previous = pending = undefined;
      action = 0;
    },
    take(heap, ptr, capacity) {
      if (!action) return 0;
      const bytes = encoder.encode(action === 2 ? pending.trim() : pending);
      const count = Math.min(bytes.length, capacity - 1);
      heap.set(bytes.subarray(0, count), ptr);
      heap[ptr + count] = 0;
      const result = action;
      action = 0;
      return result;
    }
  };
})();
