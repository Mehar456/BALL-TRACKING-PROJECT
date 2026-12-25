/**
 * Procedural CanvasTextures for the cricket stadium:
 *  - Lush mowed-stripe grass outfield
 *  - Rolled turf pitch strip with wear/footmarks
 *  - Boundary advertising boards ("IND vs AUS", "VANISHING DIRECTIONS")
 *  - Dynamic LED Scoreboard (updated live on wickets/runs/rank-nullity)
 */

import * as THREE from 'three';

export function createGrassTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Alternating vibrant mowed grass stripes
  const stripeCount = 16;
  const stripeW = size / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2b7a37' : '#358e40';
    ctx.fillRect(i * stripeW, 0, stripeW, size);
  }

  // Subtle concentric mowing cross-pass & organic grain
  ctx.globalAlpha = 0.14;
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1e5b27' : '#4ab152';
    ctx.fillRect(0, i * stripeW, size, stripeW);
  }
  ctx.globalAlpha = 0.10;
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? '#5ec262' : '#18471f';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createPitchTexture() {
  const w = 256;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Rolled dry clay-tan pitch base
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#baa17a');
  grad.addColorStop(0.5, '#d1ba93');
  grad.addColorStop(1, '#baa17a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine soil grain
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillStyle = Math.random() > 0.45 ? 'rgba(255,245,220,0.18)' : 'rgba(110,85,55,0.18)';
    ctx.fillRect(x, y, 2 + Math.random() * 2, 2 + Math.random() * 4);
  }

  // Footmarks / good-length wear patches
  const patches = [
    [w * 0.5, h * 0.14, 48, 36, 0.24],
    [w * 0.5, h * 0.86, 48, 36, 0.24],
    [w * 0.42, h * 0.30, 32, 42, 0.18],
    [w * 0.58, h * 0.70, 32, 42, 0.18],
  ];
  patches.forEach(([cx, cy, rx, ry, alpha]) => {
    const pg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    pg.addColorStop(0, `rgba(115,92,62,${alpha})`);
    pg.addColorStop(1, 'rgba(115,92,62,0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createAdBoardTexture() {
  const w = 1024;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const panels = [
    { bg: '#0b2559', fg: '#ffffff', accent: '#ff7a18', text: 'IND  vs  AUS' },
    { bg: '#14532d', fg: '#facc15', accent: '#ffffff', text: 'VANISHING DIRECTIONS' },
    { bg: '#1e3a8a', fg: '#93c5fd', accent: '#38bdf8', text: 'RANK + NULLITY = 3' },
    { bg: '#7c2d12', fg: '#ffedd5', accent: '#fb923c', text: '3D BALL TRACKING' },
  ];
  const pw = w / panels.length;
  panels.forEach((p, idx) => {
    const x = idx * pw;
    ctx.fillStyle = p.bg;
    ctx.fillRect(x, 0, pw, h);
    ctx.fillStyle = p.accent;
    ctx.fillRect(x, h - 10, pw, 10);
    ctx.fillRect(x, 0, 4, h);
    ctx.fillStyle = p.fg;
    ctx.font = '800 22px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.text, x + pw / 2, h / 2 - 2);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(8, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ScoreboardCanvas {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 384;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.update({
      battingTeam: 'AUS',
      bowlingTeam: 'IND',
      runs: 142,
      wickets: 3,
      overs: '24.2',
      batterName: 'Travis Head',
      bowlerName: 'Jasprit Bumrah',
      speedKmh: 0,
      rank: 2,
      nullity: 1,
      lastEvent: 'READY TO BOWL',
    });
  }

  update(state) {
    const { ctx, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;

    // Deep LED stadium panel background
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#070f21');
    bg.addColorStop(1, '#0d1b38');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle LED scanline border
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    // Top bar: Match title
    ctx.fillStyle = '#0f2957';
    ctx.fillRect(14, 14, w - 28, 62);
    ctx.font = '800 30px Inter, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText('INDIA  vs  AUSTRALIA', 38, 55);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 22px JetBrains Mono, monospace';
    ctx.fillText('VANISHING DIRECTIONS · 3D DRS', w - 38, 53);

    // Big Score
    const batColor = state.battingTeam === 'IND' ? '#60a5fa' : '#facc15';
    ctx.textAlign = 'left';
    ctx.fillStyle = batColor;
    ctx.font = '800 84px Inter, sans-serif';
    ctx.fillText(`${state.battingTeam} ${state.runs}/${state.wickets}`, 40, 175);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 34px JetBrains Mono, monospace';
    ctx.fillText(`OVERS ${state.overs}`, 46, 228);

    // Right column: Rank-Nullity Live Status
    const ok = state.rank === 3;
    ctx.fillStyle = ok ? 'rgba(16,185,129,0.18)' : 'rgba(245,158,11,0.18)';
    ctx.fillRect(w - 430, 102, 390, 134);
    ctx.strokeStyle = ok ? '#10b981' : '#f59e0b';
    ctx.lineWidth = 3;
    ctx.strokeRect(w - 430, 102, 390, 134);

    ctx.textAlign = 'center';
    ctx.fillStyle = ok ? '#6ee7b7' : '#fcd34d';
    ctx.font = '700 22px Inter, sans-serif';
    ctx.fillText(ok ? 'FULL 3D RECOVERY' : 'DEPTH LOST (NULLITY 1)', w - 235, 138);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px JetBrains Mono, monospace';
    ctx.fillText(`R:${state.rank} + N:${state.nullity} = 3`, w - 235, 185);
    ctx.font = '600 20px JetBrains Mono, monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(state.speedKmh > 0 ? `BALL: ${state.speedKmh.toFixed(1)} KM/H` : 'WAITING DELIVERY', w - 235, 220);

    // Bottom ticker
    ctx.fillStyle = '#112244';
    ctx.fillRect(14, h - 98, w - 28, 82);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 24px Inter, sans-serif';
    ctx.fillText(`BAT: ${state.batterName}   |   BOWL: ${state.bowlerName}`, 38, h - 50);

    ctx.textAlign = 'right';
    const evColor =
      state.lastEvent === 'WICKET' ? '#f87171' :
      state.lastEvent === 'SIX' || state.lastEvent === 'FOUR' ? '#4ade80' : '#38bdf8';
    ctx.fillStyle = evColor;
    ctx.font = '800 28px Inter, sans-serif';
    ctx.fillText(state.lastEvent || 'READY', w - 38, h - 50);

    this.texture.needsUpdate = true;
  }
}
