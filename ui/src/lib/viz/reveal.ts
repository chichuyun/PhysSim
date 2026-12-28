import type { ViewAdapter } from "./stage";

interface CachedFrame<R> {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  dpr: number;
  result: R | null;
  mode: string;
  theme: unknown;
}

/**
 * Give a previously static model a moving, direction-correct reveal.
 *
 * The complete drawing is kept as a faint guide and the bright part is revealed
 * from left to right along the time / scan axis. The base render is cached per
 * result and mode, so only a clipped image copy runs on each animation frame.
 * This is used for scan, spectrum and reconstructed figures where the solver
 * returns a sampled curve instead of a time-frame sequence.
 */
export function withReveal<R>(inner: ViewAdapter<R>): ViewAdapter<R> {
  const cache = new WeakMap<HTMLCanvasElement, CachedFrame<R>>();
  return {
    ...inner,
    draw(ctx, W, H, res, state, T) {
      if (typeof document === "undefined") {
        inner.draw(ctx, W, H, res, state, T);
        return;
      }
      const dpr = Math.min(2, Math.max(1, ctx.canvas.width / Math.max(1, W)));
      // The stage is a single canvas; keying by its own context canvas is enough.
      const key = ctx.canvas;
      let frame = cache.get(key);
      if (!frame || frame.w !== W || frame.h !== H || frame.dpr !== dpr) {
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(W * dpr));
        canvas.height = Math.max(1, Math.round(H * dpr));
        frame = { canvas, ctx: canvas.getContext("2d") as CanvasRenderingContext2D, w: W, h: H, dpr, result: null, mode: "", theme: null };
        cache.set(key, frame);
      }
      if (frame.result !== res || frame.mode !== state.mode || frame.theme !== T) {
        frame.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        frame.ctx.clearRect(0, 0, W, H);
        inner.draw(frame.ctx, W, H, res, { ...state, frac: 1 }, T);
        frame.result = res;
        frame.mode = state.mode;
        frame.theme = T;
      }
      // Full picture as a pale guide, then the bright part revealed up to frac.
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.drawImage(frame.canvas, 0, 0, W, H);
      ctx.restore();
      const f = Math.max(0, Math.min(1, state.frac));
      if (f > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W * f, H);
        ctx.clip();
        ctx.drawImage(frame.canvas, 0, 0, W, H);
        ctx.restore();
      }
      // A soft moving light curtain makes the scan direction obvious.
      if (f > 0.002 && f < 0.998) {
        const gx = W * f;
        ctx.save();
        const grad = ctx.createLinearGradient(gx - 28, 0, gx + 5, 0);
        grad.addColorStop(0, "rgba(31,119,180,0)");
        grad.addColorStop(0.8, "rgba(31,119,180,0.14)");
        grad.addColorStop(1, "rgba(31,119,180,0.34)");
        ctx.fillStyle = grad;
        ctx.fillRect(gx - 28, 0, 34, H);
        ctx.fillStyle = T.external;
        ctx.beginPath();
        ctx.arc(gx + 2, 16, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },
  };
}
