/**
 * Cricket Ball Physics Engine (RK4 integration).
 *
 * Physical constants (matching official cricket regulations):
 *  - Ball mass m = 0.16 kg
 *  - Ball radius r = 0.0356 m (circumference ≈ 22.4 cm)
 *  - Air density rho = 1.2 kg/m^3
 *  - Drag coefficient Cd ≈ 0.40 (quadratic drag F_d = 0.5 * rho * Cd * A * |v_rel| * v_rel)
 *  - Magnus force F_m = k_m * (omega x v_rel) for swing (horizontal spin axis) & turn/dip
 *  - Optional wind vector
 *  - Bounce with restitution, friction, and pitch grip (turns ball sideways off spin)
 *
 * Right-handed Three.js coordinate system:
 *  - Origin (0,0,0): pitch center at ground level
 *  - +Y: up
 *  - +Z: bowler end (stumps at +10.06 m)
 *  - -Z: batsman end (stumps at -10.06 m)
 *  - -X: off side (for a right-handed batsman)
 *  - +X: leg side (for a right-handed batsman)
 */

export const BALL_MASS = 0.16;
export const BALL_RADIUS = 0.0356;
export const BALL_AREA = Math.PI * BALL_RADIUS * BALL_RADIUS;
export const AIR_DENSITY = 1.2;
export const DRAG_CD = 0.4;
export const GRAVITY = 9.81;
export const STUMPS_Z = -10.06;
export const STUMPS_BOWLER_Z = 10.06;
export const STUMPS_HEIGHT = 0.711;
export const STUMPS_HALF_WIDTH = 0.1143;

// Shared 9 outfielder coordinates (meters) so catch physics matches 3D player models
export const FIELDER_SPOTS = [
  { name: 'Slip', x: -2.2, z: -15.6 },
  { name: 'Point', x: -16.5, z: -8.5 },
  { name: 'Cover', x: -20.0, z: 3.5 },
  { name: 'Mid-Off', x: -10.5, z: 16.5 },
  { name: 'Mid-On', x: 10.5, z: 16.5 },
  { name: 'Mid-Wicket', x: 20.5, z: 3.5 },
  { name: 'Square Leg', x: 17.5, z: -9.5 },
  { name: 'Fine Leg', x: 16.0, z: -34.0 },
  { name: 'Third Man', x: -20.0, z: -33.0 },
];

export const BOWLER_TYPE_DEFAULTS = {
  fast: {
    label: 'Fast',
    speedKmh: 142,
    spinRpm: 120,
    swing: 0.45,
    releaseHeight: 2.08,
    spinAxisDeg: 90,   // Seam/backspin
    length: 'good',
    pitchGrip: 0.25,
  },
  medium: {
    label: 'Medium',
    speedKmh: 128,
    spinRpm: 220,
    swing: 0.65,
    releaseHeight: 1.98,
    spinAxisDeg: 85,
    length: 'full',
    pitchGrip: 0.35,
  },
  'off-spin': {
    label: 'Off-Spin',
    speedKmh: 89,
    spinRpm: 1950,
    swing: 0.05,
    releaseHeight: 2.02,
    spinAxisDeg: 0,    // Horizontal spin axis -> turns from off (-X) toward leg (+X)
    length: 'good',
    pitchGrip: 0.85,
  },
  'leg-spin': {
    label: 'Leg-Spin',
    speedKmh: 86,
    spinRpm: 2250,
    swing: 0.08,
    releaseHeight: 2.04,
    spinAxisDeg: 180,  // Opposite spin -> turns from leg (+X) toward off (-X)
    length: 'good',
    pitchGrip: 0.92,
  },
};

// Target bounce Z coordinate (striker stumps at -10.06 m)
export const LENGTH_Z_TARGETS = {
  yorker: -8.9,
  full: -6.8,
  good: -4.2,
  short: -1.1,
  bouncer: 1.2,
};

