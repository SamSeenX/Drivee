export type CarModelId = 'wrangler' | 'cherokee' | 'wagoneer' | 'lc250' | 'lc70' | 'box';

export interface DebugPrefs {
  debugOpen: boolean;
  wireframe: boolean;
  aoEnabled: boolean;
  pbrEnabled: boolean;
  reflectionsEnabled: boolean;
  debugDraw: boolean;
  carModel: CarModelId;
  springStiffness: number;
  springDamping: number;
  springLength: number;
  swayScale: number;
  tireGrip: number;
  fogDensity: number;
  timeOfDay: number;
}

const STORAGE_KEY = 'drivee.debugPrefs.v1';

const DEFAULTS: DebugPrefs = {
  debugOpen: false,
  wireframe: false,
  aoEnabled: true,
  pbrEnabled: true,
  reflectionsEnabled: true,
  debugDraw: false,
  carModel: 'wrangler',
  springStiffness: 14.5,
  springDamping: 3.8,
  springLength: 0.85,
  swayScale: 1.0,
  tireGrip: 1.0,
  fogDensity: 0.0042,
  timeOfDay: 0.39,
};

export function loadDebugPrefs(): DebugPrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<DebugPrefs>;
    const num = (v: unknown, fb: number, lo: number, hi: number): number =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fb;
    const validModels: CarModelId[] = ['wrangler', 'cherokee', 'wagoneer', 'lc250', 'lc70', 'box'];
    const carModel: CarModelId = validModels.includes(parsed.carModel as CarModelId)
      ? (parsed.carModel as CarModelId)
      : DEFAULTS.carModel;
    return {
      debugOpen: typeof parsed.debugOpen === 'boolean' ? parsed.debugOpen : DEFAULTS.debugOpen,
      wireframe: typeof parsed.wireframe === 'boolean' ? parsed.wireframe : DEFAULTS.wireframe,
      aoEnabled: typeof parsed.aoEnabled === 'boolean' ? parsed.aoEnabled : DEFAULTS.aoEnabled,
      pbrEnabled: typeof parsed.pbrEnabled === 'boolean' ? parsed.pbrEnabled : DEFAULTS.pbrEnabled,
      reflectionsEnabled:
        typeof parsed.reflectionsEnabled === 'boolean' ? parsed.reflectionsEnabled : DEFAULTS.reflectionsEnabled,
      debugDraw: typeof parsed.debugDraw === 'boolean' ? parsed.debugDraw : DEFAULTS.debugDraw,
      carModel,
      springStiffness: num(parsed.springStiffness, DEFAULTS.springStiffness, 5, 35),
      springDamping: num(parsed.springDamping, DEFAULTS.springDamping, 0.8, 10),
      springLength: num(parsed.springLength, DEFAULTS.springLength, 0.35, 1.25),
      swayScale: num(parsed.swayScale, DEFAULTS.swayScale, 0.4, 2.2),
      tireGrip: num(parsed.tireGrip, DEFAULTS.tireGrip, 0.5, 1.8),
      fogDensity: num(parsed.fogDensity, DEFAULTS.fogDensity, 0.001, 0.012),
      timeOfDay: num(parsed.timeOfDay, DEFAULTS.timeOfDay, 0, 1),
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveDebugPrefs(prefs: DebugPrefs): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
