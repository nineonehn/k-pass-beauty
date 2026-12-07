# salon-flow-worker — 매장 예약 응답 흐름 (Cloudflare Workers + KV)

매장이 **건별 서명 링크**에서 후보 시각에 `가능/불가`를 누르고, 고객이 **건별 서명 링크**에서
2차 후보 1~2개 또는 전액 환불을 고르는 흐름을 **순수 코드 상태 머신 + KV**로 처리한다.
AI(LLM) 호출 0, 외부 메시지 발송 0, 금전 이동 0. Cloudflare 무료 티어에서 월 0원.

- 라이브: `https://kpass-salon-flow.slij2005.workers.dev`
- 상태: `/api/health`, `/op`(운영자), `/demo`(리허설 접수)
- KV 네임스페이스: `kpass-salon-flow` (`5d9460f3b8c24f41889cfee48a0913ee`)

> 기존 `kpass-booking` Worker, `kpassbeauty.com`/`api.kpassbeauty.com` 라우트, `book.html`·`llms.txt`와
> 완전히 분리된 별도 Worker다. 이 디렉토리는 그 표면을 건드리지 않는다.

---

## 1. 왜 Worker + KV인가

| 항목 | v4/v5 로컬 자동화(Azure VM·PC) | 이 Worker |
|---|---|---|
| 서버 유지보수 | OS·Python·데몬·재부팅 | 0 (서버리스) |
| 매장 응답 채널 | `tally.so/r/e56D6q` **고정 폼**(`TEST-0003 R1` 제목·옵션 2개) | **건별 서명 URL** — 그 예약의 후보만 보인다 |
| 고객 재제안 | Tally `EqXxxq` 고정 폼 | 건별 서명 URL, 1~2개 + 환불 선택 |
| 비용 | VM 월 수만 원 | 무료 티어 0원 |
| 상태 | SQLite 1파일 | KV `case:<id>` 1키 |

v4/v5에서 남은 실운영 차단 요인(S2 건별 채널, S4 1차 무응답, S5 기한 > 예약시각, S6 부분 가능 시 순위 규칙)을
이 Worker에서 모두 처리했다(`engine.js`).

## 2. 파일

```
src/config.js    SALONS 설정 맵(매장 추가 = JSON 1블록) · 정책 2종
src/time.js      KST 고정 슬롯 파싱/표기 · 운영시간
src/tokens.js    HMAC-SHA256 건별 서명 토큰 · 운영 쿠키
src/engine.js    상태 머신 + KV 저장소 + 경고(중복 시각·정원·1차 무응답)
src/ui.js        서버 렌더 HTML(JS 0, 네이티브 select/datepicker 미사용) · 영/한
src/index.js     라우터(페이지·API·운영자)
test/local_flow.mjs   배포 전 로컬 하네스(KV를 메모리 Map으로) — 41 checks
test/live_e2e.py      라이브 HTTP E2E — 20 checks, TEST- 접수만 생성
deploy/deploy_salon_worker.py  Cloudflare API 배포(node/wrangler 불필요)
wrangler.toml        로컬 PC에서 wrangler로 배포할 때의 기준
```

## 3. 흐름

```text
접수(awaiting_payment) ─ 결제 대사 ─▶ awaiting_shop(1차)
   │                                    ├─ 한 시각 가능 → confirmed(가장 높은 순위)
   │                                    └─ 전부 불가 → offer_retry
   │                                          ├─ 고객 새 후보 1~2개 → awaiting_shop(2차)
   │                                          │      ├─ 가능 → confirmed
   │                                          │      └─ 전부 불가/후보 시각 경과 → refund_due
   │                                          ├─ 고객 '지금 환불' → refund_due
   │                                          └─ 기한 만료 → refund_due (정책에 따라 manual_review)
   └─ 결제 실패/미납 → 그대로 대기(자동 취소 없음)

refund_due ─ 운영자 '환불 완료 기록' ─▶ refunded   (실제 환불 집행은 사람)
```

- **확정 규칙(S6)**: `가능`으로 표시된 후보 중 **가장 높은 순위**. 지난 시각은 확정 거부.
- **기한(S5)**: `min(24h, 최이른 1차 후보 − 2h)`. 기한이 지나면 읽는 시점에 `refund_due`로 넘긴다.
- **1차 무응답(S4)**: 자동 환불하지 않는다. 후보 시각이 모두 지나면 운영자 화면에 경고를 띄우고 사람이 판단한다.
- **환불(S3)**: `refund_due`까지만. PayPal $9.90·매장 예약금 집행은 사람이 하고, 화면에 완료를 기록한다.
- **멱등**: 이미 처리된 건에 다시 눌러도 현재 상태만 보여 준다(중복 발송·중복 확정 없음).