// Target line X coordinate (for RHB: negative = off side, positive = leg side)
export const LINE_X_TARGETS = {
  'wide-off': -0.58,
  'fourth-stump': -0.26,
  off: -0.11,
  middle: 0.0,
  leg: 0.12,
  'outside-leg': 0.38,
};

function vAdd(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function vSub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function vScale(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}
function vLen(a) {
  return Math.hypot(a[0], a[1], a[2]);
}
function vCross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

/**
 * Compute acceleration on the cricket ball from gravity, quadratic drag,
 * Magnus force (spin + swing), and wind.
 */
function computeAcceleration(pos, vel, params, airEnabled) {
  const acc = [0, -GRAVITY, 0];
  if (!airEnabled) return acc;

  // Velocity of ball relative to moving air
  const wind = [params.windX || 0, 0, params.windZ || 0];
  const vRel = vSub(vel, wind);
  const speed = vLen(vRel);
  if (speed < 1e-4) return acc;

  // 1. Quadratic aerodynamic drag: F_d = -0.5 * rho * Cd * A * |v_rel| * v_rel
  const dragCoeff = (0.5 * AIR_DENSITY * DRAG_CD * BALL_AREA) / BALL_MASS;
  acc[0] -= dragCoeff * speed * vRel[0];
  acc[1] -= dragCoeff * speed * vRel[1];
  acc[2] -= dragCoeff * speed * vRel[2];

  // 2. Magnus force from spin: proportional to omega x v_rel
  // Build angular velocity vector omega (rad/s) from spinRpm and spinAxisDeg
  const omegaMag = ((params.spinRpm || 0) * 2 * Math.PI) / 60;
  const axisRad = ((params.spinAxisDeg ?? 0) * Math.PI) / 180;
  // Spin axis in horizontal/vertical plane:
  //   axis=0 deg -> spin around +Y (side-spin/off-spin creates drift & big pitch turn)
  //   axis=90 deg -> backspin/topspin around +X
  const sideSpinY = Math.cos(axisRad) * omegaMag;
  const topBackX = Math.sin(axisRad) * omegaMag;
  const omega = [topBackX * 0.45, sideSpinY, 0];

  const magnusK = 0.00028; // Tuned for realistic cricket drift/dip (m/s^2 per rad/s * m/s)
  const magnus = vScale(vCross(omega, vRel), magnusK);
  acc[0] += magnus[0];
  acc[1] += magnus[1];
  acc[2] += magnus[2];

  // 3. Conventional seam swing (lateral aerodynamic asymmetry, stronger near 115–148 km/h)
  const swingFactor = params.swing || 0;
  const seamWindow = Math.max(0.1, Math.min(1.0, (speed - 18) / 18));
  // Positive swing curls toward leg side (+X), negative curls toward off side (-X)
  const swingAccelX = swingFactor * 3.1 * seamWindow * (pos[2] < 8.5 ? 1.0 : 0.3);
  acc[0] += swingAccelX;

  return acc;
}

/**
 * Single RK4 integration step for state [pos, vel].
 */
function rk4Step(pos, vel, dt, params, airEnabled) {
  const k1v = computeAcceleration(pos, vel, params, airEnabled);
  const k1p = vel;

  const p2 = vAdd(pos, vScale(k1p, 0.5 * dt));
  const v2 = vAdd(vel, vScale(k1v, 0.5 * dt));
  const k2v = computeAcceleration(p2, v2, params, airEnabled);
  const k2p = v2;

  const p3 = vAdd(pos, vScale(k2p, 0.5 * dt));
  const v3 = vAdd(vel, vScale(k2v, 0.5 * dt));
  const k3v = computeAcceleration(p3, v3, params, airEnabled);
  const k3p = v3;

  const p4 = vAdd(pos, vScale(k3p, dt));
  const v4 = vAdd(vel, vScale(k3v, dt));
  const k4v = computeAcceleration(p4, v4, params, airEnabled);
  const k4p = v4;

  const newPos = [
    pos[0] + (dt / 6) * (k1p[0] + 2 * k2p[0] + 2 * k3p[0] + k4p[0]),
    pos[1] + (dt / 6) * (k1p[1] + 2 * k2p[1] + 2 * k3p[1] + k4p[1]),
    pos[2] + (dt / 6) * (k1p[2] + 2 * k2p[2] + 2 * k3p[2] + k4p[2]),
  ];
  const newVel = [
    vel[0] + (dt / 6) * (k1v[0] + 2 * k2v[0] + 2 * k3v[0] + k4v[0]),
    vel[1] + (dt / 6) * (k1v[1] + 2 * k2v[1] + 2 * k3v[1] + k4v[1]),
    vel[2] + (dt / 6) * (k1v[2] + 2 * k2v[2] + 2 * k3v[2] + k4v[2]),
  ];
  return { pos: newPos, vel: newVel };
}

/**
 * Compute initial release velocity so the ball pitches near the requested
 * (line, length) target from the bowler's release point.
 */
function solveReleaseVelocity(releasePos, params) {
  const speedMs = (params.speedKmh || 135) / 3.6;
  const targetZ = LENGTH_Z_TARGETS[params.length] ?? -4.2;
  const targetX = LINE_X_TARGETS[params.line] ?? -0.11;

  // Approximate horizontal flight distance to bounce
  const dz = releasePos[2] - targetZ;
  const tApprox = dz / Math.max(10, speedMs * 0.96);

  // Account slightly for expected gravity & swing so chosen length feels intuitive
  const vy = (BALL_RADIUS - releasePos[1] + 0.5 * GRAVITY * tApprox * tApprox) / Math.max(0.18, tApprox);
  const swingPreComp = params.airResistance ? (params.swing || 0) * 0.14 : 0;
  const vx = (targetX - releasePos[0]) / Math.max(0.18, tApprox) - swingPreComp;

  const vzSq = Math.max(100, speedMs * speedMs - vx * vx - vy * vy);
  const vz = -Math.sqrt(vzSq);

  return [vx, vy, vz];
}

/**
 * Simulate a complete delivery from release to stumps/bat/keeper/boundary.
 * Returns high-resolution time series + tracking samples + ghost no-air path + events.
 */
export function simulateDelivery(params, options = {}) {
  const dt = 1 / 240; // 240 Hz RK4 physics for silky bounce & drag accuracy
  const sampleStride = 4; // 60 Hz sampled points for rendering & FastAPI tracking
  const maxTime = 2.6;
  const airEnabled = params.airResistance !== false;
  const batsmanHand = options.batsmanHand || 'R';
  const handSign = batsmanHand === 'L' ? -1 : 1;

  // Over-the-wicket release offset (bowler hand just outside non-striker stumps)
  const releaseX = (params.releaseX ?? 0.36) * (options.bowlerHand === 'L' ? -1 : 1);
  const releaseY = params.releaseHeight ?? 2.04;
  const releaseZ = 8.95; // Just behind popping crease
  const releasePos = [releaseX, releaseY, releaseZ];
  const initialVel = solveReleaseVelocity(releasePos, params);

  let pos = [...releasePos];
  let vel = [...initialVel];
  let t = 0;

  const frames = [];
  const trackingPoints = [];
  const trackingTimes = [];
  let bounceIndex = null;
  let bouncePoint = null;
  let bounceFrameIndex = null;
  let stumpHit = false;
  let stumpHitPoint = null;
  let stumpHitTime = null;
  let batHit = false;
  let batHitPoint = null;
  let batHitTime = null;
  let padImpact = false;
  let padImpactPoint = null;
  let padImpactTime = null;
  let caught = false;
  let caughtByFielderIdx = -1;
  let caughtByPosName = null;
  let catchPoint = null;
  let catchTime = null;
  let ballBouncedAfterBat = false;
  let outcome = 'DOT';
  let maxLateralSwing = 0;
  const startX = releasePos[0];

  const forceEvent = options.forceEvent || null; // null | 'lbw' | 'catch' | 'bowled'
  const shotType = options.shotType || 'auto'; // auto | defend | drive | pull | loft | miss
  let resolvedShot = shotType;
  let bounced = false;
  let postBat = false;
  const pitchGrip = params.pitchGrip ?? 0.55;

  // Determine batting plan once the ball approaches
  function chooseAutoShot(ballPos) {
    if (forceEvent === 'lbw' || forceEvent === 'bowled') return 'miss';
    if (forceEvent === 'catch') return 'loft';
    if (Math.abs(ballPos[0]) < STUMPS_HALF_WIDTH + 0.04 && ballPos[1] < STUMPS_HEIGHT + 0.03) {
      return Math.random() < 0.35 ? 'miss' : 'defend';
    }
    if (ballPos[1] > 0.92) return 'pull';
    if (ballPos[2] < -7.5 && ballPos[1] < 0.65) return Math.random() < 0.45 ? 'loft' : 'drive';
    return Math.random() < 0.35 ? 'loft' : Math.random() < 0.6 ? 'drive' : 'defend';
  }

  // Simulate straight no-spin line reference to measure lateral swing/turn deviation
  const linearRefSlopeX = initialVel[0] / initialVel[2];

  for (let step = 0; step <= Math.floor(maxTime / dt); step++) {
    const speedKmh = vLen(vel) * 3.6;
    const expectedX = startX + linearRefSlopeX * (pos[2] - releaseZ);
    const lateralDeviation = pos[0] - expectedX;
    if (!postBat && Math.abs(lateralDeviation) > Math.abs(maxLateralSwing)) {
      maxLateralSwing = lateralDeviation;
    }

    if (step % sampleStride === 0) {
      frames.push({
        t,
        pos: [...pos],
        vel: [...vel],
        speedKmh,
        swingCm: lateralDeviation * 100,
        spinRpm: params.spinRpm || 0,
        bounced,
        postBat,
      });

      // Only feed pre-bat/keeper/pad flight points to the tracking system
      if (!postBat && pos[2] >= STUMPS_Z - 0.15) {
        trackingPoints.push([...pos]);
        trackingTimes.push(t);
      }
    }

    // Advance physics with RK4
    const next = rk4Step(pos, vel, dt, params, airEnabled);
    pos = next.pos;
    vel = next.vel;
    t += dt;

    // Ground bounce collision
    if (pos[1] <= BALL_RADIUS && vel[1] < 0) {
      pos[1] = BALL_RADIUS;
      if (batHit) {
        ballBouncedAfterBat = true;
      }
      if (!bounced) {
        bounced = true;
        bouncePoint = [...pos];
        bounceFrameIndex = frames.length - 1;
        bounceIndex = Math.max(0, trackingPoints.length - 1);
      }

      // Restitution (slightly higher on harder pitches for fast bowlers)
      const restitution = params.bowlerType === 'fast' ? 0.64 : params.bowlerType === 'medium' ? 0.58 : 0.52;
      vel[1] = -vel[1] * restitution;

      // Friction + pitch speed loss
      const friction = 0.88 - 0.08 * pitchGrip;
      vel[2] *= friction;
      vel[0] *= 0.90;

      // Spin turn off the pitch!
      const axisRad = ((params.spinAxisDeg ?? 0) * Math.PI) / 180;
      const sideSpinFactor = Math.cos(axisRad);
      const omegaNorm = (params.spinRpm || 0) / 2000;
      const turnDeltaVx = sideSpinFactor * omegaNorm * (1.5 + 4.4 * pitchGrip);
      if (Math.abs(vel[2]) > 5) {
        vel[0] += turnDeltaVx;
      }
    }

    // Bat interaction check around popping crease (z ≈ -8.65 m)
    if (!postBat && !stumpHit && !padImpact && pos[2] <= -8.55 && pos[2] >= -9.05) {
      if (resolvedShot === 'auto') {
        resolvedShot = chooseAutoShot(pos);
      }

      const reachableX = Math.abs(pos[0]) < 0.78;
      const reachableY = pos[1] >= 0.05 && pos[1] <= 1.38;

      if (resolvedShot !== 'miss' && reachableX && reachableY) {
        batHit = true;
        postBat = true;
        batHitPoint = [...pos];
        batHitTime = t;

        if (resolvedShot === 'defend') {
          vel = [vel[0] * 0.4 + handSign * -1.4, Math.abs(vel[1]) * 0.4 + 1.8, 3.8 + Math.random() * 1.6];
          outcome = 'DOT';
        } else if (resolvedShot === 'drive') {
          const hitSpeed = 22 + Math.random() * 11;
          const offAngle = handSign * -(0.32 + Math.random() * 0.48); // Through covers!
          const airLift = Math.random() < 0.35 ? 6.2 + Math.random() * 2.8 : 1.6 + Math.random() * 2.4;
          vel = [Math.sin(offAngle) * hitSpeed, airLift, Math.cos(offAngle) * hitSpeed];
          outcome = hitSpeed > 30 && airLift < 4.5 ? 'FOUR' : 'RUN';
        } else if (resolvedShot === 'loft') {
          // Aim specifically near a real inner/deep fielder so catches happen dramatically!
          const targetIdx = forceEvent === 'catch'
            ? (handSign > 0 ? 2 : 5) // Cover or Mid-Wicket!
            : [2, 3, 4, 5, 6][Math.floor(Math.random() * 5)];
          const fSpot = FIELDER_SPOTS[targetIdx];
          const dx = fSpot.x - pos[0];
          const dz = fSpot.z - pos[2];
          const dist = Math.hypot(dx, dz);
          const flightT = forceEvent === 'catch' ? 1.18 : 1.05 + Math.random() * 0.55;
          const vx = dx / flightT;
          const vz = dz / flightT;
          // Choose vertical velocity so ball arrives right around chest/head catch height (1.45 m)
          const catchTargetH = forceEvent === 'catch' ? 1.48 : (Math.random() < 0.72 ? 1.4 + Math.random() * 0.8 : 3.9);
          const vy = (catchTargetH - pos[1] + 0.5 * GRAVITY * flightT * flightT) / flightT;
          vel = [vx, vy, vz];
          outcome = dist > 26 ? 'SIX' : 'FOUR';
        } else if (resolvedShot === 'pull') {
          const hitSpeed = 25 + Math.random() * 13;
          const legAngle = handSign * (0.85 + Math.random() * 0.55); // Through mid-wicket!
          vel = [Math.sin(legAngle) * hitSpeed, 7.6 + Math.random() * 5.8, Math.cos(legAngle) * hitSpeed];
          outcome = vel[1] > 10.5 && hitSpeed > 30 ? 'SIX' : 'FOUR';
        }
      }
    }

    // Pad impact check (LBW Appeal!) when batter misses / forced LBW
    if (!postBat && !stumpHit && !padImpact && forceEvent !== 'bowled' && pos[2] <= -8.62 && pos[2] >= -9.12) {
      const hitPadLine = Math.abs(pos[0]) <= 0.30 && pos[1] >= 0.06 && pos[1] <= 0.78;
      if (forceEvent === 'lbw' || (resolvedShot === 'miss' && hitPadLine && Math.random() < 0.78)) {
        padImpact = true;
        padImpactPoint = [...pos];
        padImpactTime = t;
        postBat = true;
        outcome = 'LBW APPEAL';
        // Dead deflection off front pad so the ball drops near the crease
        vel = [vel[0] * 0.35 + (Math.random() - 0.5) * 1.4, 1.4 + Math.random() * 1.1, 2.2 + Math.random() * 1.0];
      }
    }

    // Airborne fielder catch check after bat hit (before ball bounces!)
    if (batHit && !ballBouncedAfterBat && !caught && t > (batHitTime + 0.32) && pos[1] >= 0.25 && pos[1] <= 2.95) {
      for (let fi = 0; fi < FIELDER_SPOTS.length; fi++) {
        const sp = FIELDER_SPOTS[fi];
        const dist = Math.hypot(pos[0] - sp.x, pos[2] - sp.z);
        // Sprint-reachable radius grows slightly with hang time
        const maxReach = 2.6 + Math.min(4.2, (t - batHitTime) * 3.1);
        if (dist <= maxReach && pos[1] <= 2.65) {
          caught = true;
          caughtByFielderIdx = fi;
          caughtByPosName = sp.name;
          catchPoint = [...pos];
          catchTime = t;
          outcome = 'CAUGHT';
          vel = [0, 0, 0];
          break;
        }
      }
    }

    // Stump collision check (batsman's stumps at z = -10.06 m)
    if (!stumpHit && !postBat && !padImpact && pos[2] <= STUMPS_Z + BALL_RADIUS && pos[2] >= STUMPS_Z - 0.14) {
      if (Math.abs(pos[0]) <= STUMPS_HALF_WIDTH + BALL_RADIUS && pos[1] >= 0 && pos[1] <= STUMPS_HEIGHT + BALL_RADIUS) {
        stumpHit = true;
        stumpHitPoint = [...pos];
        stumpHitTime = t;
        outcome = 'WICKET';
        // Deflect ball after hitting timber
        vel = [vel[0] * 0.5 + (Math.random() - 0.5) * 3.5, Math.abs(vel[1]) * 0.45 + 1.8, -vel[2] * 0.25];
        postBat = true;
      }
    }

    // Wicketkeeper glove catch behind stumps (z ≈ -13.2 m)
    if (!postBat && !stumpHit && !padImpact && pos[2] <= -13.2) {
      pos[2] = -13.2;
      vel = [0, 0, 0];
      outcome = resolvedShot === 'miss' ? 'DOT (CAUGHT WK)' : 'DOT';
      postBat = true;
    }

    // Freeze at catch point cleanly after short hold
    if (caught && t >= catchTime + 0.35) {
      break;
    }

    // Stop if ball leaves far past boundary or slows to a halt
    const r = Math.hypot(pos[0], pos[2]);
    if (r > 72 || (bounced && vLen(vel) < 0.8 && t > 1.2)) {
      break;
    }
  }

  // Also simulate pure gravity "no air resistance" ghost path for comparison!
  const ghostPoints = simulateGhostNoAir(releasePos, initialVel, dt, sampleStride, maxTime);

  return {
    params: { ...params },
    releasePos,
    initialVel,
    frames,
    trackingPoints,
    trackingTimes,
    ghostPoints,
    bouncePoint,
    bounceIndex,
    bounceFrameIndex,
    stumpHit,
    stumpHitPoint,
    stumpHitTime,
    batHit,
    batHitPoint,
    batHitTime,
    padImpact,
    padImpactPoint,
    padImpactTime,
    caught,
    caughtByFielderIdx,
    caughtByPosName,
    catchPoint,
    catchTime,
    forceEvent,
    resolvedShot,
    outcome,
    maxSwingCm: maxLateralSwing * 100,
    duration: frames.length ? frames[frames.length - 1].t : 0,
  };
}

/**
 * Compute the ideal vacuum (no drag, no Magnus, no swing, no wind) trajectory
 * so the student can visually compare air resistance vs pure gravity.
 */
function simulateGhostNoAir(releasePos, initialVel, dt, sampleStride, maxTime) {
  let pos = [...releasePos];
  let vel = [...initialVel];
  const pts = [];
  const dummyParams = { airResistance: false };

  for (let step = 0; step <= Math.floor(maxTime / dt); step++) {
    if (step % sampleStride === 0) {
      pts.push([...pos]);
    }
    const next = rk4Step(pos, vel, dt, dummyParams, false);
    pos = next.pos;
    vel = next.vel;

    if (pos[1] <= BALL_RADIUS && vel[1] < 0) {
      pos[1] = BALL_RADIUS;
      vel[1] = -vel[1] * 0.58;
      vel[2] *= 0.90;
    }
    if (pos[2] < STUMPS_Z - 3.2) break;
  }
  return pts;
}
