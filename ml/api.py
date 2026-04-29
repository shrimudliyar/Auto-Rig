"""
api.py — FastAPI REST server for the AUTORIG Recommendation Engine
===================================================================

Endpoints
---------
GET  /health             – liveness check
POST /recommend           – get component recommendations
POST /cluster             – classify builds into tiers
POST /reload              – force-refresh cached component data

Run
---
    uvicorn ml.api:app --host 0.0.0.0 --port 8000 --reload

Or:
    python -m ml.api
"""

from __future__ import annotations

import logging
import sys
import time
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .engine import (
    cluster_builds,
    get_recommendations,
    load_components,
    reload_components,
)

# ── Logging setup ────────────────────────────────────────────────────────────

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(name)-20s | %(levelname)-5s | %(message)s",
    datefmt="%H:%M:%S",
    stream=sys.stdout,
)
logger = logging.getLogger("autorig.api")


# ── Lifespan ─────────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Pre-load component data at startup so first request is instant."""
    logger.info("🔄  Pre-loading component data…")
    try:
        df = load_components()
        logger.info("✅  Loaded %d components", len(df))
    except FileNotFoundError as exc:
        logger.error("⚠️  %s", exc)
    yield


# ── App ──────────────────────────────────────────────────────────────────────

app = FastAPI(
    title="AUTORIG ML Recommendation API",
    version="1.0.0",
    description="Content-based PC component recommender using cosine similarity",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],          # tighten in production
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Request / Response models ────────────────────────────────────────────────

class RecommendRequest(BaseModel):
    budget: float = Field(..., gt=0, description="Maximum budget in INR")
    useCase: str = Field(
        ...,
        pattern=r"^(gaming|budget|workstation)$",
        description="Use-case: gaming | budget | workstation",
    )
    type: str | None = Field(
        None,
        description="Component category filter (CPU, GPU, RAM, etc.)",
    )

class RecommendationItem(BaseModel):
    id: int
    name: str
    type: str | None = None
    price: float
    recommendation_score: float

class RecommendResponse(BaseModel):
    recommendations: list[RecommendationItem]
    count: int
    elapsed_ms: float

class ClusterRequest(BaseModel):
    builds: list[dict[str, Any]]

class ClusterResponse(BaseModel):
    builds: list[dict[str, Any]]

class HealthResponse(BaseModel):
    status: str = "ok"
    service: str = "autorig-ml"
    version: str = "1.0.0"


# ── Routes ───────────────────────────────────────────────────────────────────

@app.get("/health", response_model=HealthResponse)
async def health():
    return HealthResponse()


@app.post("/recommend", response_model=RecommendResponse)
async def recommend(req: RecommendRequest):
    """Return top-10 recommendations for the given budget + use-case."""
    t0 = time.perf_counter()
    try:
        results = get_recommendations(
            budget=req.budget,
            use_case=req.useCase,
            component_type=req.type,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    elapsed = round((time.perf_counter() - t0) * 1000, 2)
    return RecommendResponse(
        recommendations=results,
        count=len(results),
        elapsed_ms=elapsed,
    )


@app.post("/cluster", response_model=ClusterResponse)
async def cluster(req: ClusterRequest):
    """Classify builds into budget / mid-range / high-end tiers."""
    return ClusterResponse(builds=cluster_builds(req.builds))


@app.post("/reload")
async def reload():
    """Force-refresh cached component data (call after DB re-export)."""
    try:
        df = reload_components()
        return {"status": "ok", "components_loaded": len(df)}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


# ── Entrypoint ───────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "ml.api:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info",
    )
