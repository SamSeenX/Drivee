import * as THREE from 'three';

const WEAR_SIZE = 512;
const WORLD_SPAN = 48; // 48m rolling window -> 10.7 px/m crisp tire treads!

/**
 * Dual-channel rolling tire track wear map:
 * - Red channel (R): Track depth / grass wear / dirt rut
 * - Green channel (G): Wetness carried out from water crossings (shiny mud!)
 */
export class WearMap {
  public readonly texture: THREE.CanvasTexture;
  public readonly worldSpan = WORLD_SPAN;
  public readonly origin = new THREE.Vector2(0, 0);

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly scratchCanvas: HTMLCanvasElement;
  private readonly scratchCtx: CanvasRenderingContext2D;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = WEAR_SIZE;
    this.canvas.height = WEAR_SIZE;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.fillStyle = '#000000';
    this.ctx.fillRect(0, 0, WEAR_SIZE, WEAR_SIZE);

    this.scratchCanvas = document.createElement('canvas');
    this.scratchCanvas.width = WEAR_SIZE;
    this.scratchCanvas.height = WEAR_SIZE;
    this.scratchCtx = this.scratchCanvas.getContext('2d')!;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
  }

  public recenter(centerX: number, centerZ: number): void {
    const texelSize = WORLD_SPAN / WEAR_SIZE;
    const targetX = Math.round(centerX / texelSize) * texelSize;
    const targetZ = Math.round(centerZ / texelSize) * texelSize;

    const dxPx = Math.round((targetX - this.origin.x) / texelSize);
    const dzPx = Math.round((targetZ - this.origin.y) / texelSize);
    if (Math.abs(dxPx) < 4 && Math.abs(dzPx) < 4) return;

    this.scratchCtx.clearRect(0, 0, WEAR_SIZE, WEAR_SIZE);
    this.scratchCtx.drawImage(this.canvas, 0, 0);

    this.ctx.fillStyle = '#000000';
    this.ctx.fillRect(0, 0, WEAR_SIZE, WEAR_SIZE);
    this.ctx.drawImage(this.scratchCanvas, -dxPx, -dzPx);

    this.origin.x += dxPx * texelSize;
    this.origin.y += dzPx * texelSize;
    this.texture.needsUpdate = true;
  }

  public stampWheel(
    worldX: number,
    worldZ: number,
    angleRad: number,
    wearStrength = 0.56,
    wetness = 0,
    widthMeters = 0.58,
  ): void {
    const u = (worldX - this.origin.x) / WORLD_SPAN + 0.5;
    const v = (worldZ - this.origin.y) / WORLD_SPAN + 0.5;
    if (u < 0 || u > 1 || v < 0 || v > 1) return;

    const px = u * WEAR_SIZE;
    const py = v * WEAR_SIZE;
    const pxPerM = WEAR_SIZE / WORLD_SPAN;
    const hw = widthMeters * pxPerM * 0.5;
    const hl = 0.42 * pxPerM;

    const wetG = Math.round(Math.max(0, Math.min(1, wetness)) * 255);
    const wearR = Math.round(Math.max(0, Math.min(1, wearStrength)) * 255);

    this.ctx.save();
    this.ctx.translate(px, py);
    this.ctx.rotate(-angleRad);

    // Base soft rut bed (R = depth, G = wetness sheen)
    this.ctx.fillStyle = `rgba(${wearR}, ${wetG}, 0, 0.36)`;
    this.ctx.fillRect(-hw, -hl, hw * 2, hl * 2);

    // Crisp angled chevron off-road tread lugs
    this.ctx.fillStyle = `rgba(255, ${wetG}, 0, ${Math.min(0.95, wearStrength + 0.25)})`;
    this.ctx.save();
    this.ctx.rotate(0.28);
    this.ctx.fillRect(-hw * 0.9, -hl * 0.55, hw * 0.78, hl * 0.42);
    this.ctx.restore();
    this.ctx.save();
    this.ctx.rotate(-0.28);
    this.ctx.fillRect(hw * 0.12, -hl * 0.15, hw * 0.78, hl * 0.42);
    this.ctx.restore();

    this.ctx.restore();
    this.texture.needsUpdate = true;
  }

  public clear(): void {
    this.ctx.fillStyle = '#000000';
    this.ctx.fillRect(0, 0, WEAR_SIZE, WEAR_SIZE);
    this.texture.needsUpdate = true;
  }

  public dispose(): void {
    this.texture.dispose();
  }
}
