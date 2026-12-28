import type { DebugTelemetry } from '../core/types';
import type { CarModelId } from '../core/debugPrefs';

export interface DebugTuningValues {
  stiffness: number;
  damping: number;
  length: number;
  sway: number;
  grip: number;
  fog: number;
}

export interface DebugActions {
  onToggleWireframe: () => void;
  onToggleAo: () => void;
  onTogglePbr: () => void;
  onToggleReflections: () => void;
  onToggleDebugDraw: () => void;
  onSelectModel: (model: CarModelId) => void;
  onTuningChange: (vals: DebugTuningValues) => void;
  onResetTruck: () => void;
  onTimeChange: (value: number) => void;
}

interface SliderEntry {
  input: HTMLInputElement;
  valEl: HTMLSpanElement;
  fmt: (v: number) => string;
}

export class DebugHud {
  private readonly root: HTMLDivElement;
  private readonly bodyEl: HTMLDivElement;
  private readonly timeSlider: SliderEntry;
  private readonly stiffS: SliderEntry;
  private readonly dampS: SliderEntry;
  private readonly lenS: SliderEntry;
  private readonly swayS: SliderEntry;
  private readonly gripS: SliderEntry;
  private readonly fogS: SliderEntry;
  private readonly wireBtn: HTMLButtonElement;
  private readonly aoBtn: HTMLButtonElement;
  private readonly pbrBtn: HTMLButtonElement;
  private readonly reflBtn: HTMLButtonElement;
  private readonly debugDrawBtn: HTMLButtonElement;
  private readonly modelSelect: HTMLSelectElement;
  private visible = false;

