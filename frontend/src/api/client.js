/**
 * API client for the Python FastAPI linear algebra backend.
 *
 * All linear algebra (matrix_rank, scipy.linalg.null_space, np.linalg.lstsq,
 * error-vs-cameras Monte Carlo curve, and LBW trajectory extrapolation) is
 * executed on the backend via fetch().
 */

const CANDIDATE_BASES = [
  import.meta.env?.VITE_API_URL || null,
  '/api',
  'http://127.0.0.1:8000',
].filter(Boolean);

let activeBase = CANDIDATE_BASES[0];

async function request(path, options = {}) {
  const basesToTry = [activeBase, ...CANDIDATE_BASES.filter((b) => b !== activeBase)];
  let lastError = null;

  for (const base of basesToTry) {
    try {
      const res = await fetch(`${base}${path}`, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`HTTP ${res.status}: ${text}`);
      }
      activeBase = base;
      return await res.json();
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Backend unreachable');
}

export const api = {
  checkHealth() {
    return request('/health');
  },

  analyzeCameras(cameras) {
    return request('/analyze', {
      method: 'POST',
      body: JSON.stringify({ cameras }),
    });
  },

  reconstruct(cameras, observations, truePoints = null, noiseStd = 0, seed = 42) {
    return request('/reconstruct', {
      method: 'POST',
      body: JSON.stringify({
        cameras,
        observations,
        truePoints,
        noiseStd,
        seed,
      }),
    });
  },

  errorCurve(cameras, truePoints, noiseStd = 0.04, trials = 10, seed = 42) {
    return request('/error-curve', {
      method: 'POST',
      body: JSON.stringify({
        cameras,
        truePoints,
        noiseStd,
        trials,
        seed,
      }),
    });
  },

  predictLbw(points, times, bounceIndex = null, stumpsZ = -10.06, impactPoint = null) {
    return request('/lbw', {
      method: 'POST',
      body: JSON.stringify({
        points,
        times,
        bounceIndex,
        stumpsZ,
        impactPoint,
      }),
    });
  },
};
