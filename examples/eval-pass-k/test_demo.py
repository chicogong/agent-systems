"""Unit tests for the pass@k vs pass^k deterministic evaluation lab."""

import unittest

from demo import compute_pass_at_k, compute_pass_power_k, simulate_trials


class EvalPassKTests(unittest.TestCase):
    def test_pass_at_k_vs_pass_power_k_divergence(self) -> None:
        self.assertAlmostEqual(compute_pass_at_k(0.7, 5), 0.9976, places=4)
        self.assertAlmostEqual(compute_pass_power_k(0.7, 5), 0.1681, places=4)

    def test_prompt_only_fails_release_gate(self) -> None:
        res = simulate_trials("prompt_only", k=5)
        self.assertEqual(res["observed_pass_at_k"], 1.0)
        self.assertEqual(res["observed_pass_power_k"], 0.0)
        self.assertFalse(res["release_gate_passed"])

    def test_guardrails_improve_but_still_below_gate(self) -> None:
        res = simulate_trials("with_guardrails", k=5)
        self.assertGreater(res["theoretical_pass_power_k"], 0.5)
        self.assertFalse(res["release_gate_passed"])

    def test_workflow_plus_contract_passes_release_gate(self) -> None:
        res = simulate_trials("workflow_plus_contract", k=5)
        self.assertEqual(res["observed_pass_power_k"], 1.0)
        self.assertGreaterEqual(res["theoretical_pass_power_k"], 0.80)
        self.assertTrue(res["release_gate_passed"])


if __name__ == "__main__":
    unittest.main()
