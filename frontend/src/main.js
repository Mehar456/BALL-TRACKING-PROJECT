/**
 * Vanishing Directions: Cricket Ball Tracking in 3D (Module 4 Linear Algebra)
 *
 * Focused core demo:
 *  - Clean 3D cricket pitch (20.12 m x 3.05 m), stumps, and 360-degree OrbitControls
 *  - 1 to 4 virtual orthographic cameras (linear maps R^3 -> R^2)
 *  - Live dashed lines of sight (null space N(A_i)) intersecting at the ball
 *  - Clickable 2D orthographic views -> draw full 3D preimage line
 *  - Python FastAPI (NumPy & SciPy): matrix_rank, null_space, lstsq, RMSE chart
 *  - Parallel camera demo (Nullity stays 1!)
 */

import './style.css';
import * as THREE from 'three';

import { CricketStadium } from './scene/stadium.js';
import { MatchPlayers } from './players/players.js';
import { sound } from './audio/sound.js';
import { CameraController, CAMERA_PRESETS } from './cameras/orbitPresets.js';
import { TrackingOverlay, CAM_COLORS, cameraBasisLocal } from './cameras/trackingOverlay.js';
import { simulateDelivery, STUMPS_Z } from './physics/ballPhysics.js';
import { api } from './api/client.js';
import { render2DCameraViews } from './ui/cameraViews2D.js';
import { renderErrorChart } from './ui/errorChart.js';
import { renderMathPanel } from './ui/mathPanel.js';

const EXTRA_CAM_PRESETS = [
  { name: 'Cam 1 · Bowler', azimuth: 0, elevation: 12 },
  { name: 'Cam 2 · Side', azimuth: 90, elevation: 10 },
  { name: 'Cam 3 · Top-Ang', azimuth: 45, elevation: 60 },
  { name: 'Cam 4 · Cover', azimuth: -50, elevation: 18 },
];

const VIEW_PRESETS = ['broadcast', 'side-on', 'top-down', 'free'];

const state = {
  // Delivery physics (compact core controls)
  speedKmh: 138,
  line: 'middle',
  length: 'good',
  shotType: 'auto',
  airResistance: true,

  // Virtual orthographic tracking cameras (1 to 4)
  cameras: [
    { ...EXTRA_CAM_PRESETS[0] },
    { ...EXTRA_CAM_PRESETS[1] },
  ],
  selectedCamIdx: 0,
  showLinesOfSight: true,
  noiseStd: 0.03,

  // Playback
  phase: 'idle', // idle | ball | done
  simTime: 0,
  paused: false,
  slowMo: 0.5,
  soundOn: true,
  _playedBounce: false,
  _playedImpact: false,

  // Active data & FastAPI results
  delivery: null,
  analysis: null,
  reconstruction: null,
  errorCurve: null,
  lbw: null,
  showMath: true,
};

