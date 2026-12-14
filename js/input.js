// Keyboard + mouse input state.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // keydown edges since last frame (ignores auto-repeat)
  const released = new Set(); // keyup edges since last frame
  const mouse = { x: 0, y: 0, inside: false, clicked: false, moved: false };

  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (!e.repeat) pressed.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    released.add(e.code);
  });
  window.addEventListener('blur', () => keys.clear());

  function toGameCoords(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * canvas.width,
      y: ((e.clientY - r.top) / r.height) * canvas.height,
    };
  }
  canvas.addEventListener('mousemove', (e) => {
    const p = toGameCoords(e);
    mouse.x = p.x; mouse.y = p.y; mouse.inside = true; mouse.moved = true;
  });
  canvas.addEventListener('mouseleave', () => { mouse.inside = false; });
  canvas.addEventListener('mousedown', (e) => {
    const p = toGameCoords(e);
    mouse.x = p.x; mouse.y = p.y; mouse.clicked = true;
  });

  return {
    keys, mouse,
    down: (code) => keys.has(code),
    pressedOnce: (code) => pressed.has(code),
    releasedOnce: (code) => released.has(code),
    endFrame() { pressed.clear(); released.clear(); mouse.moved = false; },
    consumeClick() { const c = mouse.clicked; mouse.clicked = false; return c; },
  };
}
