"""
Linear algebra utilities for orthographic multi-camera cricket ball tracking.

Mathematical model (Module 4 Linear Algebra):
  Each virtual camera i is represented by a 2x3 orthographic projection matrix:
      A_i = [ r_i^T ]
            [ u_i^T ]
  where r_i (screen-right) and u_i (screen-up) are orthonormal unit vectors in R^3.
  The viewing direction (line of sight) is d_i = u_i x r_i (or r_i x u_i, spanning
  the exact same 1D null space N(A_i) = span{d_i}).

  NOTE: Real physical cameras use perspective projection (dividing by depth),
  which is nonlinear. This educational model uses orthographic projection so that
  each camera is a genuine linear transformation T_i: R^3 -> R^2.

  Stacking k cameras produces A in R^{(2k) x 3}:
      rank(A) + nullity(A) = 3  (Rank-Nullity Theorem)
  - 1 camera: rank = 2, nullity = 1 (depth lost along line of sight).
  - 2+ cameras along same/opposite ray: rank = 2, nullity = 1 (parallel rays!).
  - 2+ cameras with distinct non-collinear directions: rank = 3, nullity = 0
    (unique 3D recovery via ordinary least squares, np.linalg.lstsq).
"""

from __future__ import annotations

from typing import List, Dict, Any, Tuple
import numpy as np
from scipy.linalg import null_space

# Match the stadium's wicket/pitch dimensions (in meters)
STUMPS_Z = -10.06
STUMPS_HALF_WIDTH = 0.1143  # 0.2286 m total width
STUMPS_HEIGHT = 0.711
BALL_RADIUS = 0.0356
RANK_TOL = 1e-6