// ---------- THREE.JS SETUP ----------
const canvas = document.getElementById('stadium-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.15, 400);
const camCtrl = new CameraController(camera, canvas);
new CricketStadium(scene);
const players = new MatchPlayers(scene);
const overlay = new TrackingOverlay(scene);

// Exact 2D orthographic projection A_i * p sent to FastAPI /reconstruct
function computeObservations2D(points3d, cams) {
  return cams.map((cam) => {
    const { right, up } = cameraBasisLocal(cam.azimuth, cam.elevation);
    return points3d.map((p) => [
      p[0] * right.x + p[1] * right.y + p[2] * right.z,
      p[0] * up.x + p[1] * up.y + p[2] * up.z,
    ]);
  });
}

// ---------- UI CONTAINERS ----------
const leftPanel = document.getElementById('left-panel');
const rightPanel = document.getElementById('right-panel');
const bottomBar = document.getElementById('bottom-bar');

function renderLbwHtml(lbw) {
  if (!lbw) {
    const needCam = state.cameras.length < 2 || (state.analysis && state.analysis.rank < 3);
    const msg = needCam
      ? 'Need 2+ non-parallel cameras (Rank 3) to recover depth and predict LBW.'
      : 'Press BOWL or LBW Review to predict stump impact from the reconstructed 3D path.';
    return `<div style="color:#94a3b8;font-size:10px;line-height:1.4">${msg}</div>`;
  }
  const wCls = lbw.wickets === 'HITTING' ? 'hit' : lbw.wickets === "UMPIRE'S CALL" ? 'ump' : 'miss';
  const dec = (lbw.decision || 'NOT OUT').toUpperCase();
  const dCls = dec === 'OUT' ? 'out' : dec === "UMPIRE'S CALL" ? 'ump' : 'notout';
  const pCls = lbw.pitching === 'Outside Leg' ? 'hit' : lbw.pitching === 'Outside Off' ? 'ump' : 'miss';
  const reasonLine = lbw.reason ? `<div class="lbw-reason">${lbw.reason}</div>` : '';
  return `
    <div class="lbw-card">
      <div class="lbw-item">PITCHING<strong class="${pCls}">${lbw.pitching}</strong></div>
      <div class="lbw-item">IMPACT<strong>${lbw.impact || 'IN LINE'}</strong></div>
      <div class="lbw-item">WICKETS<strong class="${wCls}">${lbw.wickets}</strong></div>
      <div class="lbw-item">STUMPS<strong style="font-size:9.5px">${lbw.detail}</strong></div>
      <div class="lbw-decision ${dCls}">${dec}</div>
      ${reasonLine}
    </div>
  `;
}

function buildLeftPanel() {
  const selCam = state.cameras[Math.min(state.selectedCamIdx, state.cameras.length - 1)];

  leftPanel.innerHTML = `
    <div class="panel-section">
      <div class="section-title">
        <span>Tracking Cameras (${state.cameras.length}/4)</span>
        <button id="btn-make-parallel" class="mini-btn" title="Align Cam 2 with Cam 1 to show Nullity stays 1">Demo Parallel</button>
      </div>

      <div class="grid-4">
        ${[1, 2, 3, 4].map((n) => `
          <button class="pill-btn ${state.cameras.length === n ? 'active' : ''}" data-camcount="${n}">${n} Cam${n > 1 ? 's' : ''}</button>
        `).join('')}
      </div>

      <div class="control-row">
        <div class="control-label"><span>Edit Camera</span></div>
        <select id="sel-edit-cam">
          ${state.cameras.map((c, i) => `<option value="${i}" ${i === state.selectedCamIdx ? 'selected' : ''}>${c.name}</option>`).join('')}
        </select>
      </div>

      <div class="control-row">
        <div class="control-label"><span>Azimuth</span><span class="val" id="val-cam-az">${Math.round(selCam.azimuth)}°</span></div>
        <input type="range" id="rng-cam-az" min="-180" max="180" step="1" value="${selCam.azimuth}" />
      </div>
      <div class="control-row">
        <div class="control-label"><span>Elevation</span><span class="val" id="val-cam-el">${Math.round(selCam.elevation)}°</span></div>
        <input type="range" id="rng-cam-el" min="-10" max="85" step="1" value="${selCam.elevation}" />
      </div>

      <div class="control-row">
        <div class="control-label"><span>2D Noise (σ)</span><span class="val" id="val-noise">${(state.noiseStd * 100).toFixed(1)} cm</span></div>
        <input type="range" id="rng-noise" min="0" max="0.20" step="0.005" value="${state.noiseStd}" />
      </div>

      <label class="toggle-line">
        <input type="checkbox" id="chk-los" ${state.showLinesOfSight ? 'checked' : ''} />
        <span>Show Null-Space Lines of Sight</span>
      </label>
    </div>

    <div class="panel-section">
      <div class="section-title">
        <span>2D Camera Views</span>
        <button id="btn-clear-ray" class="mini-btn" style="padding:1px 6px;font-size:9px">Clear Ray</button>
      </div>
      <div style="font-size:10px;color:#94a3b8">Click any point in a 2D view to draw its full 3D preimage line (null space).</div>
      <div id="cam-views-container" class="cam-views-grid"></div>
    </div>

    <div class="panel-section">
      <div class="section-title"><span>RMSE vs # Cameras (lstsq)</span></div>
      <div id="error-chart-container"></div>
    </div>

    <div class="panel-section">
      <div class="section-title"><span>LBW Verdict (from lstsq path)</span></div>
      <div id="lbw-container">${renderLbwHtml(state.lbw)}</div>
    </div>
  `;

  leftPanel.querySelectorAll('[data-camcount]').forEach((b) => {
    b.addEventListener('click', () => setCameraCount(Number(b.dataset.camcount)));
  });

  leftPanel.querySelector('#btn-make-parallel').addEventListener('click', () => {
    if (state.cameras.length < 2) {
      state.cameras.push({ ...EXTRA_CAM_PRESETS[1] });
    }
    state.cameras[1].azimuth = state.cameras[0].azimuth;
    state.cameras[1].elevation = state.cameras[0].elevation;
    state.selectedCamIdx = 1;
    buildLeftPanel();
    refreshCameraRays();
    refreshTrackingMath();
  });

  leftPanel.querySelector('#sel-edit-cam').addEventListener('change', (e) => {
    state.selectedCamIdx = Number(e.target.value);
    buildLeftPanel();
  });

  const azRng = leftPanel.querySelector('#rng-cam-az');
  const elRng = leftPanel.querySelector('#rng-cam-el');
  const azVal = leftPanel.querySelector('#val-cam-az');
  const elVal = leftPanel.querySelector('#val-cam-el');

  const onAngleChange = () => {
    const cam = state.cameras[state.selectedCamIdx];
    cam.azimuth = Number(azRng.value);
    cam.elevation = Number(elRng.value);
    azVal.textContent = `${Math.round(cam.azimuth)}°`;
    elVal.textContent = `${Math.round(cam.elevation)}°`;
    refreshCameraRays();
    scheduleTrackingMath();
  };
  azRng.addEventListener('input', onAngleChange);
  elRng.addEventListener('input', onAngleChange);

  const noiseRng = leftPanel.querySelector('#rng-noise');
  const noiseVal = leftPanel.querySelector('#val-noise');
  noiseRng.addEventListener('input', () => {
    state.noiseStd = Number(noiseRng.value);
    noiseVal.textContent = `${(state.noiseStd * 100).toFixed(1)} cm`;
    scheduleTrackingMath();
  });

  leftPanel.querySelector('#chk-los').addEventListener('change', (e) => {
    state.showLinesOfSight = e.target.checked;
    overlay.setShowLinesOfSight(state.showLinesOfSight);
  });

  leftPanel.querySelector('#btn-clear-ray').addEventListener('click', () => {
    overlay.clearClickedRay();
  });

  renderErrorChart(leftPanel.querySelector('#error-chart-container'), state.errorCurve);
  refresh2DViews();
}

function buildRightPanel() {
  rightPanel.innerHTML = `
    <div class="panel-section">
      <div class="section-title"><span>Module 4 · Linear Algebra Live</span></div>
      <div id="math-container"></div>
    </div>
  `;
  renderMathPanel(rightPanel.querySelector('#math-container'), state.analysis, state.reconstruction);
}

function buildBottomBar() {
  bottomBar.innerHTML = `
    <button id="btn-bowl" class="action-btn primary">▶ BOWL</button>
    <button id="btn-lbw-review" class="action-btn lbw" title="Run accurate LBW Review using the reconstructed 3D path">LBW Review</button>
    <button id="btn-replay" class="action-btn secondary">Replay</button>
    <button id="btn-pause" class="action-btn secondary">${state.paused ? 'Play' : 'Pause'}</button>
    <button id="btn-reset" class="action-btn secondary">Reset</button>
    <button id="btn-sound" class="action-btn secondary" title="Toggle Bowl & Stadium Sound">${state.soundOn ? '🔊 Sound' : '🔇 Muted'}</button>

    <div class="bar-divider"></div>

    <div class="inline-ctrl">
      <span>Speed</span>
      <input type="range" id="rng-speed" min="80" max="150" step="1" value="${state.speedKmh}" style="width:74px" />
      <span id="val-speed" class="mono">${state.speedKmh}</span>
    </div>

    <select id="sel-line" title="Ball Line">
      <option value="off" ${state.line === 'off' ? 'selected' : ''}>Off</option>
      <option value="middle" ${state.line === 'middle' ? 'selected' : ''}>Middle</option>
      <option value="leg" ${state.line === 'leg' ? 'selected' : ''}>Leg</option>
      <option value="outside-leg" ${state.line === 'outside-leg' ? 'selected' : ''}>Outside Leg</option>
    </select>

    <select id="sel-shot" title="Batter Shot">
      <option value="auto" ${state.shotType === 'auto' ? 'selected' : ''}>Shot: Auto</option>
      <option value="drive" ${state.shotType === 'drive' ? 'selected' : ''}>Drive (4)</option>
      <option value="loft" ${state.shotType === 'loft' ? 'selected' : ''}>Loft (6)</option>
      <option value="pull" ${state.shotType === 'pull' ? 'selected' : ''}>Pull (4/6)</option>
      <option value="defend" ${state.shotType === 'defend' ? 'selected' : ''}>Defend</option>
      <option value="miss" ${state.shotType === 'miss' ? 'selected' : ''}>Miss (LBW)</option>
    </select>

    <select id="sel-slowmo" title="Playback Speed">
      <option value="1" ${state.slowMo === 1 ? 'selected' : ''}>1.0×</option>
      <option value="0.5" ${state.slowMo === 0.5 ? 'selected' : ''}>0.5×</option>
      <option value="0.25" ${state.slowMo === 0.25 ? 'selected' : ''}>0.25×</option>
    </select>

    <div class="scrubber-wrap">
      <span id="time-readout" class="mono" style="font-size:10px;color:#94a3b8;min-width:34px">0.00s</span>
      <input type="range" id="rng-scrub" min="0" max="1" step="0.005" value="0" />
    </div>

    <div class="bar-divider"></div>

    <div class="preset-strip">
      ${VIEW_PRESETS.map((id) => `
        <button class="pill-btn ${camCtrl.activePreset === id ? 'active' : ''}" data-preset="${id}">${CAMERA_PRESETS[id].label}</button>
      `).join('')}
    </div>
  `;

  bottomBar.querySelector('#btn-bowl').addEventListener('click', () => startDelivery(true));
  bottomBar.querySelector('#btn-lbw-review').addEventListener('click', takeLbwReview);
  bottomBar.querySelector('#btn-replay').addEventListener('click', startReplay);
  bottomBar.querySelector('#btn-reset').addEventListener('click', resetScene);
  bottomBar.querySelector('#btn-sound').addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    sound.setEnabled(state.soundOn);
    bottomBar.querySelector('#btn-sound').textContent = state.soundOn ? '🔊 Sound' : '🔇 Muted';
  });
  bottomBar.querySelector('#btn-pause').addEventListener('click', () => {
    state.paused = !state.paused;
    bottomBar.querySelector('#btn-pause').textContent = state.paused ? 'Play' : 'Pause';
  });

  const spRng = bottomBar.querySelector('#rng-speed');
  const spVal = bottomBar.querySelector('#val-speed');
  spRng.addEventListener('input', () => {
    state.speedKmh = Number(spRng.value);
    spVal.textContent = String(state.speedKmh);
  });

  bottomBar.querySelector('#sel-line').addEventListener('change', (e) => {
    state.line = e.target.value;
  });
  bottomBar.querySelector('#sel-shot').addEventListener('change', (e) => {
    state.shotType = e.target.value;
  });
  bottomBar.querySelector('#sel-slowmo').addEventListener('change', (e) => {
    state.slowMo = Number(e.target.value);
  });

  bottomBar.querySelector('#rng-scrub').addEventListener('input', (e) => {
    if (!state.delivery) return;
    state.paused = true;
    bottomBar.querySelector('#btn-pause').textContent = 'Play';
    state.phase = 'ball';
    state.simTime = Number(e.target.value) * state.delivery.duration;
    applyFrameAtTime(state.simTime, 0.016);
  });

  bottomBar.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      camCtrl.setPreset(btn.dataset.preset);
      bottomBar.querySelectorAll('[data-preset]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
}

