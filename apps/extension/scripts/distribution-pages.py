"""Build the public installation page; publish only verified release assets."""

import html
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

from importlib.util import module_from_spec, spec_from_file_location

spec = spec_from_file_location("distribution", Path(__file__).with_name("distribution.py"))
distribution = module_from_spec(spec)
spec.loader.exec_module(distribution)


def gh(*args):
    return subprocess.check_output(["gh", *args], text=True)


def signed_release(site, releases, expected_id):
    candidates = []
    for release in releases:
        version = release["tag_name"]
        assets = {asset["name"] for asset in release["assets"]}
        if (not release["draft"] and not release["prerelease"]
                and re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version)
                and {"distribution.json", "auto-continue.crx", "checksums.sha256"} <= assets):
            candidates.append(version)
    if not candidates:
        return None
    version = max(candidates, key=lambda value: tuple(map(int, value.split("."))))
    distribution.require(re.fullmatch(r"[a-p]{32}", expected_id), "Pinned ID missing")
    with tempfile.TemporaryDirectory() as work:
        folder = Path(work)
        subprocess.run(["gh", "release", "download", version, "--pattern", "distribution.json",
                        "--pattern", "auto-continue.crx", "--dir", work], check=True)
        info = json.loads((folder / "distribution.json").read_text())
        digest = distribution.verify_crx(folder / "auto-continue.crx", expected_id, version)
        distribution.require(info == distribution.metadata(version, expected_id, digest),
                             "Published metadata mismatch")
        distribution.write_feed(info, site / "updates.xml")
        # Managed policy only installs this one extension; never modify other policies.
        policy = {"ExtensionInstallForcelist": [expected_id + ";" + distribution.UPDATE_URL]}
        (site / "install" / "linux-policy.json").write_text(json.dumps(policy, indent=2) + "\n")
        return info


def render(info, latest):
    release = "https://github.com/djakuzi/autoChatGpt/releases"
    zip_url = release + (f"/download/{latest}/auto-continue.zip" if latest else "/latest/download/auto-continue.zip")
    if info:
        signed = html.escape(info["version"])
        app_id = html.escape(info["id"])
        crx = html.escape(info["codebase"])
        state = f'<p class="ready">Подписанный канал активен · {signed}</p>'
        linux = f"""<p>Для нативной установки добавьте <a href="linux-policy.json">JSON-политику</a>
        в каталог managed policies Google Chrome, если вы администрируете этот компьютер.
        Не заменяйте существующие политики. Затем перезапустите Chrome и проверьте
        <code>chrome://policy</code>. Chrome установит расширение по HTTPS.</p>
        <a class="button" href="{crx}">Скачать CRX {signed}</a>
        <p>Прямое открытие CRX зависит от политики и HTTP-заголовков браузера.
        При необходимости используйте управляемую установку.</p>"""
        mac = f"""<p>Для Chrome, управляемого MDM, MCX или Chrome Enterprise Core,
        администратор добавляет ExtensionInstallForcelist:</p>
        <pre>{app_id};{distribution.UPDATE_URL}</pre>
        <p>Обычный личный Chrome на macOS не поддерживает такую установку без управления.
        Не отключайте защиту браузера; используйте ZIP ниже.</p>"""
        feed = '<a href="../updates.xml">Манифест обновлений XML</a>'
        identity = f'<p>Extension ID: <code>{app_id}</code></p>'
    else:
        state = '<p class="pending">Подписанный канал пока не активирован владельцем.</p>'
        linux = '<p>После настройки ключа здесь появятся CRX и политика установки.</p>'
        mac = '<p>Нужен управляемый Chrome. Пока доступна установка ZIP.</p>'
        feed = ""
        identity = ""
    return f"""<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Установка Auto Continue</title>
<style>
:root{{color-scheme:light dark;font:16px/1.6 system-ui,sans-serif;--bg:#f3f6fc;--panel:#fff;--text:#19233b;--muted:#53617b;--line:#dce3f0;--accent:#4056d6;--on:#fff}}
@media(prefers-color-scheme:dark){{:root{{--bg:#101725;--panel:#1b2537;--text:#f0f4ff;--muted:#c1cce2;--line:#344560;--accent:#93a6ff;--on:#172343}}}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--text)}}main{{max-width:920px;margin:auto;padding:40px 24px}}header{{display:flex;justify-content:space-between;align-items:center;gap:12px}}h1{{font-size:clamp(28px,5vw,44px);line-height:1.15;letter-spacing:-.03em}}h2{{margin:0 0 12px}}a{{color:var(--accent)}}p{{color:var(--muted)}}section{{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:24px;margin:16px 0}}.grid{{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}}.grid section{{margin:0}}.button{{display:inline-block;background:var(--accent);color:var(--on);padding:10px 18px;border-radius:9px;text-decoration:none;font-weight:650}}pre,code{{overflow-wrap:anywhere;white-space:pre-wrap}}.ready,.pending{{font-weight:600}}footer{{margin-top:24px}}@media(max-width:640px){{.grid{{grid-template-columns:1fr}}main{{padding:24px 16px}}}}
</style></head>
<body><main><header><strong>Auto Continue</strong><a href="{release}">GitHub Releases</a></header>
<h1>Установка и обновления</h1><p>Продолжайте диалоги ChatGPT без ручной отправки следующего сообщения.</p>
<p>Последний опубликованный релиз: {html.escape(latest or "ещё нет")}</p>{state}{identity}
<div class="grid"><section><h2>Linux</h2>{linux}</section><section><h2>macOS</h2>{mac}</section></div>
<section><h2>Установка без управления браузером</h2><p>Скачайте ZIP, распакуйте в постоянную папку, откройте chrome://extensions,
включите режим разработчика и загрузите папку с manifest.json. Для обновления замените файлы в той же папке и нажмите «Обновить».
Нативное автообновление распакованной сборки недоступно.</p><a class="button" href="{zip_url}">Скачать ZIP</a></section>
<section><h2>Обновления</h2><p>Для установленного подписанного расширения Chrome проверяет обновления сам.
Ручная проверка: chrome://extensions → режим разработчика → «Обновить». Закройте активный запуск перед обновлением.
При переходе с unpacked на CRX ID может измениться; перенесите параметры вручную.</p>{feed}</section>
<footer><a href="../docs/">Документация</a> · <a href="{release}">История релизов</a> ·
<a href="https://developer.chrome.com/docs/extensions/how-to/distribute/host-on-linux">Требования Chrome</a></footer>
</main></body></html>"""


def main():
    site = Path(sys.argv[1])
    (site / "install").mkdir(parents=True, exist_ok=True)
    releases = json.loads(gh("api", "--paginate", "--slurp",
                             f"repos/{os.environ['GH_REPO']}/releases?per_page=100"))
    releases = [release for page in releases for release in page]
    stable = [release["tag_name"] for release in releases
              if not release["draft"] and not release["prerelease"]
              and re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", release["tag_name"])]
    latest = max(stable, key=lambda value: tuple(map(int, value.split(".")))) if stable else None
    info = signed_release(site, releases, os.environ.get("EXPECTED_ID", ""))
    (site / "install" / "index.html").write_text(render(info, latest), encoding="utf-8")


if __name__ == "__main__":
    main()