def camera_basis(azimuth_deg: float, elevation_deg: float) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Compute orthonormal (right, up, forward) basis vectors in R^3 for a camera
    placed at spherical angles (azimuth_deg, elevation_deg) looking at the origin.

    Convention (matching Three.js right-handed Y-up coordinates):
      - azimuth = 0 deg, elevation = 0 deg: camera sits on +Z axis looking toward -Z.
      - azimuth = 90 deg, elevation = 0 deg: camera sits on +X axis looking toward -X.
      - elevation > 0 deg: camera rises toward +Y axis looking downward.
    """
    az = np.deg2rad(float(azimuth_deg))
    el = np.deg2rad(float(elevation_deg))

    # Unit vector from origin toward camera position
    pos_dir = np.array([
        np.cos(el) * np.sin(az),
        np.sin(el),
        np.cos(el) * np.cos(az),
    ], dtype=np.float64)

    # Forward viewing direction (camera looking toward origin)
    forward = -pos_dir
    forward /= np.linalg.norm(forward)

    # Choose world-up reference that isn't parallel to forward (handles top-down +/-90 deg)
    world_up = np.array([0.0, 1.0, 0.0], dtype=np.float64)
    if abs(np.dot(forward, world_up)) > 0.999:
        world_up = np.array([0.0, 0.0, -1.0], dtype=np.float64)

    right = np.cross(forward, world_up)
    right /= np.linalg.norm(right)

    up = np.cross(right, forward)
    up /= np.linalg.norm(up)

    return right, up, forward


def build_camera_matrix(azimuth_deg: float, elevation_deg: float) -> np.ndarray:
    """Return the 2x3 orthographic projection matrix A_i for a single camera."""
    right, up, _ = camera_basis(azimuth_deg, elevation_deg)
    return np.vstack([right, up])


def stack_camera_matrices(cameras: List[Dict[str, float]]) -> Tuple[np.ndarray, List[np.ndarray], List[np.ndarray]]:
    """Build individual 2x3 matrices A_i, forward rays, and stacked (2k x 3) matrix A."""
    if not cameras:
        raise ValueError("At least one camera is required.")

    matrices: List[np.ndarray] = []
    forwards: List[np.ndarray] = []
    for cam in cameras:
        right, up, forward = camera_basis(cam["azimuth"], cam["elevation"])
        matrices.append(np.vstack([right, up]))
        forwards.append(forward)

    stacked = np.vstack(matrices)
    return stacked, matrices, forwards


def compute_range_basis(matrix: np.ndarray, tol: float = RANK_TOL) -> np.ndarray:
    """
    Compute an orthonormal basis for the column space (range) of `matrix` using SVD.
    Columns of the returned array span R(matrix).
    """
    u, s, _ = np.linalg.svd(matrix, full_matrices=False)
    rank = int(np.sum(s > tol))
    if rank == 0:
        return np.zeros((matrix.shape[0], 0), dtype=np.float64)
    return u[:, :rank]


def detect_parallel_camera_pairs(forwards: List[np.ndarray], angle_thresh_deg: float = 5.0) -> List[Dict[str, Any]]:
    """
    Detect pairs of cameras looking along nearly parallel (or anti-parallel) directions.
    Because A_i has the same null space for d and -d, opposing cameras also fail to
    resolve depth!
    """
    warnings: List[Dict[str, Any]] = []
    cos_thresh = float(np.cos(np.deg2rad(angle_thresh_deg)))
    for i in range(len(forwards)):
        for j in range(i + 1, len(forwards)):
            dot = abs(float(np.dot(forwards[i], forwards[j])))
            if dot >= cos_thresh:
                clamped = float(np.clip(dot, -1.0, 1.0))
                angle_deg = float(np.rad2deg(np.arccos(clamped)))
                warnings.append({
                    "camA": i,
                    "camB": j,
                    "angleDeg": round(angle_deg, 2),
                })
    return warnings


def analyze_cameras(cameras: List[Dict[str, float]]) -> Dict[str, Any]:
    """
    Perform full Module 4 linear algebra analysis on a list of orthographic cameras.

    Returns each camera's 2x3 matrix, the stacked (2k x 3) matrix, rank, nullity,
    orthonormal null-space basis, orthonormal range basis, singular values,
    condition number, Rank-Nullity Theorem verification, and parallel-ray warnings.
    """
    stacked, matrices, forwards = stack_camera_matrices(cameras)
    n_cols = stacked.shape[1]  # Always 3 (for R^3)

    # Core NumPy/SciPy operations
    rank = int(np.linalg.matrix_rank(stacked, tol=RANK_TOL))
    ns = null_space(stacked, rcond=RANK_TOL)
    # Guard against numerical noise giving a non-zero null space when full rank
    if rank == n_cols:
        ns = np.zeros((n_cols, 0), dtype=np.float64)
    nullity = int(ns.shape[1])

    range_basis = compute_range_basis(stacked, tol=RANK_TOL)
    singular_values = np.linalg.svd(stacked, compute_uv=False)

    # Condition number indicates geometric sensitivity to observation noise
    if rank == n_cols and singular_values[-1] > 1e-12:
        condition_number = float(singular_values[0] / singular_values[-1])
    else:
        condition_number = None

    parallel_pairs = detect_parallel_camera_pairs(forwards, angle_thresh_deg=5.0)
    near_parallel_warning = (len(cameras) >= 2 and (nullity >= 1 or len(parallel_pairs) > 0))

    per_camera_info = []
    for idx, (cam, mat, fwd) in enumerate(zip(cameras, matrices, forwards)):
        cam_rank = int(np.linalg.matrix_rank(mat, tol=RANK_TOL))
        cam_ns = null_space(mat, rcond=RANK_TOL)
        cam_range = compute_range_basis(mat, tol=RANK_TOL)
        per_camera_info.append({
            "index": idx,
            "name": cam.get("name", f"Cam {idx + 1}"),
            "azimuth": float(cam["azimuth"]),
            "elevation": float(cam["elevation"]),
            "matrix": np.round(mat, 6).tolist(),
            "right": np.round(mat[0], 6).tolist(),
            "up": np.round(mat[1], 6).tolist(),
            "forward": np.round(fwd, 6).tolist(),
            "rank": cam_rank,
            "nullity": int(cam_ns.shape[1]),
            "nullSpaceBasis": np.round(cam_ns, 6).tolist(),
            "rangeBasis": np.round(cam_range, 6).tolist(),
        })

    return {
        "cameras": per_camera_info,
        "stackedMatrix": np.round(stacked, 6).tolist(),
        "stackedShape": [int(stacked.shape[0]), int(stacked.shape[1])],
        "domainDimension": n_cols,
        "rank": rank,
        "nullity": nullity,
        "rankNullityCheck": {
            "rank": rank,
            "nullity": nullity,
            "sum": rank + nullity,
            "domainDimension": n_cols,
            "holds": (rank + nullity) == n_cols,
            "equation": f"Rank {rank} + Nullity {nullity} = {n_cols}",
        },
        "nullSpaceBasis": np.round(ns, 6).tolist(),
        "rangeBasis": np.round(range_basis, 6).tolist(),
        "singularValues": [round(float(v), 6) for v in singular_values],
        "conditionNumber": round(condition_number, 4) if condition_number is not None else None,
        "parallelPairs": parallel_pairs,
        "hasParallelWarning": near_parallel_warning,
        "recoverable3D": rank == 3,
    }


def project_points(matrix: np.ndarray, points_3d: np.ndarray) -> np.ndarray:
    """Project an array of 3D points (N, 3) with a (2k, 3) matrix -> (N, 2k)."""
    return points_3d @ matrix.T


def reconstruct_points(
    cameras: List[Dict[str, float]],
    observations: List[List[List[float]]],
    true_points: List[List[float]] | None = None,
    noise_std: float = 0.0,
    seed: int | None = None,
) -> Dict[str, Any]:
    """
    Reconstruct 3D ball positions from per-camera 2D orthographic observations using
    np.linalg.lstsq on the stacked system A * p = b.

    Parameters
    ----------
    cameras : list of {azimuth, elevation, name?}
    observations : shape [num_cameras][num_frames][2] (2D projected coordinates)
    true_points : optional shape [num_frames][3] for computing true RMSE / max error
    noise_std : Gaussian noise standard deviation (in meters) added to 2D observations
    seed : optional RNG seed for reproducible noise
    """
    stacked, matrices, _ = stack_camera_matrices(cameras)
    n_cams = len(matrices)
    if len(observations) != n_cams:
        raise ValueError(f"Expected {n_cams} observation sets, got {len(observations)}.")

    n_frames = len(observations[0])
    if any(len(obs) != n_frames for obs in observations):
        raise ValueError("All cameras must provide the same number of frames.")

    rng = np.random.default_rng(seed)
    noisy_obs_all: List[List[List[float]]] = []
    obs_tensor = np.zeros((n_frames, 2 * n_cams), dtype=np.float64)

    for ci in range(n_cams):
        cam_obs = np.asarray(observations[ci], dtype=np.float64)
        if cam_obs.shape != (n_frames, 2):
            raise ValueError(f"Camera {ci} observations must have shape ({n_frames}, 2).")
        if noise_std > 0.0:
            cam_obs = cam_obs + rng.normal(0.0, noise_std, size=cam_obs.shape)
        obs_tensor[:, 2 * ci: 2 * ci + 2] = cam_obs
        noisy_obs_all.append(np.round(cam_obs, 6).tolist())

    # Solve A * p = b for every frame using np.linalg.lstsq
    # (Returns minimum-norm least-squares solution when rank < 3)
    estimated = np.zeros((n_frames, 3), dtype=np.float64)
    residuals = np.zeros(n_frames, dtype=np.float64)

    for f in range(n_frames):
        b = obs_tensor[f]
        p_hat, _, _, _ = np.linalg.lstsq(stacked, b, rcond=None)
        estimated[f] = p_hat
        # Algebraic residual ||A p_hat - b||_2
        residuals[f] = float(np.linalg.norm(stacked @ p_hat - b))

    rank = int(np.linalg.matrix_rank(stacked, tol=RANK_TOL))
    ns = null_space(stacked, rcond=RANK_TOL)
    if rank == 3:
        ns = np.zeros((3, 0), dtype=np.float64)
    nullity = int(ns.shape[1])

    result: Dict[str, Any] = {
        "estimatedPoints": np.round(estimated, 6).tolist(),
        "noisyObservations": noisy_obs_all,
        "residuals": np.round(residuals, 6).tolist(),
        "meanResidual": round(float(np.mean(residuals)), 6) if n_frames else 0.0,
        "rank": rank,
        "nullity": nullity,
        "rankNullityCheck": f"Rank {rank} + Nullity {nullity} = 3",
        "nullSpaceBasis": np.round(ns, 6).tolist(),
        "noiseStd": float(noise_std),
    }

    if true_points is not None:
        truth = np.asarray(true_points, dtype=np.float64)
        if truth.shape != (n_frames, 3):
            raise ValueError(f"true_points must have shape ({n_frames}, 3).")
        errs = np.linalg.norm(estimated - truth, axis=1)
        result["perFrameError"] = np.round(errs, 6).tolist()
        result["rmse"] = round(float(np.sqrt(np.mean(errs ** 2))), 6) if n_frames else 0.0
        result["meanError"] = round(float(np.mean(errs)), 6) if n_frames else 0.0
        result["maxError"] = round(float(np.max(errs)), 6) if n_frames else 0.0
    else:
        result["perFrameError"] = []
        result["rmse"] = None
        result["meanError"] = None
        result["maxError"] = None

    return result


def compute_error_vs_cameras(
    cameras: List[Dict[str, float]],
    true_points: List[List[float]],
    noise_std: float = 0.03,
    trials: int = 8,
    seed: int = 42,
) -> List[Dict[str, Any]]:
    """
    Evaluate reconstruction RMSE as cameras are added sequentially from 1 to len(cameras).
    Runs `trials` noisy Monte Carlo repetitions per camera count for a smooth chart.
    """
    truth = np.asarray(true_points, dtype=np.float64)
    if truth.ndim != 2 or truth.shape[1] != 3 or truth.shape[0] == 0:
        raise ValueError("true_points must be a non-empty (N, 3) array.")

    rng = np.random.default_rng(seed)
    curve: List[Dict[str, Any]] = []

    for k in range(1, len(cameras) + 1):
        subset = cameras[:k]
        stacked, matrices, _ = stack_camera_matrices(subset)
        rank = int(np.linalg.matrix_rank(stacked, tol=RANK_TOL))
        nullity = 3 - rank

        rmses: List[float] = []
        n_trials = 1 if noise_std == 0.0 else max(1, trials)
        for _ in range(n_trials):
            obs_list = []
            for mat in matrices:
                clean = project_points(mat, truth)
                if noise_std > 0.0:
                    noisy = clean + rng.normal(0.0, noise_std, size=clean.shape)
                else:
                    noisy = clean
                obs_list.append(noisy.tolist())
            rec = reconstruct_points(subset, obs_list, true_points=true_points, noise_std=0.0)
            rmses.append(float(rec["rmse"]))

        curve.append({
            "numCameras": k,
            "rank": rank,
            "nullity": nullity,
            "meanRmse": round(float(np.mean(rmses)), 5),
            "minRmse": round(float(np.min(rmses)), 5),
            "maxRmse": round(float(np.max(rmses)), 5),
        })

    return curve


def predict_lbw_and_stumps(
    points: List[List[float]],
    times: List[float],
    bounce_index: int | None = None,
    stumps_z: float = STUMPS_Z,
    gravity: float = 9.81,
    impact_point: List[float] | None = None,
) -> Dict[str, Any]:
    """
    DRS / Hawk-Eye style stump-impact & LBW predictor from a reconstructed 3D path.

    Fits a quadratic trajectory after the bounce (or latest segment) using np.linalg.lstsq:
      x(t) = a_x + b_x * t + 0.5 * c_x * t^2
      y(t) = a_y + b_y * t - 0.5 * g * t^2   (gravity-constrained vertical parabola)
      z(t) = a_z + b_z * t
    Extrapolates to the striker's stumps plane z = stumps_z and checks pitching, impact,
    and whether the ball hits the stumps (including Umpire's Call margin).
    """
    pts = np.asarray(points, dtype=np.float64)
    ts = np.asarray(times, dtype=np.float64)
    if pts.shape[0] < 4 or ts.shape[0] != pts.shape[0]:
        raise ValueError("Need at least 4 time-stamped 3D points for LBW prediction.")

    # Auto-detect bounce index if not provided (minimum y along path before stumps)
    if bounce_index is None:
        bounce_index = int(np.argmin(pts[:, 1]))
    bounce_index = max(0, min(int(bounce_index), pts.shape[0] - 4))

    post_pts = pts[bounce_index:]
    post_t = ts[bounce_index:]
    if post_pts.shape[0] < 4:
        post_pts = pts[-max(4, min(12, pts.shape[0])):]
        post_t = ts[-max(4, min(12, pts.shape[0])):]

    t0 = post_t[0]
    dt = post_t - t0

    # Fit z(dt) = z0 + vz * dt via lstsq
    Az = np.column_stack([np.ones_like(dt), dt])
    (z0, vz), _, _, _ = np.linalg.lstsq(Az, post_pts[:, 2], rcond=None)

    # Fit x(dt) = x0 + vx * dt + 0.5 * ax * dt^2 via lstsq (captures swing/spin drift)
    Ax = np.column_stack([np.ones_like(dt), dt, 0.5 * dt ** 2])
    (x0, vx, ax), _, _, _ = np.linalg.lstsq(Ax, post_pts[:, 0], rcond=None)

    # Fit y(dt) + 0.5 * g * dt^2 = y0 + vy * dt via lstsq (vertical parabola)
    y_adj = post_pts[:, 1] + 0.5 * gravity * dt ** 2
    Ay = np.column_stack([np.ones_like(dt), dt])
    (y0, vy), _, _, _ = np.linalg.lstsq(Ay, y_adj, rcond=None)

    if abs(vz) < 1e-6:
        raise ValueError("Ball is not moving toward the stumps.")

    dt_stumps = float((stumps_z - z0) / vz)
    # Build smooth extrapolated curve from last observed point to slightly past stumps
    dt_start = float(dt[-1])
    if dt_stumps < dt_start:
        # Ball already reached/passed stumps; still evaluate intersection cleanly
        sample_dts = np.linspace(0.0, max(dt_stumps, 0.05), 24)
    else:
        sample_dts = np.linspace(dt_start, dt_stumps + 0.03, 28)

    proj_x = x0 + vx * sample_dts + 0.5 * ax * sample_dts ** 2
    proj_y = np.maximum(0.0, y0 + vy * sample_dts - 0.5 * gravity * sample_dts ** 2)
    proj_z = z0 + vz * sample_dts
    projected_path = np.column_stack([proj_x, proj_y, proj_z])

    impact_x = float(x0 + vx * dt_stumps + 0.5 * ax * dt_stumps ** 2)
    impact_y = float(y0 + vy * dt_stumps - 0.5 * gravity * dt_stumps ** 2)

    # Check pitching zone (for a right-handed batsman, off is -X, leg is +X)
    pitch_x = float(pts[bounce_index, 0])
    pitch_z = float(pts[bounce_index, 2])
    pitch_dist_from_stumps = float(abs(pitch_z - stumps_z))

    if pitch_dist_from_stumps > 18.0:
        pitching = "Full Toss"
    elif pitch_x > STUMPS_HALF_WIDTH + BALL_RADIUS:
        pitching = "Outside Leg"
    elif pitch_x < -(STUMPS_HALF_WIDTH + BALL_RADIUS):
        pitching = "Outside Off"
    else:
        pitching = "In Line"

    # Impact zone (at batsman's pad if provided, else last tracked point)
    imp = impact_point if (impact_point and len(impact_point) == 3) else pts[-1].tolist()
    imp_x = float(imp[0])
    if abs(imp_x) <= STUMPS_HALF_WIDTH:
        impact_zone = "IN LINE"
    elif abs(imp_x) <= STUMPS_HALF_WIDTH + BALL_RADIUS:
        impact_zone = "UMPIRE'S CALL"
    elif imp_x < 0:
        impact_zone = "OUTSIDE OFF"
    else:
        impact_zone = "OUTSIDE LEG"

    # Stumps hit check (strict center vs Umpire's Call with ball radius)
    in_width_strict = abs(impact_x) <= STUMPS_HALF_WIDTH
    in_height_strict = 0.0 <= impact_y <= STUMPS_HEIGHT
    in_width_touch = abs(impact_x) <= STUMPS_HALF_WIDTH + BALL_RADIUS
    in_height_touch = 0.0 <= impact_y <= STUMPS_HEIGHT + BALL_RADIUS

    if in_width_strict and in_height_strict:
        wickets_verdict = "HITTING"
    elif in_width_touch and in_height_touch:
        wickets_verdict = "UMPIRE'S CALL"
    else:
        wickets_verdict = "MISSING"

    # ICC-style final LBW decision with explicit human-readable reason
    pitch_cm = pitch_x * 100.0
    if pitching == "Outside Leg":
        decision = "NOT OUT"
        reason = f"Pitched outside leg stump ({pitch_cm:+.1f} cm) — ICC Law 36"
    elif impact_zone == "OUTSIDE OFF" and wickets_verdict != "MISSING":
        decision = "NOT OUT"
        reason = f"Impact outside off stump ({imp_x * 100:+.1f} cm)"
    elif wickets_verdict == "MISSING":
        decision = "NOT OUT"
        reason = "Projected ball misses the stumps"
    elif impact_zone == "UMPIRE'S CALL" or wickets_verdict == "UMPIRE'S CALL":
        decision = "UMPIRE'S CALL"
        reason = "Ball edge clips within ±3.56 cm ball radius"
    elif pitching in ("In Line", "Outside Off", "Full Toss") and impact_zone == "IN LINE" and wickets_verdict == "HITTING":
        decision = "OUT"
        reason = f"Pitched {pitching.lower()}, impact in line, hitting stumps"
    else:
        decision = "NOT OUT"
        reason = "Did not satisfy LBW criteria"

    # Approximate height/line description
    if impact_y > STUMPS_HEIGHT + BALL_RADIUS:
        detail = f"Over stumps by {(impact_y - STUMPS_HEIGHT) * 100:.0f} cm"
    elif impact_x < -(STUMPS_HALF_WIDTH + BALL_RADIUS):
        detail = f"Missing off by {(abs(impact_x) - STUMPS_HALF_WIDTH) * 100:.0f} cm"
    elif impact_x > STUMPS_HALF_WIDTH + BALL_RADIUS:
        detail = f"Missing leg by {(abs(impact_x) - STUMPS_HALF_WIDTH) * 100:.0f} cm"
    else:
        if abs(impact_x) < 0.04:
            stump_name = "Middle"
        elif impact_x < 0:
            stump_name = "Off"
        else:
            stump_name = "Leg"
        detail = f"{stump_name} stump, {impact_y * 100:.0f} cm high"

    return {
        "stumpsZ": stumps_z,
        "bounceIndex": int(bounce_index),
        "bouncePoint": [round(float(v), 4) for v in pts[bounce_index]],
        "padImpactPoint": [round(float(v), 4) for v in imp],
        "impactPoint": [round(impact_x, 4), round(max(0.0, impact_y), 4), round(stumps_z, 4)],
        "projectedPath": np.round(projected_path, 4).tolist(),
        "pitching": pitching,
        "pitchOffsetCm": round(pitch_cm, 1),
        "impact": impact_zone,
        "wickets": wickets_verdict,
        "decision": decision,
        "reason": reason,
        "detail": detail,
        "timeToStumps": round(dt_stumps, 4),
    }
