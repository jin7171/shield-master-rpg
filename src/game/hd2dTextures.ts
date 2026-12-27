import * as THREE from 'three';
import {
  HERO_ACTION_SHEETS,
  MONSTER_ACTION_SHEETS,
  SHOP_NPC_TURNAROUND_SHEET,
  VILLAGER_DIRECTIONAL_SHEETS,
  loadImageElement,
  type ActionSheetHeroId,
  type ActionSheetMonsterId,
  type UniqueVillagerId,
} from './artwork';
import { segmentBandsByValley } from './hd2dAnimator';

export interface CutoutTextureResult {
  texture: THREE.CanvasTexture;
  aspect: number;
}

/**
 * Converts an isolated white-background watercolor illustration into a crisp,
 * halo-free transparent THREE.CanvasTexture cropped tightly to the subject
 * so characters' boots and building bases rest flush at y = 0.
 */
export function createCutoutTexture(
  img: HTMLImageElement,
  maxDim: number,
  maxAnisotropy: number,
  options?: {
    tint?: [number, number, number];
    whiteThreshold?: number;
    chromaThreshold?: number;
    cropBottomPad?: number;
  }
): CutoutTextureResult {
  const srcW = img.naturalWidth || img.width || 512;
  const srcH = img.naturalHeight || img.height || 512;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(16, Math.round(srcW * scale));
  const h = Math.max(16, Math.round(srcH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    const fallback = new THREE.CanvasTexture(work);
    fallback.colorSpace = THREE.SRGBColorSpace;
    return { texture: fallback, aspect: w / h };
  }

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const whiteMin = options?.whiteThreshold ?? 218;
  const chromaMax = options?.chromaThreshold ?? 32;

  const isBgCandidate = (idx: number): boolean => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    if (a < 32) return true;
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    return minC >= whiteMin && maxC - minC <= chromaMax;
  };

  // Flood-fill from all 4 borders so enclosed white areas (snow on roofs, aprons, eyes) stay 100% opaque!
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const enqueue = (x: number, y: number) => {
    const pos = y * w + x;
    if (visited[pos]) return;
    if (isBgCandidate(pos * 4)) {
      visited[pos] = 1;
      queue[tail++] = pos;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    const x = pos % w;
    const y = (pos - x) / w;
    if (x > 0) enqueue(x - 1, y);
    if (x + 1 < w) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y + 1 < h) enqueue(x, y + 1);
  }

  // Zero alpha on background pixels
  for (let p = 0; p < w * h; p++) {
    if (visited[p]) {
      data[p * 4 + 3] = 0;
    }
  }

  // 2-pass anti-halo edge decontamination for clean dark ink silhouettes against any 3D backdrop
  for (let pass = 0; pass < 2; pass++) {
    const edgeList: number[] = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (data[p * 4 + 3] === 0) continue;
        const touchesTransparent =
          data[(p - 1) * 4 + 3] === 0 ||
          data[(p + 1) * 4 + 3] === 0 ||
          data[(p - w) * 4 + 3] === 0 ||
          data[(p + w) * 4 + 3] === 0;
        if (touchesTransparent) {
          edgeList.push(p);
        }
      }
    }
    for (let i = 0; i < edgeList.length; i++) {
      const p = edgeList[i];
      const idx = p * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = (r * 0.299 + g * 0.587 + b * 0.114);
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum > 186 && sat < 36) {
        data[idx + 3] = 0;
      } else if (lum > 142 && sat < 40) {
        // Darken light fringe subtly toward ink brown
        data[idx] = Math.round(r * 0.62);
        data[idx + 1] = Math.round(g * 0.58);
        data[idx + 2] = Math.round(b * 0.55);
      }
    }
  }

  // Optional subtle watercolor tint for dynamic villager variants
  if (options?.tint) {
    const [tr, tg, tb] = options.tint;
    for (let p = 0; p < w * h; p++) {
      const idx = p * 4;
      if (data[idx + 3] === 0) continue;
      // Preserve dark ink outlines & bright skin tones; tint midtone cloth softly
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      if (lum > 55 && lum < 210) {
        data[idx] = Math.min(255, Math.round(r * tr));
        data[idx + 1] = Math.min(255, Math.round(g * tg));
        data[idx + 2] = Math.min(255, Math.round(b * tb));
      }
    }
  }

  // Compute tight bounding box so boots/bases always touch y = 0 precisely
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 30) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  if (maxX <= minX || maxY <= minY) {
    minX = 0;
    minY = 0;
    maxX = w - 1;
    maxY = h - 1;
  }

  const padX = 4;
  const padTop = 4;
  const padBottom = options?.cropBottomPad ?? 1;
  const cw = Math.max(16, maxX - minX + 1 + padX * 2);
  const ch = Math.max(16, maxY - minY + 1 + padTop + padBottom);

  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const octx = out.getContext('2d');
  if (octx) {
    octx.drawImage(
      work,
      minX,
      minY,
      maxX - minX + 1,
      maxY - minY + 1,
      padX,
      padTop,
      maxX - minX + 1,
      maxY - minY + 1
    );
  }

  const texture = new THREE.CanvasTexture(out);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.needsUpdate = true;

  return { texture, aspect: cw / ch };
}

export interface StripCutoutResult {
  frames: THREE.CanvasTexture[];
  aspect: number;
}

/**
 * Automatically slices a horizontal multi-pose watercolor sprite strip (on pure white #FFFFFF)
 * into N separate, jitter-free transparent CanvasTextures aligned by horizontal center and boot baseline.
 */
