"""Unit tests for the linear algebra backend (Module 4 & FastAPI endpoints)."""

from __future__ import annotations

import os
import sys
import numpy as np
import pytest
from fastapi.testclient import TestClient

# Ensure backend package directory is importable regardless of pytest cwd
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from linalg_utils import (
    analyze_cameras,
    build_camera_matrix,
    camera_basis,
    project_points,
    reconstruct_points,
    compute_error_vs_cameras,
    predict_lbw_and_stumps,
    STUMPS_Z,
)
from main import app

client = TestClient(app)


def test_single_camera_rank_nullity_and_orthogonality():
    cams = [{"name": "Broadcast", "azimuth": 0.0, "elevation": 12.0}]
    res = analyze_cameras(cams)
    assert res["rank"] == 2
    assert res["nullity"] == 1
    assert res["rankNullityCheck"]["holds"] is True
    assert res["rankNullityCheck"]["equation"] == "Rank 2 + Nullity 1 = 3"
    assert res["recoverable3D"] is False
    assert res["hasParallelWarning"] is False

    # Rows of A must be orthonormal
    A = np.array(res["cameras"][0]["matrix"])
    assert A.shape == (2, 3)
    np.testing.assert_allclose(A @ A.T, np.eye(2), atol=1e-5)

    # Null space vector must satisfy A * n = 0 and align with camera forward direction
    n = np.array(res["nullSpaceBasis"]).reshape(3)
    np.testing.assert_allclose(A @ n, np.zeros(2), atol=1e-5)
    _, _, fwd = camera_basis(0.0, 12.0)
    assert abs(float(np.dot(n, fwd))) == pytest.approx(1.0, abs=1e-5)


def test_two_nonparallel_cameras_full_rank():
    cams = [
        {"name": "Broadcast", "azimuth": 0.0, "elevation": 10.0},
        {"name": "Square Leg", "azimuth": 90.0, "elevation": 8.0},
    ]
    res = analyze_cameras(cams)
    assert res["rank"] == 3
    assert res["nullity"] == 0
    assert res["rankNullityCheck"]["holds"] is True
    assert res["rankNullityCheck"]["equation"] == "Rank 3 + Nullity 0 = 3"
    assert res["recoverable3D"] is True
    assert res["hasParallelWarning"] is False
    assert len(res["nullSpaceBasis"][0]) == 0
    assert res["conditionNumber"] is not None
    assert res["conditionNumber"] < 2.0


def test_two_parallel_and_antiparallel_cameras_keep_nullity_one():
    # Identical direction
    res_same = analyze_cameras([
        {"azimuth": 0.0, "elevation": 10.0},
        {"azimuth": 0.0, "elevation": 10.0},
    ])
    assert res_same["rank"] == 2
    assert res_same["nullity"] == 1
    assert res_same["hasParallelWarning"] is True
    assert len(res_same["parallelPairs"]) == 1

    # Opposite direction (180 deg azimuth, -elevation) still spans same line of sight!
    res_opp = analyze_cameras([
        {"azimuth": 0.0, "elevation": 10.0},
        {"azimuth": 180.0, "elevation": -10.0},
    ])
    assert res_opp["rank"] == 2
    assert res_opp["nullity"] == 1
    assert res_opp["hasParallelWarning"] is True


def test_exact_lstsq_recovery_zero_noise():
    cams = [
        {"azimuth": 0.0, "elevation": 15.0},
        {"azimuth": 90.0, "elevation": 10.0},
        {"azimuth": 45.0, "elevation": 65.0},
    ]
    truth = np.array([
        [0.10, 2.10, 8.5],
        [0.05, 1.45, 4.2],
        [0.00, 0.05, -2.0],
        [-0.04, 0.48, -7.8],
        [-0.06, 0.36, -10.06],
    ])
    obs = [project_points(build_camera_matrix(c["azimuth"], c["elevation"]), truth).tolist() for c in cams]
    rec = reconstruct_points(cams, obs, true_points=truth.tolist(), noise_std=0.0)
    assert rec["rank"] == 3
    assert rec["nullity"] == 0
    assert rec["rmse"] < 1e-5
    np.testing.assert_allclose(np.array(rec["estimatedPoints"]), truth, atol=1e-4)


