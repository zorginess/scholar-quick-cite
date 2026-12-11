"""Create the unpacked-extension ZIP and its reproducible SHA-256 checksum."""

import argparse
import hashlib
import json
from pathlib import Path
import re
from zipfile import ZIP_STORED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[1]
FILES = (
    "LICENSE", "PRIVACY.md", "THIRD_PARTY_NOTICES.md",
    "about.html", "about.js", "assets/icon-128.png", "background.js", "citation-record.js", "citation-styles.js",
    "content.css", "content.js", "crossref-match.js", "manifest.json", "project-links.js",
    "title-entities.js", "zotero-save.html", "zotero-save.js", "zotero.js",
    "vendor/CC-BY-SA-3.0.txt", "vendor/CITEPROC-NOTICE.txt", "vendor/SHA256SUMS",
    "vendor/citeproc.js", "vendor/csl/apa.csl", "vendor/csl/chicago-author-date.csl",
    "vendor/csl/gost-r-7-0-5-2008-sqc.csl", "vendor/csl/harvard-cite-them-right.csl",
    "vendor/csl/locales-en-GB.xml", "vendor/csl/locales-en-US.xml", "vendor/csl/locales-ru-RU.xml",
    "vendor/csl/modern-language-association.csl",
)


def verify_vendor(files):
    manifest = files["vendor/SHA256SUMS"].decode("ascii")
    expected = dict(line.split("  ", 1)[::-1] for line in manifest.splitlines())
    actual = {
        path: hashlib.sha256(data).hexdigest()
        for path, data in files.items()
        if path.startswith("vendor/") and path != "vendor/SHA256SUMS"
    }
    if actual != expected:
        raise SystemExit("Vendor integrity check failed. Review provenance and SHA256SUMS.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=ROOT / "dist")
    output = parser.parse_args().output_dir
    files = {path: (ROOT / path).read_bytes() for path in FILES}
    verify_vendor(files)
    version = json.loads(files["manifest.json"])["version"]
    if not re.fullmatch(r"\d+(?:\.\d+){1,3}", version):
        raise SystemExit("Unexpected extension version.")

    output.mkdir(parents=True, exist_ok=True)
    archive = output / f"scholar-quick-cite-{version}.zip"
    with ZipFile(archive, "w") as bundle:
        for path, data in sorted(files.items()):
            entry = ZipInfo(path)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            entry.compress_type = ZIP_STORED
            bundle.writestr(entry, data)
    checksum = hashlib.sha256(archive.read_bytes()).hexdigest()
    archive.with_suffix(".zip.sha256").write_bytes(f"{checksum}  {archive.name}\n".encode("ascii"))
    print(archive)
    print(checksum)


if __name__ == "__main__":
    main()