## 4. 정책 2종 (`config.js`의 `policy`)

| 정책 | 1차 전부 불가 후 | 무응답 | 2차 전부 불가 |
|---|---|---|---|
| `two_choice_v1` **(기본)** | 고객이 `새 시간 1~2개` 또는 `지금 전액 환불` 선택 | 기한 만료 → `refund_due` | `refund_due` |
| `second_required_v1` | 새 시간만(환불 버튼 없음) | `manual_review` | `refund_due` |

라이브 `/book` 약관이 **"확정 불가 시 100% 환불"**을 약속하므로 기본값은 `two_choice_v1`이다.
`second_required_v1`은 매장과 실험할 때 `SALONS.spa_heum.policy` 한 줄만 바꾼다.

## 5. 매장 추가 (다음 매장 = JSON 1블록)

`src/config.js`의 `SALONS`에 아래 형태의 블록 하나를 추가하면 `/api/intake`의 `salon` 값으로 바로 동작한다.
UI·토큰·상태 머신은 고치지 않는다.

```js
new_salon: {
  id: "new_salon", name: { en: "…", ko: "…" }, timezone: "Asia/Seoul",
  hours: { open: "10:00", close: "20:00", lastStart: "19:30", slotMinutes: 30 },
  capacity: { perSlot: 1, spareThird: 0, perDay: 8 },
  screening: { … }, policy: "two_choice_v1",
  cancel: { rule: { en: "…", ko: "…" } },
  deposit: { amount: 0, currency: "KRW" }, fee: { amount: 990, currency: "USD" },
},
```

스파 헤움 설정에는 12/05 통화 확정값을 넣었다: 운영 08:00–24:00, 타임당 2명(빈 타임 3명)·하루 12명,
외국인 평일 12:00–17:00 창구 우선, 전날까지 취소 100%(오전 08:00–12:00 엄수),
사전확인 3항(임신 14주 미만 / 오일·아로마 / 고령·고혈압·기립 — 여성 보호자).
예약금은 5만 원·기복님 카드 수납·월말 정산·초기 1개월 카드수수료 기복님 부담(`deposit`), 대행료는 $9.90(`fee`).
`/api/salons`가 두 값을 그대로 내려주므로 배포 후 조건 확인은 API 한 번으로 끝난다.

## 6. API

| 메서드 | 경로 | 인증 | 동작 |
|---|---|---|---|
| POST | `/api/intake` | 없음(IP 레이트리밋 20/10분) | 접수 → `{id, state, links:{customer, shop}}` |
| POST | `/api/cases/:id/pay` | 운영 토큰 | 결제 대사 완료 → `awaiting_shop` |
| POST | `/api/cases/:id/refunded` | 운영 토큰 | `refund_due → refunded` 기록(멱등) |
| GET | `/api/cases` · `/api/cases/:id` | 운영 토큰 | 목록/상세(경고 포함) |
| POST | `/api/maintenance/expire` | 운영 토큰 | 기한 만료 일괄 정리 |
| POST | `/api/admin/purge` | 운영 토큰 | `TEST-` 접수 전부 삭제 |
| GET | `/shop/<token>` · POST `/mark` `/submit` `/none` | 서명 링크 | 매장 가능/불가 |
| GET | `/c/<token>` · POST `/retry` `/refund` | 서명 링크 | 고객 재제안/환불 |
| GET | `/op` | 운영 쿠키 | 운영자 대시보드(경고·링크·결제/환불 버튼) |
| GET | `/api/health` · `/api/salons` | 없음 | 상태·매장 설정(`deposit`·`fee` 포함) |

- 접수 본문: `{salon, party, slots:["YYYY-MM-DDTHH:MM", …], flags:[], lang:"en"|"ko", contact:{channel,value}, test:false}`
- `test: true`면 ID가 `TEST-…`로 시작하고 `/api/admin/purge`로 한 번에 지워진다.

## 7. 보안

- **건별 서명 링크**: `HMAC-SHA256(LINK_SECRET, {r:"shop"|"cust", c:caseId})`. ID를 알아도 서명이 없으면 404.
  매장 링크와 고객 링크는 역할이 달라 서로 바꿔 쓸 수 없다.
- **비밀값**: `LINK_SECRET`, `OPS_TOKEN`은 Worker secret으로만. 저장소·`wrangler.toml`에 없다.
- **운영자**: `/op`는 키 입력 → `HttpOnly; Secure; SameSite=Lax` 서명 쿠키. API는 `Authorization: Bearer`.
- **외부 발송 없음**: 카톡·메일·PayPal 호출 코드 0. 매장/고객에게 보낼 링크는 운영자가 복사해 보낸다.

