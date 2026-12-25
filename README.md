# Vanishing Directions: Cricket Ball Tracking in 3D (IND vs AUS)

An interactive **Module 4 Linear Algebra** web app showing how a camera acts as a linear transformation from 3D space to a 2D plane (`A_i : ℝ³ → ℝ²`), why one camera loses depth (**nullity 1**), and how stacking two or more non-parallel cameras raises the **rank to 3** and lowers the **nullity to 0**, allowing exact 3D cricket ball recovery via least squares inside an animated **India vs Australia** 3D stadium.

---

## Linear Algebra Model (Why It's Named "Vanishing Directions")

Each virtual tracking camera $i$ at spherical angles $(\text{azimuth}, \text{elevation})$ is modeled as an **orthographic projection matrix** $A_i \in \mathbb{R}^{2 \times 3}$ whose rows are the camera's orthonormal screen-right ($\mathbf{r}_i$) and screen-up ($\mathbf{u}_i$) unit vectors:

$$A_i = \begin{bmatrix} \mathbf{r}_i^T \\ \mathbf{u}_i^T \end{bmatrix}, \qquad A_i \mathbf{p} = \begin{bmatrix} u \\ v \end{bmatrix}$$

> **Important Note (Linear vs Nonlinear Cameras):** Real broadcast cameras use *perspective* projection (dividing by depth $z$), which is **nonlinear**. This app uses **orthographic projection** for all tracking math so each camera is a genuine linear transformation. Perspective is used *only* for rendering the 3D stadium view.

Stacking $k$ cameras produces $A \in \mathbb{R}^{2k \times 3}$. By the **Rank-Nullity Theorem**:
rank(A) + nullity(A) = 3
$$\operatorname{rank}(A) + \operatorname{nullity}(A) = 3$$

- **1 Camera:** `Rank 2 + Nullity 1 = 3` — The 1D null space $\mathcal{N}(A_1)$ is the camera's **line of sight** (dashed ray through the ball). Every point along that ray maps to the same 2D pixel, so depth is lost.
- **2 Parallel / Opposite Cameras:** `Rank 2 + Nullity 1 = 3` — Adding a second camera along the same (or 180° opposite) ray adds no new independent row. The app displays a warning.
- **2–4 Non-Parallel Cameras:** `Rank 3 + Nullity 0 = 3` — The null space collapses to $\{\mathbf{0}\}$, the lines of sight intersect uniquely at the ball, and `np.linalg.lstsq` recovers the full 3D path even with Gaussian sensor noise.

---

## Project Structure

```text
BALL TRACKING PROJECT/
├── backend/
│   ├── linalg_utils.py       # NumPy & SciPy: matrix_rank, null_space, lstsq, error curve, LBW
│   ├── main.py               # FastAPI server (/health, /analyze, /reconstruct, /error-curve, /lbw)
│   ├── requirements.txt
│   └── tests/
│       └── test_linalg.py    # Unit tests (rank, nullity, parallel rays, lstsq, LBW, FastAPI)
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── main.js           # App entry, animation loop, UI wiring
│       ├── style.css         # Responsive dark-glass broadcast UI
│       ├── api/client.js     # Fetch client for FastAPI backend
│       ├── audio/sound.js    # Web Audio API SFX (bat crack, stumps, bounce, crowd cheer/groan)
│       ├── data/squads.js    # Latest IND vs AUS squads (ODI '25 & Test '26)
│       ├── physics/ballPhysics.js  # RK4 physics (drag, Magnus, swing, wind, bounce, pitch grip, ghost path)
│       ├── scene/stadium.js  # 360° stadium, ICC-proportioned pitch & stumps, crowd, floodlights, scoreboard
│       ├── scene/textures.js # Procedural grass stripes, pitch wear, ad boards, dynamic LED scoreboard
│       ├── players/players.js# Rigged low-poly bowler, batter, keeper, umpire, and 9 fielders
│       ├── cameras/orbitPresets.js # OrbitControls + 7 stadium camera presets
│       ├── cameras/trackingOverlay.js # Dashed null-space rays, clicked-pixel ray, DRS/LBW trail
│       └── ui/
│           ├── cameraViews2D.js # Clickable flat 2D orthographic views
│           ├── errorChart.js    # SVG chart of RMSE vs # of cameras (1–4)
│           └── mathPanel.js     # Matrices A_i, stacked A, null space, range, Rank-Nullity check
├── start.ps1                 # Single PowerShell launcher for backend + frontend
├── start.bat                 # Double-click Windows launcher
└── README.md
```

