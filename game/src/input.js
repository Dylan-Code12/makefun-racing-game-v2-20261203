// Keyboard and mouse. Arrows/WASD drive, Space brakes (and starts), P
// pauses, R restarts, M mutes, keys 1-4 pick a race on the title screen.
// The mouse steers toward the pointer; holding the button is throttle.
// The one-shot flags (start/pause/restart/mute/digit) are consumed by
// the main loop, so one press can never fire twice.
export function makeKeys(canvas) {
  const held = new Set();
  const keys = {
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    mouseSeen: false,
    startPressed: false,
    pausePressed: false,
    restartPressed: false,
    mutePressed: false,
    digitPressed: 0, // 1-4 when a menu key was hit, consumed by the loop

    // Driving pedals for this frame.
    read() {
      const left = held.has('ArrowLeft') || held.has('KeyA');
      const right = held.has('ArrowRight') || held.has('KeyD');
      const up = held.has('ArrowUp') || held.has('KeyW');
      const dn = held.has('ArrowDown') || held.has('KeyS');
      const space = held.has('Space');
      const halfW = window.innerWidth / 2;
      let steer = (right ? 1 : 0) - (left ? 1 : 0);
      let go = up || this.mouseDown ? 1 : 0;
      let stop = dn || space ? 1 : 0;
      // Mouse steering: where the pointer sits left/right of centre.
      if (this.mouseSeen) {
        const dx = (this.mouseX - halfW) / halfW;
        if (Math.abs(dx) > 0.08) steer = Math.max(-1, Math.min(1, dx * (this.mouseDown ? 1.6 : 1.4)));
      }
      if (this.mouseDown && this.mouseSeen) go = 1;
      return { go, stop, steer };
    },
    useStart() {
      const v = this.startPressed;
      this.startPressed = false;
      return v;
    },
    usePause() {
      const v = this.pausePressed;
      this.pausePressed = false;
      return v;
    },
    useRestart() {
      const v = this.restartPressed;
      this.restartPressed = false;
      return v;
    },
    useMute() {
      const v = this.mutePressed;
      this.mutePressed = false;
      return v;
    },
    useDigit() {
      const v = this.digitPressed;
      this.digitPressed = 0;
      return v;
    },
  };

  // Which physical keys scroll the page if we let them (we don't).
  const BLOCKED = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

  window.addEventListener('keydown', (e) => {
    if (BLOCKED.includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    if (e.code === 'Space' || e.code === 'Enter') keys.startPressed = true;
    if (e.code === 'KeyP' || e.code === 'Escape') keys.pausePressed = true;
    if (e.code === 'KeyR') keys.restartPressed = true;
    if (e.code === 'KeyM') keys.mutePressed = true;
    const digit = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4 }[e.code];
    if (digit) keys.digitPressed = digit;
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointermove', (e) => {
    keys.mouseX = e.clientX;
    keys.mouseY = e.clientY;
    keys.mouseSeen = true;
  });
  canvas.addEventListener('pointerdown', (e) => {
    keys.mouseX = e.clientX;
    keys.mouseY = e.clientY;
    keys.mouseDown = true;
    keys.mouseSeen = true;
    keys.startPressed = true;
  });
  window.addEventListener('pointerup', () => {
    keys.mouseDown = false;
  });
  return keys;
}
