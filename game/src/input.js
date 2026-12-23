// Keyboard and mouse, folded into one control shape the simulation reads:
// throttle -1..1, steer -1..1, drift and a one-shot useItem. The mouse can
// drive too — hold the button to accelerate, move left/right of centre to
// steer — and clicks are queued for the menu buttons.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseX = 0;
    this.mouseDown = false;
    this.clicks = [];
    this.pressed = new Set();
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
      if (!e.repeat) this.pressed.add(key);
      this.keys.add(key);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseDown = false; });
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = e.clientX - r.left;
      this.mouseY = e.clientY - r.top;
    });
    canvas.addEventListener('pointerdown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseDown = true;
      this.mouseX = e.clientX - r.left;
      this.mouseY = e.clientY - r.top;
      this.clicks.push({ x: this.mouseX, y: this.mouseY });
    });
    window.addEventListener('pointerup', () => { this.mouseDown = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  /** True once per physical press — for pause, restart, menu keys. */
  wasPressed(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  takeClicks() {
    const out = this.clicks;
    this.clicks = [];
    return out;
  }

  endFrame() {
    this.pressed.clear();
  }

  /** The player's controls this frame, keyboard first, mouse as a fallback. */
  controls(canvasWidth) {
    let throttle = 0;
    let steer = 0;
    if (this.down('arrowup', 'w')) throttle += 1;
    if (this.down('arrowdown', 's')) throttle -= 1;
    if (this.down('arrowleft', 'a')) steer -= 1;
    if (this.down('arrowright', 'd')) steer += 1;
    if (throttle === 0 && this.mouseDown) throttle = 1;
    if (steer === 0 && this.mouseDown) {
      const offset = (this.mouseX - canvasWidth / 2) / (canvasWidth / 2);
      if (Math.abs(offset) > 0.08) steer = Math.max(-1, Math.min(1, offset * 1.7));
    }
    return {
      throttle,
      steer,
      drift: this.down('shift'),
      useItem: this.wasPressed(' ', 'e', 'enter') && this.raceLive,
    };
  }
}
