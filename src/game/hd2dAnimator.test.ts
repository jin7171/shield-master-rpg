import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceActorAnim,
  createActorAnimState,
  resolveCameraRelativeDirection,
  resolveFixedNpcLook,
  resolveVillagerSteering,
  segmentBandsByValley,
  selectBattleClipFrame,
} from './hd2dAnimator';

test('resolveCameraRelativeDirection maps cardinal world velocities at zero camera yaw', () => {
  assert.equal(resolveCameraRelativeDirection(0, -1, 0, 'front'), 'back');
  assert.equal(resolveCameraRelativeDirection(0, 1, 0, 'back'), 'front');
  assert.equal(resolveCameraRelativeDirection(1, 0, 0, 'front'), 'right');
  assert.equal(resolveCameraRelativeDirection(-1, 0, 0, 'front'), 'left');
});

test('resolveCameraRelativeDirection adapts cleanly when 3D camera rotates 90 degrees', () => {
  const yaw90 = Math.PI / 2; // Camera is on +X looking toward -X
  // Moving along -X is now walking away from camera -> 'back'
  assert.equal(resolveCameraRelativeDirection(-1, 0, yaw90, 'front'), 'back');
  // Moving along +X is walking toward camera -> 'front'
  assert.equal(resolveCameraRelativeDirection(1, 0, yaw90, 'back'), 'front');
  // Moving along -Z is walking to the right of screen -> 'right'
  assert.equal(resolveCameraRelativeDirection(0, -1, yaw90, 'front'), 'right');
});

test('advanceActorAnim cycles walk frames [0,1,2,1], accelerates on run, and resets to frame 1 on idle', () => {
  let st = createActorAnimState('front');
  assert.equal(st.motion, 'idle');
  assert.equal(st.frameIndex, 1);

  // Start walking north (away from camera -> 'back')
  st = advanceActorAnim(st, { worldDx: 0, worldDz: -1, cameraYaw: 0, isMoving: true, isRunning: false, dt: 0.05 });
  assert.equal(st.dir, 'back');
  assert.equal(st.motion, 'walk');
  assert.equal(st.frameIndex, 0);

  // Step through remaining walk beats
  st = advanceActorAnim(st, { worldDx: 0, worldDz: -1, cameraYaw: 0, isMoving: true, isRunning: false, dt: 0.15 });
  assert.equal(st.frameIndex, 1);
  st = advanceActorAnim(st, { worldDx: 0, worldDz: -1, cameraYaw: 0, isMoving: true, isRunning: false, dt: 0.15 });
  assert.equal(st.frameIndex, 2);

  // Switch to running east ('right')
  st = advanceActorAnim(st, { worldDx: 1, worldDz: 0, cameraYaw: 0, isMoving: true, isRunning: true, dt: 0.1 });
  assert.equal(st.dir, 'right');
  assert.equal(st.motion, 'run');

  // Stop -> preserves facing direction ('right') and snaps cleanly to neutral frame 1
  st = advanceActorAnim(st, { worldDx: 0, worldDz: 0, cameraYaw: 0, isMoving: false, isRunning: false, dt: 0.016 });
  assert.equal(st.dir, 'right');
  assert.equal(st.motion, 'idle');
  assert.equal(st.frameIndex, 1);
});

test('resolveVillagerSteering curves smoothly around the central stone well and never clips through it', () => {
  const well = { x: 0, z: 0, r: 2.35 };
  const actorRadius = 0.55;
  const minClearDist = well.r + actorRadius - 0.001;
  const bounds = { minX: -22.5, maxX: 22.5, minZ: -12.5, maxZ: 14.5 };

  // Start south of well and walk straight north toward target on the opposite side of the well
  let x = 0.02;
  let z = 5.5;
  const targetX = 0;
  const targetZ = -5.5;
  let arrived = false;

  for (let step = 0; step < 300; step++) {
    const res = resolveVillagerSteering({
      x,
      z,
      targetX,
      targetZ,
      speed: 2.0,
      dt: 0.05,
      actorRadius,
      circles: [well],
      boxes: [],
      bounds,
      preferredTurnSign: 1,
    });
    x = res.x;
    z = res.z;
    const distFromWell = Math.hypot(x - well.x, z - well.z);
    assert.ok(
      distFromWell >= minClearDist,
      `Villager clipped into well at step ${step}: dist=${distFromWell.toFixed(3)}`
    );
    if (res.arrived) {
      arrived = true;
      break;
    }
  }

  assert.equal(arrived, true, 'Villager should curve around the well and arrive cleanly at target');
});

