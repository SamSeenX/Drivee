export interface InputSnapshot {
  throttle: number;
  steer: number;
  handbrake: boolean;
  braking: boolean;
}

export interface InputActions {
  onToggleDebug: () => void;
  onCycleCamera: () => void;
  onCycleDriveMode: () => void;
  onToggleHeadlights: () => void;
  onToggleParkingBrake: () => void;
  onToggleWinch: () => void;
  onResetTruck: () => void;
  onToggleWireframe: () => void;
}

export class InputManager {
  private keys = new Set<string>();
  private actions: InputActions;

  constructor(actions: InputActions) {
    this.actions = actions;
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (code === 'F3') {
      e.preventDefault();
      this.actions.onToggleDebug();
      return;
    }
    if (code === 'Space' || code.startsWith('Arrow')) {
      e.preventDefault();
    }
    if (!e.repeat) {
      if (code === 'KeyC') this.actions.onCycleCamera();
      if (code === 'KeyG') this.actions.onCycleDriveMode();
      if (code === 'KeyL') this.actions.onToggleHeadlights();
      if (code === 'KeyP') this.actions.onToggleParkingBrake();
      if (code === 'KeyE') this.actions.onToggleWinch();
      if (code === 'KeyR') this.actions.onResetTruck();
      if (code === 'KeyV') this.actions.onToggleWireframe();
    }
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
  };

  public sample(): InputSnapshot {
    const fwd = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const back = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');

    let throttle = (fwd ? 1 : 0) - (back ? 1 : 0);
    let steer = (left ? 1 : 0) - (right ? 1 : 0);
    const handbrake = this.keys.has('Space');

    const gp = navigator.getGamepads?.()[0];
    if (gp) {
      const deadzone = 0.14;
      const gx = Math.abs(gp.axes[0] ?? 0) > deadzone ? -(gp.axes[0] ?? 0) : 0;
      const rt = gp.buttons[7]?.value ?? 0;
      const lt = gp.buttons[6]?.value ?? 0;
      if (Math.abs(gx) > 0.01) steer = gx;
      if (rt > 0.05 || lt > 0.05) throttle = rt - lt;
    }

    return {
      throttle,
      steer,
      handbrake,
      braking: back || handbrake,
    };
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }
}
