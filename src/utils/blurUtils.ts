/**
 * Edge-clamped Gaussian blur utilities for HTML5 Canvas.
 *
 * Standard CSS `filter: blur(...)`, `backdrop-filter: blur(...)`, and Canvas `ctx.filter = blur(...)`
 * sample transparent pixels outside the source bounding box, causing a visible transparency bleed
 * or sharp/faded halo along the edges of the image or blur zone.
 *
 * These helpers replicate border pixels outward (clamp-to-edge) before applying the blur kernel
 * and then crop back to the exact target region so blur remains 100% uniform right up to every edge.
 */

function drawSourceFit(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLCanvasElement,
  targetW: number,
  targetH: number,
  objectCover: boolean
): void {
  const srcW =
    source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const srcH =
    source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;

  if (!srcW || !srcH) return;

  if (!objectCover) {
    ctx.drawImage(source, 0, 0, targetW, targetH);
    return;
  }

  const srcRatio = srcW / srcH;
  const targetRatio = targetW / targetH;
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (Math.abs(srcRatio - targetRatio) > 0.001) {
    if (srcRatio > targetRatio) {
      sw = srcH * targetRatio;
      sx = (srcW - sw) / 2;
    } else {
      sh = srcW / targetRatio;
      sy = (srcH - sh) / 2;
    }
  }

  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, targetW, targetH);
}

function applyEdgeClampedBlurFromBase(
  baseCanvas: HTMLCanvasElement,
  blurPx: number
): HTMLCanvasElement {
  const w = baseCanvas.width;
  const h = baseCanvas.height;
  if (w <= 0 || h <= 0 || blurPx <= 0.05) {
    return baseCanvas;
  }

  const pad = Math.min(360, Math.max(12, Math.ceil(blurPx * 3) + 6));
  const paddedW = w + pad * 2;
  const paddedH = h + pad * 2;

  const paddedCanvas = document.createElement('canvas');
  paddedCanvas.width = paddedW;
  paddedCanvas.height = paddedH;
  const pCtx = paddedCanvas.getContext('2d');
  if (!pCtx) return baseCanvas;

  // Disable smoothing during 1px border extension so edge colors stay exact with zero fade
  pCtx.imageSmoothingEnabled = false;

  // Center image
  pCtx.drawImage(baseCanvas, 0, 0, w, h, pad, pad, w, h);

  // Clamp 4 edges (replicate 1px border strips outward)
  pCtx.drawImage(baseCanvas, 0, 0, w, 1, pad, 0, w, pad); // Top
  pCtx.drawImage(baseCanvas, 0, h - 1, w, 1, pad, pad + h, w, pad); // Bottom
  pCtx.drawImage(baseCanvas, 0, 0, 1, h, 0, pad, pad, h); // Left
  pCtx.drawImage(baseCanvas, w - 1, 0, 1, h, pad + w, pad, pad, h); // Right

  // Clamp 4 corners (replicate 1x1 corner pixels)
  pCtx.drawImage(baseCanvas, 0, 0, 1, 1, 0, 0, pad, pad); // Top-left
  pCtx.drawImage(baseCanvas, w - 1, 0, 1, 1, pad + w, 0, pad, pad); // Top-right
  pCtx.drawImage(baseCanvas, 0, h - 1, 1, 1, 0, pad + h, pad, pad); // Bottom-left
  pCtx.drawImage(baseCanvas, w - 1, h - 1, 1, 1, pad + w, pad + h, pad, pad); // Bottom-right

  const blurredPadded = document.createElement('canvas');
  blurredPadded.width = paddedW;
  blurredPadded.height = paddedH;
  const bpCtx = blurredPadded.getContext('2d');
  if (!bpCtx) return baseCanvas;

  bpCtx.imageSmoothingEnabled = true;
  bpCtx.imageSmoothingQuality = 'high';
  bpCtx.filter = `blur(${blurPx}px)`;
  bpCtx.drawImage(paddedCanvas, 0, 0);
  bpCtx.filter = 'none';

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return baseCanvas;

  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(blurredPadded, pad, pad, w, h, 0, 0, w, h);

  return outCanvas;
}

/**
 * Renders `source` at `(targetW, targetH)` and returns an edge-clamped blurred canvas
 * with zero border fading.
 */
export function createEdgeClampedBlurredCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  targetW: number,
  targetH: number,
  blurPx: number,
  objectCover = false
): HTMLCanvasElement {
  const w = Math.max(1, Math.round(targetW));
  const h = Math.max(1, Math.round(targetH));

  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = w;
  baseCanvas.height = h;
  const bCtx = baseCanvas.getContext('2d');
  if (!bCtx) return baseCanvas;

  bCtx.imageSmoothingEnabled = true;
  bCtx.imageSmoothingQuality = 'high';
  drawSourceFit(bCtx, source, w, h, objectCover);

  return applyEdgeClampedBlurFromBase(baseCanvas, blurPx);
}

/**
 * Extracts a rectangular region from `sourceCanvas` and applies an edge-clamped blur
 * so patches touching or near canvas boundaries never bleed transparent or sharp edges.
 */
export function createEdgeClampedBlurredPatch(
  sourceCanvas: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  blurPx: number
): HTMLCanvasElement {
  const w = Math.max(1, Math.round(sw));
  const h = Math.max(1, Math.round(sh));

  const patchCanvas = document.createElement('canvas');
  patchCanvas.width = w;
  patchCanvas.height = h;
  const pCtx = patchCanvas.getContext('2d');
  if (!pCtx) return patchCanvas;

  pCtx.imageSmoothingEnabled = true;
  pCtx.imageSmoothingQuality = 'high';
  pCtx.drawImage(sourceCanvas, sx, sy, w, h, 0, 0, w, h);

  return applyEdgeClampedBlurFromBase(patchCanvas, blurPx);
}
