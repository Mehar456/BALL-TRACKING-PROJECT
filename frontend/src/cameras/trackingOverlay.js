/**
 * 3D Ball, Trails, Camera Rig Markers, Null-Space Lines of Sight,
 * Clicked-2D-Point Inverse Ray Line, and DRS/LBW Extrapolation Overlay.
 */

import * as THREE from 'three';
import { BALL_RADIUS, STUMPS_Z } from '../physics/ballPhysics.js';

export const CAM_COLORS = [0x38bdf8, 0x22c55e, 0xf59e0b, 0xf472b6];

/**
 * Compute orthonormal (right, up, forward) matching backend `linalg_utils.camera_basis`
 * ONLY for positioning camera gizmos / lines of sight in the 3D scene.
 */
export function cameraBasisLocal(azimuthDeg, elevationDeg) {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;
  const posDir = new THREE.Vector3(
    Math.cos(el) * Math.sin(az),
    Math.sin(el),
    Math.cos(el) * Math.cos(az),
  );
  const forward = posDir.clone().negate().normalize();
  let worldUp = new THREE.Vector3(0, 1, 0);
  if (Math.abs(forward.dot(worldUp)) > 0.999) {
    worldUp = new THREE.Vector3(0, 0, -1);
  }
  const right = new THREE.Vector3().crossVectors(forward, worldUp).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();
  return { right, up, forward, posDir };
}

export class TrackingOverlay {
  constructor(scene) {
    this.scene = scene;
    this.showLinesOfSight = true;
    this.showGhost = true;

    // The Cricket Ball (cherry red leather with white stitched seam!)
    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS * 1.45, 20, 16); // Slight broadcast zoom visibility
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xc81e1e,
      roughness: 0.35,
      metalness: 0.08,
      emissive: 0x3b0404,
      emissiveIntensity: 0.35,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;

    const seamGeo = new THREE.TorusGeometry(BALL_RADIUS * 1.46, 0.008, 6, 24);
    const seamMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const seam = new THREE.Mesh(seamGeo, seamMat);
    this.ballMesh.add(seam);
    this.ballMesh.position.set(0.36, 2.04, 8.95);
    this.scene.add(this.ballMesh);

    // Ball live trail (smooth glowing ribbon/tube replaced per delivery)
    this.trueTrailLine = null;
    this.ghostTrailLine = null;
    this.reconTrailGroup = new THREE.Group();
    this.scene.add(this.reconTrailGroup);

    this.lbwGroup = new THREE.Group();
    this.scene.add(this.lbwGroup);