export function sliceHorizontalStripIntoFrames(
  img: HTMLImageElement,
  expectedFrames: number,
  maxStripWidth: number,
  maxAnisotropy: number,
  options?: {
    tint?: [number, number, number];
    whiteThreshold?: number;
    chromaThreshold?: number;
  }
): StripCutoutResult {
  const srcW = img.naturalWidth || img.width || 1024;
  const srcH = img.naturalHeight || img.height || 512;
  const scale = Math.min(1, maxStripWidth / Math.max(srcW, srcH));
  const w = Math.max(48, Math.round(srcW * scale));
  const h = Math.max(32, Math.round(srcH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    const fb = new THREE.CanvasTexture(work);
    fb.colorSpace = THREE.SRGBColorSpace;
    return { frames: Array(expectedFrames).fill(fb), aspect: 0.72 };
  }

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const whiteMin = options?.whiteThreshold ?? 218;
  const chromaMax = options?.chromaThreshold ?? 34;

  const isBg = (idx: number): boolean => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    if (a < 32) return true;
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    return minC >= whiteMin && maxC - minC <= chromaMax;
  };

  // Flood-fill pure white background from all 4 outer edges
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  const enqueue = (x: number, y: number) => {
    const pos = y * w + x;
    if (visited[pos]) return;
    if (isBg(pos * 4)) {
      visited[pos] = 1;
      queue[tail++] = pos;
    }
  };
  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }
  while (head < tail) {
    const pos = queue[head++];
    const x = pos % w;
    const y = (pos - x) / w;
    if (x > 0) enqueue(x - 1, y);
    if (x + 1 < w) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y + 1 < h) enqueue(x, y + 1);
  }
  for (let p = 0; p < w * h; p++) {
    if (visited[p]) data[p * 4 + 3] = 0;
  }

  // 2-pass anti-halo edge decontamination
  for (let pass = 0; pass < 2; pass++) {
    const edges: number[] = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (data[p * 4 + 3] === 0) continue;
        if (
          data[(p - 1) * 4 + 3] === 0 ||
          data[(p + 1) * 4 + 3] === 0 ||
          data[(p - w) * 4 + 3] === 0 ||
          data[(p + w) * 4 + 3] === 0
        ) {
          edges.push(p);
        }
      }
    }
    for (let i = 0; i < edges.length; i++) {
      const idx = edges[i] * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum > 186 && sat < 36) {
        data[idx + 3] = 0;
      } else if (lum > 142 && sat < 40) {
        data[idx] = Math.round(r * 0.62);
        data[idx + 1] = Math.round(g * 0.58);
        data[idx + 2] = Math.round(b * 0.55);
      }
    }
  }

  if (options?.tint) {
    const [tr, tg, tb] = options.tint;
    for (let p = 0; p < w * h; p++) {
      const idx = p * 4;
      if (data[idx + 3] === 0) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      if (lum > 55 && lum < 210) {
        data[idx] = Math.min(255, Math.round(r * tr));
        data[idx + 1] = Math.min(255, Math.round(g * tg));
        data[idx + 2] = Math.min(255, Math.round(b * tb));
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Column projection to detect distinct horizontal pose segments cleanly
  const colCounts = new Int32Array(w);
  for (let x = 0; x < w; x++) {
    let cnt = 0;
    for (let y = 0; y < h; y++) {
      if (data[(y * w + x) * 4 + 3] > 32) cnt++;
    }
    colCounts[x] = cnt;
  }

  const rawSegments: Array<[number, number]> = [];
  let inSeg = false;
  let segStart = 0;
  for (let x = 0; x < w; x++) {
    if (colCounts[x] > 2) {
      if (!inSeg) {
        inSeg = true;
        segStart = x;
      }
    } else if (inSeg) {
      if (x - segStart >= 12) rawSegments.push([segStart, x - 1]);
      inSeg = false;
    }
  }
  if (inSeg && w - segStart >= 12) rawSegments.push([segStart, w - 1]);

  // If detected segment count doesn't match expectedFrames, fall back cleanly to valley/equal slicing
  let segments: Array<[number, number]> = rawSegments;
  if (segments.length !== expectedFrames) {
    // Merge very tiny stray specks first if too many
    if (segments.length > expectedFrames) {
      segments = [...segments]
        .sort((a, b) => b[1] - b[0] - (a[1] - a[0]))
        .slice(0, expectedFrames)
        .sort((a, b) => a[0] - b[0]);
    } else {
      segments = [];
      const sliceW = w / expectedFrames;
      for (let i = 0; i < expectedFrames; i++) {
        segments.push([Math.floor(i * sliceW), Math.min(w - 1, Math.floor((i + 1) * sliceW) - 1)]);
      }
    }
  }

  // Compute tight bounding box + upper-torso/head horizontal center for rock-steady zero-wobble alignment!
  const boxes = segments.map(([sx, ex]) => {
    let minX = ex;
    let maxX = sx;
    let minY = h;
    let maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = sx; x <= ex; x++) {
        if (data[(y * w + x) * 4 + 3] > 32) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX <= minX || maxY <= minY) {
      return {
        minX: sx,
        maxX: ex,
        minY: 0,
        maxY: h - 1,
        torsoX: (sx + ex) * 0.5,
      };
    }

    // Upper head & shoulder band (4%..38% height) stays rock-steady even when capes/arms/baskets swing
    const ph = maxY - minY + 1;
    const bandTop = minY + Math.floor(ph * 0.04);
    const bandBot = Math.min(maxY, minY + Math.ceil(ph * 0.38));
    let sumX = 0;
    let cnt = 0;
    for (let y = bandTop; y <= bandBot; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (data[(y * w + x) * 4 + 3] > 48) {
          sumX += x;
          cnt++;
        }
      }
    }
    const torsoX = cnt > 12 ? sumX / cnt : (minX + maxX) * 0.5;
    return { minX, maxX, minY, maxY, torsoX };
  });

  let maxLeft = 8;
  let maxRight = 8;
  let maxPoseH = 16;
  for (const b of boxes) {
    maxLeft = Math.max(maxLeft, Math.ceil(b.torsoX - b.minX));
    maxRight = Math.max(maxRight, Math.ceil(b.maxX - b.torsoX));
    maxPoseH = Math.max(maxPoseH, b.maxY - b.minY + 1);
  }

  const padX = 4;
  const anchorX = maxLeft + padX;
  const outW = maxLeft + maxRight + padX * 2 + 1;
  const outH = maxPoseH + 6;
  const frames: THREE.CanvasTexture[] = [];

  for (const b of boxes) {
    const pw = b.maxX - b.minX + 1;
    const ph = b.maxY - b.minY + 1;
    const fCanvas = document.createElement('canvas');
    fCanvas.width = outW;
    fCanvas.height = outH;
    const fctx = fCanvas.getContext('2d');
    if (fctx) {
      // Pin head/torso center to shared anchorX and pin exact boot baseline at outH - 2!
      const dx = Math.round(anchorX - (b.torsoX - b.minX));
      const dy = outH - 2 - ph;
      fctx.drawImage(work, b.minX, b.minY, pw, ph, dx, dy, pw, ph);
    }
    const tex = new THREE.CanvasTexture(fCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.needsUpdate = true;
    frames.push(tex);
  }

  return { frames, aspect: outW / outH };
}

export interface HeroSpriteFrame {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  /** Horizontal ratio [0..1] of the character's head/torso center so wide attack/beam frames never slide! */
  anchorXRatio: number;
  aspect: number;
}

export interface HeroActionSheetData {
  idle: HeroSpriteFrame[];
  walk: HeroSpriteFrame[];
  run: HeroSpriteFrame[];
  guard: HeroSpriteFrame[];
  attack: HeroSpriteFrame[];
  skill: HeroSpriteFrame[];
  hit: HeroSpriteFrame[];
  ko: HeroSpriteFrame[];
  groundExplosion?: HeroSpriteFrame;
  auraProjectile?: HeroSpriteFrame;
}

interface RawPoseBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  torsoX: number;
}

/**
 * Slices any 5-row multi-action watercolor sprite sheet (heroes or monsters) into crisp
 * transparent HeroSpriteFrames using:
 *  1) outer white-background flood-fill,
 *  2) trapped interior pure-white pocket cleanup (arms/legs/magic rings),
 *  3) valley-splitting row & column segmentation (never blind equal-width chopping!),
 *  4) solid-ink upper-torso/head horizontal anchoring.
 */