test('selectBattleClipFrame loops idle/walk/run and clamps one-shot attack/skill/ko clips cleanly', () => {
  // Idle loops smoothly across 5 frames
  assert.equal(selectBattleClipFrame('idle', 0.0, 5, 5), 0);
  assert.equal(selectBattleClipFrame('idle', 0.5, 5, 5), 2);
  assert.equal(selectBattleClipFrame('idle', 1.25, 5, 5), 1);

  // Attack clamps cleanly at final frame
  assert.equal(selectBattleClipFrame('attack', 0.0, 6, 12), 0);
  assert.equal(selectBattleClipFrame('attack', 0.25, 6, 12), 3);
  assert.equal(selectBattleClipFrame('attack', 2.0, 6, 12), 5);

  // KO stays cleanly on final fallen frame
  assert.equal(selectBattleClipFrame('ko', 5.0, 3, 6), 2);
});

test('segmentBandsByValley splits touching wide-VFX poses at their exact valley without equal-width chopping', () => {
  // Simulate 1000px row with 4 poses where poses 2 & 3 touch via faint 4px shockwave bridge at x = 515
  const counts = new Int32Array(1000);
  const fillPeak = (a: number, b: number, h: number) => {
    for (let x = a; x <= b; x++) counts[x] = h;
  };
  fillPeak(40, 170, 90);  // Pose 0
  fillPeak(180, 188, 12); // Detached spark belonging to Pose 0
  fillPeak(290, 505, 95); // Pose 1 (wide shockwave)
  fillPeak(506, 524, 4);  // Faint touching VFX bridge (deep valley around x=515!)
  fillPeak(525, 730, 95); // Pose 2 (wide shockwave)
  fillPeak(820, 950, 88); // Pose 3

  const segs = segmentBandsByValley(counts, 4);
  assert.equal(segs.length, 4);
  // Pose 0 should absorb its nearby spark and stay intact
  assert.ok(segs[0][0] <= 40 && segs[0][1] >= 185);
  // Pose 1 & Pose 2 should split right in the valley [505..525], NOT at equal-width x=500!
  assert.ok(segs[1][0] >= 285 && segs[1][1] >= 505 && segs[1][1] <= 525);
  assert.ok(segs[2][0] >= 505 && segs[2][0] <= 526 && segs[2][1] >= 725);
  // Pose 3 stays cleanly intact
  assert.ok(segs[3][0] >= 815 && segs[3][1] >= 945);
});

test('resolveFixedNpcLook faces central plaza at idle and turns toward hero on approach with camera yaw compensation', () => {
  // Barat on WEST side (-11, 0.4) with player far away -> faces RIGHT toward plaza center (0, 0).
  // Since side sprite natively faces LEFT (nativeSideSign = -1), flipX must be -1 to point RIGHT!
  const baratIdle = resolveFixedNpcLook({
    npcX: -11.0,
    npcZ: 0.4,
    playerX: 0,
    playerZ: 12,
    cameraYaw: 0,
    nativeSideSign: -1,
  });
  assert.equal(baratIdle.angle, 'side');
  assert.equal(baratIdle.flipX, -1);

  // Martha on EAST side (10.6, -3.6) with player far away -> faces LEFT toward plaza center (flipX = +1)
  const marthaIdle = resolveFixedNpcLook({
    npcX: 10.6,
    npcZ: -3.6,
    playerX: 0,
    playerZ: 12,
    cameraYaw: 0,
    nativeSideSign: -1,
  });
  assert.equal(marthaIdle.angle, 'side');
  assert.equal(marthaIdle.flipX, 1);

  // Ella on EAST-SOUTH side (10.8, 8.4) with player far away -> faces LEFT toward plaza center (flipX = +1)
  const ellaIdle = resolveFixedNpcLook({
    npcX: 10.8,
    npcZ: 8.4,
    playerX: -8,
    playerZ: -8,
    cameraYaw: 0,
    nativeSideSign: -1,
  });
  assert.equal(ellaIdle.angle, 'side');
  assert.equal(ellaIdle.flipX, 1);

  // Hero steps directly in front (south) of Martha -> Martha turns to 'front'
  const marthaFront = resolveFixedNpcLook({
    npcX: 10.6,
    npcZ: -3.6,
    playerX: 10.6,
    playerZ: -0.5,
    cameraYaw: 0,
    nativeSideSign: -1,
  });
  assert.equal(marthaFront.angle, 'front');

  // Hero stands behind (north) of Martha -> Martha turns to 'back'
  const marthaBack = resolveFixedNpcLook({
    npcX: 10.6,
    npcZ: -3.6,
    playerX: 10.6,
    playerZ: -6.2,
    cameraYaw: 0,
    nativeSideSign: -1,
  });
  assert.equal(marthaBack.angle, 'back');

  // Camera rotates 90 degrees (+PI/2, sitting on +X looking toward -X):
  // Barat at (-11, 0.4) looking toward (0, 0) is now looking straight TOWARD the camera (+X) -> 'front'!
  const baratYaw90 = resolveFixedNpcLook({
    npcX: -11.0,
    npcZ: 0.4,
    playerX: 0,
    playerZ: 12,
    cameraYaw: Math.PI / 2,
    nativeSideSign: -1,
  });
  assert.equal(baratYaw90.angle, 'front');
});

