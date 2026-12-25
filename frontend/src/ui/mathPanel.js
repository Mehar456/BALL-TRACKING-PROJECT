/**
 * Math Panel formatter for Module 4 Linear Algebra readout:
 *  - Individual camera 2x3 matrices A_i
 *  - Stacked (2k x 3) matrix A
 *  - Rank, Nullity, and Rank-Nullity Theorem verification
 *  - Orthonormal basis for Null Space N(A) (line of sight)
 *  - Orthonormal basis for Range R(A)
 *  - Reconstruction RMSE & Condition Number
 *  - Linear (orthographic) vs nonlinear (perspective) note
 */

function fmtNum(n) {
  const s = (Math.abs(n) < 0.0005 ? 0 : n).toFixed(3);
  return s.startsWith('-') ? s : ` ${s}`;
}

function fmtMatrix(mat) {
  if (!mat || !mat.length) return '[ empty ]';
  if (!mat[0] || !mat[0].length) return '[ {0} — trivial ]';
  return mat.map((row) => `[ ${row.map(fmtNum).join('  ')} ]`).join('\n');
}

export function renderMathPanel(container, analysis, reconstruction) {
  if (!analysis) {
    container.innerHTML = `<div class="math-note">Connecting to FastAPI backend (NumPy & SciPy) for matrix_rank, null_space, and lstsq…</div>`;
    return;
  }

  const check = analysis.rankNullityCheck;
  const eqColor = check.rank === 3 ? '#34d399' : '#fbbf24';
  const condStr = analysis.conditionNumber !== null && analysis.conditionNumber !== undefined
    ? analysis.conditionNumber.toFixed(2)
    : '∞ (rank-deficient)';

  const rmseStr = reconstruction && reconstruction.rmse !== null && reconstruction.rmse !== undefined
    ? `${(reconstruction.rmse * 100).toFixed(2)} cm`
    : '--';

  const camBlocks = analysis.cameras.map((c) => `
    <div style="margin-top:4px">
      <div style="font-size:9.5px;color:#cbd5e1;display:flex;justify-content:space-between">
        <strong>A${c.index + 1} (${c.name}) [2×3]</strong>
        <span class="mono" style="color:#94a3b8">r=${c.rank}, n=${c.nullity}</span>
      </div>
      <div class="matrix-box">${fmtMatrix(c.matrix)}</div>
    </div>
  `).join('');

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;background:rgba(2,6,23,0.75);padding:6px 8px;border-radius:7px;border:1px solid ${eqColor}">
      <span class="mono" style="font-weight:800;color:${eqColor};font-size:12px">${check.equation}</span>
      <span style="font-size:9.5px;color:${check.holds ? '#6ee7b7' : '#f87171'}">${check.holds ? '✓ VERIFIED' : '✗ CHECK'}</span>
    </div>

    <div class="grid-2" style="font-size:10px">
      <div class="matrix-box" style="padding:4px 6px">cond(A): <strong style="color:#fff">${condStr}</strong></div>
      <div class="matrix-box" style="padding:4px 6px">RMSE: <strong style="color:#fff">${rmseStr}</strong></div>
    </div>

    <div style="font-size:9.5px;color:#94a3b8;margin-top:2px">Stacked Matrix A [${analysis.stackedShape[0]}×${analysis.stackedShape[1]}]</div>
    <div class="matrix-box">${fmtMatrix(analysis.stackedMatrix)}</div>

    <div style="font-size:9.5px;color:#fde68a;margin-top:2px">Null Space Basis N(A) — Line of Sight (dim ${analysis.nullity})</div>
    <div class="matrix-box" style="color:#fef08a">${fmtMatrix(analysis.nullSpaceBasis)}</div>

    <div style="font-size:9.5px;color:#a7f3d0;margin-top:2px">Range Basis R(A) (dim ${analysis.rank})</div>
    <div class="matrix-box" style="color:#6ee7b7">${fmtMatrix(analysis.rangeBasis)}</div>

    ${camBlocks}

    <div class="math-note">
      <strong>Linear Model Note:</strong> Each virtual tracking camera uses <em>orthographic projection</em> (a true linear map ℝ³ → ℝ²). Real cameras use perspective (dividing by depth z), which is nonlinear; perspective is used only for rendering the 3D stadium.
    </div>
  `;
}
