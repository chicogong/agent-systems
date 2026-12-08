"""Regression tests for the zero-dependency EPUB 3 builder."""

from __future__ import annotations

import tempfile
import unittest
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

from build_epub import build


class BuildEpubTests(unittest.TestCase):
    def test_epub_structure_valid_xhtml_and_deterministic(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            first = Path(tmp) / "one.epub"
            second = Path(tmp) / "two.epub"
            c1, f1 = build(first, ref="main")
            c2, f2 = build(second, ref="main")
            self.assertEqual((c1, f1), (c2, f2))
            self.assertGreaterEqual(c1, 70)
            self.assertGreaterEqual(f1, 40)
            self.assertEqual(first.read_bytes(), second.read_bytes())

            with zipfile.ZipFile(first) as zf:
                infos = zf.infolist()
                self.assertEqual(infos[0].filename, "mimetype")
                self.assertEqual(infos[0].compress_type, zipfile.ZIP_STORED)
                self.assertEqual(zf.read("mimetype"), b"application/epub+zip")

                names = set(zf.namelist())
                for required in (
                    "META-INF/container.xml",
                    "OEBPS/content.opf",
                    "OEBPS/nav.xhtml",
                    "OEBPS/toc.ncx",
                    "OEBPS/cover.xhtml",
                    "OEBPS/styles/book.css",
                    "OEBPS/images/cover.png",
                ):
                    self.assertIn(required, names)

                # Every XML/XHTML/OPF/NCX file inside the EPUB must be well-formed XML.
                xhtml_count = 0
                for name in sorted(names):
                    if name.endswith((".xml", ".opf", ".ncx", ".xhtml")):
                        root = ET.fromstring(zf.read(name))
                        if name.endswith(".xhtml"):
                            xhtml_count += 1
                            # Verify all internal relative chapter/image links resolve inside OEBPS.
                            base_dir = Path(name).parent
                            for elem in root.iter():
                                for attr in ("href", "src"):
                                    val = elem.attrib.get(attr)
                                    if not val or val.startswith(("#", "http://", "https://", "mailto:")):
                                        continue
                                    rel_path = val.split("#", 1)[0]
                                    if not rel_path:
                                        continue
                                    resolved = (base_dir / rel_path).as_posix()
                                    # Normalize .. segments
                                    parts: list[str] = []
                                    for seg in resolved.split("/"):
                                        if seg == "..":
                                            parts.pop()
                                        elif seg and seg != ".":
                                            parts.append(seg)
                                    norm = "/".join(parts)
                                    self.assertIn(norm, names, f"Broken EPUB internal link: {name} -> {val} ({norm})")

                self.assertGreaterEqual(xhtml_count, c1 + 2)


if __name__ == "__main__":
    unittest.main()