  constructor(container: HTMLElement, actions: DebugActions) {
    this.root = document.createElement('div');
    this.root.className = 'debug-hud hidden';
    const title = document.createElement('div');
    title.className = 'debug-title';
    title.innerHTML = '<span>F3 DEBUG TELEMETRY</span><span>PHASE 1</span>';
    this.bodyEl = document.createElement('div');
    this.root.append(title, this.bodyEl);

    const makeSlider = (label: string, min: number, max: number, step: number, val: number, fmt: (v: number) => string): SliderEntry => {
      const wrap = document.createElement('div');
      wrap.className = 'debug-slider-wrap';
      const top = document.createElement('div');
      top.className = 'debug-row';
      const lbl = document.createElement('span');
      lbl.className = 'debug-label';
      lbl.textContent = label;
      const valEl = document.createElement('span');
      valEl.textContent = fmt(val);
      top.append(lbl, valEl);
      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(val);
      wrap.append(top, input);
      this.root.append(wrap);
      return { input, valEl, fmt };
    };

    const emit = (): void => {
      const read = (s: SliderEntry): number => {
        const v = parseFloat(s.input.value);
        s.valEl.textContent = s.fmt(v);
        return v;
      };
      actions.onTuningChange({
        stiffness: read(this.stiffS),
        damping: read(this.dampS),
        length: read(this.lenS),
        sway: read(this.swayS),
        grip: read(this.gripS),
        fog: read(this.fogS),
      });
    };

    this.timeSlider = makeSlider('Time of Day', 0, 1, 0.005, 0.39, (v) => v.toFixed(2));
    this.timeSlider.input.addEventListener('input', () => {
      const v = parseFloat(this.timeSlider.input.value);
      this.timeSlider.valEl.textContent = v.toFixed(2);
      actions.onTimeChange(v);
    });
    this.stiffS = makeSlider('Spring Hardness', 5, 35, 0.5, 14.5, (v) => v.toFixed(1));
    this.dampS = makeSlider('Spring Damping', 0.8, 10, 0.2, 3.8, (v) => v.toFixed(1));
    this.lenS = makeSlider('Spring Length', 0.35, 1.25, 0.02, 0.85, (v) => `${v.toFixed(2)}m`);
    this.swayS = makeSlider('Body Sway', 0.4, 2.2, 0.05, 1.0, (v) => `${v.toFixed(2)}x`);
    this.gripS = makeSlider('Tire Grip', 0.5, 1.8, 0.05, 1.0, (v) => `${v.toFixed(2)}x`);
    this.fogS = makeSlider('Fog Density', 0.001, 0.012, 0.0005, 0.0042, (v) => v.toFixed(4));
    for (const s of [this.stiffS, this.dampS, this.lenS, this.swayS, this.gripS, this.fogS]) {
      s.input.addEventListener('input', emit);
    }

    const controls = document.createElement('div');
    controls.className = 'debug-controls';
    const mkBtn = (text: string, fn: () => void, wide = false): HTMLButtonElement => {
      const b = document.createElement('button');
      b.className = wide ? 'debug-btn debug-btn-wide' : 'debug-btn';
      b.textContent = text;
      b.addEventListener('click', fn);
      return b;
    };
    this.pbrBtn = mkBtn('PBR Maps: ON', actions.onTogglePbr);
    this.reflBtn = mkBtn('Reflect: ON', actions.onToggleReflections);
    this.aoBtn = mkBtn('Contact AO: ON', actions.onToggleAo);
    this.wireBtn = mkBtn('Wireframe (V)', actions.onToggleWireframe);
    this.debugDrawBtn = mkBtn('Hitboxes: OFF', actions.onToggleDebugDraw, true);
    this.modelSelect = document.createElement('select');
    this.modelSelect.className = 'debug-select';
    const options: Array<[CarModelId, string]> = [
      ['wrangler', 'Wrangler GLB (Red)'],
      ['cherokee', 'Cherokee GLB (Teal)'],
      ['wagoneer', 'Grand Wagoneer (Woody)'],
      ['lc250', 'Land Cruiser 250 (Blue)'],
      ['lc70', 'Land Cruiser 70 (Sand)'],
      ['box', 'Procedural Box (Fallback)'],
    ];
    for (const [val, text] of options) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = text;
      this.modelSelect.append(opt);
    }
    this.modelSelect.addEventListener('change', () => {
      actions.onSelectModel(this.modelSelect.value as CarModelId);
    });
    const resetBtn = mkBtn('Reset Truck (R)', actions.onResetTruck, true);
    controls.append(this.pbrBtn, this.reflBtn, this.aoBtn, this.wireBtn, this.debugDrawBtn, resetBtn);
    this.root.append(this.modelSelect, controls);
    container.append(this.root);
  }

  public setVisible(open: boolean): void {
    this.visible = open;
    this.root.classList.toggle('hidden', !open);
  }

  public toggle(): boolean {
    this.visible = !this.visible;
    this.root.classList.toggle('hidden', !this.visible);
    return this.visible;
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public syncToggleStates(
    aoEnabled: boolean,
    wireframe: boolean,
    pbrEnabled: boolean,
    reflectionsEnabled: boolean,
    debugDraw: boolean,
    carModel: CarModelId,
    t: DebugTuningValues,
  ): void {
    this.aoBtn.textContent = aoEnabled ? 'Contact AO: ON' : 'Contact AO: OFF';
    this.aoBtn.classList.toggle('active', aoEnabled);
    this.pbrBtn.textContent = pbrEnabled ? 'PBR Maps: ON' : 'PBR Maps: OFF';
    this.pbrBtn.classList.toggle('active', pbrEnabled);
    this.reflBtn.textContent = reflectionsEnabled ? 'Reflect: ON' : 'Reflect: OFF';
    this.reflBtn.classList.toggle('active', reflectionsEnabled);
    this.debugDrawBtn.textContent = debugDraw ? 'Hitboxes / Rays: ON' : 'Hitboxes / Rays: OFF';
    this.debugDrawBtn.classList.toggle('active', debugDraw);
    this.modelSelect.value = carModel;
    this.wireBtn.classList.toggle('active', wireframe);
    const set = (s: SliderEntry, v: number): void => {
      s.input.value = String(v);
      s.valEl.textContent = s.fmt(v);
    };
    set(this.stiffS, t.stiffness);
    set(this.dampS, t.damping);
    set(this.lenS, t.length);
    set(this.swayS, t.sway);
    set(this.gripS, t.grip);
    set(this.fogS, t.fog);
  }

  private row(label: string, val: string): HTMLDivElement {
    const r = document.createElement('div');
    r.className = 'debug-row';
    const l = document.createElement('span');
    l.className = 'debug-label';
    l.textContent = label;
    const v = document.createElement('span');
    v.textContent = val;
    r.append(l, v);
    return r;
  }

  public update(t: DebugTelemetry): void {
    if (!this.visible) return;
    const v = t.vehicle;
    const frag = document.createDocumentFragment();
    frag.append(
      this.row('FPS / Avg / 1%L', `${t.fps} / ${t.avgFps} / ${t.low1Fps}`),
      this.row('Frame (upd / ren)', `${t.updateMs.toFixed(2)} / ${t.renderMs.toFixed(2)} ms`),
      this.row('Draw Calls / Tris', `${t.drawCalls} / ${(t.triangles / 1000).toFixed(1)}k`),
      this.row('Geoms / Tex / DPR', `${t.geometries} / ${t.textures} / ${t.dpr.toFixed(2)}`),
    );
    const world = document.createElement('div');
    world.className = 'debug-section';
    world.append(
      this.row('Seed / Biome', `${t.seed} / ${t.biome}`),
      this.row('Pos (x,y,z)', `${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)}`),
      this.row('Grass / Particles', `${t.grassCount} / ${t.particleCount}`),
    );
    frag.append(world);
    const veh = document.createElement('div');
    veh.className = 'debug-section';
    const susp = v.wheels.map((w) => `${w.id}:${Math.round(w.compression * 100)}%`).join(' ');
    veh.append(
      this.row('Speed / RPM', `${(v.speedMs * 3.6).toFixed(1)} km/h / ${Math.round(v.rpm)}`),
      this.row('Drive / Lights', `${v.reversing ? 'R' : v.driveMode} / ${v.headlightsOn ? 'ON' : 'OFF'}`),
      this.row('Pitch / Roll', `${(v.pitch * 57.3).toFixed(1)}° / ${(v.roll * 57.3).toFixed(1)}°`),
      this.row('Mud / Wet', `${Math.round(v.mudLevel * 100)}% / ${Math.round(v.wetness * 100)}%`),
      this.row('Car Model / Tris', `${t.carModelLabel} / ${t.carTriangles}`),
      this.row('Susp', susp),
    );
    frag.append(veh);
    this.bodyEl.replaceChildren(frag);
    this.timeSlider.input.value = t.timeOfDay.toFixed(3);
    this.timeSlider.valEl.textContent = t.timeOfDay.toFixed(2);
  }
}
