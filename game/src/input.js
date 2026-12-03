// Solar Apex — keyboard and mouse input: arrows/WASD to drive, mouse steering
// by holding the pointer, P pause, R restart, M mute, Enter to start.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseSteer = 0;
    this.mouseHeld = false;
    this.pressed = new Set();
    this.canvas = canvas;
    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
      if (!event.repeat) this.pressed.add(event.key.toLowerCase());
      this.keys.add(event.key.toLowerCase());
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseHeld = false;
      this.mouseSteer = 0;
    });
    canvas.addEventListener('pointerdown', (event) => {
      this.mouseHeld = true;
      this.updateMouse(event);
    });
    window.addEventListener('pointermove', (event) => {
      if (this.mouseHeld) this.updateMouse(event);
    });
    window.addEventListener('pointerup', () => {
      this.mouseHeld = false;
      this.mouseSteer = 0;
    });
  }

  updateMouse(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    this.mouseSteer = Math.max(-1, Math.min(1, x * 2.4));
  }

  down(...names) {
    return names.some((name) => this.keys.has(name));
  }

  /** True once for the frame the key went down; consumed by the game loop. */
  wasPressed(...names) {
    return names.some((name) => this.pressed.has(name));
  }

  endFrame() {
    this.pressed.clear();
  }

  get throttle() {
    return this.down('arrowup', 'w');
  }

  get brake() {
    return this.down('arrowdown', 's');
  }

  /** -1 left, +1 right: keys win, mouse steering fills in when held. */
  get steer() {
    let value = 0;
    if (this.down('arrowleft', 'a')) value -= 1;
    if (this.down('arrowright', 'd')) value += 1;
    if (value === 0 && this.mouseHeld) value = this.mouseSteer;
    return value;
  }
}
