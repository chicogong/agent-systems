"""Build a deterministic, zero-dependency EPUB 3 ebook from the book manifest.

Reads the canonical book/manifest.txt and embedded figure PNG previews,
converting the guide's Markdown subset into clean XHTML chapters suitable for
Apple Books, Kindle, WeRead, Calibre, and mobile/e-ink readers.
"""

from __future__ import annotations

import argparse
import html
import os
import re
import subprocess
import tempfile
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit


ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "book" / "manifest.txt"
COVER_IMAGE = ROOT / "book" / "assets" / "cover-preview.png"
DEFAULT_OUTPUT = ROOT / "output" / "epub" / "agent-systems.epub"
REPOSITORY_BASE = "https://github.com/chicogong/agent-systems"
READER_BASE = "https://books.aimake.cc"
BOOK_UUID = "urn:uuid:7c9e6679-7425-40de-944b-e07fc1f90ae7"

TOKEN = re.compile(
    r"(\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*|(?<!\*)\*[^*\n]+\*(?!\*)|<br\s*/?>)",
    re.IGNORECASE,
)
LINK = re.compile(r"^\[([^\]]+)\]\(([^)]+)\)$")
IMAGE = re.compile(r"^!\[([^\]]*)\]\(([^)]+)\)$")
HEADING = re.compile(r"^(#{1,4})\s+(.+)$")
LIST_ITEM = re.compile(r"^(?P<indent>\s*)(?:(?P<bullet>[-*])|(?P<number>\d+)\.)\s+(?P<content>.+)$")
ALERT_HEADER = re.compile(r"^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$", re.IGNORECASE)

ALERT_STYLES = {
    "NOTE": ("提示", "note"),
    "TIP": ("心智模型", "tip"),
    "IMPORTANT": ("重点", "important"),
    "WARNING": ("注意", "warning"),
    "CAUTION": ("警示", "caution"),
}

BOOK_CSS = """\
body {
  font-family: "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif;
  line-height: 1.75;
  color: #1e3140;
  margin: 0;
  padding: 0 0.4em;
}
h1, h2, h3, h4 {
  color: #174a3d;
  line-height: 1.35;
  page-break-after: avoid;
}
h1 { font-size: 1.55em; margin: 0.4em 0 0.8em; border-bottom: 1px solid #d8e2ec; padding-bottom: 0.3em; }
h2 { font-size: 1.25em; margin: 1.3em 0 0.5em; }
h3 { font-size: 1.08em; margin: 1.1em 0 0.4em; }
p { margin: 0.65em 0; text-align: left; }
a { color: #2563a6; text-decoration: none; }
code {
  font-family: "JetBrains Mono", "SFMono-Regular", Consolas, monospace;
  font-size: 0.88em;
  color: #6b40a0;
  background-color: #f4f6fa;
  padding: 0.1em 0.28em;
  border-radius: 3px;
}
pre {
  background-color: #f2f6fb;
  border-left: 3px solid #5b8ec3;
  padding: 0.75em 0.85em;
  overflow-x: auto;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 0.84em;
  line-height: 1.55;
  margin: 0.85em 0;
}
pre code {
  background: transparent;
  color: #1e3140;
  padding: 0;
}
figure {
  margin: 1em 0;
  text-align: center;
  page-break-inside: avoid;
}
figure img {
  max-width: 100%;
  height: auto;
}
figcaption {
  font-size: 0.85em;
  color: #55736a;
  margin-top: 0.35em;
}
table {
  width: 100%;
  border-collapse: collapse;
  margin: 0.9em 0;
  font-size: 0.9em;
}
th, td {
  border: 1px solid #dce6f0;
  padding: 0.45em 0.55em;
  text-align: left;
  vertical-align: top;
}
th {
  background-color: #f0f6fc;
  color: #174a3d;
  font-weight: 600;
}
blockquote {
  margin: 0.85em 0;
  padding: 0.55em 0.85em;
  border-left: 3px solid #9ab4c7;
  background-color: #f8fafc;
  color: #3b5263;
}
.callout {
  margin: 0.9em 0;
  padding: 0.65em 0.9em;
  border-left: 3.5px solid #2563a6;
  background-color: #f0f6fc;
  border-radius: 0 4px 4px 0;
  page-break-inside: avoid;
}
.callout-title { font-weight: 700; margin: 0 0 0.35em; }
.callout-tip { border-left-color: #1e7a57; background-color: #eef9f4; }
.callout-tip .callout-title { color: #1e7a57; }
.callout-note .callout-title { color: #2563a6; }
.callout-important { border-left-color: #6b40a0; background-color: #f6f2fc; }
.callout-important .callout-title { color: #6b40a0; }
.callout-warning { border-left-color: #b45309; background-color: #fffbeb; }
.callout-warning .callout-title { color: #b45309; }
.callout-caution { border-left-color: #b91c1c; background-color: #fef2f2; }
.callout-caution .callout-title { color: #b91c1c; }
ul, ol { margin: 0.55em 0 0.75em 1.3em; padding: 0; }
li { margin: 0.3em 0; }
hr { border: 0; border-top: 1px solid #d8e2ec; margin: 1.2em 0; }
.cover-page { text-align: center; padding-top: 1em; }
.cover-page img { max-width: 92%; max-height: 88vh; height: auto; }
.part-page { text-align: center; padding-top: 25%; }
.part-page h1 { border-bottom: 0; font-size: 1.8em; }
.part-subtitle { color: #55736a; font-size: 0.95em; }
"""