// Top-bar Math panel toggle & LBW modal close button
document.getElementById('btn-toggle-math').addEventListener('click', (e) => {
  state.showMath = !state.showMath;
  rightPanel.classList.toggle('hidden', !state.showMath);
  e.target.classList.toggle('active', state.showMath);
});

let lbwTimers = [];
function closeLbwModal() {
  lbwTimers.forEach((t) => clearTimeout(t));
  lbwTimers = [];
  document.getElementById('lbw-review-modal')?.classList.add('hidden');
  overlay.setDrsMatVisible(false);
}
document.getElementById('btn-close-lbw').addEventListener('click', closeLbwModal);

/**
 * Dedicated LBW Review action:
 *  - Requires Rank 3 (2+ non-parallel cameras)
 *  - Computes fresh /lbw result from the np.linalg.lstsq reconstructed 3D path
 *  - Cycles cleanly: TOP VIEW (Pitching) -> SIDE VIEW (Impact) -> STUMP VIEW (Wickets + OUT/NOT OUT + Reason)
 */
async function takeLbwReview() {
  if (!state.analysis) {
    showToast('NumPy API Offline — start the backend server (:8000) for LBW Review.');
    return;
  }
  if (state.analysis.rank < 3) {
    showToast('Need 2+ non-parallel cameras (Rank 3) to take LBW Review!');
    return;
  }
  if (!state.delivery || !state.reconstruction) {
    startDelivery(true);
    return;
  }

  closeLbwModal();
  let lbw;
  try {
    lbw = await api.predictLbw(
      state.reconstruction.estimatedPoints,
      state.delivery.trackingTimes,
      state.delivery.bounceIndex,
      STUMPS_Z,
      state.delivery.padImpactPoint || null,
    );
  } catch (err) {
    showToast(`LBW Review failed: ${err.message}`);
    return;
  }
  if (state.delivery.batHit) {
    lbw = {
      ...lbw,
      impact: 'BAT HIT',
      decision: 'NOT OUT',
      reason: 'Ball hit the bat before pad — NOT OUT (showing projected path)',
    };
  }
  state.lbw = lbw;
  overlay.setLbwProjection(lbw);
  overlay.setDrsMatVisible(true);

  const modal = document.getElementById('lbw-review-modal');
  const tag = document.getElementById('lbw-angle-tag');
  const body = document.getElementById('lbw-modal-body');
  modal.classList.remove('hidden');

  const lbwLeft = leftPanel.querySelector('#lbw-container');
  if (lbwLeft) lbwLeft.innerHTML = renderLbwHtml(lbw);

  // Step 1: Top-Down pitching view
  tag.textContent = 'TOP VIEW · PITCHING';
  camCtrl.setFollowGoal([0.2, 17, -3.5], [0, 0, -4.0], 0.12);
  const pCls = lbw.pitching === 'Outside Leg' ? 'hit' : lbw.pitching === 'Outside Off' ? 'ump' : 'miss';
  body.innerHTML = `
    <div class="lbw-card">
      <div class="lbw-item">PITCHING<strong class="${pCls}">${lbw.pitching}</strong></div>
      <div class="lbw-item">OFFSET<strong>${lbw.pitchOffsetCm >= 0 ? '+' : ''}${lbw.pitchOffsetCm} cm</strong></div>
      <div class="lbw-item">IMPACT<strong>CHECKING…</strong></div>
      <div class="lbw-item">WICKETS<strong>PROJECTING…</strong></div>
    </div>
  `;

  // Step 2: Side-On impact view
  lbwTimers.push(setTimeout(() => {
    tag.textContent = 'SIDE VIEW · IMPACT';
    camCtrl.setFollowGoal([12.5, 2.3, -6.5], [0, 0.5, -8.5], 0.12);
    body.innerHTML = `
      <div class="lbw-card">
        <div class="lbw-item">PITCHING<strong class="${pCls}">${lbw.pitching}</strong></div>
        <div class="lbw-item">IMPACT<strong>${lbw.impact}</strong></div>
        <div class="lbw-item">WICKETS<strong>PROJECTING…</strong></div>
        <div class="lbw-item">STUMPS<strong>—</strong></div>
      </div>
    `;
  }, 1100));

  // Step 3: Stump-line final verdict with exact reason!
  lbwTimers.push(setTimeout(() => {
    tag.textContent = 'STUMP VIEW · VERDICT';
    camCtrl.setFollowGoal([0.6, 1.35, -2.2], [0, 0.42, STUMPS_Z], 0.11);
    body.innerHTML = renderLbwHtml(lbw);
  }, 2200));
}

