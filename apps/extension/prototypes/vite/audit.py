"""Audit only the isolated Vite probe; do not change the production release auditor."""
import argparse
import importlib.util
import json
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "artifacts" / "vite-probe"
PACKAGE = OUTPUT / "package"
SPEC = importlib.util.spec_from_file_location(
    "cws", ROOT / "scripts" / "cws-package-check.py"
)
CWS = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(CWS)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--revision", required=True)
    args = parser.parse_args()
    CWS.require(re.fullmatch(r"[a-f0-9]{40}", args.revision), "Expected full commit SHA")
    CWS.check_revision(args.revision)
    archive = args.archive.resolve()
    report = OUTPUT / "zip-audit.json"
    CWS.require(not archive.is_relative_to(PACKAGE.resolve()), "ZIP must be outside package")
    CWS.require(archive != report.resolve(), "Report must be separate from ZIP")
    result = CWS.audit(archive, PACKAGE, args.revision)
    result["package_kind"] = "isolated-vite-probe"
    report.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    CWS.require(not result["static_findings"], "Static findings require review; see report")
    print("VITE_ZIP_AUDIT " + str(report))


if __name__ == "__main__":
    main()
