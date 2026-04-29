"""
engine.py — Content-Based PC Component Recommendation Engine
=============================================================

Core ML module providing:
  • normalize()          – Min-Max scaling with optional feature inversion
  • cosine_similarity()  – Vectorised similarity against an ideal vector
  • get_recommendations()– Full recommendation pipeline
  • cluster_builds()     – Rule-based build clustering

All heavy lifting uses NumPy vectorisation (no Python loops over rows).
"""

from __future__ import annotations

import json
import logging
import time
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

import numpy as np
import pandas as pd

# ── Logging ──────────────────────────────────────────────────────────────────

logger = logging.getLogger("autorig.ml")

# ── Types ────────────────────────────────────────────────────────────────────

UseCase = Literal["gaming", "budget", "workstation"]
ComponentType = Literal["CPU", "GPU", "Motherboard", "RAM", "Storage", "PSU", "Case"]

# ── Constants ────────────────────────────────────────────────────────────────

DATA_DIR = Path(__file__).resolve().parent / "data"
COMPONENTS_FILE = DATA_DIR / "components.json"

FEATURE_COLS = ["price", "performance_score", "power_usage_watts"]

# Ideal vectors per use-case  (features: price, perf, power)
# Values represent the *desired* characteristics on a 0-1 normalised scale.
# Price & power are *inverted* later (lower-is-better), so:
#   - high value = CHEAP / LOW POWER   in the inverted space
#   - low value  = EXPENSIVE / HIGH POWER
IDEAL_VECTORS: dict[str, list[float]] = {
    "gaming": [0.5, 1.0, 0.5],        # high perf, medium price, medium power
    "budget": [1.0, 0.5, 0.8],        # lowest price, medium perf, low power
    "workstation": [0.5, 1.0, 0.3],   # very high perf, high power OK, medium price
}

TOP_N = 10


# ── Data Loading ─────────────────────────────────────────────────────────────

@lru_cache(maxsize=1)
def _load_dataframe(path: str | None = None) -> pd.DataFrame:
    """Load and validate the component data (cached)."""
    src = Path(path) if path else COMPONENTS_FILE
    if not src.exists():
        raise FileNotFoundError(
            f"Component data not found at {src}. "
            "Run  `node ml/export_components.js`  first."
        )
    df = pd.read_json(src)
    missing = [c for c in ["id", "name", "type"] + FEATURE_COLS if c not in df.columns]
    if missing:
        raise ValueError(f"Missing required columns: {missing}")
    logger.info("Loaded %d components from %s", len(df), src)
    return df


def load_components(path: str | None = None) -> pd.DataFrame:
    """Public accessor — returns a *copy* so callers can mutate safely."""
    return _load_dataframe(path).copy()


def reload_components(path: str | None = None) -> pd.DataFrame:
    """Force-refresh the cache (e.g. after DB re-export)."""
    _load_dataframe.cache_clear()
    return load_components(path)


# ── Feature Engineering ──────────────────────────────────────────────────────

def normalize(
    df: pd.DataFrame,
    columns: list[str] | None = None,
    invert: list[str] | None = None,
) -> pd.DataFrame:
    """
    Apply Min-Max normalisation to *columns*.

    Parameters
    ----------
    df : DataFrame   – must contain the requested numeric columns.
    columns : list   – column names to normalise (default: FEATURE_COLS).
    invert : list    – columns where *lower is better*; after scaling the
                       values are flipped (1 − x) so that lower raw values
                       map to *higher* normalised values.

    Returns
    -------
    DataFrame with `{col}_norm` columns appended.
    """
    columns = columns or FEATURE_COLS
    invert = set(invert or ["price", "power_usage_watts"])

    result = df.copy()
    for col in columns:
        vals = result[col].astype(np.float64)
        col_min, col_max = vals.min(), vals.max()
        rng = col_max - col_min
        norm_col = f"{col}_norm"
        if rng == 0:
            result[norm_col] = 0.5          # all identical → neutral
        else:
            result[norm_col] = (vals - col_min) / rng
        if col in invert:
            result[norm_col] = 1.0 - result[norm_col]

    return result


# ── Similarity ───────────────────────────────────────────────────────────────