// ---------- HELPERS ----------
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}

function setCameraCount(count) {
  const n = Math.max(1, Math.min(4, count));
  while (state.cameras.length < n) {
    state.cameras.push({ ...EXTRA_CAM_PRESETS[state.cameras.length] });
  }
  while (state.cameras.length > n) {
    state.cameras.pop();
  }
  state.selectedCamIdx = Math.min(state.selectedCamIdx, state.cameras.length - 1);
  buildLeftPanel();
  refreshCameraRays();
  refreshTrackingMath();
}

function setBackendBadge(online) {
  const badge = document.getElementById('backend-badge');
  const text = document.getElementById('backend-text');
  badge.className = `backend-badge ${online ? 'online' : 'offline'}`;
  text.textContent = online ? 'NumPy API Live' : 'API Offline';
}

function updateRankBanner() {
  if (!state.analysis) return;
  const { rank, rankNullityCheck, hasParallelWarning } = state.analysis;
  const banner = document.getElementById('rn-banner');
  banner.className = `rn-banner ${rank === 3 ? 'rank-3' : 'rank-2'}`;
  document.getElementById('rn-equation').textContent = rankNullityCheck.equation;
  document.getElementById('rn-status').textContent = rank === 3 ? '3D RECOVERED' : 'DEPTH LOST';
  document.getElementById('parallel-warning').classList.toggle('hidden', !hasParallelWarning);
}

