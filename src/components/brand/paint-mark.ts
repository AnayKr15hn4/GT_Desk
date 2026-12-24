import { GRID, LAYERS, markPaths, type MarkFrame } from './mark-motion';

export interface MarkColors {
  ink: string;
  /** The marker at twelve and the wheel's nut. */
  gold: string;
  /** Fills in behind the mark. Without it the canvas is clear. */
  canvas?: string;
}

/**
 * Gets a square canvas, shown `size` pixels wide, ready to draw on. Ordinary screens get it at twice
 * their own sharpness, which keeps the turning lines smooth.
 */
export function sizeCanvas(canvas: HTMLCanvasElement, size: number) {
  canvas.width = canvas.height = Math.round(size * devicePixelRatio * (devicePixelRatio < 2 ? 2 : 1));
}

/** Draws one frame of the mark, filling its canvas. It works on the page and in a worker. */
export function paintMark(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, frame: MarkFrame, { ink, gold, canvas }: MarkColors) {
  const size = ctx.canvas.width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, size, size);
  if (canvas) {
    ctx.fillStyle = canvas;
    ctx.fillRect(0, 0, size, size);
  }
  ctx.translate(size / 2, size / 2);
  ctx.rotate((frame.turn * Math.PI) / 180);
  ctx.scale(size / GRID, size / GRID);
  ctx.translate(-GRID / 2, -GRID / 2);
  markPaths(frame).forEach((d, i) => {
    const { width, accent } = LAYERS[i];
    const path = new Path2D(d);
    const color = accent ? gold : ink;
    if (width > 0) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke(path);
    } else {
      ctx.fillStyle = color;
      ctx.fill(path);
    }
  });
}
