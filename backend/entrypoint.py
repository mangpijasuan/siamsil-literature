"""Container entrypoint that migrates legacy root-owned /data volumes and drops to UID/GID 1001."""
from __future__ import annotations

import errno
import os
import stat
import sys
from pathlib import Path

APP_UID = 1001
APP_GID = 1001

_NOFOLLOW_DIR_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
_NOFOLLOW_FILE_FLAGS = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK


def _fchown_if_needed(fd: int, uid: int, gid: int) -> bool:
    """Chown an open file descriptor when ownership does not already match."""
    st = os.fstat(fd)
    if not (stat.S_ISDIR(st.st_mode) or stat.S_ISREG(st.st_mode)):
        return False
    if st.st_uid == uid and st.st_gid == gid:
        return False
    os.fchown(fd, uid, gid)
    return True


def _walk_and_chown(dir_fd: int, uid: int, gid: int) -> int:
    """Recursively migrate directory entries using dir_fd and O_NOFOLLOW opens to prevent symlink/TOCTOU races."""
    changed = 1 if _fchown_if_needed(dir_fd, uid, gid) else 0
    with os.scandir(dir_fd) as entries:
        names = [entry.name for entry in entries]
    for name in names:
        try:
            entry_stat = os.stat(name, dir_fd=dir_fd, follow_symlinks=False)
        except OSError:
            continue
        if stat.S_ISLNK(entry_stat.st_mode):
            continue
        if stat.S_ISDIR(entry_stat.st_mode):
            try:
                child_fd = os.open(name, _NOFOLLOW_DIR_FLAGS, dir_fd=dir_fd)
            except OSError as exc:
                if exc.errno in (errno.ELOOP, errno.ENOTDIR, errno.ENOENT):
                    continue
                raise
            try:
                changed += _walk_and_chown(child_fd, uid, gid)
            finally:
                os.close(child_fd)
        elif stat.S_ISREG(entry_stat.st_mode):
            try:
                file_fd = os.open(name, _NOFOLLOW_FILE_FLAGS, dir_fd=dir_fd)
            except OSError as exc:
                if exc.errno in (errno.ELOOP, errno.ENOENT):
                    continue
                raise
            try:
                if stat.S_ISREG(os.fstat(file_fd).st_mode) and _fchown_if_needed(file_fd, uid, gid):
                    changed += 1
            finally:
                os.close(file_fd)
    return changed


def migrate_data_volume(data_root: Path, uid: int = APP_UID, gid: int = APP_GID) -> int:
    """Ensure existing mounted data volumes (previously written as root) are owned by the unprivileged app user.

    Refuses symlink roots and uses descriptor-relative O_NOFOLLOW traversal with fchown so concurrent directory
    replacement cannot redirect ownership changes outside the volume.
    """
    if data_root.is_symlink():
        raise RuntimeError(f"Refusing to migrate symlink data root: {data_root}")
    data_root.mkdir(parents=True, exist_ok=True)
    root_fd = os.open(data_root, _NOFOLLOW_DIR_FLAGS)
    try:
        return _walk_and_chown(root_fd, uid, gid)
    finally:
        os.close(root_fd)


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
