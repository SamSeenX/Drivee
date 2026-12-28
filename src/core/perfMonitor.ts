export class PerfMonitor {
  private readonly fpsHistory: number[] = [];
  private lowTimer = 0;
  private dpr: number;

  constructor(initialDpr: number) {
    this.dpr = initialDpr;
  }

  public get currentDpr(): number {
    return this.dpr;
  }

  public record(rawDt: number, onDprChange: (dpr: number) => void): { fps: number; avgFps: number; low1Fps: number } {
    const fps = rawDt > 0 ? Math.round(1 / rawDt) : 60;
    this.fpsHistory.push(fps);
    if (this.fpsHistory.length > 90) this.fpsHistory.shift();

    if (fps < 50 && this.dpr > 1.0) {
      this.lowTimer += rawDt;
      if (this.lowTimer > 2.0) {
        this.dpr = Math.max(1.0, this.dpr - 0.15);
        onDprChange(this.dpr);
        this.lowTimer = 0;
      }
    } else {
      this.lowTimer = Math.max(0, this.lowTimer - rawDt * 0.5);
    }

    const sorted = [...this.fpsHistory].sort((a, b) => a - b);
    const avgFps = Math.round(this.fpsHistory.reduce((a, b) => a + b, 0) / this.fpsHistory.length);
    const low1Fps = sorted[Math.max(0, Math.floor(sorted.length * 0.01))] ?? fps;

    return { fps, avgFps, low1Fps };
  }
}
