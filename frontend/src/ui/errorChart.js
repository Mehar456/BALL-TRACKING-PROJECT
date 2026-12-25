/**
 * Lightweight SVG bar+line chart showing 3D reconstruction RMSE vs Number of Cameras (1 to 4).
 * Clearly visualizes the dramatic drop from Nullity 1 (1 camera, huge depth error)
 * to Nullity 0 (2+ cameras, exact/low-noise lstsq recovery).
 */

export function renderErrorChart(container, curve) {
  if (!curve || !curve.length) {
    container.innerHTML = `<div style="color:#94a3b8;font-size:10px;padding:6px 0">Bowl a delivery with backend connected to plot RMSE vs cameras.</div>`;
    return;
  }

  const w = 300;
  const h = 112;
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxVal = Math.max(0.12, ...curve.map((d) => d.meanRmse)) * 1.15;
  const barW = Math.min(44, plotW / curve.length - 14);

  const bars = curve.map((d, i) => {
    const cx = padL + ((i + 0.5) / curve.length) * plotW;
    const bh = Math.max(3, (d.meanRmse / maxVal) * plotH);
    const y = padT + plotH - bh;
    const color = d.nullity > 0 ? '#f59e0b' : '#10b981';
    const label = d.meanRmse >= 1 ? `${d.meanRmse.toFixed(1)}m` : `${(d.meanRmse * 100).toFixed(1)}cm`;
    return `
      <rect x="${(cx - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${color}" opacity="0.88" />
      <text x="${cx.toFixed(1)}" y="${(y - 3).toFixed(1)}" text-anchor="middle" fill="#f1f5f9" font-size="8.5" font-family="JetBrains Mono, monospace">${label}</text>
      <text x="${cx.toFixed(1)}" y="${h - 7}" text-anchor="middle" fill="#cbd5e1" font-size="9" font-weight="600">${d.numCameras} cam (R${d.rank})</text>
    `;
  }).join('');

  container.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block;background:rgba(2,6,23,0.68);border-radius:8px;border:1px solid rgba(148,163,184,0.16)">
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="rgba(148,163,184,0.35)" />
      <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="rgba(148,163,184,0.35)" />
      <text x="6" y="${padT + 8}" fill="#94a3b8" font-size="8" font-family="JetBrains Mono, monospace">${maxVal.toFixed(1)}m</text>
      <text x="6" y="${padT + plotH}" fill="#94a3b8" font-size="8" font-family="JetBrains Mono, monospace">0</text>
      ${bars}
    </svg>
  `;
}