def manifest_entries() -> list[tuple[str, str | Path]]:
    entries: list[tuple[str, str | Path]] = []
    seen: set[Path] = set()
    for raw in MANIFEST.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("@part "):
            entries.append(("part", line[6:].strip()))
            continue
        kind = "chapter"
        if line.startswith("@front "):
            kind, line = "front", line[7:].strip()
        elif line.startswith("@back "):
            kind, line = "back", line[6:].strip()
        path = (ROOT / line).resolve()
        if not path.is_relative_to(ROOT) or not path.is_file() or path.suffix != ".md":
            raise ValueError(f"Invalid manifest entry: {line}")
        if path in seen:
            raise ValueError(f"Duplicate manifest entry: {line}")
        seen.add(path)
        entries.append((kind, path))
    if not seen:
        raise ValueError("Book manifest is empty")
    return entries


def repository_blob_base(ref: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*", ref) or ".." in ref:
        raise ValueError("Repository ref must be a clean tag or commit")
    return f"{REPOSITORY_BASE}/blob/{quote(ref, safe='')}/"


def plain_title(markdown: str, fallback: str) -> str:
    match = re.search(r"^#\s+(.+)$", markdown, re.MULTILINE)
    if not match:
        return fallback
    raw = match.group(1).strip()
    raw = re.sub(r"`([^`]+)`", r"\1", raw)
    raw = re.sub(r"\*\*([^*]+)\*\*", r"\1", raw)
    return raw


def slugify_heading(text: str, used: set[str]) -> str:
    base = re.sub(r"[`*_~<>\"'&]", "", text).strip().lower()
    base = re.sub(r"\s+", "-", base)
    base = re.sub(r"[^\w\u4e00-\u9fff-]", "", base) or "sec"
    candidate = f"h-{base}"
    idx = 2
    while candidate in used:
        candidate = f"h-{base}-{idx}"
        idx += 1
    used.add(candidate)
    return candidate


def render_inline(
    text: str,
    current_path: Path,
    chapter_hrefs: dict[Path, str],
    ref: str,
) -> str:
    out: list[str] = []
    for part in TOKEN.split(text):
        if not part:
            continue
        link_match = LINK.match(part)
        if link_match:
            label, href = link_match.groups()
            rendered_label = render_inline(label, current_path, chapter_hrefs, ref)
            resolved_href = resolve_href(href, current_path, chapter_hrefs, ref)
            if resolved_href:
                out.append(f'<a href="{html.escape(resolved_href, quote=True)}">{rendered_label}</a>')
            else:
                out.append(rendered_label)
        elif part.startswith("`") and part.endswith("`") and len(part) >= 2:
            out.append(f"<code>{html.escape(part[1:-1])}</code>")
        elif part.startswith("**") and part.endswith("**") and len(part) >= 4:
            out.append(f"<strong>{render_inline(part[2:-2], current_path, chapter_hrefs, ref)}</strong>")
        elif part.startswith("*") and part.endswith("*") and len(part) >= 2:
            out.append(f"<em>{render_inline(part[1:-1], current_path, chapter_hrefs, ref)}</em>")
        elif re.fullmatch(r"<br\s*/?>", part, re.IGNORECASE):
            out.append("<br/>")
        else:
            out.append(html.escape(part))
    return "".join(out)


def resolve_href(
    href: str,
    current_path: Path,
    chapter_hrefs: dict[Path, str],
    ref: str,
) -> str | None:
    if href.startswith("#") or href.startswith("mailto:"):
        return href
    parsed = urlsplit(href)
    if parsed.scheme in {"http", "https"}:
        return href
    if parsed.scheme:
        return None
    local_part = unquote(parsed.path)
    if not local_part:
        return href
    target = (current_path.parent / local_part).resolve()
    if not target.is_relative_to(ROOT):
        return None
    if target in chapter_hrefs:
        return chapter_hrefs[target]
    rel = target.relative_to(ROOT).as_posix()
    if re.fullmatch(r"figures/[^/]+/(?:scene\.excalidraw|preview\.png)", rel):
        return None
    if target.exists():
        suffix = f"#{quote(parsed.fragment, safe='-')}" if parsed.fragment else ""
        return repository_blob_base(ref) + quote(rel, safe="/") + suffix
    return None


def markdown_to_xhtml_body(
    path: Path,
    chapter_hrefs: dict[Path, str],
    figures_used: dict[str, Path],
    ref: str,
) -> str:
    lines = path.read_text(encoding="utf-8").splitlines()
    blocks: list[str] = []
    paragraph: list[str] = []
    used_ids: set[str] = set()

    def flush_paragraph() -> None:
        if paragraph:
            joined = " ".join(paragraph)
            blocks.append(f"<p>{render_inline(joined, path, chapter_hrefs, ref)}</p>")
            paragraph.clear()

    i = 0
    while i < len(lines):
        raw = lines[i]
        line = raw.strip()
        # Strip private figure-source navigation links (keep text-version link if present)
        line = re.sub(
            r"\[[^\]]+\]\([^)]*/figures/[^/]+/(?:scene\.excalidraw|preview\.png)\)",
            "",
            line,
        )
        line = re.sub(r"^(?:\s*·\s*)+|(?:\s*·\s*)+$", "", line).strip()
        line = re.sub(r"(?:\s*·\s*){2,}", " · ", line)

        if line.startswith("[返回") or line.startswith("[图源]("):
            flush_paragraph()
            i += 1
            continue
        if not line:
            flush_paragraph()
            i += 1
            continue
        if re.fullmatch(r"-{3,}|\*{3,}", line):
            flush_paragraph()
            blocks.append("<hr/>")
            i += 1
            continue

        heading = HEADING.match(line)
        if heading:
            flush_paragraph()
            hashes, content = heading.groups()
            level = len(hashes)
            hid = slugify_heading(content, used_ids)
            blocks.append(f'<h{level} id="{hid}">{render_inline(content, path, chapter_hrefs, ref)}</h{level}>')
            i += 1
            continue

        image = IMAGE.match(line)
        if image:
            flush_paragraph()
            alt, dest = image.groups()
            target = (path.parent / unquote(dest)).resolve()
            if target.suffix == ".svg":
                target = target.with_name("preview.png")
            if not target.is_file():
                raise FileNotFoundError(f"EPUB figure missing: {target}")
            slug = target.parent.name
            figures_used[slug] = target
            img_href = f"../images/figures/{slug}.png"
            blocks.append(
                "<figure>"
                f'<img src="{img_href}" alt="{html.escape(alt, quote=True)}"/>'
                f"<figcaption>{html.escape(alt)}</figcaption>"
                "</figure>"
            )
            i += 1
            continue

        if line.startswith("```"):
            flush_paragraph()
            i += 1
            code_lines: list[str] = []
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            blocks.append(f"<pre><code>{html.escape(chr(10).join(code_lines))}</code></pre>")
            i += 1
            continue

        if line.startswith("|"):
            flush_paragraph()
            table_lines: list[str] = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                table_lines.append(lines[i].strip())
                i += 1
            rows = [[cell.strip() for cell in r.strip("|").split("|")] for r in table_lines]
            if len(rows) >= 3:
                thead = "".join(f"<th>{render_inline(c, path, chapter_hrefs, ref)}</th>" for c in rows[0])
                tbody_rows = []
                for r in rows[2:]:
                    tds = "".join(f"<td>{render_inline(c, path, chapter_hrefs, ref)}</td>" for c in r)
                    tbody_rows.append(f"<tr>{tds}</tr>")
                blocks.append(f"<table><thead><tr>{thead}</tr></thead><tbody>{''.join(tbody_rows)}</tbody></table>")
            else:
                blocks.append(f"<p>{render_inline(' '.join(table_lines), path, chapter_hrefs, ref)}</p>")
            continue

        if line.startswith(">"):
            flush_paragraph()
            quote_lines: list[str] = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                q = lines[i].strip()[1:]
                if q.startswith(" "):
                    q = q[1:]
                quote_lines.append(q)
                i += 1
            alert = ALERT_HEADER.match(quote_lines[0].strip()) if quote_lines else None
            if alert:
                kind, custom_title = alert.groups()
                default_label, css_mod = ALERT_STYLES[kind.upper()]
                title_text = custom_title.strip() or default_label
                inner: list[str] = [f'<p class="callout-title">{render_inline(title_text, path, chapter_hrefs, ref)}</p>']
                list_items: list[str] = []
                for qline in quote_lines[1:]:
                    qs = qline.strip()
                    if not qs:
                        continue
                    lm = LIST_ITEM.match(qs)
                    if lm:
                        list_items.append(f"<li>{render_inline(lm.group('content'), path, chapter_hrefs, ref)}</li>")
                    else:
                        if list_items:
                            inner.append(f"<ul>{''.join(list_items)}</ul>")
                            list_items.clear()
                        inner.append(f"<p>{render_inline(qs, path, chapter_hrefs, ref)}</p>")
                if list_items:
                    inner.append(f"<ul>{''.join(list_items)}</ul>")
                blocks.append(f'<div class="callout callout-{css_mod}">{"".join(inner)}</div>')
            else:
                inner_p = "".join(
                    f"<p>{render_inline(q.strip(), path, chapter_hrefs, ref)}</p>"
                    for q in quote_lines
                    if q.strip()
                )
                blocks.append(f"<blockquote>{inner_p}</blockquote>")
            continue

        lm = LIST_ITEM.match(raw)
        if lm:
            flush_paragraph()
            tag = "ol" if lm.group("number") else "ul"
            items_html: list[str] = []
            while i < len(lines):
                cur = LIST_ITEM.match(lines[i])
                if not cur:
                    break
                cur_tag = "ol" if cur.group("number") else "ul"
                if cur_tag != tag and len(cur.group("indent")) == 0:
                    break
                items_html.append(f"<li>{render_inline(cur.group('content'), path, chapter_hrefs, ref)}</li>")
                i += 1
            blocks.append(f"<{tag}>{''.join(items_html)}</{tag}>")
            continue

        paragraph.append(line)
        i += 1

    flush_paragraph()
    return "\n".join(blocks)


def wrap_xhtml(title: str, body: str, css_href: str) -> str:
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<!DOCTYPE html>\n'
        '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN" lang="zh-CN">\n'
        "<head>\n"
        f"  <title>{html.escape(title)}</title>\n"
        f'  <link rel="stylesheet" type="text/css" href="{css_href}"/>\n'
        "</head>\n"
        "<body>\n"
        f"{body}\n"
        "</body>\n"
        "</html>\n"
    )


