#!/usr/bin/env python3
"""Generate or update book/release-manifest.json and optional SHA256SUMS.txt."""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_REPO = "chicogong/agent-systems"
GITHUB_SCHEME = "https"
GITHUB_HOST = "github.com"
DEFAULT_OUTPUT = ROOT / "book" / "release-manifest.json"
DEFAULT_SCOPE_NOTE = "离线包覆盖 73 个主书单元 + 7 组可运行实验（14 篇前沿专栏见网页端）。"

FORMAT_SPECS = {
    "markdown": {
        "label": "Markdown / Obsidian 阅读包（ZIP）",
        "default_filename": "agent-systems-md.zip",
    },
    "epub": {
        "label": "EPUB 3 电子书",
        "default_filename": "agent-systems.epub",
    },
    "pdf": {
        "label": "PDF 电子预览校样（非印刷母版）",
        "default_filename": "agent-systems-public-preview.pdf",
    },
}

COMMIT_RE = re.compile(r"^[0-9a-f]{40}$")
TAG_RE = re.compile(r"^v[0-9A-Za-z._-]+$")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def release_tag_url(repo: str, tag: str) -> str:
    return f"{GITHUB_SCHEME}://{GITHUB_HOST}/{repo}/releases/tag/{tag}"


def release_download_url(repo: str, tag: str, filename: str) -> str:
    return f"{GITHUB_SCHEME}://{GITHUB_HOST}/{repo}/releases/download/{tag}/{filename}"


def build_manifest(
    *,
    tag: str,
    commit: str,
    repo: str = DEFAULT_REPO,
    released_at: str | None = None,
    markdown_path: Path | None = None,
    epub_path: Path | None = None,
    pdf_path: Path | None = None,
    scope_note: str = DEFAULT_SCOPE_NOTE,
) -> tuple[dict, list[tuple[str, str]]]:
    if not TAG_RE.match(tag):
        raise ValueError(f"Release tag must start with 'v' and use safe characters: {tag!r}")
    if not COMMIT_RE.match(commit):
        raise ValueError(f"Source commit must be a 40-character lowercase hex SHA: {commit!r}")
    if "/" not in repo:
        raise ValueError(f"Repository must be in 'owner/name' format: {repo!r}")

    timestamp = released_at or dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    provided = {
        "markdown": markdown_path,
        "epub": epub_path,
        "pdf": pdf_path,
    }
    formats: dict[str, dict] = {}
    checksums: list[tuple[str, str]] = []

    for key, spec in FORMAT_SPECS.items():
        artifact = provided[key]
        if artifact is None:
            formats[key] = {
                "status": "local-only",
                "label": spec["label"],
                "filename": spec["default_filename"],
                "url": None,
                "bytes": None,
                "sha256": None,
                "sourceCommit": None,
            }
            continue
        if not artifact.is_file():
            raise FileNotFoundError(f"Missing {key} artifact: {artifact}")
        size = artifact.stat().st_size
        if size <= 0:
            raise ValueError(f"Empty {key} artifact: {artifact}")
        digest = sha256_file(artifact)
        filename = artifact.name
        formats[key] = {
            "status": "published",
            "label": spec["label"],
            "filename": filename,
            "url": release_download_url(repo, tag, filename),
            "bytes": size,
            "sha256": digest,
            "sourceCommit": commit,
        }
        checksums.append((digest, filename))

    manifest = {
        "schemaVersion": 1,
        "repository": repo,
        "releaseTag": tag,
        "releaseUrl": release_tag_url(repo, tag),
        "releasedAt": timestamp,
        "sourceCommit": commit,
        "scopeNote": scope_note,
        "formats": formats,
    }
    return manifest, checksums


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", required=True, help="Release tag, e.g. v1.1.0")
    parser.add_argument("--commit", required=True, help="Full 40-char Git commit SHA")
    parser.add_argument("--repo", default=DEFAULT_REPO, help="GitHub owner/repo")
    parser.add_argument("--released-at", default=None, help="ISO-8601 UTC timestamp")
    parser.add_argument("--markdown", type=Path, default=None, help="Path to Markdown ZIP")
    parser.add_argument("--epub", type=Path, default=None, help="Path to EPUB 3 file")
    parser.add_argument("--pdf", type=Path, default=None, help="Path to public preview PDF")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT, help="Manifest JSON output path")
    parser.add_argument("--checksums", type=Path, default=None, help="Optional SHA256SUMS.txt output path")
    args = parser.parse_args()

    manifest, checksums = build_manifest(
        tag=args.tag,
        commit=args.commit,
        repo=args.repo,
        released_at=args.released_at,
        markdown_path=args.markdown,
        epub_path=args.epub,
        pdf_path=args.pdf,
    )

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if args.checksums is not None:
        args.checksums.parent.mkdir(parents=True, exist_ok=True)
        lines = [f"{digest}  {filename}" for digest, filename in checksums]
        args.checksums.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")

    print(f"Wrote release manifest for {args.tag} ({args.commit[:12]}) to {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