def cosine_similarity(matrix: np.ndarray, ideal: np.ndarray) -> np.ndarray:
    """
    Compute cosine similarity between each row of *matrix* and *ideal*.

    Parameters
    ----------
    matrix : (N, D) array of normalised feature vectors.
    ideal  : (D,)  ideal vector for the use-case.

    Returns
    -------
    (N,) array of similarity scores in [0, 1].
    """
    # Avoid sklearn import overhead — pure NumPy is faster here.
    ideal = ideal.reshape(1, -1)
    dot = (matrix * ideal).sum(axis=1)
    norm_m = np.linalg.norm(matrix, axis=1)
    norm_i = np.linalg.norm(ideal)
    denom = norm_m * norm_i
    # Guard against zero vectors
    denom = np.where(denom == 0, 1e-10, denom)
    return dot / denom


# ── Recommendation Pipeline ─────────────────────────────────────────────────

def get_recommendations(
    budget: float,
    use_case: UseCase,
    component_type: str | None = None,
    top_n: int = TOP_N,
    data_path: str | None = None,
) -> list[dict[str, Any]]:
    """
    Return top-N component recommendations.

    Steps
    -----
    1. Load component data
    2. Filter by budget and (optionally) component type
    3. Normalise features (with price & power inversion)
    4. Build ideal vector for the given use-case
    5. Compute cosine similarity
    6. Rank and return top-N results

    Parameters
    ----------
    budget         : Maximum price (INR).
    use_case       : "gaming" | "budget" | "workstation".
    component_type : If given, filter to this component category.
    top_n          : Number of results to return.
    data_path      : Override path to components JSON.

    Returns
    -------
    List of dicts: {id, name, type, price, recommendation_score}
    """
    t0 = time.perf_counter()

    # 1 — Load
    df = load_components(data_path)

    # 2 — Filter
    mask = df["price"] <= budget
    if component_type:
        mask &= df["type"].str.lower() == component_type.lower()
    df = df.loc[mask].reset_index(drop=True)

    if df.empty:
        logger.warning(
            "No components found for budget=%.0f, type=%s", budget, component_type
        )
        return []

    # 3 — Normalise
    df = normalize(df, FEATURE_COLS, invert=["price", "power_usage_watts"])

    # 4 — Ideal vector
    uc = use_case.lower()
    if uc not in IDEAL_VECTORS:
        raise ValueError(f"Unknown use_case '{use_case}'. Choose from: {list(IDEAL_VECTORS)}")
    ideal = np.array(IDEAL_VECTORS[uc], dtype=np.float64)

    # 5 — Similarity
    norm_cols = [f"{c}_norm" for c in FEATURE_COLS]
    feature_matrix = df[norm_cols].values.astype(np.float64)
    scores = cosine_similarity(feature_matrix, ideal)
    df["recommendation_score"] = np.round(scores, 4)

    # 6 — Rank
    top = df.nlargest(top_n, "recommendation_score")

    elapsed_ms = (time.perf_counter() - t0) * 1000
    logger.info(
        "Recommendations: budget=%.0f use_case=%s type=%s → %d results in %.1f ms",
        budget, use_case, component_type, len(top), elapsed_ms,
    )

    return top[["id", "name", "type", "price", "recommendation_score"]].to_dict(
        orient="records"
    )


# ── Clustering ───────────────────────────────────────────────────────────────

def cluster_builds(builds: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """
    Classify builds into price tiers.

    Rules
    -----
    price < 50 000         → "budget"
    50 000 ≤ price ≤ 120 000 → "mid-range"
    price > 120 000        → "high-end"

    Parameters
    ----------
    builds : list of dicts, each must have a numeric "price" key.

    Returns
    -------
    Same list of dicts with an added "cluster" key.
    """
    if not builds:
        return []

    # Vectorised via pandas for speed
    df = pd.DataFrame(builds)
    conditions = [
        df["price"] < 50_000,
        df["price"] <= 120_000,
        df["price"] > 120_000,
    ]
    choices = ["budget", "mid-range", "high-end"]
    df["cluster"] = np.select(conditions, choices, default="mid-range")
    return df.to_dict(orient="records")