def git_commit_ref() -> str:
    try:
        return subprocess.run(
            ["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, text=True, check=True
        ).stdout.strip()
    except Exception:
        return "main"


def build(output: Path, ref: str = "main", modified_iso: str | None = None) -> tuple[int, int]:
    repository_blob_base(ref)
    entries = manifest_entries()
    if not COVER_IMAGE.is_file():
        raise FileNotFoundError(f"Cover preview missing: {COVER_IMAGE}")

    chapter_paths = [val for kind, val in entries if kind != "part"]
    chapter_hrefs: dict[Path, str] = {
        path: f"ch{idx:03d}.xhtml" for idx, path in enumerate(chapter_paths, 1)
    }

    figures_used: dict[str, Path] = {}
    spine_items: list[tuple[str, str, str]] = []  # (id, href, title)
    nav_groups: list[tuple[str, str | None, list[tuple[str, str]]]] = []
    current_group_items: list[tuple[str, str]] = []
    nav_groups.append(("卷首与导读", None, current_group_items))

    files: dict[str, bytes] = {}
    files["META-INF/container.xml"] = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n'
        "  <rootfiles>\n"
        '    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>\n'
        "  </rootfiles>\n"
        "</container>\n"
    ).encode("utf-8")
    files["OEBPS/styles/book.css"] = BOOK_CSS.encode("utf-8")
    files["OEBPS/images/cover.png"] = COVER_IMAGE.read_bytes()

    cover_body = (
        '<div class="cover-page">'
        '<img src="images/cover.png" alt="图解 Agent 系统封面"/>'
        "</div>"
    )
    files["OEBPS/cover.xhtml"] = wrap_xhtml("封面 · 图解 Agent 系统", cover_body, "styles/book.css").encode("utf-8")
    spine_items.append(("cover", "cover.xhtml", "封面"))

    part_idx = 0
    back_started = False
    for kind, value in entries:
        if kind == "part":
            part_idx += 1
            part_title = str(value)
            pid = f"part{part_idx:02d}"
            phref = f"chapters/{pid}.xhtml"
            part_body = (
                '<div class="part-page">'
                f"<h1>{html.escape(part_title)}</h1>"
                '<p class="part-subtitle">图解建立理解 · 案例连接应用 · 源码核对实现</p>'
                "</div>"
            )
            files[f"OEBPS/{phref}"] = wrap_xhtml(part_title, part_body, "../styles/book.css").encode("utf-8")
            spine_items.append((pid, phref, part_title))
            current_group_items = []
            nav_groups.append((part_title, phref, current_group_items))
        else:
            assert isinstance(value, Path)
            if kind == "back" and not back_started:
                back_started = True
                current_group_items = []
                nav_groups.append(("卷末", None, current_group_items))
            fname = chapter_hrefs[value]
            cid = fname.removesuffix(".xhtml")
            chref = f"chapters/{fname}"
            raw_md = value.read_text(encoding="utf-8")
            title = plain_title(raw_md, value.stem)
            body = markdown_to_xhtml_body(value, chapter_hrefs, figures_used, ref)
            files[f"OEBPS/{chref}"] = wrap_xhtml(title, body, "../styles/book.css").encode("utf-8")
            spine_items.append((cid, chref, title))
            current_group_items.append((title, chref))

    for slug, fig_path in sorted(figures_used.items()):
        files[f"OEBPS/images/figures/{slug}.png"] = fig_path.read_bytes()

    # EPUB 3 nav.xhtml
    nav_lis: list[str] = []
    for gtitle, ghref, gitems in nav_groups:
        if not gitems and not ghref:
            continue
        sub = "".join(f'<li><a href="{html.escape(h, quote=True)}">{html.escape(t)}</a></li>' for t, h in gitems)
        sub_ol = f"<ol>{sub}</ol>" if sub else ""
        if ghref:
            nav_lis.append(f'<li><a href="{html.escape(ghref, quote=True)}">{html.escape(gtitle)}</a>{sub_ol}</li>')
        else:
            nav_lis.append(f"<li><span>{html.escape(gtitle)}</span>{sub_ol}</li>")
    nav_body = (
        '<nav epub:type="toc" id="toc">\n'
        "  <h1>目录</h1>\n"
        f"  <ol>{''.join(nav_lis)}</ol>\n"
        "</nav>"
    )
    files["OEBPS/nav.xhtml"] = wrap_xhtml("目录 · 图解 Agent 系统", nav_body, "styles/book.css").encode("utf-8")

    # EPUB 2 toc.ncx fallback
    ncx_points: list[str] = []
    play_order = 1
    for cid, href, title in spine_items:
        ncx_points.append(
            f'    <navPoint id="np-{play_order}" playOrder="{play_order}">'
            f"<navLabel><text>{html.escape(title)}</text></navLabel>"
            f'<content src="{html.escape(href, quote=True)}"/>'
            "</navPoint>"
        )
        play_order += 1
    files["OEBPS/toc.ncx"] = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">\n'
        "  <head>\n"
        f'    <meta name="dtb:uid" content="{BOOK_UUID}"/>\n'
        '    <meta name="dtb:depth" content="1"/>\n'
        '    <meta name="dtb:totalPageCount" content="0"/>\n'
        '    <meta name="dtb:maxPageNumber" content="0"/>\n'
        "  </head>\n"
        "  <docTitle><text>图解 Agent 系统</text></docTitle>\n"
        "  <navMap>\n"
        + "\n".join(ncx_points)
        + "\n  </navMap>\n</ncx>\n"
    ).encode("utf-8")

    # OEBPS/content.opf
    modified = modified_iso or "2026-12-08T00:00:00Z"
    manifest_xml = [
        '    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
        '    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
        '    <item id="css" href="styles/book.css" media-type="text/css"/>',
        '    <item id="cover-image" href="images/cover.png" media-type="image/png" properties="cover-image"/>',
    ]
    for cid, href, _ in spine_items:
        manifest_xml.append(f'    <item id="{cid}" href="{html.escape(href, quote=True)}" media-type="application/xhtml+xml"/>')
    for slug in sorted(figures_used):
        safe_id = re.sub(r"[^a-zA-Z0-9_-]", "_", slug)
        manifest_xml.append(f'    <item id="fig-{safe_id}" href="images/figures/{slug}.png" media-type="image/png"/>')
    spine_xml = [f'    <itemref idref="{cid}"/>' for cid, _, _ in spine_items]
    files["OEBPS/content.opf"] = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="zh-CN">\n'
        '  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n'
        f'    <dc:identifier id="bookid">{BOOK_UUID}</dc:identifier>\n'
        "    <dc:title>图解 Agent 系统：从运行机制到开源实现</dc:title>\n"
        "    <dc:creator>chicogong</dc:creator>\n"
        "    <dc:language>zh-CN</dc:language>\n"
        f"    <dc:source>{READER_BASE}/</dc:source>\n"
        "    <dc:rights>CC BY 4.0 (content and diagrams); MIT (code)</dc:rights>\n"
        f'    <meta property="dcterms:modified">{modified}</meta>\n'
        '    <meta name="cover" content="cover-image"/>\n'
        "  </metadata>\n"
        "  <manifest>\n"
        + "\n".join(manifest_xml)
        + "\n  </manifest>\n"
        '  <spine toc="ncx">\n'
        + "\n".join(spine_xml)
        + "\n  </spine>\n"
        "</package>\n"
    ).encode("utf-8")

    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=output.parent, suffix=".epub", delete=False) as tmp:
        tmp_path = Path(tmp.name)
    try:
        with zipfile.ZipFile(tmp_path, "w") as archive:
            # EPUB spec: mimetype MUST be first and stored uncompressed with no extra fields.
            mt_info = zipfile.ZipInfo("mimetype", (1980, 1, 1, 0, 0, 0))
            mt_info.compress_type = zipfile.ZIP_STORED
            archive.writestr(mt_info, b"application/epub+zip")
            for name in sorted(files):
                info = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o644 << 16
                archive.writestr(info, files[name])
        os.replace(tmp_path, output)
    finally:
        tmp_path.unlink(missing_ok=True)

    return len(chapter_paths), len(figures_used)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--ref", default="main", help="Repository tag or commit for externalized repo links")
    args = parser.parse_args()
    chapters, figs = build(args.output.resolve(), ref=args.ref)
    print(f"Built EPUB 3: {args.output} ({chapters} chapters, {figs} embedded figures)")