function sliceFiveRowGrid(
  img: HTMLImageElement,
  expectedPerRow: readonly number[],
  options?: { removePaperFloorShadow?: boolean }
): HeroSpriteFrame[][] {
  const srcW = img.naturalWidth || img.width || 1600;
  const srcH = img.naturalHeight || img.height || 900;
  const maxW = 1600;
  const scale = Math.min(1, maxW / srcW);
  const w = Math.max(128, Math.round(srcW * scale));
  const h = Math.max(128, Math.round(srcH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // High white threshold (228) preserves pale golden magic circles & pale blue lightning bolts cleanly!
  const isBg = (idx: number): boolean => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const a = data[idx + 3];
    if (a < 28) return true;
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    return minC >= 228 && maxC - minC <= 26;
  };

  // 1. Flood-fill pure white background from all 4 outer edges
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  const enqueue = (x: number, y: number) => {
    const pos = y * w + x;
    if (visited[pos]) return;
    if (isBg(pos * 4)) {
      visited[pos] = 1;
      queue[tail++] = pos;
    }
  };
  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }
  while (head < tail) {
    const pos = queue[head++];
    const x = pos % w;
    const y = (pos - x) / w;
    if (x > 0) enqueue(x - 1, y);
    if (x + 1 < w) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y + 1 < h) enqueue(x, y + 1);
  }

  for (let p = 0; p < w * h; p++) {
    if (visited[p]) data[p * 4 + 3] = 0;
  }

  // 2. Remove trapped interior pure-white pockets (closed loops between arms, legs, weapons, magic circles)
  // while preserving tiny bright eye speculars/teeth (< 42px) and warm/cool painted whites (lum < 242)!
  const pocketVisited = new Uint8Array(w * h);
  const isPureWhitePocket = (idx: number): boolean => {
    if (data[idx + 3] === 0) return false;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    return minC >= 228 && maxC - minC <= 20;
  };
  for (let p = 0; p < w * h; p++) {
    if (pocketVisited[p] || !isPureWhitePocket(p * 4)) continue;
    let pHead = 0;
    let pTail = 0;
    pocketVisited[p] = 1;
    queue[pTail++] = p;
    while (pHead < pTail) {
      const cur = queue[pHead++];
      const cx = cur % w;
      const cy = (cur - cx) / w;
      if (cx > 0) {
        const np = cur - 1;
        if (!pocketVisited[np] && isPureWhitePocket(np * 4)) {
          pocketVisited[np] = 1;
          queue[pTail++] = np;
        }
      }
      if (cx + 1 < w) {
        const np = cur + 1;
        if (!pocketVisited[np] && isPureWhitePocket(np * 4)) {
          pocketVisited[np] = 1;
          queue[pTail++] = np;
        }
      }
      if (cy > 0) {
        const np = cur - w;
        if (!pocketVisited[np] && isPureWhitePocket(np * 4)) {
          pocketVisited[np] = 1;
          queue[pTail++] = np;
        }
      }
      if (cy + 1 < h) {
        const np = cur + w;
        if (!pocketVisited[np] && isPureWhitePocket(np * 4)) {
          pocketVisited[np] = 1;
          queue[pTail++] = np;
        }
      }
    }
    if (pTail >= 42) {
      for (let i = 0; i < pTail; i++) {
        data[queue[i] * 4 + 3] = 0;
      }
    }
  }

  // 3. Soft 1-pass anti-halo cleanup (keeps glowing golden/blue/crimson VFX crisp)
  const edges: number[] = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (data[p * 4 + 3] === 0) continue;
      if (
        data[(p - 1) * 4 + 3] === 0 ||
        data[(p + 1) * 4 + 3] === 0 ||
        data[(p - w) * 4 + 3] === 0 ||
        data[(p + w) * 4 + 3] === 0
      ) {
        edges.push(p);
      }
    }
  }
  for (let i = 0; i < edges.length; i++) {
    const idx = edges[i] * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const lum = r * 0.299 + g * 0.587 + b * 0.114;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    if (lum > 206 && sat < 24) {
      data[idx + 3] = 0;
    } else if (lum > 175 && sat < 28) {
      data[idx + 3] = Math.round(data[idx + 3] * 0.45);
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // 4. Detect 5 horizontal rows via valley-splitting row projection (never blind h/5 chopping!)
  const rowCounts = new Int32Array(h);
  for (let y = 0; y < h; y++) {
    let cnt = 0;
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 32) cnt++;
    }
    rowCounts[y] = cnt;
  }
  const rows = segmentBandsByValley(rowCounts, expectedPerRow.length, {
    minDensity: 6,
    initialGap: 6,
    tinySpan: 18,
    minFinalSpan: 28,
  });

  // 5. For each row, segment exact expected poses via valley-splitting column projection!
  const extractRowFrames = (rowIdx: number): HeroSpriteFrame[] => {
    const [ry0, ry1] = rows[rowIdx] ?? [0, h - 1];
    const expected = expectedPerRow[rowIdx] ?? 5;
    const colCounts = new Int32Array(w);
    for (let x = 0; x < w; x++) {
      let cnt = 0;
      for (let y = ry0; y <= ry1; y++) {
        if (data[(y * w + x) * 4 + 3] > 32) cnt++;
      }
      colCounts[x] = cnt;
    }

    const cols = segmentBandsByValley(colCounts, expected, {
      minDensity: 2,
      initialGap: Math.max(4, Math.round(w * 0.0045)),
      tinySpan: Math.max(14, Math.round(w * 0.015)),
      minFinalSpan: Math.max(18, Math.round(w * 0.012)),
    });

    const poseBoxes: RawPoseBox[] = cols.map(([cx0, cx1]) => {
      let minX = cx1;
      let maxX = cx0;
      let minY = ry1;
      let maxY = ry0;
      for (let y = ry0; y <= ry1; y++) {
        for (let x = cx0; x <= cx1; x++) {
          if (data[(y * w + x) * 4 + 3] > 32) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX <= minX || maxY <= minY) {
        return { minX: cx0, maxX: cx1, minY: ry0, maxY: ry1, torsoX: (cx0 + cx1) * 0.5 };
      }

      // Compute head/shoulder center using solid dark/midtone pixels (ignores wide pale magic beams!)
      const ph = maxY - minY + 1;
      const bandTop = minY + Math.floor(ph * 0.05);
      const bandBot = Math.min(maxY, minY + Math.ceil(ph * 0.44));
      let sumX = 0;
      let cnt = 0;
      for (let y = bandTop; y <= bandBot; y++) {
        for (let x = minX; x <= maxX; x++) {
          const idx = (y * w + x) * 4;
          const a = data[idx + 3];
          if (a < 180) continue;
          const lum = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
          // Prioritize solid character ink & armor/skin (lum < 195) over bright outer magic beams
          if (lum < 195) {
            sumX += x;
            cnt++;
          }
        }
      }
      const torsoX = cnt > 12 ? sumX / cnt : (minX + maxX) * 0.5;
      return { minX, maxX, minY, maxY, torsoX };
    });

    return poseBoxes.map((b) => {
      const pw = b.maxX - b.minX + 1;
      const ph = b.maxY - b.minY + 1;
      const pad = 4;
      const outW = pw + pad * 2;
      const outH = ph + pad + 2;
      const c = document.createElement('canvas');
      c.width = outW;
      c.height = outH;
      const cctx = c.getContext('2d', { willReadFrequently: true });
      if (cctx) {
        cctx.drawImage(work, b.minX, b.minY, pw, ph, pad, pad, pw, ph);
        if (options?.removePaperFloorShadow) {
          const floorBand = Math.min(outH, Math.max(10, Math.round(ph * 0.095)));
          const fy0 = Math.max(0, outH - floorBand);
          const fData = cctx.getImageData(0, fy0, outW, outH - fy0);
          const fd = fData.data;
          for (let i = 0; i < fd.length; i += 4) {
            const a = fd[i + 3];
            if (a === 0) continue;
            const r = fd[i];
            const g = fd[i + 1];
            const bCh = fd[i + 2];
            const minC = r < g ? (r < bCh ? r : bCh) : g < bCh ? g : bCh;
            const maxC = r > g ? (r > bCh ? r : bCh) : g > bCh ? g : bCh;
            if (minC >= 168 && maxC - minC <= 32) {
              fd[i + 3] = 0;
            } else if (minC >= 148 && maxC - minC <= 26) {
              fd[i + 3] = Math.round(a * 0.35);
            }
          }
          cctx.putImageData(fData, 0, fy0);
        }
      }
      const anchorX = pad + (b.torsoX - b.minX);
      return {
        canvas: c,
        width: outW,
        height: outH,
        anchorXRatio: Math.max(0.15, Math.min(0.85, anchorX / outW)),
        aspect: outW / outH,
      };
    });
  };

  return expectedPerRow.map((_, idx) => extractRowFrames(idx));
}