def test_noisy_error_decreases_with_more_cameras():
    cams = [
        {"azimuth": 0.0, "elevation": 12.0},
        {"azimuth": 90.0, "elevation": 12.0},
        {"azimuth": 45.0, "elevation": 60.0},
        {"azimuth": -45.0, "elevation": 20.0},
    ]
    t = np.linspace(0.0, 0.5, 25)
    truth = np.column_stack([
        0.1 * np.sin(3 * t),
        2.0 - 3.0 * t + 1.5 * t ** 2,
        8.5 - 35.0 * t,
    ])
    curve = compute_error_vs_cameras(cams, truth.tolist(), noise_std=0.05, trials=20, seed=7)
    assert len(curve) == 4
    # 1 camera misses depth completely; 2 cameras recover it; 4 cameras reduce noise vs 2
    assert curve[0]["nullity"] == 1
    assert curve[1]["nullity"] == 0
    assert curve[1]["meanRmse"] < curve[0]["meanRmse"]
    assert curve[3]["meanRmse"] <= curve[1]["meanRmse"]


def test_lbw_predictor_hitting_and_missing():
    # Straight ball after bounce heading right into middle stump at height ~0.40 m
    ts = np.linspace(0.0, 0.20, 12)
    z = -2.5 - 30.0 * ts
    y = 0.04 + 3.2 * ts - 0.5 * 9.81 * ts ** 2
    x = np.zeros_like(ts)
    pts = np.column_stack([x, y, z]).tolist()
    pred = predict_lbw_and_stumps(pts, ts.tolist(), bounce_index=0, stumps_z=STUMPS_Z, impact_point=[0.0, 0.35, -8.8])
    assert pred["wickets"] == "HITTING"
    assert pred["pitching"] == "In Line"
    assert pred["impact"] == "IN LINE"
    assert pred["decision"] == "OUT"

    # Ball well outside off stump (-X)
    x_wide = np.full_like(ts, -0.60)
    pts_wide = np.column_stack([x_wide, y, z]).tolist()
    pred_wide = predict_lbw_and_stumps(pts_wide, ts.tolist(), bounce_index=0, stumps_z=STUMPS_Z, impact_point=[-0.60, 0.35, -8.8])
    assert pred_wide["wickets"] == "MISSING"
    assert pred_wide["pitching"] == "Outside Off"
    assert pred_wide["impact"] == "OUTSIDE OFF"
    assert pred_wide["decision"] == "NOT OUT"


def test_fastapi_endpoints():
    assert client.get("/health").status_code == 200

    r_an = client.post("/analyze", json={
        "cameras": [
            {"name": "Cam 1", "azimuth": 0, "elevation": 12},
            {"name": "Cam 2", "azimuth": 88, "elevation": 10},
        ]
    })
    assert r_an.status_code == 200
    body = r_an.json()
    assert body["rank"] == 3 and body["nullity"] == 0
    assert body["rankNullityCheck"]["holds"] is True

    truth = [[0.0, 2.0, 8.0], [0.0, 1.0, 2.0], [0.0, 0.4, -5.0]]
    cams = [{"azimuth": 0, "elevation": 12}, {"azimuth": 90, "elevation": 12}]
    obs = [project_points(build_camera_matrix(c["azimuth"], c["elevation"]), np.array(truth)).tolist() for c in cams]
    r_rec = client.post("/reconstruct", json={
        "cameras": cams,
        "observations": obs,
        "truePoints": truth,
        "noiseStd": 0.0,
    })
    assert r_rec.status_code == 200
    assert r_rec.json()["rmse"] < 1e-4