function refreshCameraRays() {
  const bp = overlay.ballMesh.position;
  overlay.updateCamerasAndRays(state.cameras, [bp.x, bp.y, bp.z]);
  refresh2DViews();
}

function refresh2DViews() {
  const container = leftPanel.querySelector('#cam-views-container');
  if (!container) return;
  const trailPts = state.delivery ? state.delivery.trackingPoints : [];
  const bp = [overlay.ballMesh.position.x, overlay.ballMesh.position.y, overlay.ballMesh.position.z];
  render2DCameraViews(container, state.cameras, trailPts, bp, (camIdx, u, v) => {
    const cam = state.cameras[camIdx];
    const col = CAM_COLORS[camIdx % CAM_COLORS.length];
    overlay.showClickedNullSpaceLine(cam, u, v, col);
    showToast(`Drew 3D Null-Space Line from ${cam.name} at (${u.toFixed(1)}, ${v.toFixed(1)})`);
  });
}

// ---------- FASTAPI LINEAR ALGEBRA CALLS ----------
let mathTimer = null;
function scheduleTrackingMath() {
  if (mathTimer) clearTimeout(mathTimer);
  mathTimer = setTimeout(refreshTrackingMath, 90);
}

async function refreshTrackingMath() {
  try {
    const analysis = await api.analyzeCameras(state.cameras);
    state.analysis = analysis;
    setBackendBadge(true);
    updateRankBanner();

    if (state.delivery && state.delivery.trackingPoints.length >= 4) {
      const truth = state.delivery.trackingPoints;
      const obs = computeObservations2D(truth, state.cameras);
      const rec = await api.reconstruct(state.cameras, obs, truth, state.noiseStd, 42);
      state.reconstruction = rec;
      overlay.setReconstructedPath(rec.estimatedPoints, rec.rank);

      const chartCams = state.cameras.length >= 4
        ? state.cameras
        : [...state.cameras, ...EXTRA_CAM_PRESETS.slice(state.cameras.length)];
      const curveRes = await api.errorCurve(chartCams, truth, state.noiseStd, 8, 42);
      state.errorCurve = curveRes.curve;

      if (rec.rank === 3) {
        let lbw = await api.predictLbw(
          rec.estimatedPoints,
          state.delivery.trackingTimes,
          state.delivery.bounceIndex,
          STUMPS_Z,
          state.delivery.padImpactPoint || null,
        );
        if (state.delivery.batHit) {
          lbw = {
            ...lbw,
            impact: 'BAT HIT',
            decision: 'NOT OUT',
            reason: 'Ball hit the bat before pad — NOT OUT',
          };
        }
        state.lbw = lbw;
        overlay.setLbwProjection(lbw);
      } else {
        state.lbw = null;
        overlay.setLbwProjection(null);
      }
    }

    const mathEl = rightPanel.querySelector('#math-container');
    if (mathEl) renderMathPanel(mathEl, state.analysis, state.reconstruction);
    const chartEl = leftPanel.querySelector('#error-chart-container');
    if (chartEl) renderErrorChart(chartEl, state.errorCurve);
    const lbwEl = leftPanel.querySelector('#lbw-container');
    if (lbwEl) lbwEl.innerHTML = renderLbwHtml(state.lbw);
  } catch (err) {
    setBackendBadge(false);
    console.warn('FastAPI backend error:', err.message);
  }
}

