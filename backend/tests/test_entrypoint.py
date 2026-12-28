from __future__ import annotations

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
    def test_migrate_skips_matching_ownership_and_symlinks(self) -> None:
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
            with patch("entrypoint.os.chown") as chown:
                changed = entrypoint.migrate_data_volume(root, uid=cur_uid, gid=cur_gid)
                self.assertEqual(changed, 0)
                chown.assert_not_called()

            with patch("entrypoint.os.chown") as chown:
                changed = entrypoint.migrate_data_volume(root, uid=cur_uid + 1, gid=cur_gid + 1)
                self.assertEqual(changed, 3)  # root, json/, sample.json — never the symlink
                targets = {call.args[0] for call in chown.call_args_list}
                self.assertEqual(targets, {root, sub, file_path})
                for call in chown.call_args_list:
                    self.assertFalse(call.kwargs.get("follow_symlinks"))


if __name__ == "__main__":
    unittest.main()
