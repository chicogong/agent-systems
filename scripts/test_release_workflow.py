"""Guard the release workflow against silent-green manifest PR sync failures."""

from __future__ import annotations

import re
import unittest
from pathlib import Path


WORKFLOW = Path(__file__).resolve().parents[1] / ".github" / "workflows" / "release.yml"
SYNC_STEP = re.compile(
    r"- name: Open PR to sync book/release-manifest\.json\n(?P<body>.*?)(?=\n      - name: |\Z)",
    re.S,
)


class ReleaseWorkflowTest(unittest.TestCase):
    def setUp(self) -> None:
        self.text = WORKFLOW.read_text(encoding="utf-8")
        match = SYNC_STEP.search(self.text)
        self.assertIsNotNone(match, "release.yml is missing the manifest sync PR step")
        self.sync_step = match.group("body")

    def test_sync_pr_failure_fails_the_release_job(self) -> None:
        self.assertNotIn("continue-on-error:", self.sync_step)
        self.assertIn("id: sync_pr", self.sync_step)
        self.assertIn("set -euo pipefail", self.sync_step)

    def test_sync_pr_allows_benign_noop_cases(self) -> None:
        self.assertIn("book/release-manifest.json already up to date.", self.sync_step)
        self.assertIn("gh pr list --head \"$BRANCH\" --base main --state open", self.sync_step)
        self.assertIn("Open PR already exists for ${BRANCH}", self.sync_step)
        self.assertIn("gh pr create", self.sync_step)

    def test_summary_reports_sync_pr_failure(self) -> None:
        self.assertIn("steps.sync_pr.outcome", self.text)
        self.assertIn("Failed to sync \\`book/release-manifest.json\\`", self.text)


if __name__ == "__main__":
    unittest.main()