// ---------- DELIVERY PLAYBACK ----------
function startDelivery(playAudio = true) {
  closeLbwModal();
  overlay.clearClickedRay();
  state.paused = false;
  state._playedBounce = false;
  state._playedImpact = false;
  bottomBar.querySelector('#btn-pause').textContent = 'Pause';
  if (playAudio) sound.playBowlRelease();

  const delivery = simulateDelivery(
    {
      bowlerType: 'fast',
      speedKmh: state.speedKmh,
      line: state.line,
      length: state.length,
      releaseHeight: 2.04,
      swing: 0.0,
      spinRpm: 120,
      spinAxisDeg: 90,
      pitchGrip: 0.35,
      windX: 0,
      windZ: 0,
      airResistance: state.airResistance,
    },
    { bowlerHand: 'R', batsmanHand: 'R', shotType: state.shotType },
  );

  // Trim playback right at stumps/keeper so every delivery is crisp and focused
  state.delivery = delivery;
  state.phase = 'ball';
  state.simTime = 0;

  players.resetPoses();
  overlay.setBallPosition(delivery.releasePos, 120, 0.016);
  overlay.setTrueTrail(delivery.trackingPoints);
  overlay.setBounceMarker(delivery.bouncePoint);
  overlay.setShowGhost(false);

  refreshCameraRays();
  refreshTrackingMath();
}

