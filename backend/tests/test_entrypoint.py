from __future__ import annotations

import errno
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

import entrypoint  # type: ignore  # noqa: E402


class EntrypointTests(unittest.TestCase):
    def test_migrate_uses_fchown_and_skips_matching_and_symlinks(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "data"
            sub = root / "json"
            sub.mkdir(parents=True)
            file_path = sub / "sample.json"
            file_path.write_text("{}", encoding="utf-8")
            outside = Path(tmp) / "outside.txt"
            outside.write_text("keep", encoding="utf-8")
            link = root / "link"
            os.symlink(outside, link)

            cur_uid, cur_gid = os.getuid(), os.getgid()
            with patch("entrypoint.os.fchown") as fchown:
                changed = entrypoint.migrate_data_volume(root, uid=cur_uid, gid=cur_gid)
                self.assertEqual(changed, 0)
                fchown.assert_not_called()

            chowned_inodes: set[int] = set()
            expected_inodes = {
                os.lstat(root).st_ino,
                os.lstat(sub).st_ino,
                os.lstat(file_path).st_ino,
            }
            outside_ino = os.lstat(outside).st_ino

            def record_fchown(fd: int, uid: int, gid: int) -> None:
                chowned_inodes.add(os.fstat(fd).st_ino)

            with patch("entrypoint.os.fchown", side_effect=record_fchown):
                changed = entrypoint.migrate_data_volume(root, uid=cur_uid + 1, gid=cur_gid + 1)
                self.assertEqual(changed, 3)
                self.assertEqual(chowned_inodes, expected_inodes)
                self.assertNotIn(outside_ino, chowned_inodes)

    def test_migrate_refuses_symlink_root(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "real"
            target.mkdir()
            link_root = Path(tmp) / "data"
            os.symlink(target, link_root)
            with self.assertRaises(RuntimeError):
                entrypoint.migrate_data_volume(link_root)

    def test_migrate_ignores_eloop_race_during_open(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "data"
            root.mkdir()
            file_path = root / "race.json"
            file_path.write_text("{}", encoding="utf-8")
            real_open = os.open

            def racing_open(path, flags, mode=0o777, *, dir_fd=None):
                if path == "race.json" and dir_fd is not None:
                    raise OSError(errno.ELOOP, "Too many levels of symbolic links")
                return real_open(path, flags, mode, dir_fd=dir_fd)

            cur_uid, cur_gid = os.getuid(), os.getgid()
            with patch("entrypoint.os.open", side_effect=racing_open), patch("entrypoint.os.fchown") as fchown:
                changed = entrypoint.migrate_data_volume(root, uid=cur_uid + 1, gid=cur_gid + 1)
                # Only root dir descriptor was fchowned; raced entry was skipped.
                self.assertEqual(changed, 1)
                self.assertEqual(fchown.call_count, 1)


if __name__ == "__main__":
    unittest.main()