function sliceFiveRowHeroSheet(
  img: HTMLImageElement,
  heroId: ActionSheetHeroId
): HeroActionSheetData {
  const expectedPerRow: Record<ActionSheetHeroId, number[]> = {
    garon: [5, 6, 6, 6, 5],
    rokan: [5, 6, 6, 6, 5],
    elena: [6, 6, 6, 6, 6],
    zed: [5, 6, 6, 6, 5],
  };

  const [r0, r1, r2, r3, r4] = sliceFiveRowGrid(img, expectedPerRow[heroId]);
  const walk = r1.slice(0, 3);
  const run = r1.slice(3, 6);

  if (heroId === 'garon') {
    return {
      idle: r0,
      walk,
      run: run.length === 3 ? run : walk,
      guard: r2.slice(0, 3),
      attack: r2.slice(3, 6),
      skill: r3,
      hit: r4.slice(0, 2),
      ko: r4.slice(2, 5),
    };
  }
  if (heroId === 'rokan') {
    return {
      idle: r0,
      walk,
      run: run.length === 3 ? run : walk,
      guard: r0.slice(0, 1),
      attack: r2,
      skill: [r3[0], r3[1], r3[2], r3[4], r3[5]].filter(Boolean),
      groundExplosion: r3[3],
      hit: r4.slice(0, 2),
      ko: r4.slice(2, 5),
    };
  }
  if (heroId === 'elena') {
    return {
      idle: r0,
      walk,
      run: run.length === 3 ? run : walk,
      guard: r0.slice(0, 1),
      attack: r2,
      skill: r3,
      hit: r4.slice(0, 3),
      ko: r4.slice(3, 6),
    };
  }
  return {
    idle: r0,
    walk,
    run: run.length === 3 ? run : walk,
    guard: r0.slice(0, 1),
    attack: r2,
    skill: r3,
    hit: r4.slice(0, 2),
    ko: r4.slice(2, 5),
  };
}

function sliceFiveRowMonsterSheet(
  img: HTMLImageElement,
  monsterId: ActionSheetMonsterId
): HeroActionSheetData {
  const expectedPerRow: Record<ActionSheetMonsterId, number[]> = {
    wolf: [5, 5, 5, 5, 5],
    barkas: [5, 5, 5, 5, 5],
    ogre: [5, 6, 6, 6, 5],
    grog: [5, 6, 5, 6, 6],
    orc: [5, 6, 6, 6, 5],
    goblin: [5, 5, 5, 5, 5],
    cassel: [5, 6, 6, 6, 5],
    knight: [5, 6, 6, 6, 5],
  };

  const [r0, r1, r2, r3, r4] = sliceFiveRowGrid(img, expectedPerRow[monsterId], {
    removePaperFloorShadow: true,
  });

  if (monsterId === 'wolf' || monsterId === 'barkas') {
    return {
      idle: r0,
      walk: r1.slice(0, 3),
      run: r1.slice(3, 5),
      guard: r0.slice(0, 1),
      attack: r2,
      skill: r3,
      hit: r4.slice(0, 2),
      ko: r4.slice(2, 5),
    };
  }
  if (monsterId === 'grog') {
    return {
      idle: r0,
      walk: r1.slice(0, 3),
      run: r1.slice(3, 6),
      guard: r0.slice(0, 1),
      attack: r2,
      skill: r3,
      hit: r4.slice(0, 3),
      ko: r4.slice(3, 6),
    };
  }
  if (monsterId === 'goblin') {
    return {
      idle: r0,
      walk: r1.slice(0, 3),
      run: r1,
      guard: r0.slice(0, 1),
      attack: r2,
      skill: r3,
      hit: r4.slice(0, 2),
      ko: r4.slice(2, 5),
    };
  }
  if (monsterId === 'cassel' || monsterId === 'knight') {
    return {
      idle: r0,
      walk: r1.slice(0, 3),
      run: r1.slice(3, 6),
      guard: r0.slice(0, 1),
      attack: r2,
      skill: r3.slice(0, 5),
      auraProjectile: r3[5],
      hit: r4.slice(0, 2),
      ko: r4.slice(2, 5),
    };
  }
  // ogre & orc
  return {
    idle: r0,
    walk: r1.slice(0, 3),
    run: r1.slice(3, 6),
    guard: r0.slice(0, 1),
    attack: r2,
    skill: r3,
    hit: r4.slice(0, 2),
    ko: r4.slice(2, 5),
  };
}

const heroActionSheetCache = new Map<ActionSheetHeroId, Promise<HeroActionSheetData>>();
const monsterActionSheetCache = new Map<ActionSheetMonsterId, Promise<HeroActionSheetData>>();

export function loadHeroActionSheet(heroId: ActionSheetHeroId): Promise<HeroActionSheetData> {
  const existing = heroActionSheetCache.get(heroId);
  if (existing) return existing;
  const promise = loadImageElement(HERO_ACTION_SHEETS[heroId]).then((img) =>
    sliceFiveRowHeroSheet(img, heroId)
  );
  heroActionSheetCache.set(heroId, promise);
  return promise;
}

export function loadMonsterActionSheet(
  monsterId: ActionSheetMonsterId
): Promise<HeroActionSheetData> {
  const existing = monsterActionSheetCache.get(monsterId);
  if (existing) return existing;
  const promise = loadImageElement(MONSTER_ACTION_SHEETS[monsterId]).then((img) =>
    sliceFiveRowMonsterSheet(img, monsterId)
  );
  monsterActionSheetCache.set(monsterId, promise);
  return promise;
}

const staticCutoutCache = new Map<string, Promise<HeroSpriteFrame>>();

