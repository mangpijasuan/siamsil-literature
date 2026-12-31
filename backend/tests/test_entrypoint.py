from __future__ import annotations

import contextlib
import errno
import io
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

    def test_one_file_that_cannot_be_chowned_does_not_stop_the_migration(self) -> None:
        """A read-only bind mount or a share that refuses chown must not keep the API from starting."""
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "data"
            (root / "mt").mkdir(parents=True)
            locked = root / "mt" / "model.bin"
            locked.write_text("x", encoding="utf-8")
            (root / "a.json").write_text("{}", encoding="utf-8")
            (root / "z.json").write_text("{}", encoding="utf-8")
            locked_inode = os.lstat(locked).st_ino
            done: list[int] = []

            def fchown(fd: int, uid: int, gid: int) -> None:
                inode = os.fstat(fd).st_ino
                if inode == locked_inode:
                    raise OSError(errno.EROFS, "Read-only file system")
                done.append(inode)

            skipped: list[tuple[str, int]] = []
            cur_uid, cur_gid = os.getuid(), os.getgid()
            with patch("entrypoint.os.fchown", side_effect=fchown):
                changed = entrypoint.migrate_data_volume(root, uid=cur_uid + 1, gid=cur_gid + 1, skipped=skipped)

            self.assertEqual(skipped, [("mt/model.bin", errno.EROFS)])
            # The volume root, mt/, a.json and z.json were still migrated: everything except the locked file.
            self.assertEqual(changed, 4)
            self.assertNotIn(locked_inode, done)

    def test_a_directory_that_cannot_be_opened_is_skipped_and_its_siblings_still_migrate(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "data"
            (root / "denied").mkdir(parents=True)
            (root / "ok").mkdir()
            (root / "ok" / "f.json").write_text("{}", encoding="utf-8")
            real_open = os.open

            def selective_open(path, flags, mode=0o777, *, dir_fd=None):
                if path == "denied" and dir_fd is not None:
                    raise OSError(errno.EACCES, "Permission denied")
                return real_open(path, flags, mode, dir_fd=dir_fd)

            skipped: list[tuple[str, int]] = []
            cur_uid, cur_gid = os.getuid(), os.getgid()
            with patch("entrypoint.os.open", side_effect=selective_open), patch("entrypoint.os.fchown"):
                changed = entrypoint.migrate_data_volume(root, uid=cur_uid + 1, gid=cur_gid + 1, skipped=skipped)

            self.assertEqual(skipped, [("denied", errno.EACCES)])
            self.assertEqual(changed, 3)  # root, ok/, ok/f.json

    def test_main_warns_and_still_starts_the_command_when_an_item_is_skipped(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "data"
            root.mkdir()
            (root / "locked.bin").write_text("x", encoding="utf-8")
            locked_inode = os.lstat(root / "locked.bin").st_ino

            def fchown(fd: int, uid: int, gid: int) -> None:
                if os.fstat(fd).st_ino == locked_inode:
                    raise OSError(errno.EPERM, "Operation not permitted")

            real_migrate = entrypoint.migrate_data_volume
            cur_uid, cur_gid = os.getuid(), os.getgid()

            def migrate(data_root: Path, skipped: list[tuple[str, int]] | None = None) -> int:
                # Always a different owner than the current user, whatever user the tests run as.
                return real_migrate(data_root, uid=cur_uid + 1, gid=cur_gid + 1, skipped=skipped)

            output = io.StringIO()
            with patch.dict(os.environ, {"SIAMSIL_DATA_ROOT": str(root)}), patch(
                "entrypoint.os.geteuid", return_value=0
            ), patch("entrypoint.os.fchown", side_effect=fchown), patch("entrypoint.migrate_data_volume", migrate), patch(
                "entrypoint.drop_privileges"
            ) as drop, patch("entrypoint.os.execvp") as execvp, contextlib.redirect_stdout(output):
                entrypoint.main(["echo", "started"])

            drop.assert_called_once()
            execvp.assert_called_once_with("echo", ["echo", "started"])
            self.assertIn("WARNING", output.getvalue())
            self.assertIn("locked.bin (EPERM)", output.getvalue())


if __name__ == "__main__":
    unittest.main()
