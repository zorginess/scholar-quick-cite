"""Check publishable files and reachable Git history without printing sensitive matches."""

from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
CHECKS = {
    "private key material": rb"-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----",
    "known service credential": (
        rb"(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|"
        rb"(?:sk|rk)_live_[A-Za-z0-9]{12,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[\w-]{34,})"
    ),
    "absolute personal path": rb"(?:^|[\s\"'=:(])/(?:Users|home)/[\w.-]+/|(?i:[A-Z]:[\\/]Users[\\/][\w.-]+[\\/])",
    "URL credentials": rb"(?i)https?://[^/\s:@]+:[^/\s@]+@",
}
PRIVATE_FILES = {".ds_store", "id_rsa", "id_ed25519", ".git-credentials"}
PRIVATE_SUFFIXES = {".pem", ".key", ".p12", ".pfx", ".crx", ".sqlite"}
NOREPLY = re.compile(rb"[^@\s]+@users\.noreply\.github\.com$", re.IGNORECASE)


def git(*args):
    return subprocess.check_output(("git", *args), cwd=ROOT)


def check_label(path):
    name = Path(path).name.lower()
    return name in PRIVATE_FILES or name.startswith(".env") or Path(name).suffix in PRIVATE_SUFFIXES


findings = set()


def scan(label, payload, filename=""):
    if check_label(filename):
        findings.add((label, "private or development filename"))
    for issue, pattern in CHECKS.items():
        if re.search(pattern, payload):
            findings.add((label, issue))


working_paths = set(git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split(b"\0")) - {b""}
for path in sorted(working_paths):
    name = path.decode()
    source = ROOT / name
    if source.is_symlink():
        scan(name, str(source.readlink()).encode(), name)
    elif source.is_file():
        scan(name, source.read_bytes(), name)

# Include deleted files in branch and tag history, plus commit and annotated tag metadata.
# Local tool checkpoints live under separate refs and are never part of the publication push.
history = git("rev-list", "--objects", "--branches", "--tags").splitlines()
commits = git("rev-list", "--branches", "--tags").splitlines()
tag_objects = git("for-each-ref", "refs/tags", "--format=%(objecttype) %(objectname)").splitlines()
for entry in history:
    parts = entry.split(b" ", 1)
    if len(parts) == 2 and git("cat-file", "-t", parts[0].decode()).strip() == b"blob":
        name = parts[1].decode()
        scan("history " + name, git("cat-file", "blob", parts[0].decode()), name)
for commit in commits:
    raw = git("cat-file", "commit", commit.decode())
    scan("commit " + commit[:7].decode(), raw)
    for identity in re.findall(rb"^(?:author|committer) [^\n]+ <([^>]+)> ", raw, re.MULTILINE):
        if not NOREPLY.fullmatch(identity):
            findings.add(("commit " + commit[:7].decode(), "non-no-reply identity needs explicit public verification"))
for tag in tag_objects:
    kind, object_id = tag.split()
    if kind == b"tag":
        raw = git("cat-file", "tag", object_id.decode())
        scan("tag object " + object_id[:7].decode(), raw)
        identity = re.search(rb"^tagger [^\n]+ <([^>]+)> ", raw, re.MULTILINE)
        if identity and not NOREPLY.fullmatch(identity[1]):
            findings.add(("tag object " + object_id[:7].decode(), "tagger email requires public verification"))

policy = (ROOT / "docs/privacy.md").read_text(encoding="utf-8").split("---\n", 2)[2]
if policy != (ROOT / "PRIVACY.md").read_text(encoding="utf-8"):
    findings.add(("docs/privacy.md", "published policy differs from the source"))

for label, reason in sorted(findings):
    print(f"{label}: {reason}")
if findings:
    raise SystemExit(1)
print(f"Pattern and identity checks passed for {len(working_paths)} publishable paths and {len(commits)} reachable commits.")