/**
 * Loads a single isolated watercolor character illustration (e.g. Captain Edan)
 * into a halo-free transparent HeroSpriteFrame for 2.5D battle rendering.
 */
export function loadStaticSpriteCutout(src: string): Promise<HeroSpriteFrame> {
  const existing = staticCutoutCache.get(src);
  if (existing) return existing;
  const promise = loadImageElement(src).then((img) => {
    const res = createCutoutTexture(img, 512, 1);
    const canvas = res.texture.image as HTMLCanvasElement;
    res.texture.dispose();
    return {
      canvas,
      width: canvas.width,
      height: canvas.height,
      anchorXRatio: 0.5,
      aspect: canvas.width / Math.max(1, canvas.height),
    };
  });
  staticCutoutCache.set(src, promise);
  return promise;
}

/**
 * Converts an array of HeroSpriteFrames (e.g., Garon's walk or run poses from his 5-row sheet)
 * into a torso-centered, boot-pinned StripCutoutResult for zero-jitter Three.js HD-2D rendering.
 */
export function heroFramesToStripCutout(
  srcFrames: HeroSpriteFrame[],
  maxAnisotropy: number,
  options?: { stripBottomShadow?: boolean }
): StripCutoutResult {
  if (srcFrames.length === 0) {
    const empty = document.createElement('canvas');
    empty.width = 64;
    empty.height = 64;
    const t = new THREE.CanvasTexture(empty);
    t.colorSpace = THREE.SRGBColorSpace;
    return { frames: [t], aspect: 0.72 };
  }

  let maxLeft = 16;
  let maxRight = 16;
  let maxH = 32;
  for (const f of srcFrames) {
    const ax = f.anchorXRatio * f.width;
    maxLeft = Math.max(maxLeft, Math.ceil(ax));
    maxRight = Math.max(maxRight, Math.ceil(f.width - ax));
    maxH = Math.max(maxH, f.height);
  }

  const outW = maxLeft + maxRight + 4;
  const outH = maxH + 2;
  const anchorX = maxLeft + 2;

  const textures = srcFrames.map((f) => {
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const cctx = c.getContext('2d', { willReadFrequently: Boolean(options?.stripBottomShadow) })!;
    const dx = Math.round(anchorX - f.anchorXRatio * f.width);
    const dy = outH - 1 - f.height;
    cctx.drawImage(f.canvas, dx, dy);

    // Strip faint painted beige-grey shadow streak directly under boots so 3D contact shadow looks clean
    if (options?.stripBottomShadow) {
      const stripH = Math.max(8, Math.round(outH * 0.085));
      const yStart = Math.max(0, outH - stripH);
      const id = cctx.getImageData(0, yStart, outW, outH - yStart);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const lum = r * 0.299 + g * 0.587 + b * 0.114;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum > 158 && sat < 36) {
          d[i + 3] = 0;
        }
      }
      cctx.putImageData(id, 0, yStart);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    tex.needsUpdate = true;
    return tex;
  });

  return { frames: textures, aspect: outW / outH };
}

export interface FixedNpcTurnaroundSet {
  front: THREE.CanvasTexture;
  side: THREE.CanvasTexture;
  back: THREE.CanvasTexture;
  aspect: number;
  /** -1 when the side sprite natively faces LEFT, +1 when it natively faces RIGHT */
  nativeSideSign: 1 | -1;
}

/**
 * Slices one of the 5 unique Hans-quality watercolor villager multi-row walk sheets
 * into jitter-free, torso-centered front / back / right-side StripCutoutResults.
 */
export async function loadUniqueVillagerDirectionalSheet(
  villagerId: UniqueVillagerId,
  maxAnisotropy: number
): Promise<{
  front: StripCutoutResult;
  back: StripCutoutResult;
  side: StripCutoutResult;
}> {
  const spec = VILLAGER_DIRECTIONAL_SHEETS[villagerId];
  const img = await loadImageElement(spec.url);
  const grid = sliceFiveRowGrid(img, spec.expectedPerRow);
  const pick = (coords: readonly [number, number][]): HeroSpriteFrame[] =>
    coords
      .map(([r, c]) => grid[r]?.[c] ?? grid[0]?.[0])
      .filter((f): f is HeroSpriteFrame => Boolean(f));

  return {
    front: heroFramesToStripCutout(pick(spec.front), maxAnisotropy),
    back: heroFramesToStripCutout(pick(spec.back), maxAnisotropy),
    side: heroFramesToStripCutout(pick(spec.side), maxAnisotropy),
  };
}

/**
 * Slices the combined 2-row x 6-column shopkeeper turnaround sheet into aligned
 * Front / 3/4 Side / Back textures for Barat, Martha, and Ella so turning between
 * plaza-gaze and hero-gaze has zero position pop or height shift.
 */
