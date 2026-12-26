/**
 * Clean, distraction-free 3D Cricket Pitch Scene focused on Linear Algebra:
 *  - Realistic ICC proportions: pitch 20.12 m x 3.05 m with creases
 *  - Stumps 0.711 m high x 0.2286 m wide with bails at both ends
 *  - Clean green outfield + 30-yard circle + boundary ring (360-degree view)
 *  - Subtle XYZ world coordinate axes cue at origin so matrices A_i are easy to read!
 */

import * as THREE from 'three';
import { createGrassTexture, createPitchTexture } from './textures.js';
import { STUMPS_Z, STUMPS_BOWLER_Z, STUMPS_HEIGHT, STUMPS_HALF_WIDTH } from '../physics/ballPhysics.js';

export const BOUNDARY_RADIUS = 56;
export const CIRCLE_30YD_RADIUS = 27.43;
export const PITCH_WIDTH = 3.05;
export const PITCH_LENGTH = 22.56;

export class CricketStadium {
  constructor(scene) {
    this.scene = scene;
    this._buildSkyAndLighting();
    this._buildGroundAndPitch();
    this._buildStumps();
    this._buildAxesHint();
  }

  _buildSkyAndLighting() {
    // Clean dark-blue academic backdrop so cyan/green/amber null-space rays pop crisply!
    this.scene.background = new THREE.Color(0x09152b);
    this.scene.fog = new THREE.FogExp2(0x09152b, 0.0042);

    const hemi = new THREE.HemisphereLight(0xcbe5ff, 0x1e4d29, 0.95);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.position.set(28, 46, 30);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    const d = 24;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0x93c5fd, 0.55);
    fill.position.set(-30, 26, -24);
    this.scene.add(fill);
  }

  _buildGroundAndPitch() {
    // Mowed outfield circle
    const grassTex = createGrassTexture();
    const outfield = new THREE.Mesh(
      new THREE.CircleGeometry(BOUNDARY_RADIUS, 64),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.9 }),
    );
    outfield.rotation.x = -Math.PI / 2;
    outfield.receiveShadow = true;
    this.scene.add(outfield);

    // Subtle 30-yard circle ring
    const ring30 = new THREE.Mesh(
      new THREE.RingGeometry(CIRCLE_30YD_RADIUS - 0.08, CIRCLE_30YD_RADIUS + 0.08, 96),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide, transparent: true, opacity: 0.4 }),
    );
    ring30.rotation.x = -Math.PI / 2;
    ring30.position.y = 0.015;
    this.scene.add(ring30);

    // Clean boundary rope
    const rope = new THREE.Mesh(
      new THREE.TorusGeometry(BOUNDARY_RADIUS - 0.5, 0.14, 8, 96),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }),
    );
    rope.rotation.x = Math.PI / 2;
    rope.position.y = 0.14;
    this.scene.add(rope);

    // Tiered stadium stands & outer bowl wall
    this._buildStandsAndCrowd();

    // Cricket Pitch (20.12 m between stumps, 3.05 m wide)
    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(PITCH_WIDTH, PITCH_LENGTH),
      new THREE.MeshStandardMaterial({ map: createPitchTexture(), roughness: 0.9 }),
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.01;
    pitch.receiveShadow = true;
    this.scene.add(pitch);

    // Crisp white creases at both ends
    this._drawCreasesAtEnd(STUMPS_Z, 1);
    this._drawCreasesAtEnd(STUMPS_BOWLER_Z, -1);
  }

  _drawCreasesAtEnd(stumpZ, inwardSign) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const y = 0.018;
    const lw = 0.055;
    const addLine = (cx, cz, w, d) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(cx, y, cz);
      this.scene.add(m);
    };
    addLine(0, stumpZ, 2.64, lw);
    const popZ = stumpZ + inwardSign * 1.22;
    addLine(0, popZ, 3.66, lw);
    const retLen = 2.44;
    const retCenterZ = popZ - inwardSign * (retLen / 2);
    addLine(-1.32, retCenterZ, lw, retLen);
    addLine(1.32, retCenterZ, lw, retLen);
  }

  _buildStandsAndCrowd() {
    const tierCount = 4;
    const baseR = BOUNDARY_RADIUS + 1.8;
    const tierDepth = 2.0;
    const tierRise = 1.45;

    // Outer stadium wall behind top tier
    const outerR = baseR + tierCount * tierDepth + 0.8;
    const totalH = tierCount * tierRise + 2.2;
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(outerR, outerR - 0.6, totalH, 72, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x101e38, roughness: 0.88, side: THREE.DoubleSide }),
    );
    wall.position.y = totalH / 2;
    this.scene.add(wall);

    // Stepped concrete/slate seating tiers
    const tierMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9, side: THREE.DoubleSide });
    const riserMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92, side: THREE.DoubleSide });
    const crowdSlots = [];

    for (let t = 0; t < tierCount; t++) {
      const rIn = baseR + t * tierDepth;
      const rOut = rIn + tierDepth;
      const y = 1.0 + t * tierRise;

      const tread = new THREE.Mesh(new THREE.RingGeometry(rIn, rOut, 72), tierMat);
      tread.rotation.x = -Math.PI / 2;
      tread.position.y = y;
      this.scene.add(tread);

      const riser = new THREE.Mesh(new THREE.CylinderGeometry(rIn, rIn, tierRise, 72, 1, true), riserMat);
      riser.position.y = y - tierRise / 2;
      this.scene.add(riser);

      // Compute spectator positions along this tier
      const rMid = (rIn + rOut) * 0.5;
      const circumference = 2 * Math.PI * rMid;
      const count = Math.floor(circumference / 1.25);
      for (let i = 0; i < count; i++) {
        // Leave small aisle gaps every 24 seats
        if (i % 24 === 0) continue;
        const angle = (i / count) * Math.PI * 2 + (t % 2) * 0.012 + (Math.random() - 0.5) * 0.008;
        const rJitter = rMid + (Math.random() - 0.5) * 0.45;
        crowdSlots.push({
          x: Math.cos(angle) * rJitter,
          y: y + 0.32,
          z: Math.sin(angle) * rJitter,
          angle,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    // Instanced spectators (1 draw call for torsos, 1 for heads)
    const n = crowdSlots.length;
    const torsoGeo = new THREE.BoxGeometry(0.42, 0.52, 0.26);
    const torsoMat = new THREE.MeshStandardMaterial({ roughness: 0.75 });
    const headGeo = new THREE.SphereGeometry(0.145, 8, 6);
    const headMat = new THREE.MeshStandardMaterial({ roughness: 0.65 });

    const torsos = new THREE.InstancedMesh(torsoGeo, torsoMat, n);
    const heads = new THREE.InstancedMesh(headGeo, headMat, n);

    const shirtPalette = [
      0x1d4ed8, // Royal blue (IND)
      0x2563eb, // Blue
      0xeab308, // Canary gold (AUS)
      0xfacc15, // Gold
      0xf8fafc, // White
      0xef4444, // Red
      0x0ea5e9, // Sky blue
      0x16a34a, // Green
      0xf97316, // Saffron
    ];
    const skinPalette = [0xc68652, 0xb57242, 0xe2af88, 0xd29466, 0x9c5d36];

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    crowdSlots.forEach((s, idx) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, Math.atan2(-s.x, -s.z), 0); // Face pitch center
      dummy.scale.setScalar(0.92 + (idx % 5) * 0.04);
      dummy.updateMatrix();
      torsos.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(s.x, s.y + 0.42, s.z);
      dummy.updateMatrix();
      heads.setMatrixAt(idx, dummy.matrix);

      color.setHex(shirtPalette[(idx * 7 + Math.floor(s.phase * 10)) % shirtPalette.length]);
      torsos.setColorAt(idx, color);

      color.setHex(skinPalette[(idx * 3) % skinPalette.length]);
      heads.setColorAt(idx, color);
    });

    torsos.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    if (torsos.instanceColor) torsos.instanceColor.needsUpdate = true;
    if (heads.instanceColor) heads.instanceColor.needsUpdate = true;

    this.scene.add(torsos);
    this.scene.add(heads);
  }

  _buildStumps() {
    this._createWicketSet(STUMPS_Z);
    this._createWicketSet(STUMPS_BOWLER_Z);
  }

  _createWicketSet(zPos) {
    const group = new THREE.Group();
    group.position.set(0, 0, zPos);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0xf3d49b, roughness: 0.45 });
    const bailMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
    [-STUMPS_HALF_WIDTH, 0, STUMPS_HALF_WIDTH].forEach((x) => {
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, STUMPS_HEIGHT, 10), woodMat);
      stump.position.set(x, STUMPS_HEIGHT / 2, 0);
      stump.castShadow = true;
      group.add(stump);
    });
    [-STUMPS_HALF_WIDTH / 2, STUMPS_HALF_WIDTH / 2].forEach((bx) => {
      const geo = new THREE.CylinderGeometry(0.010, 0.010, STUMPS_HALF_WIDTH - 0.008, 8);
      geo.rotateZ(Math.PI / 2);
      const bail = new THREE.Mesh(geo, bailMat);
      bail.position.set(bx, STUMPS_HEIGHT + 0.01, 0);
      group.add(bail);
    });
    this.scene.add(group);
  }

  _buildAxesHint() {
    // Subtle coordinate triad at pitch center (0, 0.05, 0) matching matrix columns [x, y, z]
    const axes = new THREE.AxesHelper(2.4);
    axes.position.set(0, 0.04, 0);
    axes.material.transparent = true;
    axes.material.opacity = 0.65;
    this.scene.add(axes);
  }
}