---

## Setup & Run Instructions

### 1. Backend Setup (Python FastAPI + NumPy + SciPy)
```powershell
cd backend
python -m pip install -r requirements.txt
python -m pytest -v
python -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend Setup (Vite + Three.js)
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```
Open `http://localhost:5173`. (On Windows, `npm.cmd` avoids PowerShell execution-policy blocks on `npm.ps1`.)

### 3. Single Command Launch (Both Servers)
From the project root:
```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```
or double-click `start.bat`.

---

## Features & How to Test Each Phase

1. **Pitch, Stumps & 360° OrbitControls:** Pitch is 20.12 m × 3.05 m with creases; stumps are 0.711 m × 0.2286 m with zing bails. Drag/scroll to orbit, or click the 7 camera presets (`Broadcast`, `Side-On`, `Top-Down`, `Stump Cam`, `Batsman`, `Fielder`, `Free Orbit`).
2. **Full Stadium:** Circular 66 m boundary rope, 30-yard dashed circle (27.43 m), mowed grass stripes, tiered stands, **2,600 instanced animated spectators** (wave, cheer on FOUR/SIX, groan on WICKET), 4 floodlights, live LED scoreboard, Day/Night toggle.
3. **IND vs AUS Latest Squads & Animations:** Switch between **ODI '25** (Shubman Gill, Rohit Sharma, Virat Kohli, KL Rahul, Mohammed Siraj, Kuldeep Yadav vs Mitchell Marsh, Travis Head, Marnus Labuschagne, Mitchell Starc, Josh Hazlewood, Adam Zampa) and **Test '26** (Jasprit Bumrah, Rishabh Pant, Yashasvi Jaiswal, Ravindra Jadeja vs Pat Cummins, Steve Smith, Alex Carey, Scott Boland). Press **Bowl** (or `Space`) to watch the run-up, delivery, shot (`auto`/`defend`/`drive`/`pull`/`miss`), keeper catch, fielders chasing, umpire signals, and flying bails.
4. **Ball Physics (RK4):** Mass `0.16 kg`, radius `0.0356 m`, quadratic drag (`ρ = 1.2`, `Cd = 0.40`), Magnus force for spin/swing, wind, bounce restitution/friction & pitch grip. Toggle **Air Resistance** OFF and watch the dashed **Ghost No-Air Trajectory** diverge!
5. **Linear Algebra Tracking Overlay:** Watch `Rank 2 + Nullity 1 = 3` (1 camera) jump to `Rank 3 + Nullity 0 = 3` (2–4 cameras). Click **Demo Parallel** to align Cam 2 with Cam 1 and trigger the parallel-ray warning (Nullity stays `1`). Click **any pixel** inside a 2D camera view to draw the full 3D preimage null-space line in the stadium.
6. **Noise, Error Chart & LBW Predictor:** Drag the **2D Sensor Noise (σ)** slider and check the **RMSE vs # Cameras** chart and **DRS / LBW Stump Predictor** (`HITTING`, `UMPIRE'S CALL`, `MISSING`). Click **DRS Replay** for slow-motion side-on tracking.
7. **Audio & Performance:** Synthesized Web Audio bat crack, stump clatter, bounce thud, and crowd cheer/groan (no external copyrighted audio files needed). Uses `InstancedMesh` for the crowd and in-place vertex updates for null-space rays to maintain smooth 60+ fps.

---

## Assets, Squad Sources & Licenses

- **3D Models & Textures:** 100% procedurally generated in Three.js and HTML5 Canvas (`stadium.js`, `textures.js`, `players.js`). No external glTF/Mixamo assets with restrictive licenses are bundled.
- **Audio:** 100% procedurally synthesized via the Web Audio API (`audio/sound.js`).
- **Squad Data:** Compiled from public BCCI / Cricket Australia announcements for the latest IND vs AUS ODI series (Oct–Nov 2025) and 2025–26 WTC Test core squads.
- **Libraries:** Three.js (MIT), Vite (MIT), FastAPI (MIT), NumPy (BSD-3), SciPy (BSD-3).
