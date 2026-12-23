#!/usr/bin/env python3
"""Safely import the exact R1 game source archive into a local Git clone.

The script preserves the repository's current README as project governance and
stores the archive README under docs/legacy. All other archive paths are kept
unchanged except a deterministic mapping for filesystem-unsafe long names.
It never commits or pushes; review and commit the resulting tree.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sys
import tempfile
import zipfile
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any

EXPECTED_ARCHIVE_SHA256 = "ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31"
EXPECTED_PACKAGE_VERSION = "20.73.72+4"
EXPECTED_VERSION_FILE = "20.73.72.1"
MANIFEST_REL = Path("docs/engineering/baseline/R1_SOURCE_MANIFEST.json")
REPORT_REL = Path("docs/engineering/baseline/R1_SOURCE_IMPORT_REPORT.md")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def safe_relative_path(name: str) -> tuple[Path, str | None]:
    normalized = name.replace("\\", "/")
    posix = PurePosixPath(normalized)
    if posix.is_absolute() or not posix.parts or any(part in ("", ".", "..") for part in posix.parts):
        raise ValueError(f"Unsafe archive path: {name!r}")
    if posix.parts[0].endswith(":"):
        raise ValueError(f"Drive-qualified archive path is not allowed: {name!r}")
    if any(len(part) > 120 or len(os.fsencode(part)) > 200 for part in posix.parts):
        digest = hashlib.sha256(normalized.encode("utf-8", errors="replace")).hexdigest()[:20]
        suffix = Path(posix.name).suffix[:12]
        return Path("docs/legacy/r1-archive/oversized-path") / f"{digest}{suffix}", "archive path component exceeds portable filesystem length"
    return Path(*posix.parts), None


def read_zip(archive: Path) -> zipfile.ZipFile:
    if sys.version_info < (3, 11):
        raise RuntimeError("Python 3.11+ is required to decode this archive's GBK filenames safely.")
    return zipfile.ZipFile(archive, mode="r", metadata_encoding="gbk")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", required=True, type=Path, help="Path to the exact R1 ZIP archive")
    parser.add_argument("--destination", type=Path, default=Path.cwd(), help="Local Git repository root (default: current directory)")
    parser.add_argument("--expected-sha256", default=EXPECTED_ARCHIVE_SHA256)
    parser.add_argument("--dry-run", action="store_true", help="Verify and report without writing files")
    parser.add_argument("--overwrite", action="store_true", help="Back up conflicting files before replacing them")
    args = parser.parse_args()

    archive = args.archive.resolve()
    destination = args.destination.resolve()
    if not archive.is_file():
        raise FileNotFoundError(archive)
    if not destination.is_dir():
        raise NotADirectoryError(destination)

    archive_hash = sha256_file(archive)
    if archive_hash.lower() != args.expected_sha256.lower():
        raise RuntimeError(f"R1 archive SHA-256 mismatch: expected {args.expected_sha256}, got {archive_hash}")

    entries: list[dict[str, Any]] = []
    seen: set[str] = set()
    with read_zip(archive) as zf:
        names = [info for info in zf.infolist() if not info.is_dir()]
        root_names = {safe_relative_path(info.filename)[0].as_posix() for info in names}
        if "package.json" not in root_names or "VERSION" not in root_names:
            raise RuntimeError("Archive root must contain package.json and VERSION; refusing an ambiguous nested archive.")

        package = json.loads(zf.read("package.json").decode("utf-8-sig"))
        if package.get("version") != EXPECTED_PACKAGE_VERSION:
            raise RuntimeError(f"Unexpected package version: {package.get('version')!r}")
        version_text = zf.read("VERSION").decode("utf-8-sig").strip()
        if version_text != EXPECTED_VERSION_FILE:
            raise RuntimeError(f"Unexpected VERSION file value: {version_text!r}")

        for info in names:
            rel, path_mapping_reason = safe_relative_path(info.filename)
            # Keep the archive README as history; it must not replace project governance.
            if rel.as_posix() == "README.md":
                rel = Path("docs/legacy/R1_ARCHIVE_README.md")
                path_mapping_reason = "preserve current project README"
            key = rel.as_posix().casefold()
            if key in seen:
                raise RuntimeError(f"Duplicate destination path after normalization: {rel}")
            seen.add(key)
            data = zf.read(info)
            mode = (info.external_attr >> 16) & 0o170000
            if mode == 0o120000:
                raise RuntimeError(f"Symlink entry is not permitted in source archive: {info.filename}")
            entries.append({
                "archive_path": info.filename,
                "destination_path": rel.as_posix(),
                "size_bytes": len(data),
                "sha256": sha256_bytes(data),
                "path_mapping_reason": path_mapping_reason,
                "_data": data,
            })

    manifest_files = [{k: v for k, v in entry.items() if k != "_data"} for entry in entries]
    conflicts: list[str] = []
    already_identical = 0
    for entry in entries:
        target = destination / entry["destination_path"]
        if target.is_file():
            if sha256_file(target) == entry["sha256"]:
                already_identical += 1
            elif not args.overwrite:
                conflicts.append(entry["destination_path"])
    if conflicts:
        preview = "\n".join(f"  - {name}" for name in conflicts[:30])
        raise RuntimeError("Import conflicts found; no files were written. Review these paths or rerun with --overwrite:\n" + preview)

    print(f"R1 archive verified: {archive_hash}")
    print(f"Package version: {package['version']} | VERSION: {version_text}")
    print(f"Files in archive: {len(entries)} | already identical: {already_identical} | to write: {len(entries) - already_identical}")
    print(f"Destination: {destination}")
    if args.dry_run:
        print("DRY RUN: no files changed.")
        return 0

    backup_root = destination / ".r1-import-backup" / datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    written = 0
    with tempfile.TemporaryDirectory(prefix="r1-import-") as temp_name:
        temp_root = Path(temp_name)
        for entry in entries:
            rel = Path(entry["destination_path"])
            target = destination / rel
            data = entry["_data"]
            if target.is_file() and sha256_file(target) == entry["sha256"]:
                continue
            if target.exists():
                if not args.overwrite:
                    raise RuntimeError(f"Unexpected destination conflict during write: {target}")
                backup = backup_root / rel
                backup.parent.mkdir(parents=True, exist_ok=True)
                if target.is_file():
                    shutil.copy2(target, backup)
                else:
                    raise RuntimeError(f"Cannot overwrite non-file destination: {target}")
            staged = temp_root / rel
            staged.parent.mkdir(parents=True, exist_ok=True)
            staged.write_bytes(data)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(staged, target)
            written += 1

    manifest = {
        "schema": "VN_SIMULATOR_R1_SOURCE_MANIFEST_V1",
        "source_archive": archive.name,
        "source_archive_sha256": archive_hash,
        "package_version": package["version"],
        "version_file": version_text,
        "imported_at_utc": datetime.now(timezone.utc).isoformat(),
        "file_count": len(manifest_files),
        "files": manifest_files,
    }
    manifest_path = destination / MANIFEST_REL
    report_path = destination / REPORT_REL
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    report = (
        "# R1 source import report\n\n"
        f"- Archive: {archive.name}\n"
        f"- SHA-256: {archive_hash}\n"
        f"- Package version: {package['version']}\n"
        f"- VERSION file: {version_text}\n"
        f"- Files in manifest: {len(manifest_files)}\n"
        f"- Files written in this run: {written}\n"
        f"- Manifest: {MANIFEST_REL.as_posix()}\n\n"
        "This import preserves archive paths, except the archive README is retained at "
        "docs/legacy/R1_ARCHIVE_README.md so it cannot overwrite the current project README. "
        "Long path components are mapped to deterministic names under docs/legacy/r1-archive/oversized-path "
        "and the original names remain in the manifest. No dependency installation, source rewrite, "
        "version bump, build, commit or push is performed.\n"
    )
    report_path.write_text(report, encoding="utf-8")
    print(f"Imported {written} files. Manifest: {manifest_path}")
    print("Next: inspect git status, verify source manifest, install dependencies in a clean environment, then commit on a dedicated source-baseline branch.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"R1 import aborted: {exc}", file=sys.stderr)
        raise SystemExit(2)
