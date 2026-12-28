import type { CameraMode, VehicleState } from '../core/types';

export class MinimalHud {
  private readonly root: HTMLDivElement;
  private readonly hint: HTMLDivElement;
  private readonly speedEl: HTMLSpanElement;
  private readonly gearEl: HTMLSpanElement;
  private readonly winchPrompt: HTMLDivElement;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'minimal-hud';

    const speedWrap = document.createElement('div');
    this.speedEl = document.createElement('span');
    this.speedEl.className = 'hud-speed';
    this.speedEl.textContent = '0';
    const unit = document.createElement('span');
    unit.className = 'hud-unit';
    unit.textContent = 'km/h';
    speedWrap.append(this.speedEl, unit);

    this.gearEl = document.createElement('span');
    this.gearEl.className = 'hud-gear';
    this.gearEl.textContent = '4H';

    this.root.append(speedWrap, this.gearEl);

    this.hint = document.createElement('div');
    this.hint.className = 'hud-hint';
    this.hint.textContent = 'WASD Drive · G Gear · C Cam · L Lights · R Reset · F3 Debug';

    this.winchPrompt = document.createElement('div');
    this.winchPrompt.className = 'winch-prompt';
    this.winchPrompt.textContent = 'Stuck on a slope? Press E to fire the winch';
    this.winchPrompt.style.display = 'none';

    container.append(this.root, this.hint, this.winchPrompt);
  }

  public setWinchPrompt(visible: boolean): void {
    this.winchPrompt.style.display = visible ? 'block' : 'none';
  }

  public update(state: VehicleState, camMode: CameraMode, winchActive = false): void {
    const kmh = Math.round(state.speedMs * 3.6);
    this.speedEl.textContent = String(kmh);
    this.gearEl.textContent = winchActive ? 'WINCH' : state.parkingBrake ? 'P' : state.reversing ? 'R' : state.driveMode;
    this.hint.textContent = `WASD Drive · E Winch · Space Brake · P Park · G Gear · C ${camMode} · L Lights · F3 Debug`;
  }
}
