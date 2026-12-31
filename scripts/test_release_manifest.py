import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from update_release_manifest import build_manifest, release_download_url, release_tag_url


class ReleaseManifestTest(unittest.TestCase):
    def test_build_manifest_all_formats(self) -> None:
        commit = "a" * 40
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            md_zip = root / "agent-systems-md.zip"
            epub = root / "agent-systems.epub"
            pdf = root / "agent-systems-public-preview.pdf"
            md_zip.write_bytes(b"zip-bytes")
            epub.write_bytes(b"epub-bytes")
            pdf.write_bytes(b"pdf-bytes")

            manifest, checksums = build_manifest(
                tag="v1.1.0",
                commit=commit,
                released_at="2026-12-30T08:00:00Z",
                markdown_path=md_zip,
                epub_path=epub,
                pdf_path=pdf,
            )

            self.assertEqual(manifest["releaseTag"], "v1.1.0")
            self.assertEqual(manifest["releaseUrl"], release_tag_url("chicogong/agent-systems", "v1.1.0"))
            self.assertEqual(manifest["sourceCommit"], commit)
            self.assertEqual(len(checksums), 3)

            for key, raw, fname in [
                ("markdown", b"zip-bytes", "agent-systems-md.zip"),
                ("epub", b"epub-bytes", "agent-systems.epub"),
                ("pdf", b"pdf-bytes", "agent-systems-public-preview.pdf"),
            ]:
                entry = manifest["formats"][key]
                self.assertEqual(entry["status"], "published")
                self.assertEqual(entry["bytes"], len(raw))
                self.assertEqual(entry["sha256"], hashlib.sha256(raw).hexdigest())
                self.assertEqual(entry["url"], release_download_url("chicogong/agent-systems", "v1.1.0", fname))

    def test_build_manifest_without_pdf_marks_local_only(self) -> None:
        commit = "b" * 40
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            md_zip = root / "agent-systems-md.zip"
            epub = root / "agent-systems.epub"
            md_zip.write_bytes(b"zip-bytes")
            epub.write_bytes(b"epub-bytes")

            manifest, checksums = build_manifest(
                tag="v1.1.1",
                commit=commit,
                markdown_path=md_zip,
                epub_path=epub,
                pdf_path=None,
            )

            self.assertEqual(manifest["formats"]["pdf"]["status"], "local-only")
            self.assertIsNone(manifest["formats"]["pdf"]["sha256"])
            self.assertIsNone(manifest["formats"]["pdf"]["url"])
            self.assertEqual(len(checksums), 2)

    def test_committed_manifest_schema(self) -> None:
        manifest_path = Path(__file__).resolve().parent.parent / "book" / "release-manifest.json"
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
        self.assertEqual(data["schemaVersion"], 1)
        self.assertEqual(set(data["formats"].keys()), {"markdown", "epub", "pdf"})


if __name__ == "__main__":
    unittest.main()
