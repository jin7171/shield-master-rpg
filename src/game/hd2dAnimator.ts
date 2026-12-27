// Pure, camera-relative 4-directional HD-2D sprite animation state machine
// Fully decoupled from Three.js for deterministic unit testing and easy character skin swapping.

export type FacingDir = 'front' | 'back' | 'left' | 'right';
export type MotionState = 'idle' | 'walk' | 'run';

export interface ActorAnimState {
  dir: FacingDir;
  motion: MotionState;
  /** 0 = left stride, 1 = neutral/passing, 2 = right stride */
  frameIndex: 0 | 1 | 2;
  /** 4-beat cycle index [0, 1, 2, 3] mapped to frames [0, 1, 2, 1] */
  stepBeat: number;
  timer: number;
}

const WALK_BEAT_TO_FRAME: readonly (0 | 1 | 2)[] = [0, 1, 2, 1];
const RUN_BEAT_TO_FRAME: readonly (0 | 1 | 2)[] = [0, 1, 2, 1];

export function createActorAnimState(initialDir: FacingDir = 'front'): ActorAnimState {
  return {
    dir: initialDir,
    motion: 'idle',
    frameIndex: 1,
    stepBeat: 1,
    timer: 0,
  };
}

/**
 * Resolves the visually accurate 4-way facing direction from world velocity
 * relative to the active 3D camera yaw angle.
 *
 * Camera sits at (+sin(yaw)*dist, y, +cos(yaw)*dist) looking toward origin:
 *  - camRight   = +dx * cos(yaw) - dz * sin(yaw)
 *  - camTowards = +dx * sin(yaw) + dz * cos(yaw)  (> 0 means moving toward viewer = 'front')
 */
export function resolveCameraRelativeDirection(
  worldDx: number,
  worldDz: number,
  cameraYaw: number,
  prevDir: FacingDir
): FacingDir {
  const speedSq = worldDx * worldDx + worldDz * worldDz;
  if (speedSq < 1e-6) return prevDir;

  const cosY = Math.cos(cameraYaw);
  const sinY = Math.sin(cameraYaw);
  const camRight = worldDx * cosY - worldDz * sinY;
  const camTowards = worldDx * sinY + worldDz * cosY;

  // Slight horizontal bias (0.85) prevents jittery flickering on 45-degree diagonals
  if (Math.abs(camRight) >= Math.abs(camTowards) * 0.88) {
    return camRight >= 0 ? 'right' : 'left';
  }
  return camTowards >= 0 ? 'front' : 'back';
}

/**
 * Advances the idle / walk / run animation state deterministically.
 */
export function advanceActorAnim(
  state: ActorAnimState,
  opts: {
    worldDx: number;
    worldDz: number;
    cameraYaw: number;
    isMoving: boolean;
    isRunning: boolean;
    dt: number;
  }
): ActorAnimState {
  const dir = opts.isMoving
    ? resolveCameraRelativeDirection(opts.worldDx, opts.worldDz, opts.cameraYaw, state.dir)
    : state.dir;

  if (!opts.isMoving) {
    return {
      dir,
      motion: 'idle',
      frameIndex: 1,
      stepBeat: 1,
      timer: 0,
    };
  }

  const motion: MotionState = opts.isRunning ? 'run' : 'walk';
  const stepDuration = motion === 'run' ? 0.088 : 0.145; // ~11.4 fps run, ~6.9 fps walk
  let timer = state.timer + opts.dt;
  let stepBeat = state.motion === 'idle' ? 0 : state.stepBeat;

  while (timer >= stepDuration) {
    timer -= stepDuration;
    stepBeat = (stepBeat + 1) % 4;
  }

  const table = motion === 'run' ? RUN_BEAT_TO_FRAME : WALK_BEAT_TO_FRAME;
  return {
    dir,
    motion,
    frameIndex: table[stepBeat],
    stepBeat,
    timer,
  };
}

export interface CircleObstacle {
  x: number;
  z: number;
  r: number;
}

export interface BoxObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Pure hard-collision resolution pushing an actor smoothly outside circles, AABB boxes, and world bounds.
 */
