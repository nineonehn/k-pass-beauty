#!/usr/bin/env python3
"""kpass-salon-flow Worker 배포 (Cloudflare API, node/wrangler 불필요).

  python3 deploy/deploy_salon_worker.py            # KV 확보 → 모듈 업로드 → 시크릿 → 헬스체크
  python3 deploy/deploy_salon_worker.py --dry      # 무엇을 할지만 출력

자격증명은 /workspace/.secrets/ 에서 읽는다(화면·로그에 값을 찍지 않는다).
  .secrets/cf_token            Cloudflare API 토큰 (Workers Scripts/KV)
  .secrets/salon_link_secret   링크 HMAC 키 (없으면 생성)
  .secrets/salon_ops_token     운영자 토큰 (없으면 생성)

기존 kpass-booking / kpassbeauty 워커·kpassbeauty.com 라우트는 건드리지 않는다.
"""
from __future__ import annotations

import argparse
import json
import os
import secrets
import sys
import time
from pathlib import Path

import requests

ACC = os.environ.get("CF_ACCOUNT_ID", "d4e5b47ffd3c5961b46a879e95e2cfea")
API = f"https://api.cloudflare.com/client/v4/accounts/{ACC}"
SCRIPT = "kpass-salon-flow"
KV_TITLE = "kpass-salon-flow"
ROOT = Path(__file__).resolve().parent.parent
SECRETS = Path("/workspace/.secrets")
MODULES = ["index.js", "config.js", "engine.js", "tokens.js", "time.js", "ui.js"]
SUBDOMAIN = os.environ.get("CF_SUBDOMAIN", "slij2005")


def token() -> str:
    return (SECRETS / "cf_token").read_text().strip()


def secret_file(name: str, nbytes: int = 32) -> str:
    p = SECRETS / name
    if p.exists():
        return p.read_text().strip()
    value = secrets.token_urlsafe(nbytes)
    p.write_text(value)
    os.chmod(p, 0o600)
    return value


def call(method: str, path: str, **kw):
    url = path if path.startswith("http") else API + path
    r = requests.request(method, url, headers={"Authorization": f"Bearer {token()}"}, timeout=60, **kw)
    try:
        data = r.json()
    except Exception:
        data = {"raw": r.text[:400]}
    if not data.get("success", False):
        raise SystemExit(f"!! {method} {path} -> {r.status_code}\n{json.dumps(data, ensure_ascii=False)[:1200]}")
    return data["result"]


def ensure_kv(dry: bool) -> str:
    for n in call("GET", "/storage/kv/namespaces?per_page=100"):
        if n.get("title") == KV_TITLE:
            print(f"   KV 기존 사용: {KV_TITLE} {n['id']}")
            return n["id"]
    if dry:
        print(f"   [dry] KV 생성: {KV_TITLE}")
        return "DRY-KV"
    res = call("POST", "/storage/kv/namespaces", json={"title": KV_TITLE})
    print(f"   KV 생성: {KV_TITLE} {res['id']}")
    return res["id"]


def deploy_worker(kv_id: str, dry: bool):
    code = {}
    total = 0
    for name in MODULES:
        body = (ROOT / "src" / name).read_text()
        code[name] = body
        total += len(body)
    metadata = {
        "main_module": "index.js",
        "compatibility_date": "2026-12-02",
        "bindings": [{"type": "kv_namespace", "name": "KV", "namespace_id": kv_id}],
        "observability": {"enabled": True},
    }
    if dry:
        print(f"   [dry] 워커 업로드 {SCRIPT} ({len(MODULES)} modules, {total} bytes)")
        return
    files = {"metadata": (None, json.dumps(metadata), "application/json")}
    for name, body in code.items():
        files[name] = (name, body, "application/javascript+module")
    r = requests.put(
        f"{API}/workers/scripts/{SCRIPT}",
        headers={"Authorization": f"Bearer {token()}"},
        files=files,
        timeout=120,
    )
    data = r.json()
    if not data.get("success"):
        raise SystemExit(f"!! worker upload {r.status_code}: {json.dumps(data, ensure_ascii=False)[:1500]}")
    print(f"   워커 업로드 완료: {SCRIPT} ({len(MODULES)} modules, {total} bytes)")


def put_secrets(dry: bool):
    link = secret_file("salon_link_secret")
    ops = secret_file("salon_ops_token")
    if dry:
        print("   [dry] secret 2종 등록 (LINK_SECRET / OPS_TOKEN)")
        return
    for name, value in (("LINK_SECRET", link), ("OPS_TOKEN", ops)):
        call("PUT", f"/workers/scripts/{SCRIPT}/secrets", json={"name": name, "text": value, "type": "secret_text"})
        print(f"   secret 등록: {name}")


def ensure_workers_dev(dry: bool):
    """계정 기본값이 꺼져 있을 수 있어 스크립트별 workers.dev 라우트를 켠다."""
    if dry:
        print("   [dry] workers.dev 서브도메인 활성화")
        return
    cur = call("GET", f"/workers/scripts/{SCRIPT}/subdomain")
    if not cur.get("enabled"):
        call("POST", f"/workers/scripts/{SCRIPT}/subdomain", json={"enabled": True})
        print("   workers.dev 활성화")
    else:
        print("   workers.dev 기존 사용")


def verify(dry: bool):
    if dry:
        return
    base = f"https://{SCRIPT}.{SUBDOMAIN}.workers.dev"
    for i in range(10):
        try:
            r = requests.get(base + "/api/health", timeout=20, headers={"User-Agent": "curl/8.5.0"})
            if r.status_code == 200:
                print(f"   health {r.status_code} {r.text[:200]}")
                return base
            print(f"   [{i}] {r.status_code} {r.text[:160]}")
        except Exception as e:
            print(f"   [{i}] 대기: {e.__class__.__name__}")
        time.sleep(6)
    raise SystemExit("!! /api/health 확인 실패")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true")
    args = ap.parse_args()
    print(f"== {SCRIPT} 배포 (dry={args.dry})")
    kv = ensure_kv(args.dry)
    deploy_worker(kv, args.dry)
    put_secrets(args.dry)
    ensure_workers_dev(args.dry)
    base = verify(args.dry)
    print(f"== done  {base or ''}")
    # wrangler.toml의 KV id를 실제 값으로 맞춰 둔다(커밋에는 id만, 비밀값 없음)
    if not args.dry:
        p = ROOT / "wrangler.toml"
        txt = p.read_text()
        txt = txt.replace("REPLACE_WITH_KV_NAMESPACE_ID", kv)
        p.write_text(txt)


if __name__ == "__main__":
    main()
