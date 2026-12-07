#!/usr/bin/env python3
"""라이브 Worker E2E — https://kpass-salon-flow.slij2005.workers.dev

  python3 test/live_e2e.py           # 전체 루프 검증 + 스크린샷용 케이스 남김
  python3 test/live_e2e.py --purge   # TEST- 접수 전부 삭제(KV 정리)

모든 접수는 test=true(TEST- 접두)로 만들고, 실제 메시지·결제·환불은 없다.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

BASE = "https://kpass-salon-flow.slij2005.workers.dev"
OPS = Path("/workspace/.secrets/salon_ops_token").read_text().strip()
H = {"Authorization": f"Bearer {OPS}"}
KST = timezone(timedelta(hours=9))
OUT = Path(__file__).resolve().parent / "e2e-result.json"

results: list[dict] = []


def check(cond, name, extra=""):
    results.append({"check": name, "ok": bool(cond), "extra": str(extra)[:300]})
    print(f"{'PASS' if cond else 'FAIL'}  {name}" + ("" if cond else f"  <<< {extra}"))
    return bool(cond)


def slot(days, hour, minute=0):
    d = datetime.now(KST) + timedelta(days=days)
    return d.strftime("%Y-%m-%d") + f"T{hour:02d}:{minute:02d}"


def intake(slots, party=1, lang="en", flags=None):
    r = requests.post(
        BASE + "/api/intake",
        json={"salon": "spa_heum", "party": party, "slots": slots, "test": True, "lang": lang, "flags": flags or [],
              "contact": {"channel": "messenger", "value": "@e2e_test"}},
        timeout=30,
    )
    return r


def pay(cid, expect=200):
    r = requests.post(BASE + f"/api/cases/{cid}/pay", headers=H, timeout=30)
    assert r.status_code == expect, (r.status_code, r.text[:200])
    return r


def case(cid):
    r = requests.get(BASE + f"/api/cases/{cid}", headers=H, timeout=30)
    return r.json().get("case"), r.json()


def shop_path(url):
    return url.split(BASE, 1)[1]


def shop_post(path, action, data=None):
    return requests.post(BASE + path + action, data=data or {}, timeout=30, allow_redirects=False)


def cust_post(path, action, data=None):
    return requests.post(BASE + path + action, data=data or {}, timeout=30, allow_redirects=False)


def wait_state(cid, state, tries=6):
    for _ in range(tries):
        c, _ = case(cid)
        if c and c["state"] == state:
            return c
        time.sleep(1.5)
    return c


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--purge", action="store_true")
    args = ap.parse_args()

    if args.purge:
        r = requests.post(BASE + "/api/admin/purge", headers=H, timeout=60)
        print("purge:", r.status_code, r.text[:200])
        left = requests.get(BASE + "/api/cases", headers=H, timeout=30).json()["cases"]
        print("remaining:", len(left))
        return

    print(f"== live E2E {BASE}  {datetime.now(KST).isoformat(timespec='seconds')}")

    # 0. health
    h = requests.get(BASE + "/api/health", timeout=20)
    check(h.status_code == 200 and h.json().get("kv") is True, "health: worker + KV bound", h.text[:120])

    # 1. ① 접수 → ② 매장 1순위 불가 / 2순위 가능 → 확정
    s1 = [slot(1, 15), slot(1, 17), slot(1, 19)]
    r = intake(s1, party=1, lang="en")
    check(r.status_code == 201, "① intake 201", r.text[:160])
    j = r.json()
    id1, links1 = j["id"], j["links"]
    check(id1.startswith("TEST-"), "test id prefix TEST-", id1)
    check("/c/" in links1["customer"] and "/shop/" in links1["shop"], "signed customer/shop links", "")

    pay(id1)
    c = wait_state(id1, "awaiting_shop")
    check(c["state"] == "awaiting_shop", "①→② deposit matched → awaiting_shop", c["state"])

    sp = shop_path(links1["shop"])
    page = requests.get(BASE + sp, timeout=20)
    check(page.status_code == 200 and "Available" in page.text, "② shop page renders (EN)", str(page.status_code))
    for i, v in ((0, "no"), (1, "ok"), (2, "no")):
        shop_post(sp, "/mark", {"i": i, "v": v})
    shop_post(sp, "/submit")
    c = wait_state(id1, "confirmed")
    check(c["state"] == "confirmed" and c["chosen"] == s1[1], "② 1순위 불가·2순위 가능 → 2순위 확정", f"{c['state']} {c['chosen']}")

    # 2. 전체 불가 → 고객 2차 재제안 → 2차 확정
    s2 = [slot(2, 13), slot(2, 15)]
    r = intake(s2, party=2, lang="ko")
    id2, links2 = r.json()["id"], r.json()["links"]
    pay(id2)
    wait_state(id2, "awaiting_shop")
    sp2 = shop_path(links2["shop"])
    shop_post(sp2, "/none")
    c = wait_state(id2, "offer_retry")
    check(c["state"] == "offer_retry" and c["due"], "③ 전체 불가 → 고객 재제안 대기(기한 있음)", f"{c['state']} due={c['due']}")

    cp2 = shop_path(links2["customer"])
    cust_page = requests.get(BASE + cp2 + "?lang=ko", timeout=20)
    check(cust_page.status_code == 200 and "새 시간" in cust_page.text, "③ 고객 화면(한국어) 재제안 폼", str(cust_page.status_code))

    d = slot(3, 11).split("T")
    rr = cust_post(cp2, "/retry", {"a_day": d[0], "a_hour": "11", "a_min": "00", "b_day": d[0], "b_hour": "13", "b_min": "00"})
    check(rr.status_code == 303, "③ 고객 2차 재제안 접수", str(rr.status_code))
    c = wait_state(id2, "awaiting_shop")
    check(c["state"] == "awaiting_shop" and c["round"] == 2, "② 회차 2 매장 검토", f"{c['state']} r{c['round']}")

    shop_post(sp2, "/mark", {"i": 1, "v": "ok"})
    shop_post(sp2, "/mark", {"i": 0, "v": "no"})
    shop_post(sp2, "/submit")
    c = wait_state(id2, "confirmed")
    check(c["state"] == "confirmed" and c["chosen"] == slot(3, 13), "④ 2차 확정", f"{c['state']} {c['chosen']}")

    # 3. 2차 불가 → refund_due → refunded
    s3 = [slot(4, 10)]
    r = intake(s3)
    id3, links3 = r.json()["id"], r.json()["links"]
    pay(id3)
    wait_state(id3, "awaiting_shop")
    sp3 = shop_path(links3["shop"])
    shop_post(sp3, "/none")
    wait_state(id3, "offer_retry")
    d = slot(5, 12).split("T")
    cust_post(shop_path(links3["customer"]), "/retry", {"a_day": d[0], "a_hour": "12", "a_min": "00", "b_day": d[0], "b_hour": "12", "b_min": "00"})
    wait_state(id3, "awaiting_shop")
    shop_post(sp3, "/none")
    c = wait_state(id3, "refund_due")
    check(c["state"] == "refund_due", "④ 2차 전부 불가 → refund_due", c["state"])
    rr = requests.post(BASE + f"/api/cases/{id3}/refunded", headers=H, timeout=30)
    check(rr.status_code == 200 and rr.json()["case"]["state"] == "refunded", "운영자 환불 기록 → refunded", rr.text[:120])

    # 4. 즉시 환불 경로 + 기한 규칙
    r = intake([slot(6, 14), slot(6, 16)], party=3)
    id4, links4 = r.json()["id"], r.json()["links"]
    pay(id4)
    wait_state(id4, "awaiting_shop")
    cp4 = shop_path(links4["customer"])
    rr = cust_post(cp4, "/refund")
    check(rr.status_code == 303, "고객 '지금 환불' 선택", str(rr.status_code))
    c = wait_state(id4, "refund_due")
    check(c["state"] == "refund_due", "→ refund_due", c["state"])
    requests.post(BASE + f"/api/cases/{id4}/refunded", headers=H, timeout=30)

    # 5. 입력 검증
    bad = intake(["2020-01-01T10:00"])
    check(bad.status_code == 400 and bad.json().get("error") == "slot_past", "지난 시간 거부", bad.text[:120])
    bad2 = intake([slot(7, 16), slot(7, 16)])
    check(bad2.status_code == 400 and bad2.json().get("error") == "slot_dup", "중복 시간 거부", bad2.text[:120])
    tampered = BASE + links1["shop"].replace(BASE, "")[:-1] + "A"
    check(requests.get(tampered, timeout=20).status_code == 404, "서명 링크 위조 → 404", "")
    check(requests.get(BASE + "/api/cases", timeout=20).status_code == 401, "운영 API 무토큰 → 401", "")

    # 6. 스크린샷용 케이스 2건 (매장 화면 / 고객 재제안 화면)
    r = intake([slot(1, 14), slot(1, 18), slot(2, 11)], party=2, lang="en", flags=["needs_companion"])
    shot_shop = r.json()
    pay(shot_shop["id"])
    wait_state(shot_shop["id"], "awaiting_shop")
    sps = shop_path(shot_shop["links"]["shop"])
    shop_post(sps, "/mark", {"i": 0, "v": "ok"})

    r = intake([slot(2, 12), slot(2, 18)], party=1, lang="ko")
    shot_cust = r.json()
    pay(shot_cust["id"])
    wait_state(shot_cust["id"], "awaiting_shop")
    shop_post(shop_path(shot_cust["links"]["shop"]), "/none")
    wait_state(shot_cust["id"], "offer_retry")

    report = {
        "at": datetime.now(KST).isoformat(timespec="seconds"),
        "base": BASE,
        "passed": sum(1 for x in results if x["ok"]),
        "failed": sum(1 for x in results if not x["ok"]),
        "checks": results,
        "screenshots": {
            "shop": shot_shop["links"]["shop"],
            "customer": shot_cust["links"]["customer"],
            "shop_id": shot_shop["id"],
            "cust_id": shot_cust["id"],
        },
    }
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print(f"\n== {report['passed']} passed, {report['failed']} failed  → {OUT}")
    print("shop  :", shot_shop["links"]["shop"])
    print("cust  :", shot_cust["links"]["customer"])
    sys.exit(1 if report["failed"] else 0)


if __name__ == "__main__":
    main()