export function resolveCircleAndBoxCollision(
  nextX: number,
  nextZ: number,
  actorRadius: number,
  circles: readonly CircleObstacle[],
  boxes: readonly BoxObstacle[],
  bounds: WorldBounds
): [number, number] {
  let x = Math.max(bounds.minX, Math.min(bounds.maxX, nextX));
  let z = Math.max(bounds.minZ, Math.min(bounds.maxZ, nextZ));

  for (const c of circles) {
    const dx = x - c.x;
    const dz = z - c.z;
    const dist = Math.hypot(dx, dz);
    const minD = c.r + actorRadius;
    if (dist < minD) {
      if (dist > 1e-4) {
        const push = minD / dist;
        x = c.x + dx * push;
        z = c.z + dz * push;
      } else {
        x = c.x + minD;
      }
    }
  }

  for (const b of boxes) {
    const cx = Math.max(b.minX, Math.min(b.maxX, x));
    const cz = Math.max(b.minZ, Math.min(b.maxZ, z));
    const dx = x - cx;
    const dz = z - cz;
    const dist = Math.hypot(dx, dz);
    if (dist < actorRadius) {
      if (dist > 1e-4) {
        x = cx + (dx / dist) * actorRadius;
        z = cz + (dz / dist) * actorRadius;
      } else {
        const dTop = Math.abs(z - b.minZ);
        const dBot = Math.abs(b.maxZ - z);
        const dLeft = Math.abs(x - b.minX);
        const dRight = Math.abs(b.maxX - x);
        const m = Math.min(dTop, dBot, dLeft, dRight);
        if (m === dBot) z = b.maxZ + actorRadius;
        else if (m === dTop) z = b.minZ - actorRadius;
        else if (m === dLeft) x = b.minX - actorRadius;
        else x = b.maxX + actorRadius;
      }
    }
  }

  return [
    Math.max(bounds.minX, Math.min(bounds.maxX, x)),
    Math.max(bounds.minZ, Math.min(bounds.maxZ, z)),
  ];
}

/**
 * Pure tangential obstacle-avoidance steering for wandering village NPCs so they
 * naturally curve around the central stone well, fire braziers, wagon, and buildings
 * without ever clipping through them or getting stuck head-on.
 */
export function resolveVillagerSteering(opts: {
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  speed: number;
  dt: number;
  actorRadius: number;
  circles: readonly CircleObstacle[];
  boxes: readonly BoxObstacle[];
  bounds: WorldBounds;
  preferredTurnSign?: 1 | -1;
}): { x: number; z: number; moveDx: number; moveDz: number; arrived: boolean } {
  const toTargetX = opts.targetX - opts.x;
  const toTargetZ = opts.targetZ - opts.z;
  const dist = Math.hypot(toTargetX, toTargetZ);
  if (dist < 0.4) {
    return { x: opts.x, z: opts.z, moveDx: 0, moveDz: 0, arrived: true };
  }

  let dirX = toTargetX / dist;
  let dirZ = toTargetZ / dist;

  // Smooth tangential steering around upcoming circular obstacles (well, braziers, wagon)
  for (const c of opts.circles) {
    const relX = c.x - opts.x;
    const relZ = c.z - opts.z;
    const cDist = Math.hypot(relX, relZ);
    const avoidR = c.r + opts.actorRadius + 1.35;

    if (cDist < avoidR && cDist > 1e-4) {
      const toObsX = relX / cDist;
      const toObsZ = relZ / cDist;
      const forwardDot = dirX * toObsX + dirZ * toObsZ;

      if (forwardDot > -0.15) {
        const proximity = Math.max(0, 1 - (cDist - (c.r + opts.actorRadius)) / 1.35);
        // Choose consistent tangent side using 2D cross product (fallback to preferredTurnSign when dead-center)
        const cross = dirX * toObsZ - dirZ * toObsX;
        const turnSign = Math.abs(cross) > 0.08 ? (cross >= 0 ? -1 : 1) : (opts.preferredTurnSign ?? 1);
        const tangX = -toObsZ * turnSign;
        const tangZ = toObsX * turnSign;

        // Blend tangential curve + gentle radial push-away
        const tangWeight = (0.9 + proximity * 1.4) * Math.max(0.25, forwardDot + 0.15);
        const pushWeight = proximity * 1.1;
        dirX += tangX * tangWeight - toObsX * pushWeight;
        dirZ += tangZ * tangWeight - toObsZ * pushWeight;
      }
    }
  }

  const steerLen = Math.hypot(dirX, dirZ);
  if (steerLen > 1e-5) {
    dirX /= steerLen;
    dirZ /= steerLen;
  }

  const step = Math.min(dist, opts.speed * opts.dt);
  const [rx, rz] = resolveCircleAndBoxCollision(
    opts.x + dirX * step,
    opts.z + dirZ * step,
    opts.actorRadius,
    opts.circles,
    opts.boxes,
    opts.bounds
  );

  const actualDx = rx - opts.x;
  const actualDz = rz - opts.z;
  const actualLen = Math.hypot(actualDx, actualDz);
  return {
    x: rx,
    z: rz,
    moveDx: actualLen > 1e-5 ? actualDx / actualLen : dirX,
    moveDz: actualLen > 1e-5 ? actualDz / actualLen : dirZ,
    arrived: false,
  };
}