export async function loadShopNpcTurnarounds(
  maxAnisotropy: number
): Promise<Record<'barat' | 'martha' | 'ella', FixedNpcTurnaroundSet>> {
  const img = await loadImageElement(SHOP_NPC_TURNAROUND_SHEET);
  const grid = sliceFiveRowGrid(img, [6, 6]);
  const r0 = grid[0] ?? [];
  const r1 = grid[1] ?? [];

  const buildSet = (frames: HeroSpriteFrame[]): FixedNpcTurnaroundSet => {
    const valid = frames.filter(Boolean);
    const aligned = heroFramesToStripCutout(valid, maxAnisotropy);
    const f = aligned.frames[0];
    const s = aligned.frames[1] ?? f;
    const b = aligned.frames[2] ?? f;
    return {
      front: f,
      side: s,
      back: b,
      aspect: aligned.aspect,
      nativeSideSign: -1,
    };
  };

  return {
    barat: buildSet([r0[0], r0[1], r0[2]]),
    martha: buildSet([r0[3], r0[4], r0[5]]),
    ella: buildSet([r1[0], r1[1], r1[2]]),
  };
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface WatercolorSurfaceBundle {
  courtyardGround: THREE.CanvasTexture;
  outerSnowGround: THREE.CanvasTexture;
  stoneMasonry: THREE.CanvasTexture;
  slateRoof: THREE.CanvasTexture;
  darkTimber: THREE.CanvasTexture;
  plasterWall: THREE.CanvasTexture;
  bannerCrest: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  flameSprite: THREE.CanvasTexture;
  snowParticle: THREE.CanvasTexture;
  wellWater: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates hand-drawn ink-and-watercolor procedural textures for all 3D terrain,
 * cobblestones, stone well, south fortress walls, building volumes, and effects.
 */
export function createWatercolorSurfaceBundle(maxAnisotropy: number): WatercolorSurfaceBundle {
  const aniso = Math.min(8, maxAnisotropy);
  const created: THREE.Texture[] = [];

  const register = (
    canvas: HTMLCanvasElement,
    repeatX = 1,
    repeatY = 1,
    clamp = false
  ): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;
    if (!clamp) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    } else {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
    }
    tex.needsUpdate = true;
    created.push(tex);
    return tex;
  };

  // 1. FULL GRAY SHELL COURTYARD GROUND MAP (1024x1024) — Zero painted people!
  // World mapping: plane width = 56 (x: -28..28), depth = 46 (z: -23..23)
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 1024;
  gCanvas.height = 1024;
  const gctx = gCanvas.getContext('2d')!;
  const randG = seededRand(4021);

  const wxToPx = (wx: number) => ((wx + 28) / 56) * 1024;
  const wzToPy = (wz: number) => ((wz + 23) / 46) * 1024;

  // Base winter earthen courtyard wash (grounded medieval slate-earth for crisp ink contrast)
  gctx.fillStyle = '#7E766B';
  gctx.fillRect(0, 0, 1024, 1024);

  // Subtle watercolor mottling (snow drifts + damp earth + northern winter grass)
  for (let i = 0; i < 360; i++) {
    const x = randG() * 1024;
    const y = randG() * 1024;
    const r = 18 + randG() * 68;
    const pick = randG();
    const grad = gctx.createRadialGradient(x, y, 2, x, y, r);
    if (pick < 0.34) {
      grad.addColorStop(0, 'rgba(206, 212, 218, 0.38)');
      grad.addColorStop(1, 'rgba(206, 212, 218, 0)');
    } else if (pick < 0.68) {
      grad.addColorStop(0, 'rgba(98, 86, 72, 0.34)');
      grad.addColorStop(1, 'rgba(98, 86, 72, 0)');
    } else {
      grad.addColorStop(0, 'rgba(88, 98, 78, 0.28)');
      grad.addColorStop(1, 'rgba(88, 98, 78, 0)');
    }
    gctx.fillStyle = grad;
    gctx.beginPath();
    gctx.arc(x, y, r, 0, Math.PI * 2);
    gctx.fill();
  }

  // Packed dirt & gravel paths connecting Well -> Keep, Forge, Inn, Potion, South Gate
  const drawRoad = (pts: [number, number][], width: number) => {
    gctx.save();
    gctx.lineCap = 'round';
    gctx.lineJoin = 'round';
    // Outer ink-shaded edge
    gctx.strokeStyle = 'rgba(54, 44, 37, 0.62)';
    gctx.lineWidth = width + 14;
    gctx.beginPath();
    pts.forEach(([x, z], idx) => {
      if (idx === 0) gctx.moveTo(wxToPx(x), wzToPy(z));
      else gctx.lineTo(wxToPx(x), wzToPy(z));
    });
    gctx.stroke();

    // Inner compacted ochre-stone road surface
    gctx.strokeStyle = '#9E907B';
    gctx.lineWidth = width;
    gctx.stroke();
    gctx.restore();
  };

  drawRoad([[0, -13], [0, 0], [0, 22]], 116); // North Keep to South Gate main spine
  drawRoad([[0, 0], [-14, -1.5]], 84); // West Forge road
  drawRoad([[0, 0], [13.5, -5.5]], 80); // North-East Inn road
  drawRoad([[0, 0], [13.5, 6.8]], 80); // South-East Potion road
  drawRoad([[-13, 11], [0, 12.2], [13, 11]], 64); // Inner wall patrol walkway

  // Central Cobblestone Circular Plaza around the Well (0, 0)
  const cx = wxToPx(0);
  const cy = wzToPy(0);
  const plazaGrad = gctx.createRadialGradient(cx, cy, 24, cx, cy, 250);
  plazaGrad.addColorStop(0, '#969086');
  plazaGrad.addColorStop(0.75, '#898379');
  plazaGrad.addColorStop(1, 'rgba(126, 118, 107, 0)');
  gctx.fillStyle = plazaGrad;
  gctx.beginPath();
  gctx.arc(cx, cy, 255, 0, Math.PI * 2);
  gctx.fill();

  // Hand-drawn concentric watercolor cobblestones around central well
  const stonePalette = ['#9E988E', '#8F8A81', '#827C74', '#A8A095', '#78736B', '#988E81'];
  for (let ring = 1; ring <= 10; ring++) {
    const rad = 26 + ring * 21;
    const count = Math.round((Math.PI * 2 * rad) / 24);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (ring % 2) * 0.08 + (randG() - 0.5) * 0.03;
      const sx = cx + Math.cos(ang) * rad;
      const sy = cy + Math.sin(ang) * rad;
      const sw = 15 + randG() * 7;
      const sh = 12 + randG() * 5;
      gctx.save();
      gctx.translate(sx, sy);
      gctx.rotate(ang + Math.PI / 2);
      gctx.fillStyle = stonePalette[Math.floor(randG() * stonePalette.length)];
      gctx.strokeStyle = 'rgba(38, 30, 26, 0.68)';
      gctx.lineWidth = 1.8;
      gctx.beginPath();
      gctx.roundRect(-sw / 2, -sh / 2, sw, sh, 3.5);
      gctx.fill();
      gctx.stroke();
      gctx.restore();
    }
  }

  // Flagstone pavers along North-South main avenue & branch paths
  const drawFlagstonesAlong = (x1: number, z1: number, x2: number, z2: number, halfW: number, steps: number) => {
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const wx = x1 + (x2 - x1) * t;
      const wz = z1 + (z2 - z1) * t;
      // Skip inside central cobblestone ring
      if (Math.hypot(wx, wz) < 5.5) continue;
      for (let lane = -2; lane <= 2; lane++) {
        const px = wxToPx(wx) + lane * halfW * 0.42 + (randG() - 0.5) * 8;
        const py = wzToPy(wz) + (randG() - 0.5) * 8;
        const sw = 14 + randG() * 10;
        const sh = 11 + randG() * 8;
        gctx.fillStyle = stonePalette[Math.floor(randG() * stonePalette.length)];
        gctx.strokeStyle = 'rgba(46, 38, 33, 0.48)';
        gctx.lineWidth = 1.3;
        gctx.beginPath();
        gctx.roundRect(px - sw / 2, py - sh / 2, sw, sh, 3);
        gctx.fill();
        gctx.stroke();
      }
    }
  };

  drawFlagstonesAlong(0, -11.5, 0, 20.5, 42, 34);
  drawFlagstonesAlong(-5.5, -0.5, -13, -1.5, 22, 12);
  drawFlagstonesAlong(5.5, -1.5, 12.5, -5.2, 22, 12);
  drawFlagstonesAlong(5.5, 2.0, 12.5, 6.2, 22, 12);

  // Crisp snow drifts hugging the courtyard edges & fortress walls
  const snowPatches: [number, number, number][] = [
    [-22, -16, 130], [-18, -11, 90], [21, -15, 130], [18, -12, 85],
    [-23, 5, 110], [-20, 12, 95], [22, 1, 95], [21, 13, 105],
    [-10, 14.2, 72], [10, 14.2, 72], [-7, -11, 68], [7, -11, 68],
  ];
  for (const [sx, sz, rad] of snowPatches) {
    const px = wxToPx(sx);
    const py = wzToPy(sz);
    const sg = gctx.createRadialGradient(px, py, 8, px, py, rad);
    sg.addColorStop(0, 'rgba(236, 240, 243, 0.85)');
    sg.addColorStop(0.65, 'rgba(224, 230, 236, 0.52)');
    sg.addColorStop(1, 'rgba(224, 230, 236, 0)');
    gctx.fillStyle = sg;
    gctx.beginPath();
    gctx.arc(px, py, rad, 0, Math.PI * 2);
    gctx.fill();
  }

  // Soft grounded AO halos under each landmark building & wall footprint
  const aoSpots: [number, number, number, number][] = [
    [0, -13.5, 165, 92],     // Keep
    [-14.5, -2.0, 108, 72],  // Forge
    [13.8, -6.5, 112, 74],   // Inn
    [14.0, 6.2, 104, 68],    // Potion
    [0, 0, 56, 56],          // Central Well
    [-13.5, 16.5, 175, 42],  // South Wall Left
    [13.5, 16.5, 175, 42],   // South Wall Right
  ];
  for (const [ax, az, rx, ry] of aoSpots) {
    gctx.save();
    gctx.translate(wxToPx(ax), wzToPy(az));
    gctx.scale(1, ry / rx);
    const ag = gctx.createRadialGradient(0, 0, rx * 0.25, 0, 0, rx);
    ag.addColorStop(0, 'rgba(34, 27, 23, 0.36)');
    ag.addColorStop(1, 'rgba(34, 27, 23, 0)');
    gctx.fillStyle = ag;
    gctx.beginPath();
    gctx.arc(0, 0, rx, 0, Math.PI * 2);
    gctx.fill();
    gctx.restore();
  }

  const courtyardGround = register(gCanvas, 1, 1, true);

  // 2. OUTER SNOWY MOUNTAIN TERRAIN TEXTURE (512x512 tiled)
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 512;
  sCanvas.height = 512;
  const sctx = sCanvas.getContext('2d')!;
  const randS = seededRand(8123);
  sctx.fillStyle = '#C9D0D5';
  sctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 180; i++) {
    const x = randS() * 512;
    const y = randS() * 512;
    const r = 18 + randS() * 64;
    const grad = sctx.createRadialGradient(x, y, 2, x, y, r);
    const tint = randS();
    if (tint < 0.45) {
      grad.addColorStop(0, 'rgba(241, 245, 248, 0.55)');
      grad.addColorStop(1, 'rgba(241, 245, 248, 0)');
    } else if (tint < 0.78) {
      grad.addColorStop(0, 'rgba(132, 138, 130, 0.35)');
      grad.addColorStop(1, 'rgba(132, 138, 130, 0)');
    } else {
      grad.addColorStop(0, 'rgba(104, 114, 96, 0.28)');
      grad.addColorStop(1, 'rgba(104, 114, 96, 0)');
    }
    sctx.fillStyle = grad;
    sctx.beginPath();
    sctx.arc(x, y, r, 0, Math.PI * 2);
    sctx.fill();
  }
  const outerSnowGround = register(sCanvas, 7, 7, false);

  // 3. WEATHERED STONE MASONRY TEXTURE (512x512 tiled)
  const mCanvas = document.createElement('canvas');
  mCanvas.width = 512;
  mCanvas.height = 512;
  const mctx = mCanvas.getContext('2d')!;
  const randM = seededRand(1337);
  mctx.fillStyle = '#6E6B66';
  mctx.fillRect(0, 0, 512, 512);
  const rows = 10;
  const rowH = 512 / rows;
  const blockColors = ['#9E9A92', '#8F8B84', '#ABA79E', '#837F78', '#A59E92', '#95918A'];
  for (let r = 0; r < rows; r++) {
    let x = -(r % 2) * 34;
    while (x < 512) {
      const bw = 62 + Math.floor(randM() * 44);
      mctx.fillStyle = blockColors[Math.floor(randM() * blockColors.length)];
      mctx.fillRect(x + 2, r * rowH + 2, bw - 4, rowH - 4);
      // Subtle top highlight & bottom watercolor shading
      mctx.fillStyle = 'rgba(255,255,255,0.12)';
      mctx.fillRect(x + 3, r * rowH + 3, bw - 6, 5);
      mctx.fillStyle = 'rgba(30,24,20,0.18)';
      mctx.fillRect(x + 3, (r + 1) * rowH - 8, bw - 6, 5);
      mctx.strokeStyle = '#2C2521';
      mctx.lineWidth = 2.4;
      mctx.strokeRect(x + 1.5, r * rowH + 1.5, bw - 3, rowH - 3);
      x += bw;
    }
  }
  const stoneMasonry = register(mCanvas, 2, 2, false);

  // 4. MOSSY SLATE ROOF SHINGLES WITH SNOW DUST (512x512 tiled)
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 512;
  const rctx = rCanvas.getContext('2d')!;
  const randR = seededRand(9921);
  rctx.fillStyle = '#474F54';
  rctx.fillRect(0, 0, 512, 512);
  const sRows = 12;
  const sH = 512 / sRows;
  const slateShades = ['#5B646B', '#4F575D', '#666E74', '#555E5F', '#4A5257'];
  for (let r = 0; r < sRows; r++) {
    const offset = (r % 2) * 24;
    for (let x = -32; x < 544; x += 48) {
      rctx.fillStyle = slateShades[Math.floor(randR() * slateShades.length)];
      rctx.fillRect(x + offset + 1, r * sH + 1, 46, sH - 2);
      if (randR() < 0.14) {
        rctx.fillStyle = 'rgba(122, 134, 88, 0.36)'; // Northern moss
        rctx.fillRect(x + offset + 3, r * sH + 3, 28, sH * 0.55);
      }
      if (randR() < 0.15) {
        rctx.fillStyle = 'rgba(232, 238, 242, 0.65)'; // Winter snow frost
        rctx.fillRect(x + offset + 4, r * sH + 2, 34, 7);
      }
      rctx.strokeStyle = '#222629';
      rctx.lineWidth = 2;
      rctx.strokeRect(x + offset + 1, r * sH + 1, 46, sH - 2);
    }
  }
  const slateRoof = register(rCanvas, 2, 2, false);

  // 5. DARK NORTHERN OAK TIMBER TEXTURE (256x256 tiled)
  const tCanvas = document.createElement('canvas');
  tCanvas.width = 256;
  tCanvas.height = 256;
  const tctx = tCanvas.getContext('2d')!;
  const randT = seededRand(5511);
  tctx.fillStyle = '#5D4635';
  tctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    const py = i * 32;
    tctx.fillStyle = i % 2 === 0 ? '#684F3C' : '#564030';
    tctx.fillRect(0, py, 256, 30);
    for (let g = 0; g < 6; g++) {
      tctx.strokeStyle = 'rgba(38, 26, 18, 0.25)';
      tctx.lineWidth = 1.4;
      tctx.beginPath();
      tctx.moveTo(0, py + 4 + randT() * 22);
      tctx.lineTo(256, py + 4 + randT() * 22);
      tctx.stroke();
    }
    tctx.strokeStyle = '#2A1E16';
    tctx.lineWidth = 2;
    tctx.beginPath();
    tctx.moveTo(0, py);
    tctx.lineTo(256, py);
    tctx.stroke();
  }
  const darkTimber = register(tCanvas, 1, 1, false);

  // 6. HALF-TIMBERED PLASTER WALL (256x256 tiled)
  const pCanvas = document.createElement('canvas');
  pCanvas.width = 256;
  pCanvas.height = 256;
  const pctx = pCanvas.getContext('2d')!;
  pctx.fillStyle = '#D9CEB8';
  pctx.fillRect(0, 0, 256, 256);
  pctx.fillStyle = '#5B4433';
  pctx.fillRect(0, 0, 256, 18);
  pctx.fillRect(0, 238, 256, 18);
  pctx.fillRect(0, 0, 18, 256);
  pctx.fillRect(238, 0, 18, 256);
  pctx.fillRect(120, 0, 16, 256);
  pctx.strokeStyle = '#2B2018';
  pctx.lineWidth = 3;
  pctx.strokeRect(2, 2, 252, 252);
  const plasterWall = register(pCanvas, 2, 1, false);

  // 7. HARDBURG TRIPLE-PEAK BANNER TEXTURE (128x256)
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 128;
  bCanvas.height = 256;
  const bctx = bCanvas.getContext('2d')!;
  bctx.fillStyle = '#2D3A4B';
  bctx.fillRect(0, 0, 128, 256);
  bctx.strokeStyle = '#E6B84C';
  bctx.lineWidth = 8;
  bctx.strokeRect(8, 8, 112, 240);
  // Golden Triple Mountain Peak Crest
  bctx.fillStyle = '#E6B84C';
  bctx.strokeStyle = '#1E1815';
  bctx.lineWidth = 4;
  bctx.beginPath();
  bctx.moveTo(22, 146);
  bctx.lineTo(44, 92);
  bctx.lineTo(58, 118);
  bctx.lineTo(74, 78);
  bctx.lineTo(106, 146);
  bctx.closePath();
  bctx.fill();
  bctx.stroke();
  // Chevron beneath mountain
  bctx.beginPath();
  bctx.moveTo(32, 158);
  bctx.lineTo(64, 186);
  bctx.lineTo(96, 158);
  bctx.lineTo(84, 158);
  bctx.lineTo(64, 174);
  bctx.lineTo(44, 158);
  bctx.closePath();
  bctx.fill();
  const bannerCrest = register(bCanvas, 1, 1, true);

  // 8. SOFT RADIAL CONTACT SHADOW (128x128)
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shctx = shCanvas.getContext('2d')!;
  const shGrad = shctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(24, 18, 14, 0.62)');
  shGrad.addColorStop(0.55, 'rgba(24, 18, 14, 0.30)');
  shGrad.addColorStop(1, 'rgba(24, 18, 14, 0)');
  shctx.fillStyle = shGrad;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = register(shCanvas, 1, 1, true);

  // 9. WARM BRAZIER FLAME SPRITE (128x128)
  const fCanvas = document.createElement('canvas');
  fCanvas.width = 128;
  fCanvas.height = 128;
  const fctx = fCanvas.getContext('2d')!;
  const fGrad = fctx.createRadialGradient(64, 78, 6, 64, 68, 56);
  fGrad.addColorStop(0, 'rgba(255, 248, 200, 1)');
  fGrad.addColorStop(0.35, 'rgba(255, 168, 52, 0.92)');
  fGrad.addColorStop(0.7, 'rgba(220, 72, 24, 0.45)');
  fGrad.addColorStop(1, 'rgba(180, 32, 12, 0)');
  fctx.fillStyle = fGrad;
  fctx.beginPath();
  fctx.moveTo(64, 12);
  fctx.bezierCurveTo(106, 46, 108, 108, 64, 118);
  fctx.bezierCurveTo(20, 108, 22, 46, 64, 12);
  fctx.fill();
  const flameSprite = register(fCanvas, 1, 1, true);

  // 10. SOFT SNOWFLAKE PARTICLE (32x32)
  const snCanvas = document.createElement('canvas');
  snCanvas.width = 32;
  snCanvas.height = 32;
  const snctx = snCanvas.getContext('2d')!;
  const snGrad = snctx.createRadialGradient(16, 16, 2, 16, 16, 15);
  snGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  snGrad.addColorStop(0.6, 'rgba(232, 240, 248, 0.55)');
  snGrad.addColorStop(1, 'rgba(232, 240, 248, 0)');
  snctx.fillStyle = snGrad;
  snctx.fillRect(0, 0, 32, 32);
  const snowParticle = register(snCanvas, 1, 1, true);

  // 11. CLEAR NORTHERN SPRING WELL WATER TEXTURE WITH WATERCOLOR RIPPLES (256x256)
  const wCanvas = document.createElement('canvas');
  wCanvas.width = 256;
  wCanvas.height = 256;
  const wctx = wCanvas.getContext('2d')!;
  const wGrad = wctx.createRadialGradient(116, 112, 12, 128, 128, 126);
  wGrad.addColorStop(0, '#62A8BC');
  wGrad.addColorStop(0.42, '#3C7E96');
  wGrad.addColorStop(0.78, '#235266');
  wGrad.addColorStop(1, '#142E3B');
  wctx.fillStyle = wGrad;
  wctx.fillRect(0, 0, 256, 256);

  // Hand-drawn concentric watercolor ripples + soft northern sky glint
  for (const r of [24, 48, 76, 102]) {
    wctx.strokeStyle = r < 60 ? 'rgba(204, 238, 248, 0.45)' : 'rgba(165, 218, 235, 0.28)';
    wctx.lineWidth = r < 60 ? 3 : 2.2;
    wctx.beginPath();
    wctx.arc(128, 128, r, 0.3, Math.PI * 1.68);
    wctx.stroke();
  }
  const glint = wctx.createRadialGradient(96, 92, 4, 96, 92, 52);
  glint.addColorStop(0, 'rgba(232, 248, 255, 0.52)');
  glint.addColorStop(1, 'rgba(232, 248, 255, 0)');
  wctx.fillStyle = glint;
  wctx.beginPath();
  wctx.arc(96, 92, 52, 0, Math.PI * 2);
  wctx.fill();
  const wellWater = register(wCanvas, 1, 1, true);

  return {
    courtyardGround,
    outerSnowGround,
    stoneMasonry,
    slateRoof,
    darkTimber,
    plasterWall,
    bannerCrest,
    contactShadow,
    flameSprite,
    snowParticle,
    wellWater,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}

/**
 * Generates a crisp Korean medieval parchment nameplate sprite for NPCs.
 */
export function createNameplateTexture(
  name: string,
  role: string,
  highlighted: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 384, 96);

  // Parchment or dark-gold pill card
  const x = 20;
  const y = 12;
  const w = 344;
  const h = 72;
  ctx.fillStyle = highlighted ? 'rgba(230, 184, 76, 0.96)' : 'rgba(28, 22, 19, 0.86)';
  ctx.strokeStyle = highlighted ? '#2C221E' : 'rgba(230, 184, 76, 0.8)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = highlighted ? '#1B1410' : '#F8F0DD';
  ctx.font = '800 28px "Noto Serif KR", Georgia, serif';
  ctx.fillText(name, 192, 37);

  ctx.fillStyle = highlighted ? '#4A3418' : '#E6B84C';
  ctx.font = '700 18px "Pretendard", "Noto Sans KR", sans-serif';
  ctx.fillText(role, 192, 65);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
