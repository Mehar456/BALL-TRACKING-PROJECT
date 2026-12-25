"""
FastAPI backend for "Vanishing Directions: Cricket Ball Tracking in 3D".

Provides endpoints for ALL linear algebra computations using NumPy and SciPy:
  - GET  /health       : Health check
  - POST /analyze      : Camera matrices, stacked matrix, rank, nullity, null space, range, Rank-Nullity check
  - POST /reconstruct  : Multi-camera 3D reconstruction via np.linalg.lstsq + error metrics
  - POST /error-curve  : Reconstruction RMSE vs number of cameras (1 to N)
  - POST /lbw          : DRS-style LBW / stump-impact extrapolation via np.linalg.lstsq
"""

from __future__ import annotations

from typing import List, Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from linalg_utils import (
    analyze_cameras,
    reconstruct_points,
    compute_error_vs_cameras,
    predict_lbw_and_stumps,
    STUMPS_Z,
)

app = FastAPI(
    title="Vanishing Directions API",
    description="Linear algebra backend (NumPy & SciPy) for 3D orthographic cricket ball tracking.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class CameraSpec(BaseModel):
    name: Optional[str] = None
    azimuth: float = Field(..., description="Horizontal angle in degrees (0 = +Z behind bowler)")
    elevation: float = Field(..., ge=-89.9, le=89.9, description="Vertical angle in degrees")


class AnalyzeRequest(BaseModel):
    cameras: List[CameraSpec] = Field(..., min_length=1, max_length=6)


class ReconstructRequest(BaseModel):
    cameras: List[CameraSpec] = Field(..., min_length=1, max_length=6)
    observations: List[List[List[float]]] = Field(
        ..., description="2D orthographic observations shaped [num_cameras][num_frames][2]"
    )
    truePoints: Optional[List[List[float]]] = Field(
        default=None, description="Optional ground truth 3D path [num_frames][3]"
    )
    noiseStd: float = Field(default=0.0, ge=0.0, le=2.0)
    seed: Optional[int] = None


class ErrorCurveRequest(BaseModel):
    cameras: List[CameraSpec] = Field(..., min_length=1, max_length=6)
    truePoints: List[List[float]] = Field(..., min_length=1)
    noiseStd: float = Field(default=0.03, ge=0.0, le=2.0)
    trials: int = Field(default=8, ge=1, le=50)
    seed: int = 42


class LbwRequest(BaseModel):
    points: List[List[float]] = Field(..., min_length=4)
    times: List[float] = Field(..., min_length=4)
    bounceIndex: Optional[int] = None
    stumpsZ: float = STUMPS_Z
    impactPoint: Optional[List[float]] = None


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "vanishing-directions-backend"}


@app.post("/analyze")
def analyze(req: AnalyzeRequest) -> dict:
    try:
        cams = [c.model_dump() for c in req.cameras]
        return analyze_cameras(cams)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/reconstruct")
def reconstruct(req: ReconstructRequest) -> dict:
    try:
        cams = [c.model_dump() for c in req.cameras]
        return reconstruct_points(
            cameras=cams,
            observations=req.observations,
            true_points=req.truePoints,
            noise_std=req.noiseStd,
            seed=req.seed,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/error-curve")
def error_curve(req: ErrorCurveRequest) -> dict:
    try:
        cams = [c.model_dump() for c in req.cameras]
        curve = compute_error_vs_cameras(
            cameras=cams,
            true_points=req.truePoints,
            noise_std=req.noiseStd,
            trials=req.trials,
            seed=req.seed,
        )
        return {"curve": curve, "noiseStd": req.noiseStd, "trials": req.trials}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/lbw")
def lbw(req: LbwRequest) -> dict:
    try:
        return predict_lbw_and_stumps(
            points=req.points,
            times=req.times,
            bounce_index=req.bounceIndex,
            stumps_z=req.stumpsZ,
            impact_point=req.impactPoint,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
