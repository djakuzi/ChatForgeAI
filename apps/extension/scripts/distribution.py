"""Pack with Chrome, independently verify CRX3, and generate immutable update metadata."""

import argparse
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import tempfile
import zipfile
import xml.etree.ElementTree as ET

UPDATE_URL = "https://djakuzi.github.io/autoChatGpt/updates.xml"
RELEASE_URL = "https://github.com/djakuzi/autoChatGpt/releases/download/"
NS = "http://www.google.com/update2/response"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def public_key(key):
    return subprocess.check_output(
        ["openssl", "pkey", "-in", str(key), "-pubout", "-outform", "DER"]
    )


def extension_id(public):
    return hashlib.sha256(public).hexdigest()[:32].translate(
        str.maketrans("0123456789abcdef", "abcdefghijklmnop")
    )


def varint(data, offset):
    value = 0
    for shift in range(0, 70, 7):
        byte = data[offset]
        offset += 1
        value |= (byte & 127) << shift
        if byte < 128:
            return value, offset
    raise ValueError("Invalid protobuf varint")


def fields(data):
    offset = 0
    while offset < len(data):
        tag, offset = varint(data, offset)
        require(tag & 7 == 2, "Unexpected CRX protobuf wire type")
        size, offset = varint(data, offset)
        end = offset + size
        require(end <= len(data), "Truncated CRX header")
        yield tag >> 3, data[offset:end]
        offset = end


def verify_crx(path, expected_id, version):
    data = path.read_bytes()
    require(len(data) > 12 and data[:4] == b"Cr24", "Not a CRX")
    format_version, header_size = struct.unpack_from("<II", data, 4)
    require(format_version == 3 and 0 < header_size < len(data) - 12, "Invalid CRX3")
    header = list(fields(data[12:12 + header_size]))
    signed = [value for field, value in header if field == 10000]
    require(len(signed) == 1, "Missing signed header")
    signed = signed[0]
    identity = dict(fields(signed)).get(1)
    archive = data[12 + header_size:]
    payload = b"CRX3 SignedData\x00" + struct.pack("<I", len(signed)) + signed + archive
    verified = False
    for field, proof in header:
        if field != 2:
            continue
        proof = dict(fields(proof))
        public, signature = proof.get(1), proof.get(2)
        if not public or not signature or extension_id(public) != expected_id:
            continue
        require(identity == hashlib.sha256(public).digest()[:16], "CRX ID mismatch")
        with tempfile.TemporaryDirectory() as work:
            folder = Path(work)
            (folder / "public.der").write_bytes(public)
            (folder / "signature").write_bytes(signature)
            (folder / "payload").write_bytes(payload)
            subprocess.run(
                ["openssl", "pkey", "-pubin", "-inform", "DER",
                 "-in", str(folder / "public.der"), "-out", str(folder / "public.pem")],
                check=True,
            )
            subprocess.run(
                ["openssl", "dgst", "-sha256", "-verify", str(folder / "public.pem"),
                 "-signature", str(folder / "signature"), str(folder / "payload")],
                check=True,
            )
        verified = True
        break
    require(verified, "No valid RSA proof for pinned ID")
    with zipfile.ZipFile(io.BytesIO(archive)) as zipped:
        manifest = json.loads(zipped.read("manifest.json"))
        require(zipped.testzip() is None, "Corrupt ZIP payload")
        require(manifest["version"] == version, "Manifest version mismatch")
        require(manifest["update_url"] == UPDATE_URL, "Unexpected update URL")
        require(extension_id(base64.b64decode(manifest["key"], validate=True)) == expected_id,
                "Manifest public key mismatch")
        require(sorted(manifest["permissions"]) == ["activeTab", "scripting", "storage"],
                "Unexpected permissions")
        require(not manifest.get("host_permissions"), "Unexpected host permissions")
    return hashlib.sha256(data).hexdigest()


def metadata(version, app_id, digest):
    require(re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version), "Invalid version")
    require(re.fullmatch(r"[a-p]{32}", app_id), "Invalid extension ID")
    require(re.fullmatch(r"[0-9a-f]{64}", digest), "Invalid digest")
    return {"version": version, "id": app_id, "sha256": digest,
            "codebase": RELEASE_URL + version + "/auto-continue.crx"}


def write_feed(info, destination):
    info = metadata(info["version"], info["id"], info["sha256"])
    ET.register_namespace("", NS)
    root = ET.Element(f"{{{NS}}}gupdate", {"protocol": "2.0"})
    app = ET.SubElement(root, f"{{{NS}}}app", {"appid": info["id"]})
    ET.SubElement(app, f"{{{NS}}}updatecheck",
                  {"codebase": info["codebase"], "version": info["version"]})
    ET.ElementTree(root).write(destination, encoding="utf-8", xml_declaration=True)


def pack(dist, key, output, expected_id):
    public = public_key(key)
    require(extension_id(public) == expected_id, "Signing key differs from pinned extension ID")
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as work:
        staging = Path(work) / "extension"
        shutil.copytree(dist, staging, ignore=shutil.ignore_patterns("visual", "*.pem"))
        manifest_path = staging / "manifest.json"
        manifest = json.loads(manifest_path.read_text())
        manifest["key"] = base64.b64encode(public).decode("ascii")
        manifest["update_url"] = UPDATE_URL
        manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")
        subprocess.run(
            [os.environ.get("CHROME_BIN", "google-chrome"),
             "--headless=new", "--no-sandbox", "--disable-dev-shm-usage",
             f"--user-data-dir={Path(work) / 'profile'}",
             f"--pack-extension={staging}", f"--pack-extension-key={key.resolve()}"],
            check=True, timeout=60,
        )
        crx = output / "auto-continue.crx"
        shutil.copyfile(staging.with_suffix(".crx"), crx)
        digest = verify_crx(crx, expected_id, manifest["version"])
        info = metadata(manifest["version"], expected_id, digest)
        (output / "distribution.json").write_text(json.dumps(info, indent=2) + "\n")
        (output / "checksums.sha256").write_text(f"{digest}  auto-continue.crx\n")
        write_feed(info, output / "updates.xml")
        print(f"Verified CRX3 {info['version']} ({expected_id})")


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="command", required=True)
    identifier = sub.add_parser("id")
    identifier.add_argument("key", type=Path)
    packaging = sub.add_parser("pack")
    packaging.add_argument("dist", type=Path)
    packaging.add_argument("key", type=Path)
    packaging.add_argument("output", type=Path)
    packaging.add_argument("expected_id")
    verification = sub.add_parser("verify")
    verification.add_argument("crx", type=Path)
    verification.add_argument("expected_id")
    verification.add_argument("version")
    feed = sub.add_parser("feed")
    feed.add_argument("metadata", type=Path)
    feed.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.command == "id":
        print(extension_id(public_key(args.key)))
    elif args.command == "pack":
        pack(args.dist, args.key, args.output, args.expected_id)
    elif args.command == "verify":
        print(verify_crx(args.crx, args.expected_id, args.version))
    else:
        write_feed(json.loads(args.metadata.read_text()), args.output)


if __name__ == "__main__":
    main()
