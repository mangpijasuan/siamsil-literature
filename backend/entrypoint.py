"""Container entrypoint that migrates legacy root-owned /data volumes and drops to UID/GID 1001."""
from __future__ import annotations

import os
import sys
from pathlib import Path

APP_UID = 1001
APP_GID = 1001


def _chown_if_needed(path: Path, uid: int = APP_UID, gid: int = APP_GID) -> bool:
    """Chown a file or directory without following symlinks when ownership does not already match."""
    try:
        st = os.lstat(path)
    except OSError:
        return False
    if os.path.islink(path):
        return False
    if st.st_uid == uid and st.st_gid == gid:
        return False
    os.chown(path, uid, gid, follow_symlinks=False)
    return True


def migrate_data_volume(data_root: Path, uid: int = APP_UID, gid: int = APP_GID) -> int:
    """Ensure existing mounted data volumes (previously written as root) are owned by the unprivileged app user."""
    data_root.mkdir(parents=True, exist_ok=True)
    changed = 1 if _chown_if_needed(data_root, uid, gid) else 0
    for dirpath, dirnames, filenames in os.walk(data_root, followlinks=False):
        base = Path(dirpath)
        for name in dirnames:
            if _chown_if_needed(base / name, uid, gid):
                changed += 1
        for name in filenames:
            if _chown_if_needed(base / name, uid, gid):
                changed += 1
    return changed


def drop_privileges(uid: int = APP_UID, gid: int = APP_GID) -> None:
    os.setgroups([])
    os.setgid(gid)
    os.setuid(uid)


def main(argv: list[str]) -> None:
    if not argv:
        raise SystemExit("entrypoint.py requires a command to execute")
    if os.geteuid() == 0:
        data_root = Path(os.environ.get("SIAMSIL_DATA_ROOT", "/data"))
        changed = migrate_data_volume(data_root)
        if changed:
            print(f"entrypoint: migrated ownership on {changed} item(s) under {data_root}", flush=True)
        drop_privileges()
    os.execvp(argv[0], argv)


if __name__ == "__main__":
    main(sys.argv[1:])
