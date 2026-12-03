// Keyboard and mouse input. Arrows/WASD drive, Space brakes (and starts),
// P pauses, R restarts, M mutes, keys 1-4 pick a race on the title screen.
// The mouse steers toward the pointer and holding the button is throttle.
// `startPressed` is a one-shot flag the main loop consumes for
// title/finish transitions.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    pointerX: 0,
    pointerY: 0,
    pointerDown: false,
    pointerActive: false,
    startPressed: false,
    pausePressed: false,
    restartPressed: false,
    mutePressed: false,
    digitPressed: 0, // 1-4 when a menu key was hit, consumed by the loop
    /** Snapshot of the driving controls for this frame. */
    read() {
      const left = keys.has('ArrowLeft') || keys.has('KeyA');
      const right = keys.has('ArrowRight') || keys.has('KeyD');
      const up = keys.has('ArrowUp') || keys.has('KeyW');
      const down = keys.has('ArrowDown') || keys.has('KeyS');
      const space = keys.has('Space');
      let steer = (right ? 1 : 0) - (left ? 1 : 0);
      let throttle = up || this.pointerDown ? 1 : 0;
      let brake = down || space ? 1 : 0;
      // Mouse steering: pointer left/right of screen centre steers.
      if (this.pointerActive && !this.pointerDown) {
        const dx = (this.pointerX - window.innerWidth / 2) / (window.innerWidth / 2);
        if (Math.abs(dx) > 0.08) steer = Math.max(-1, Math.min(1, dx * 1.4));
      }
      if (this.pointerDown && this.pointerActive) {
        const dx = (this.pointerX - window.innerWidth / 2) / (window.innerWidth / 2);
        steer = Math.max(-1, Math.min(1, dx * 1.6));
        throttle = 1;
      }
      return { steer, throttle, brake };
    },
    consumeStart() {
      const v = this.startPressed;
      this.startPressed = false;
      return v;
    },
    consumePause() {
      const v = this.pausePressed;
      this.pausePressed = false;
      return v;
    },
    consumeRestart() {
      const v = this.restartPressed;
      this.restartPressed = false;
      return v;
    },
    consumeMute() {
      const v = this.mutePressed;
      this.mutePressed = false;
      return v;
    },
    consumeDigit() {
      const v = this.digitPressed;
      this.digitPressed = 0;
      return v;
    },
  };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space' || e.code === 'Enter') input.startPressed = true;
    if (e.code === 'KeyP' || e.code === 'Escape') input.pausePressed = true;
    if (e.code === 'KeyR') input.restartPressed = true;
    if (e.code === 'KeyM') input.mutePressed = true;
    if (e.code === 'Digit1') input.digitPressed = 1;
    if (e.code === 'Digit2') input.digitPressed = 2;
    if (e.code === 'Digit3') input.digitPressed = 3;
    if (e.code === 'Digit4') input.digitPressed = 4;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => {
    input.pointerX = e.clientX;
    input.pointerY = e.clientY;
    input.pointerActive = true;
  });
  canvas.addEventListener('pointerdown', (e) => {
    input.pointerX = e.clientX;
    input.pointerY = e.clientY;
    input.pointerDown = true;
    input.pointerActive = true;
    input.startPressed = true;
  });
  window.addEventListener('pointerup', () => {
    input.pointerDown = false;
  });
  return input;
}
