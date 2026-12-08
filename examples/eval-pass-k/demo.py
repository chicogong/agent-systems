"""Deterministic pass@k vs pass^k multi-turn consistency evaluation lab."""

from __future__ import annotations

import argparse
import json


def compute_pass_at_k(p: float, k: int) -> float:
    return round(1.0 - (1.0 - p) ** k, 4)


def compute_pass_power_k(p: float, k: int) -> float:
    return round(p ** k, 4)


def simulate_trials(mode: str, k: int = 5) -> dict:
    """Simulate k independent runs of a 4-step Agent task under 3 engineering setups.

    Each run succeeds only if all 4 steps succeed without unrecovered drift.
    """
    if mode == "prompt_only":
        # Pure prompt, no schema validation or guardrail: ~91.5% per step -> ~70.1% end-to-end
        step_rates = [0.92, 0.91, 0.92, 0.91]
        # Deterministic 5-run outcome sequence illustrating intermittent drift
        outcomes = [True, False, True, True, False][:k]
    elif mode == "with_guardrails":
        # Schema validation + retry gate catches transient format errors: ~97% per step -> ~88.5%
        step_rates = [0.98, 0.97, 0.97, 0.97]
        outcomes = [True, True, True, False, True][:k]
    elif mode == "workflow_plus_contract":
        # Deterministic workflow + strict output contract: ~99% per step -> ~96.1%
        step_rates = [0.995, 0.99, 0.99, 0.99]
        outcomes = [True, True, True, True, True][:k]
    else:
        raise ValueError(f"Unknown mode: {mode}")

    p_end_to_end = 1.0
    for r in step_rates:
        p_end_to_end *= r
    p_end_to_end = round(p_end_to_end, 4)

    return {
        "mode": mode,
        "k": k,
        "step_success_rates": step_rates,
        "end_to_end_single_run_p": p_end_to_end,
        "theoretical_pass_at_k": compute_pass_at_k(p_end_to_end, k),
        "theoretical_pass_power_k": compute_pass_power_k(p_end_to_end, k),
        "observed_trials": [
            {"run": i + 1, "passed": ok} for i, ok in enumerate(outcomes)
        ],
        "observed_pass_at_k": 1.0 if any(outcomes) else 0.0,
        "observed_pass_power_k": 1.0 if all(outcomes) else 0.0,
        "release_gate_passed": all(outcomes) and compute_pass_power_k(p_end_to_end, k) >= 0.80,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--mode",
        choices=("prompt_only", "with_guardrails", "workflow_plus_contract"),
        default="prompt_only",
    )
    parser.add_argument("--k", type=int, default=5)
    args = parser.parse_args()
    print(json.dumps(simulate_trials(args.mode, args.k), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
