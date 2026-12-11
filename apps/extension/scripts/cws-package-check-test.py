"""Negative archive tests use synthetic files only."""
import importlib.util
import json
import tempfile
import unittest
import warnings
import zipfile
from pathlib import Path

SPEC = importlib.util.spec_from_file_location("cws", Path(__file__).with_name("cws-package-check.py"))
CWS = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(CWS)


class PackageAuditTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.dist = self.root / "dist"
        self.dist.mkdir()
        (self.dist / "manifest.json").write_text(json.dumps({
            "manifest_version": 3,
            "name": "ChatForge AI",
            "version": "4.3.0",
            "permissions": ["activeTab", "alarms", "scripting", "storage"],
            "optional_host_permissions": ["https://chatgpt.com/*"],
        }))
        (self.dist / "background.js").write_text("console.log('fixture');")
        self.archive = self.root / "extension.zip"

    def write_zip(self, extras=(), omit=(), change=None):
        with zipfile.ZipFile(self.archive, "w") as archive:
            for name, data in CWS.expected_files(self.dist).items():
                if name not in omit:
                    archive.writestr(name, change if name == "background.js" and change is not None else data)
            for name, data in extras:
                archive.writestr(name, data)

    def audit(self):
        return CWS.audit(self.archive, self.dist, "a" * 40)

    def test_exact_package_and_digest(self):
        self.write_zip()
        result = self.audit()
        self.assertEqual(len(result["files"]), 2)
        self.assertEqual(result["sha256"], CWS.digest(self.archive.read_bytes()))
        self.assertFalse(result["submission_approved"])
        self.assertEqual(result["static_findings"], [])

    def test_unexpected_and_missing_entries(self):
        for name in ("../secret.txt", "/absolute.txt", "nested/manifest.json", ".env"):
            self.write_zip(extras=[(name, b"unexpected")])
            with self.assertRaises(ValueError):
                self.audit()
        self.write_zip(omit=["manifest.json"])
        with self.assertRaises(ValueError):
            self.audit()

    def test_duplicate_and_modified_entries(self):
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", UserWarning)
            self.write_zip(extras=[("background.js", b"duplicate")])
        with self.assertRaises(ValueError):
            self.audit()
        self.write_zip(change=b"changed")
        with self.assertRaises(ValueError):
            self.audit()

    def test_remote_code_finding(self):
        (self.dist / "background.js").write_text('importScripts("https://example.invalid/code.js");')
        self.write_zip()
        self.assertIn({"path": "background.js", "rule": "remote_import"}, self.audit()["static_findings"])


if __name__ == "__main__":
    unittest.main()