export type BattleAnimClip = 'idle' | 'walk' | 'run' | 'guard' | 'attack' | 'skill' | 'hit' | 'ko';

/**
 * Pure frame index selector for multi-frame 2.5D battle action clips.
 * Loops idle/walk/run smoothly; clamps one-shot attack/skill/guard/hit/ko clips cleanly at their final frame.
 */
export function selectBattleClipFrame(
  clip: BattleAnimClip,
  elapsed: number,
  frameCount: number,
  fps: number
): number {
  if (frameCount <= 1) return 0;
  const rawIdx = Math.max(0, Math.floor(elapsed * fps));
  if (clip === 'idle' || clip === 'walk' || clip === 'run') {
    return rawIdx % frameCount;
  }
  return Math.min(frameCount - 1, rawIdx);
}

/**
 * Finds the deepest density valley inside the middle [22%..78%] of a merged wide segment
 * so two nearly-touching poses split cleanly between them instead of slicing through a character.
 */
export function findValleySplitIndex(
  counts: ArrayLike<number>,
  start: number,
  end: number
): number {
  const span = end - start;
  const lo = start + Math.max(2, Math.floor(span * 0.22));
  const hi = end - Math.max(2, Math.floor(span * 0.22));
  const mid = (start + end) * 0.5;
  if (lo >= hi) return Math.floor(mid);

  let bestIdx = Math.floor(mid);
  let bestScore = Number.POSITIVE_INFINITY;

  for (let i = lo; i <= hi; i++) {
    // 3-column smoothed density avoids splitting on a 1px speckle
    const smoothed =
      (counts[Math.max(start, i - 1)] ?? 0) +
      (counts[i] ?? 0) * 2 +
      (counts[Math.min(end, i + 1)] ?? 0);
    const centerBias = Math.abs(i - mid) * 0.002;
    const score = smoothed + centerBias;
    if (score < bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Segments a 1D pixel-density projection into exact `expectedCount` clean bands
 * using tight gap grouping + iterative valley splitting (never blind equal-width chopping!).
 */
export function segmentBandsByValley(
  counts: ArrayLike<number>,
  expectedCount: number,
  opts?: {
    minDensity?: number;
    initialGap?: number;
    tinySpan?: number;
    minFinalSpan?: number;
  }
): Array<[number, number]> {
  const len = counts.length;
  if (len <= 0 || expectedCount <= 0) return [];

  const minDensity = opts?.minDensity ?? 2;
  const initialGap = opts?.initialGap ?? Math.max(4, Math.round(len * 0.0045));
  const tinySpan = opts?.tinySpan ?? Math.max(14, Math.round(len * 0.015));
  const minFinalSpan = opts?.minFinalSpan ?? Math.max(16, Math.round(len * 0.012));

  // 1. Extract raw active spans
  const raw: Array<[number, number]> = [];
  let inSeg = false;
  let segStart = 0;
  for (let i = 0; i < len; i++) {
    if ((counts[i] ?? 0) > minDensity) {
      if (!inSeg) {
        inSeg = true;
        segStart = i;
      }
    } else if (inSeg) {
      raw.push([segStart, i - 1]);
      inSeg = false;
    }
  }
  if (inSeg) raw.push([segStart, len - 1]);

  if (raw.length === 0) {
    const slice = len / expectedCount;
    return Array.from({ length: expectedCount }, (_, i) => [
      Math.floor(i * slice),
      Math.min(len - 1, Math.floor((i + 1) * slice) - 1),
    ]);
  }

  // 2. Merge only very tight gaps so distinct wide-VFX frames never fuse prematurely
  const segments: Array<[number, number]> = [];
  for (const seg of raw) {
    const prev = segments[segments.length - 1];
    if (prev && seg[0] - prev[1] <= initialGap) {
      prev[1] = seg[1];
    } else {
      segments.push([seg[0], seg[1]]);
    }
  }

  // 3. Attach tiny detached sparks/dust puffs into their nearest neighbor pose
  const maxSparkAttachDist = Math.max(24, Math.round(len * 0.045));
  let mergedTiny = true;
  while (mergedTiny && segments.length > 1) {
    mergedTiny = false;
    for (let i = 0; i < segments.length; i++) {
      const span = segments[i][1] - segments[i][0] + 1;
      if (span >= tinySpan) continue;
      const leftGap = i > 0 ? segments[i][0] - segments[i - 1][1] : Number.POSITIVE_INFINITY;
      const rightGap =
        i + 1 < segments.length ? segments[i + 1][0] - segments[i][1] : Number.POSITIVE_INFINITY;
      const bestGap = Math.min(leftGap, rightGap);
      if (bestGap <= maxSparkAttachDist) {
        if (leftGap <= rightGap && i > 0) {
          segments[i - 1][1] = segments[i][1];
        } else if (i + 1 < segments.length) {
          segments[i + 1][0] = segments[i][0];
        }
        segments.splice(i, 1);
        mergedTiny = true;
        break;
      }
    }
  }

  // Filter out truly stray specks if we still have more segments than expected
  let active = segments.filter(([a, b]) => b - a + 1 >= minFinalSpan);
  if (active.length === 0) active = segments;

  // 4. If more segments than expected, merge the pair separated by the smallest gap
  while (active.length > expectedCount) {
    let bestIdx = 0;
    let bestGap = Number.POSITIVE_INFINITY;
    for (let i = 0; i < active.length - 1; i++) {
      const gap = active[i + 1][0] - active[i][1];
      // Prefer merging small detached pieces into their neighbor
      const minW = Math.min(active[i][1] - active[i][0], active[i + 1][1] - active[i + 1][0]);
      const weightedGap = gap + (minW < tinySpan * 1.6 ? -18 : 0);
      if (weightedGap < bestGap) {
        bestGap = weightedGap;
        bestIdx = i;
      }
    }
    active[bestIdx][1] = active[bestIdx + 1][1];
    active.splice(bestIdx + 1, 1);
  }

  // 5. If fewer segments than expected (e.g. two wide VFX poses touched!), split ONLY the widest segment at its deepest valley!
  while (active.length < expectedCount) {
    let widestIdx = 0;
    let widestSpan = -1;
    for (let i = 0; i < active.length; i++) {
      const span = active[i][1] - active[i][0];
      if (span > widestSpan) {
        widestSpan = span;
        widestIdx = i;
      }
    }
    const [s0, s1] = active[widestIdx];
    if (s1 - s0 < 6) break;
    const split = findValleySplitIndex(counts, s0, s1);
    active.splice(widestIdx, 1, [s0, Math.max(s0, split - 1)], [Math.min(s1, split + 1), s1]);
  }

  return active;
}

export interface FixedNpcLookPose {
  /** Which turnaround angle to display */
  angle: 'front' | 'side' | 'back';
  /** Horizontal scale sign (+1 or -1) already factoring in nativeSideSign */
  flipX: 1 | -1;
}

/**
 * Resolves which turnaround pose ('front' | 'side' | 'back') and horizontal flip sign
 * a fixed town NPC should show so they naturally face the central plaza well at idle,
 * and smoothly turn toward the hero when the hero enters engageRadius — accurately
 * compensating for 3D camera yaw rotation.
 */
export function resolveFixedNpcLook(params: {
  npcX: number;
  npcZ: number;
  playerX: number;
  playerZ: number;
  cameraYaw: number;
  plazaX?: number;
  plazaZ?: number;
  engageRadius?: number;
  tourMode?: boolean;
  /** +1 if the 'side' sprite natively faces RIGHT, -1 if it natively faces LEFT */
  nativeSideSign?: 1 | -1;
}): FixedNpcLookPose {
  const {
    npcX,
    npcZ,
    playerX,
    playerZ,
    cameraYaw,
    plazaX = 0,
    plazaZ = 0,
    engageRadius = 6.2,
    tourMode = false,
    nativeSideSign = -1,
  } = params;

  const distToPlayer = Math.hypot(playerX - npcX, playerZ - npcZ);
  const lookAtHero = !tourMode && distToPlayer < engageRadius;
  const targetX = lookAtHero ? playerX : plazaX;
  const targetZ = lookAtHero ? playerZ : plazaZ;

  const dx = targetX - npcX;
  const dz = targetZ - npcZ;
  if (dx * dx + dz * dz < 1e-6) {
    return { angle: 'front', flipX: 1 };
  }

  const cosY = Math.cos(cameraYaw);
  const sinY = Math.sin(cameraYaw);
  const camRight = dx * cosY - dz * sinY;
  const camTowards = dx * sinY + dz * cosY;

  // Favor expressive 3/4 side stance for east/west plaza shopkeepers unless target is clearly in front/behind
  if (Math.abs(camRight) >= Math.abs(camTowards) * 0.62) {
    const desiredRightSign: 1 | -1 = camRight >= 0 ? 1 : -1;
    const flipX: 1 | -1 = desiredRightSign === nativeSideSign ? 1 : -1;
    return { angle: 'side', flipX };
  }

  return {
    angle: camTowards >= 0 ? 'front' : 'back',
    flipX: 1,
  };
}