function startReplay() {
  if (!state.delivery) {
    startDelivery(true);
    return;
  }
  state.phase = 'ball';
  state.simTime = 0;
  state.paused = false;
  state._playedBounce = false;
  state._playedImpact = false;
  players.resetPoses();
  sound.playBowlRelease();
  bottomBar.querySelector('#btn-pause').textContent = 'Pause';
}

function resetScene() {
  closeLbwModal();
  state.phase = 'idle';
  state.delivery = null;
  state.simTime = 0;
  state.paused = false;
  state.reconstruction = null;
  state.errorCurve = null;
  state.lbw = null;
  overlay.setTrueTrail([]);
  overlay.setReconstructedPath([]);
  overlay.setLbwProjection(null);
  overlay.setBounceMarker(null);
  overlay.clearClickedRay();
  overlay.setBallPosition([0.36, 2.04, 8.95], 0, 0.016);
  players.resetPoses();
  bottomBar.querySelector('#time-readout').textContent = '0.00s';
  bottomBar.querySelector('#rng-scrub').value = '0';
  const mathEl = rightPanel.querySelector('#math-container');
  if (mathEl) renderMathPanel(mathEl, state.analysis, null);
  const chartEl = leftPanel.querySelector('#error-chart-container');
  if (chartEl) renderErrorChart(chartEl, null);
  const lbwEl = leftPanel.querySelector('#lbw-container');
  if (lbwEl) lbwEl.innerHTML = renderLbwHtml(null);
  refreshCameraRays();
}

