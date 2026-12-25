/**
 * Flat 2D Orthographic Camera View renderer.
 *
 * Each virtual camera displays the exact 2D orthographic projection A_i * p
 * of the pitch, stumps, ball trail, and live ball position.
 * Clicking ANY point on a canvas computes its (u, v) orthographic coordinates
 * and triggers a callback to draw the full 3D preimage line (null-space coset)
 * in the stadium!
 */

import { cameraBasisLocal, CAM_COLORS } from '../cameras/trackingOverlay.js';
import { STUMPS_Z, STUMPS_BOWLER_Z, STUMPS_HEIGHT, STUMPS_HALF_WIDTH } from '../physics/ballPhysics.js';

const WORLD_SPAN_U = 13.5; // Half-width in meters visible in orthographic 2D window
const WORLD_SPAN_V = 8.0;  // Half-height in meters

function project2D(pt, right, up) {
  const u = pt[0] * right.x + pt[1] * right.y + pt[2] * right.z;
  const v = pt[0] * up.x + pt[1] * up.y + pt[2] * up.z;
  return [u, v];
}

export function render2DCameraViews(container, cameras, trailPoints, currentBallPos, onPointClick) {
  // Rebuild DOM only if camera count changed
  if (container.childElementCount !== cameras.length) {
    container.innerHTML = '';
    cameras.forEach((cam, idx) => {
      const hex = `#${CAM_COLORS[idx % CAM_COLORS.length].toString(16).padStart(6, '0')}`;
      const card = document.createElement('div');
      card.className = 'cam-view-card';
      card.innerHTML = `
        <div class="cam-view-header">
          <span><span class="cam-swatch" style="background:${hex}"></span>${cam.name}</span>
          <span class="mono" style="color:#94a3b8;font-size:9px">az ${Math.round(cam.azimuth)}° · el ${Math.round(cam.elevation)}°</span>
        </div>
        <canvas class="cam-view-canvas" width="260" height="156" data-cam-idx="${idx}" title="Click to draw the 3D null-space line for this 2D point"></canvas>
      `;
      const canvas = card.querySelector('canvas');
      canvas.addEventListener('click', (ev) => {
        const rect = canvas.getBoundingClientRect();
        const nx = (ev.clientX - rect.left) / rect.width;   // 0..1
        const ny = (ev.clientY - rect.top) / rect.height;   // 0..1
        const u = (nx - 0.5) * 2 * WORLD_SPAN_U;
        const v = (0.5 - ny) * 2 * WORLD_SPAN_V;
        onPointClick(idx, u, v);
      });
      container.appendChild(card);
    });
  }

  // Update each canvas frame
  const cards = container.querySelectorAll('.cam-view-card');
  cameras.forEach((cam, idx) => {
    const card = cards[idx];
    if (!card) return;
    const labelSpan = card.querySelector('.cam-view-header .mono');
    if (labelSpan) {
      labelSpan.textContent = `az ${Math.round(cam.azimuth)}° · el ${Math.round(cam.elevation)}°`;
    }
    const canvas = card.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const hex = `#${CAM_COLORS[idx % CAM_COLORS.length].toString(16).padStart(6, '0')}`;

    const toPx = (u, v) => [
      w * 0.5 + (u / (2 * WORLD_SPAN_U)) * w,
      h * 0.5 - (v / (2 * WORLD_SPAN_V)) * h,
    ];

    const { right, up } = cameraBasisLocal(cam.azimuth, cam.elevation);

    // Background + subtle orthographic grid
    ctx.fillStyle = '#040914';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    for (let u = -12; u <= 12; u += 4) {
      const [px] = toPx(u, 0);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }
    for (let v = -6; v <= 6; v += 3) {
      const [, py] = toPx(0, v);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
    }

    // Pitch centerline projection
    const [p1u, p1v] = project2D([0, 0, STUMPS_Z], right, up);
    const [p2u, p2v] = project2D([0, 0, STUMPS_BOWLER_Z], right, up);
    ctx.strokeStyle = 'rgba(209,186,147,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(...toPx(p1u, p1v));
    ctx.lineTo(...toPx(p2u, p2v));
    ctx.stroke();

    // Draw both sets of stumps
    [STUMPS_Z, STUMPS_BOWLER_Z].forEach((sz) => {
      [-STUMPS_HALF_WIDTH, 0, STUMPS_HALF_WIDTH].forEach((sx) => {
        const [bU, bV] = project2D([sx, 0, sz], right, up);
        const [tU, tV] = project2D([sx, STUMPS_HEIGHT, sz], right, up);
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(...toPx(bU, bV));
        ctx.lineTo(...toPx(tU, tV));
        ctx.stroke();
      });
    });

    // Draw ball trajectory projection
    if (trailPoints && trailPoints.length > 1) {
      ctx.strokeStyle = hex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      trailPoints.forEach((pt, i) => {
        const [u, v] = project2D(pt, right, up);
        const [px, py] = toPx(u, v);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    // Draw current ball dot
    if (currentBallPos) {
      const [bu, bv] = project2D(currentBallPos, right, up);
      const [bx, by] = toPx(bu, bv);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  });
}
