/**
 * OrbitControls setup + 7 realistic stadium camera presets with smooth transitions.
 */

import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import * as THREE from 'three';

export const CAMERA_PRESETS = {
  broadcast: {
    label: 'Broadcast',
    pos: [0.6, 5.2, 23.5],
    target: [0, 1.0, -7.5],
  },
  'side-on': {
    label: 'Side-On',
    pos: [24.0, 4.8, -1.5],
    target: [0, 1.0, -1.5],
  },
  'top-down': {
    label: 'Top-Down',
    pos: [0.2, 46.0, 0.2],
    target: [0, 0, -1.0],
  },
  stump: {
    label: 'Stump Cam',
    pos: [0.0, 0.72, -10.35],
    target: [0, 1.2, 9.0],
  },
  batsman: {
    label: 'Batsman',
    pos: [0.15, 1.65, -9.2],
    target: [0, 1.35, 9.0],
  },
  fielder: {
    label: 'Fielder',
    pos: [-22.0, 2.5, 4.5],
    target: [0, 0.9, -6.5],
  },
  free: {
    label: 'Free Orbit',
    pos: [30.0, 19.0, 32.0],
    target: [0, 1.5, 0],
  },
};

export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.maxPolarAngle = Math.PI * 0.492;
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 120.0;
    this.controls.enablePan = true;

    this.activePreset = 'broadcast';
    this.lerping = false;
    this.followSpeed = 0.085;
    this.goalPos = new THREE.Vector3(...CAMERA_PRESETS.broadcast.pos);
    this.goalTarget = new THREE.Vector3(...CAMERA_PRESETS.broadcast.target);

    // Jump immediately to initial broadcast angle
    this.camera.position.copy(this.goalPos);
    this.controls.target.copy(this.goalTarget);
    this.controls.update();

    // Stop tweening as soon as user drags/zooms manually
    this.controls.addEventListener('start', () => {
      this.lerping = false;
    });
  }

  setPreset(presetId) {
    const preset = CAMERA_PRESETS[presetId];
    if (!preset) return;
    this.activePreset = presetId;
    this.followSpeed = 0.085;
    this.goalPos.set(...preset.pos);
    this.goalTarget.set(...preset.target);
    this.lerping = true;
  }

  setFollowGoal(posArr, targetArr, speed = 0.11) {
    this.followSpeed = speed;
    this.goalPos.set(posArr[0], posArr[1], posArr[2]);
    this.goalTarget.set(targetArr[0], targetArr[1], targetArr[2]);
    this.lerping = true;
  }

  update() {
    if (this.lerping) {
      this.camera.position.lerp(this.goalPos, this.followSpeed);
      this.controls.target.lerp(this.goalTarget, this.followSpeed);
      if (this.camera.position.distanceTo(this.goalPos) < 0.06 && this.controls.target.distanceTo(this.goalTarget) < 0.06) {
        this.lerping = false;
      }
    }
    this.controls.update();
  }
}