    // DRS Stump-to-stump blue "In Line" mat on the pitch (shown during DRS/LBW)
    this.drsPitchMat = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2286, 20.12),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.drsPitchMat.rotation.x = -Math.PI / 2;
    this.drsPitchMat.position.set(0, 0.024, 0);
    this.drsPitchMat.visible = false;
    this.scene.add(this.drsPitchMat);

    // DRS Virtual Stumps Target Box (glowing wireframe at striker's wicket)
    const boxGeo = new THREE.BoxGeometry(0.2286, 0.711, 0.06);
    const edges = new THREE.EdgesGeometry(boxGeo);
    this.drsStumpBox = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 }),
    );
    this.drsStumpBox.position.set(0, 0.711 / 2, STUMPS_Z);
    this.drsStumpBox.visible = false;
    this.scene.add(this.drsStumpBox);

    // Expanding ground bounce puff ring (dust / impact flash)
    this.bouncePuff = new THREE.Mesh(
      new THREE.RingGeometry(0.05, 0.14, 24),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7, side: THREE.DoubleSide, transparent: true, opacity: 0 }),
    );
    this.bouncePuff.rotation.x = -Math.PI / 2;
    this.bouncePuff.position.y = 0.03;
    this.bouncePuffScale = 0;
    this.scene.add(this.bouncePuff);

    // DRS Pad Impact marker sphere (glowing yellow/red orb on LBW impact)
    this.padImpactMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.92 }),
    );
    this.padImpactMarker.visible = false;
    this.scene.add(this.padImpactMarker);

    // Catch highlight ring on the outfield ground
    this.catchRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.9, 32),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    this.catchRing.rotation.x = -Math.PI / 2;
    this.catchRing.position.y = 0.035;
    this.catchRing.visible = false;
    this.scene.add(this.catchRing);

    // Bounce ring marker
    this.bounceRing = new THREE.Mesh(
      new THREE.RingGeometry(0.08, 0.22, 24),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }),
    );
    this.bounceRing.rotation.x = -Math.PI / 2;
    this.bounceRing.position.y = 0.025;
    this.bounceRing.visible = false;
    this.scene.add(this.bounceRing);

    // Camera markers + dashed null-space lines of sight
    this.cameraGroup = new THREE.Group();
    this.scene.add(this.cameraGroup);
    this.rayLines = [];
    this.camGizmos = [];

    // Clicked 2D-view point inverse null-space line (highlighted gold/cyan)
    this.clickedRayGroup = new THREE.Group();
    this.scene.add(this.clickedRayGroup);
  }

  setBallPosition(pos, spinRate = 0, dt = 0.016) {
    this.ballMesh.position.set(pos[0], Math.max(BALL_RADIUS, pos[1]), pos[2]);
    this.ballMesh.rotation.x += (spinRate * 0.02 + 8) * dt;
    this.ballMesh.rotation.z += 0.08 * dt;
  }

  setBounceMarker(pt) {
    if (!pt) {
      this.bounceRing.visible = false;
      return;
    }
    this.bounceRing.position.set(pt[0], 0.026, pt[2]);
    this.bounceRing.visible = true;
  }

  setDrsMatVisible(visible) {
    this.drsPitchMat.visible = Boolean(visible);
    this.drsStumpBox.visible = Boolean(visible);
  }

  triggerBouncePuff(pt) {
    if (!pt) return;
    this.bouncePuff.position.set(pt[0], 0.03, pt[2]);
    this.bouncePuffScale = 1.0;
    this.bouncePuff.scale.set(1, 1, 1);
    this.bouncePuff.material.opacity = 0.85;
  }

  updateEffects(dt) {
    if (this.bouncePuffScale > 0) {
      this.bouncePuffScale += dt * 7.5;
      this.bouncePuff.scale.set(this.bouncePuffScale, this.bouncePuffScale, 1);
      this.bouncePuff.material.opacity = Math.max(0, 0.85 - (this.bouncePuffScale - 1) * 0.25);
      if (this.bouncePuff.material.opacity <= 0.01) {
        this.bouncePuffScale = 0;
        this.bouncePuff.material.opacity = 0;
      }
    }
  }

  setPadImpactMarker(pt) {
    if (!pt) {
      this.padImpactMarker.visible = false;
      return;
    }
    this.padImpactMarker.position.set(pt[0], Math.max(0.08, pt[1]), pt[2]);
    this.padImpactMarker.visible = true;
  }

  setCatchMarker(pt) {
    if (!pt) {
      this.catchRing.visible = false;
      return;
    }
    this.catchRing.position.set(pt[0], 0.035, pt[2]);
    this.catchRing.visible = true;
  }

  setTrueTrail(points) {
    if (this.trueTrailLine) {
      this.scene.remove(this.trueTrailLine);
      this.trueTrailLine.geometry.dispose();
      this.trueTrailLine = null;
    }
    if (!points || points.length < 2) return;
    const vecs = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const curve = new THREE.CatmullRomCurve3(vecs);
    const geo = new THREE.TubeGeometry(curve, Math.min(120, points.length * 2), 0.032, 8, false);
    const mat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.9 });
    this.trueTrailLine = new THREE.Mesh(geo, mat);
    this.scene.add(this.trueTrailLine);
  }

  setGhostTrail(points) {
    if (this.ghostTrailLine) {
      this.scene.remove(this.ghostTrailLine);
      this.ghostTrailLine.geometry.dispose();
      this.ghostTrailLine = null;
    }
    if (!points || points.length < 2) return;
    const vecs = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const geo = new THREE.BufferGeometry().setFromPoints(vecs);
    const mat = new THREE.LineDashedMaterial({
      color: 0xe2e8f0,
      dashSize: 0.45,
      gapSize: 0.25,
      transparent: true,
      opacity: 0.72,
    });
    this.ghostTrailLine = new THREE.Line(geo, mat);
    this.ghostTrailLine.computeLineDistances();
    this.ghostTrailLine.visible = this.showGhost;
    this.scene.add(this.ghostTrailLine);
  }

  setShowGhost(visible) {
    this.showGhost = visible;
    if (this.ghostTrailLine) this.ghostTrailLine.visible = visible;
  }

  setShowLinesOfSight(visible) {
    this.showLinesOfSight = visible;
    this.rayLines.forEach((l) => (l.visible = visible));
  }

  /**
   * Draw reconstructed 3D ball positions from the FastAPI np.linalg.lstsq output.
   */
  setReconstructedPath(estimatedPoints, rank = 3) {
    while (this.reconTrailGroup.children.length) {
      const child = this.reconTrailGroup.children.pop();
      child.geometry?.dispose();
    }
    if (!estimatedPoints || estimatedPoints.length < 2) return;

    const color = rank === 3 ? 0x22d3ee : 0xf59e0b;
    const vecs = estimatedPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const lineGeo = new THREE.BufferGeometry().setFromPoints(vecs);
    const lineMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.92 });
    this.reconTrailGroup.add(new THREE.Line(lineGeo, lineMat));

    // Small spheres showing recovered samples
    const sphereGeo = new THREE.SphereGeometry(0.055, 8, 6);
    const sphereMat = new THREE.MeshBasicMaterial({ color });
    const inst = new THREE.InstancedMesh(sphereGeo, sphereMat, estimatedPoints.length);
    const dummy = new THREE.Object3D();
    estimatedPoints.forEach((p, i) => {
      dummy.position.set(p[0], p[1], p[2]);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    this.reconTrailGroup.add(inst);
  }

  /**
   * Draw DRS / Hawk-Eye extrapolated LBW path + impact ring at stumps plane.
   */
  setLbwProjection(lbw) {
    while (this.lbwGroup.children.length) {
      const child = this.lbwGroup.children.pop();
      child.geometry?.dispose();
    }
    if (!lbw || !lbw.projectedPath || lbw.projectedPath.length < 2) return;

    const color =
      lbw.wickets === 'HITTING' ? 0xef4444 :
      lbw.wickets === "UMPIRE'S CALL" ? 0xf59e0b : 0x22c55e;

    const vecs = lbw.projectedPath.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const curve = new THREE.CatmullRomCurve3(vecs);
    const geo = new THREE.TubeGeometry(curve, 32, 0.036, 8, false);
    this.lbwGroup.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.86 })));

    // Impact ring on stumps plane z = -10.06
    const ip = lbw.impactPoint;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.045, 0.088, 24),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    );
    ring.position.set(ip[0], Math.max(0.04, ip[1]), STUMPS_Z + 0.03);
    this.lbwGroup.add(ring);
  }

  clearClickedRay() {
    while (this.clickedRayGroup.children.length) {
      const child = this.clickedRayGroup.children.pop();
      child.geometry?.dispose();
    }
  }

  /**
   * When the user clicks a point (u, v) on any 2D orthographic camera view, draw
   * the full 3D preimage line p(t) = u*r + v*u_vec + t*d  (the null-space coset!).
   */
  showClickedNullSpaceLine(camSpec, u, v, colorHex = 0xfef08a) {
    this.clearClickedRay();
    const { right, up, forward } = cameraBasisLocal(camSpec.azimuth, camSpec.elevation);
    const base = new THREE.Vector3()
      .addScaledVector(right, u)
      .addScaledVector(up, v);

    const p1 = base.clone().addScaledVector(forward, -36);
    const p2 = base.clone().addScaledVector(forward, 36);
    const geo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, linewidth: 2 });
    const line = new THREE.Line(geo, mat);
    this.clickedRayGroup.add(line);

    // Subtle beads along the line showing every point maps to the SAME 2D pixel!
    const beadGeo = new THREE.SphereGeometry(0.11, 10, 8);
    const beadMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.78 });
    [-12, -6, 0, 6, 12].forEach((t) => {
      const b = new THREE.Mesh(beadGeo, beadMat);
      b.position.copy(base).addScaledVector(forward, t);
      this.clickedRayGroup.add(b);
    });
  }

  /**
   * Update tracking camera rig markers in the stadium AND dashed null-space lines
   * passing directly through the current 3D ball position.
   * Reuses Three.js geometries/meshes across frames for smooth 60+ fps playback.
   */
  updateCamerasAndRays(cameras, ballPos) {
    const camSig = cameras.map((c) => `${c.azimuth.toFixed(1)},${c.elevation.toFixed(1)}`).join('|');
    const bp = new THREE.Vector3(ballPos[0], ballPos[1], ballPos[2]);
    const camDist = 26;

    // Rebuild rigs & line buffers only when camera count or angles change
    if (this._camSig !== camSig) {
      this._camSig = camSig;
      while (this.cameraGroup.children.length) {
        const child = this.cameraGroup.children.pop();
        child.traverse?.((obj) => obj.geometry?.dispose?.());
        child.geometry?.dispose?.();
      }
      this.rayLines = [];
      this.camGizmos = [];
      this._rayForwards = [];

      cameras.forEach((cam, idx) => {
        const color = CAM_COLORS[idx % CAM_COLORS.length];
        const { right, up, forward, posDir } = cameraBasisLocal(cam.azimuth, cam.elevation);

        const rigPos = posDir.clone().multiplyScalar(camDist);
        const rig = new THREE.Group();
        rig.position.copy(rigPos);
        rig.lookAt(0, 1, 0);

        const body = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 0.65, 1.35),
          new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.3 }),
        );
        rig.add(body);

        const lens = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.32, 0.45, 12),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.8 }),
        );
        lens.rotation.x = Math.PI / 2;
        lens.position.z = 0.82;
        rig.add(lens);

        const planePts = [
          right.clone().multiplyScalar(-1.2).addScaledVector(up, -0.8),
          right.clone().multiplyScalar(1.2).addScaledVector(up, -0.8),
          right.clone().multiplyScalar(1.2).addScaledVector(up, 0.8),
          right.clone().multiplyScalar(-1.2).addScaledVector(up, 0.8),
          right.clone().multiplyScalar(-1.2).addScaledVector(up, -0.8),
        ].map((v) => v.add(rigPos).addScaledVector(forward, 2.2));
        this.cameraGroup.add(new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(planePts),
          new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.7 }),
        ));

        this.cameraGroup.add(rig);
        this.camGizmos.push(rig);

        const posArr = new Float32Array(6);
        const rayGeo = new THREE.BufferGeometry();
        rayGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        const rayMat = new THREE.LineDashedMaterial({
          color,
          dashSize: 0.8,
          gapSize: 0.42,
          transparent: true,
          opacity: 0.88,
        });
        const ray = new THREE.Line(rayGeo, rayMat);
        ray.visible = this.showLinesOfSight;
        this.cameraGroup.add(ray);
        this.rayLines.push(ray);
        this._rayForwards.push(forward.clone());
      });
    }

    // Fast in-place update of dashed lines of sight through current ball position
    this.rayLines.forEach((ray, idx) => {
      const fwd = this._rayForwards[idx];
      const attr = ray.geometry.getAttribute('position');
      attr.setXYZ(0, bp.x - fwd.x * 28, bp.y - fwd.y * 28, bp.z - fwd.z * 28);
      attr.setXYZ(1, bp.x + fwd.x * 28, bp.y + fwd.y * 28, bp.z + fwd.z * 28);
      attr.needsUpdate = true;
      ray.computeLineDistances();
      ray.visible = this.showLinesOfSight;
    });
  }
}
