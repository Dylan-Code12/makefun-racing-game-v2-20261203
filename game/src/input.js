// Keyboard and mouse. Arrows/WASD drive, Space brakes (and starts), P
// pauses, R restarts, M mutes, keys 1-4 pick a race on the title screen.
// The mouse steers toward the pointer; holding the button is throttle.
// The one-shot flags (start/pause/restart/mute/digit) are consumed by
// the main loop, so one press can never fire twice.
export function createControls(canvas) {
  const down = new Set();
  const controls = {
    mx: 0,
    my: 0,
    mDown: false,
    mLive: false,
    startHit: false,
    pauseHit: false,
    restartHit: false,
    muteHit: false,
    digitHit: 0, // 1-4 when a menu key was hit, consumed by the loop

    // Driving pedals for this frame.
    sample() {
      const left = down.has('ArrowLeft') || down.has('KeyA');
      const right = down.has('ArrowRight') || down.has('KeyD');
      const up = down.has('ArrowUp') || down.has('KeyW');
      const dn = down.has('ArrowDown') || down.has('KeyS');
      const space = down.has('Space');
      const halfW = window.innerWidth / 2;
      let turn = (right ? 1 : 0) - (left ? 1 : 0);
      let gas = up || this.mDown ? 1 : 0;
      let brake = dn || space ? 1 : 0;
      // Mouse steering: where the pointer sits left/right of centre.
      if (this.mLive) {
        const dx = (this.mx - halfW) / halfW;
        if (Math.abs(dx) > 0.08) turn = Math.max(-1, Math.min(1, dx * (this.mDown ? 1.6 : 1.4)));
      }
      if (this.mDown && this.mLive) gas = 1;
      return { gas, brake, turn };
    },
    takeStart() {
      const v = this.startHit;
      this.startHit = false;
      return v;
    },
    takePause() {
      const v = this.pauseHit;
      this.pauseHit = false;
      return v;
    },
    takeRestart() {
      const v = this.restartHit;
      this.restartHit = false;
      return v;
    },
    takeMute() {
      const v = this.muteHit;
      this.muteHit = false;
      return v;
    },
    takeDigit() {
      const v = this.digitHit;
      this.digitHit = 0;
      return v;
    },
  };

  // Which physical keys scroll the page if we let them (we don't).
  const SCROLLERS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

  window.addEventListener('keydown', (e) => {
    if (SCROLLERS.includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    down.add(e.code);
    if (e.code === 'Space' || e.code === 'Enter') controls.startHit = true;
    if (e.code === 'KeyP' || e.code === 'Escape') controls.pauseHit = true;
    if (e.code === 'KeyR') controls.restartHit = true;
    if (e.code === 'KeyM') controls.muteHit = true;
    const digit = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4 }[e.code];
    if (digit) controls.digitHit = digit;
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());

  canvas.addEventListener('pointermove', (e) => {
    controls.mx = e.clientX;
    controls.my = e.clientY;
    controls.mLive = true;
  });
  canvas.addEventListener('pointerdown', (e) => {
    controls.mx = e.clientX;
    controls.my = e.clientY;
    controls.mDown = true;
    controls.mLive = true;
    controls.startHit = true;
  });
  window.addEventListener('pointerup', () => {
    controls.mDown = false;
  });
  return controls;
}
