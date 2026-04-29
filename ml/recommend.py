"""
recommend.py — CLI + File-Based interface to the recommendation engine
=======================================================================

Usage
-----
CLI mode:
    python ml/recommend.py --budget=80000 --useCase=gaming
    python ml/recommend.py --budget=50000 --useCase=budget --type=CPU

File-based mode:
    python ml/recommend.py --file

    Reads  ml/data/input.json  and writes  ml/data/output.json
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
import time
from pathlib import Path

# Ensure parent dir is on sys.path for relative imports
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from ml.engine import cluster_builds, get_recommendations

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(name)-20s | %(levelname)-5s | %(message)s",
    datefmt="%H:%M:%S",
    stream=sys.stdout,
)
logger = logging.getLogger("autorig.cli")

DATA_DIR = Path(__file__).resolve().parent / "data"
INPUT_FILE = DATA_DIR / "input.json"
OUTPUT_FILE = DATA_DIR / "output.json"


def run_recommendation(budget: float, use_case: str, comp_type: str | None = None):
    """Execute a single recommendation request and return the payload."""
    t0 = time.perf_counter()
    results = get_recommendations(
        budget=budget,
        use_case=use_case,
        component_type=comp_type,
    )
    elapsed = round((time.perf_counter() - t0) * 1000, 2)

    # Also cluster the results
    clustered = cluster_builds(results) if results else []

    return {
        "request": {
            "budget": budget,
            "useCase": use_case,
            "type": comp_type,
        },
        "recommendations": results,
        "clustered": clustered,
        "count": len(results),
        "elapsed_ms": elapsed,
    }


def cli_mode(args):
    """Handle CLI invocation."""
    payload = run_recommendation(args.budget, args.useCase, args.type)

    # Pretty-print to stdout
    print("\n" + "=" * 72)
    print(f"  AUTORIG Recommendations — {args.useCase.upper()} build ≤ ₹{args.budget:,.0f}")
    if args.type:
        print(f"  Component filter: {args.type}")
    print("=" * 72)

    for i, rec in enumerate(payload["recommendations"], 1):
        score_bar = "█" * int(rec["recommendation_score"] * 20)
        print(
            f"  {i:>2}. [{rec['type']:<12}] {rec['name']:<45} "
            f"₹{rec['price']:>10,.0f}   {rec['recommendation_score']:.4f} {score_bar}"
        )

    print(f"\n  {payload['count']} results in {payload['elapsed_ms']:.1f} ms\n")

    # Also write to output.json for convenience
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_FILE.write_text(json.dumps(payload, indent=2, ensure_ascii=False))
    logger.info("Output written to %s", OUTPUT_FILE)


def file_mode():
    """Handle file-based invocation: read input.json → write output.json."""
    if not INPUT_FILE.exists():
        logger.error("Input file not found: %s", INPUT_FILE)
        sys.exit(1)

    request = json.loads(INPUT_FILE.read_text())
    budget = request.get("budget", 100000)
    use_case = request.get("useCase", "gaming")
    comp_type = request.get("type")

    payload = run_recommendation(budget, use_case, comp_type)

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    OUTPUT_FILE.write_text(json.dumps(payload, indent=2, ensure_ascii=False))
    print(json.dumps(payload, indent=2, ensure_ascii=False))
    logger.info("Output written to %s", OUTPUT_FILE)


def main():
    parser = argparse.ArgumentParser(
        description="AUTORIG ML Recommendation Engine — CLI interface"
    )
    parser.add_argument(
        "--budget", type=float, help="Maximum budget in INR"
    )
    parser.add_argument(
        "--useCase",
        choices=["gaming", "budget", "workstation"],
        help="Use-case profile",
    )
    parser.add_argument(
        "--type",
        help="Component type filter (CPU, GPU, RAM, etc.)",
    )
    parser.add_argument(
        "--file",
        action="store_true",
        help="File mode: read ml/data/input.json → write ml/data/output.json",
    )
    args = parser.parse_args()

    if args.file:
        file_mode()
    elif args.budget and args.useCase:
        cli_mode(args)
    else:
        parser.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()