## 8. 배포

```bash
python3 deploy/deploy_salon_worker.py          # KV 확보 → 모듈 업로드 → 시크릿 → workers.dev → health
python3 deploy/deploy_salon_worker.py --dry    # 미리보기
```

- 토큰: `/workspace/.secrets/cf_token` (Workers Scripts/KV 권한), `salon_link_secret`, `salon_ops_token`(600, 없으면 생성)
- 계정 `d4e5b47ffd3c5961b46a879e95e2cfea` · 서브도메인 `slij2005`
- API 업로드 시 `workers.dev` 라우트가 기본 꺼져 있을 수 있어 스크립트가 켠다.
- wrangler를 쓰는 PC에서는 `wrangler.toml`의 `id`를 KV ID로 채우고 `wrangler deploy` → `wrangler secret put LINK_SECRET|OPS_TOKEN`.

## 9. 검증 (2026-12-07)

| 구분 | 결과 |
|---|---|
| 로컬 하네스 `node test/local_flow.mjs` | **41/41 PASS** (상태 전이·정책 2종·검증·서명 위조·정원 경고) |
| 라이브 E2E `python3 test/live_e2e.py` | **20/20 PASS** — 접수→1순위 불가/2순위 확정, 전체 불가→2차 재제안→확정, 2차 불가→`refund_due`→`refunded`, 즉시 환불, 지난·중복 시각 거부, 서명 위조 404, 무토큰 401 |
| 테스트 데이터 | 전부 `test:true`/`TEST-`, 검증 후 `/api/admin/purge`로 삭제 |
| 스크린샷 | `work/kpass_beauty_sns/proof/worker_salon_flow_1207.png`(매장), `..._customer.png`(고객) |
| 12/07 재배포(1.0.1) | `deposit.note` 정산 조건 교체 · `/api/salons`에 `deposit`·`fee` 노출 · `/api/health` 200(`version:"1.0.1"`) · `/op` 200 · `/api/cases` `{"ok":true,"cases":[]}` 유지 · 시크릿 값 미회전(파일 값 재등록) |

## 10. 알아 둘 제약 (KV)

- KV는 **최종 일관성**이다. 다른 지역에서 방금 쓴 값이 최대 60초 늦게 보일 수 있다.
  → 한 사람이 한 건을 순서대로 누르는 흐름이라 실사용 영향은 작지만, **동시에 같은 건을 두 사람이 누르는 경합**은
  원자적으로 막지 못한다(마지막 쓰기 승리). 파일럿 볼륨(하루 12건)에서는 수용하고, 건수가 늘면
  D1/Durable Object로 옮기는 것이 맞다(코드는 `engine.js` 한 곳만 바꾸면 되게 분리했다).
- 운영자 화면의 경고(중복 시각·정원)는 KV 목록을 훑어 계산하므로 지연이 있으면 몇 초 늦게 반영될 수 있다.
- `tick`(cron) 없이 **읽기 시점 만료**로 처리한다. 아무도 열지 않은 건은 상태가 늦게 바뀌지만
  `POST /api/maintenance/expire`로 일괄 정리할 수 있다.

## 11. 실운영 연결 (승인 후)

1. `/book` 결제 성공 시 `POST /api/intake`를 호출하고 `links.customer`·`links.shop`을 저장한다.
   (현재는 kpass-booking Worker가 D1에 저장 → 이 Worker로 중계하는 한 줄이 필요)
2. 매장에는 `links.shop`을 카톡으로, 고객에게는 `links.customer`를 보낸다(운영자가 복사, 자동 발송 없음).
3. `/op`에서 결제 대사(`Mark deposit checked`) → 매장 응답 대기 → 환불 대기 건은 사람이 PayPal에서 환불 후 `환불 완료 기록`.
4. 미확정 사실: **파일럿 개시 서면 승인**(매장 이사님), **예약금 VAT 포함 여부**(총액 5만 원 기준 — 포함/별도에 따라 정산 금액이 달라짐).
   외국인 창구(평일 12:00–17:00)와 예약금 수납 주체는 12/05 통화·12/07 정합화로 확정: 예약금 5만 원은
   **기복님이 카드로 수납하고 월말에 매장과 정산**(세금계산서), **초기 1개월 카드수수료는 기복님 부담**
   (`SALONS.spa_heum.deposit` = `collectedBy:"kpass"` · `settlement:"month_end"` · `cardFee{initialMonths:1,paidBy:"kpass"}`).
