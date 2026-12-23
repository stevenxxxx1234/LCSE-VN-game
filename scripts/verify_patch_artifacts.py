#!/usr/bin/env python3
"""Verify that every committed candidate patch artifact is a valid gzip'd unified diff."""
from __future__ import annotations

import gzip
import hashlib
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PATCH_DIR = ROOT / "docs" / "engineering" / "patches"
files = sorted(PATCH_DIR.glob("*.patch.gz"))
if not files:
    print("ERROR: no *.patch.gz artifacts found", file=sys.stderr)
    raise SystemExit(2)

failed = False
for path in files:
    compressed = path.read_bytes()
    compressed_sha = hashlib.sha256(compressed).hexdigest()
    try:
        raw = gzip.decompress(compressed)
    except Exception as exc:  # gzip can fail on header, DEFLATE stream, CRC or size
        failed = True
        print(f"CORRUPT {path.relative_to(ROOT)}: {type(exc).__name__}: {exc}")
        continue
    if not raw.startswith((b"diff --git ", b"--- ")):
        failed = True
        print(f"INVALID {path.relative_to(ROOT)}: decompressed payload is not a unified diff")
        continue
    raw_sha = hashlib.sha256(raw).hexdigest()
    print(
        f"OK {path.relative_to(ROOT)} "
        f"compressed={len(compressed)} sha256={compressed_sha} "
        f"raw={len(raw)} sha256={raw_sha}"
    )

if failed:
    raise SystemExit(1)
print(f"Verified {len(files)} compressed patch artifacts.")