function applyFrameAtTime(t, dt, allowSound = false) {
  const d = state.delivery;
  if (!d || !d.frames.length) return;
  const maxT = d.duration || d.frames[d.frames.length - 1].t;

  if (allowSound) {
    const bounceT = d.bounceIndex != null ? d.trackingTimes[d.bounceIndex] : null;
    if (!state._playedBounce && bounceT != null && t >= bounceT) {
      state._playedBounce = true;
      sound.playBounce();
    }
    if (!state._playedImpact && d.batHit && d.batHitTime != null && t >= d.batHitTime) {
      state._playedImpact = true;
      const isSix = d.outcome === 'SIX';
      const isFour = d.outcome === 'FOUR';
      sound.playBatCrack(isSix ? 1.25 : 1.0);
      if (isSix) {
        sound.playCrowdCheer(2.6, 1.45);
        players.triggerUmpireSignal('six', 2.8);
        showToast('SIX! Crowd roars!');
      } else if (isFour) {
        sound.playCrowdCheer(2.0, 1.15);
        players.triggerUmpireSignal('four', 2.6);
        showToast('FOUR! Boundary!');
      }
    } else if (!state._playedImpact && d.stumpHit && d.stumpHitTime != null && t >= d.stumpHitTime) {
      state._playedImpact = true;
      sound.playStumps();
      sound.playCrowdCheer(1.4, 1.0);
      players.triggerUmpireSignal('out', 2.6);
    } else if (!state._playedImpact && d.padImpact && d.padImpactTime != null && t >= d.padImpactTime) {
      state._playedImpact = true;
      sound.playBatCrack(0.55);
    }
  }

  let idx = 0;
  for (let i = 0; i < d.frames.length; i++) {
    if (d.frames[i].t <= t) idx = i;
    else break;
  }
  const pos = d.frames[idx].pos;
  overlay.setBallPosition(pos, 120, dt);
  overlay.updateCamerasAndRays(state.cameras, pos);
  players.updateDuringBall(t, d, pos, clock.elapsedTime);

  bottomBar.querySelector('#time-readout').textContent = `${t.toFixed(2)}s`;
  bottomBar.querySelector('#rng-scrub').value = String(maxT > 0 ? Math.min(1, t / maxT) : 0);
  refresh2DViews();
}

// ---------- LOOP ----------
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const rawDt = Math.min(clock.getDelta(), 0.05);
  camCtrl.update();

  if (state.phase === 'ball' && !state.paused && state.delivery) {
    const dt = rawDt * state.slowMo;
    const maxT = state.delivery.duration || (state.delivery.frames.length ? state.delivery.frames[state.delivery.frames.length - 1].t : 0);
    state.simTime += dt;
    if (state.simTime >= maxT) {
      state.simTime = maxT;
      state.phase = 'done';
    }
    applyFrameAtTime(state.simTime, dt, true);
  } else if (state.phase === 'idle') {
    players.updateIdle(clock.elapsedTime);
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT') {
    e.preventDefault();
    startDelivery(true);
  }
});

// ---------- INIT ----------
buildLeftPanel();
buildRightPanel();
buildBottomBar();
refreshCameraRays();
// Auto-bowl one sample delivery right on load so lines of sight, 2D views & RMSE chart pop immediately!
startDelivery(false);
animate();
