// 로컬 하네스 — 배포 전 상태 머신·라우팅 검증 (KV를 메모리 Map으로 대체). 외부 호출 0.
import worker from "../src/index.js";

function mockKV() {
  const m = new Map();
  return {
    _m: m,
    async get(k) { return m.has(k) ? m.get(k) : null; },
    async put(k, v) { m.set(k, String(v)); },
    async delete(k) { m.delete(k); },
    async list({ prefix = "", cursor, limit = 1000 } = {}) {
      const keys = [...m.keys()].filter((k) => k.startsWith(prefix)).sort();
      const start = cursor ? Number(cursor) : 0;
      const slice = keys.slice(start, start + limit);
      return {
        keys: slice.map((name) => ({ name })),
        list_complete: start + limit >= keys.length,
        cursor: String(start + limit),
      };
    },
  };
}

const env = { KV: mockKV(), LINK_SECRET: "local-test-secret-0123456789", OPS_TOKEN: "local-ops-token" };
const origin = "http://local.test";
let pass = 0;
let fail = 0;
const checks = [];
function ok(cond, name, extra = "") {
  checks.push({ name, ok: !!cond, extra });
  if (cond) pass++; else fail++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : "  <<< " + extra}`);
}

async function call(path, { method = "GET", body, form, headers = {} } = {}) {
  const init = { method, headers: { ...headers } };
  if (body) {
    init.body = JSON.stringify(body);
    init.headers["content-type"] = "application/json";
  } else if (form) {
    init.body = new URLSearchParams(form).toString();
    init.headers["content-type"] = "application/x-www-form-urlencoded";
  }
  const res = await worker.fetch(new Request(origin + path, init), env);
  const text = await res.text();
  return { status: res.status, text, headers: res.headers, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
}

const admin = { authorization: "Bearer local-ops-token" };
const pad = (n) => String(n).padStart(2, "0");
function kst(offsetDays, hour, min = 0) {
  const now = new Date(Date.now() + 9 * 3600 * 1000);
  const d = new Date(now.getTime() + offsetDays * 86400000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(hour)}:${pad(min)}`;
}

// ── 0. health ──
{
  const r = await call("/api/health");
  ok(r.status === 200 && r.json.ok && r.json.kv === true, "health 200 + kv bound", r.text.slice(0, 200));
}

// ── 1. 접수 → 결제 → 매장 1순위 불가·2순위 가능 → 확정 ──
const s1 = [kst(1, 15), kst(1, 17), kst(1, 19)];
let id1, links1;
{
  const r = await call("/api/intake", { method: "POST", body: { salon: "spa_heum", party: 1, slots: s1, test: true, lang: "en", contact: { channel: "messenger", value: "@test_g" } } });
  ok(r.status === 201 && r.json.ok, "intake 201", r.text.slice(0, 300));
  id1 = r.json.id;
  links1 = r.json.links;
  ok(/^TEST-[A-Z0-9]{6}$/.test(id1), "test id format", id1);
  ok(/\/c\/.+\./.test(links1.customer) && /\/shop\/.+\./.test(links1.shop), "signed links issued", JSON.stringify(links1));
}
{
  const r = await call("/api/cases/" + id1 + "/pay", { method: "POST", headers: {} });
  ok(r.status === 401, "pay without token → 401", String(r.status));
  const p = await call("/api/cases/" + id1 + "/pay", { method: "POST", headers: admin });
  ok(p.status === 200 && p.json.case.state === "awaiting_shop", "pay → awaiting_shop", p.text.slice(0, 200));
}
let shopPath1;
{
  const u = new URL(links1.shop.replace(origin, origin));
  shopPath1 = u.pathname;
  const r = await call(shopPath1);
  ok(r.status === 200 && r.text.includes("Available") && r.text.includes("17:00"), "shop page lists candidates", r.text.slice(0, 120));
}
{
  const r1 = await call(shopPath1 + "/mark", { method: "POST", form: { i: "0", v: "no" } });
  const r2 = await call(shopPath1 + "/mark", { method: "POST", form: { i: "1", v: "ok" } });
  const r3 = await call(shopPath1 + "/mark", { method: "POST", form: { i: "2", v: "no" } });
  ok(r1.status === 303 && r2.status === 303 && r3.status === 303, "shop marks saved", `${r1.status}/${r2.status}/${r3.status}`);
  const sub = await call(shopPath1 + "/submit", { method: "POST", form: {} });
  ok(sub.status === 303, "shop submit redirect", String(sub.status));
  const c = await call("/api/cases/" + id1, { headers: admin });
  ok(c.json.case.state === "confirmed" && c.json.case.chosen === s1[1], "2nd choice confirmed (rank rule)", JSON.stringify({ st: c.json.case.state, ch: c.json.case.chosen }));
  ok(c.json.links && c.json.links.shop, "case API returns links", "");
}

// ── 2. 전체 불가 → 고객 2차 재제안 → 2차 확정 ──
let id2, links2;
{
  const r = await call("/api/intake", { method: "POST", body: { salon: "spa_heum", party: 2, slots: [kst(2, 13), kst(2, 15)], test: true, lang: "ko" } });
  id2 = r.json.id; links2 = r.json.links;
  await call("/api/cases/" + id2 + "/pay", { method: "POST", headers: admin });
  const shopPath = new URL(links2.shop).pathname;
  await call(shopPath + "/none", { method: "POST", form: {} });
  const c = await call("/api/cases/" + id2, { headers: admin });
  ok(c.json.case.state === "offer_retry" && c.json.case.due > Date.now(), "all unavailable → offer_retry with deadline", JSON.stringify({ st: c.json.case.state, due: c.json.case.due }));
  // 마감 규칙: min(24h, 최이른 후보-2h)
  const earliest = new Date(kst(2, 13) + ":00+09:00").getTime();
  ok(Math.abs(c.json.case.due - Math.min(Date.now() + 24 * 3600e3, earliest - 2 * 3600e3)) < 5000, "deadline = min(24h, earliest-2h)", String(c.json.case.due));
}
{
  const custPath = new URL(links2.customer).pathname;
  const page = await call(custPath + "?lang=ko");
  ok(page.status === 200 && page.text.includes("새 시간"), "customer retry page (ko)", "");
  // 1차 후보 재사용 거부
  const r1day = kst(2, 13).slice(0, 10);
  const reuse = await call(custPath + "/retry", { method: "POST", form: { a_day: r1day, a_hour: "13", a_min: "00", b_day: r1day, b_hour: "13", b_min: "00" } });
  ok(reuse.status === 400, "retry with round-1 slot rejected", String(reuse.status));
  const d = kst(3, 11).split("T");
  const r = await call(custPath + "/retry", { method: "POST", form: { a_day: d[0], a_hour: "11", a_min: "00", b_day: d[0], b_hour: "13", b_min: "00" } });
  ok(r.status === 303, "customer retry accepted", String(r.status));
  const c = await call("/api/cases/" + id2, { headers: admin });
  ok(c.json.case.state === "awaiting_shop" && c.json.case.round === 2, "round 2 awaiting_shop", JSON.stringify({ st: c.json.case.state, r: c.json.case.round }));
  const shopPath = new URL(links2.shop).pathname;
  const shop = await call(shopPath);
  ok(shop.text.includes("11:00") && shop.text.includes("13:00"), "shop sees only new times", "");
  await call(shopPath + "/mark", { method: "POST", form: { i: "1", v: "ok" } });
  await call(shopPath + "/mark", { method: "POST", form: { i: "0", v: "no" } });
  await call(shopPath + "/submit", { method: "POST", form: {} });
  const c2 = await call("/api/cases/" + id2, { headers: admin });
  ok(c2.json.case.state === "confirmed" && c2.json.case.chosen === kst(3, 13), "round 2 confirmed", JSON.stringify({ st: c2.json.case.state, ch: c2.json.case.chosen }));
}

// ── 3. 1차 전체 불가 → 고객 즉시 환불 → 운영자 환불 기록 ──
let id3, links3;
{
  const r = await call("/api/intake", { method: "POST", body: { salon: "spa_heum", party: 1, slots: [kst(4, 10)], test: true } });
  id3 = r.json.id; links3 = r.json.links;
  await call("/api/cases/" + id3 + "/pay", { method: "POST", headers: admin });
  const shopPath = new URL(links3.shop).pathname;
  await call(shopPath + "/none", { method: "POST", form: {} });
  const cust = await call(new URL(links3.customer).pathname + "/refund", { method: "POST", form: {} });
  ok(cust.status === 303, "customer refund accepted (two_choice)", String(cust.status));
  let c = await call("/api/cases/" + id3, { headers: admin });
  ok(c.json.case.state === "refund_due", "→ refund_due", c.json.case.state);
  const fin = await call("/api/cases/" + id3 + "/refunded", { method: "POST", headers: admin });
  ok(fin.status === 200 && fin.json.case.state === "refunded", "operator records refund → refunded", fin.text.slice(0, 120));
  const again = await call("/api/cases/" + id3 + "/refunded", { method: "POST", headers: admin });
  ok(again.status === 200, "refund record idempotent", String(again.status));
}

// ── 4. 2차 전부 불가 → refund_due ──
{
  const r = await call("/api/intake", { method: "POST", body: { salon: "spa_heum", party: 1, slots: [kst(5, 14)], test: true } });
  const id = r.json.id, links = r.json.links;
  await call("/api/cases/" + id + "/pay", { method: "POST", headers: admin });
  const shopPath = new URL(links.shop).pathname;
  await call(shopPath + "/none", { method: "POST", form: {} });
  const d = kst(6, 12).split("T");
  await call(new URL(links.customer).pathname + "/retry", { method: "POST", form: { a_day: d[0], a_hour: "12", a_min: "00", b_day: d[0], b_hour: "12", b_min: "00" } });
  await call(shopPath + "/none", { method: "POST", form: {} });
  const c = await call("/api/cases/" + id, { headers: admin });
  ok(c.json.case.state === "refund_due", "round2 all unavailable → refund_due", c.json.case.state);
}

// ── 5. 검증·보안 ──
{
  const past = await call("/api/intake", { method: "POST", body: { salon: "spa_heum", slots: ["2020-01-01T10:00"], test: true } });
  ok(past.status === 400 && past.json.error === "slot_past", "past slot rejected", past.text.slice(0, 160));
  const outside = await call("/api/intake", { method: "POST", body: { salon: "spa_heum", slots: ["2026-12-20T03:00"], test: true } });
  ok(outside.status === 400, "outside opening hours rejected", outside.text.slice(0, 160));
  const dup = await call("/api/intake", { method: "POST", body: { salon: "spa_heum", slots: [kst(6, 15), kst(6, 15)], test: true } });
  ok(dup.status === 400 && dup.json.error === "slot_dup", "duplicate slots rejected", dup.text.slice(0, 160));
  const bad = await call("/shop/" + encodeURIComponent(new URL(links1.shop).pathname.split("/").pop().replace(/.$/, "A")));
  ok(bad.status === 404, "tampered shop token → 404", String(bad.status));
  const noAuth = await call("/api/cases", {});
  ok(noAuth.status === 401, "case list without token → 401", String(noAuth.status));
  const badSalon = await call("/api/intake", { method: "POST", body: { salon: "nope", slots: [kst(6, 15)], test: true } });
  ok(badSalon.status === 400, "unknown salon rejected", String(badSalon.status));
}

// ── 5b. 정책 전환(second_required_v1): 즉시 환불 선택 없음, 2차 불가→환불 ──
{
  const { SALONS } = await import("../src/config.js");
  const prev = SALONS.spa_heum.policy;
  SALONS.spa_heum.policy = "second_required_v1";
  try {
    const r = await call("/api/intake", { method: "POST", body: { salon: "spa_heum", party: 1, slots: [kst(8, 15)], test: true } });
    const id = r.json.id, links = r.json.links;
    ok(JSON.parse((await call("/api/cases/" + id, { headers: admin })).text).case.policy === "second_required_v1", "policy switch applies to new case", "");
    await call("/api/cases/" + id + "/pay", { method: "POST", headers: admin });
    const shopPath = new URL(links.shop).pathname;
    await call(shopPath + "/none", { method: "POST", form: {} });
    const c = JSON.parse((await call("/api/cases/" + id, { headers: admin })).text).case;
    ok(c.state === "offer_retry" && c.due === null, "second_required: offer_retry without deadline", JSON.stringify({ st: c.state, due: c.due }));
    const refund = await call(new URL(links.customer).pathname + "/refund", { method: "POST", form: {} });
    ok(refund.status === 400, "second_required: customer refund refused", String(refund.status));
    const d = kst(9, 16).split("T");
    const retry = await call(new URL(links.customer).pathname + "/retry", { method: "POST", form: { a_day: d[0], a_hour: "16", a_min: "00", b_day: d[0], b_hour: "16", b_min: "00" } });
    ok(retry.status === 303, "second_required: retry allowed", String(retry.status));
    await call(shopPath + "/none", { method: "POST", form: {} });
    const c2 = JSON.parse((await call("/api/cases/" + id, { headers: admin })).text).case;
    ok(c2.state === "refund_due", "second_required: round2 all unavailable → refund_due", c2.state);
  } finally {
    SALONS.spa_heum.policy = prev;
  }
}

// ── 6. 운영자 대시보드 + 정원 경고 + 테스트 삭제 ──
{
  // 같은 시각 3건 → 타임 정원 2명 초과 경고
  const slot = kst(7, 16);
  for (let i = 0; i < 3; i++) {
    const r = await call("/api/intake", { method: "POST", body: { salon: "spa_heum", party: 1, slots: [slot], test: true } });
    await call("/api/cases/" + r.json.id + "/pay", { method: "POST", headers: admin });
  }
  const list = await call("/api/cases", { headers: admin });
  const warn = list.json.cases.flatMap((c) => c.warnings || []).some((w) => w.code === "slot_capacity");
  ok(warn, "slot capacity warning surfaced", JSON.stringify(list.json.cases.flatMap((c) => c.warnings || []).slice(0, 3)));
  const login = await call("/op/login", { method: "POST", form: { key: "local-ops-token" } });
  ok(login.status === 303 && String(login.headers.get("set-cookie")).includes("op="), "op login sets cookie", String(login.status));
  const cookie = String(login.headers.get("set-cookie")).split(";")[0];
  const dash = await call("/op", { headers: { cookie } });
  ok(dash.status === 200 && dash.text.includes(id1), "op dashboard lists case", String(dash.status));
  const badLogin = await call("/op/login", { method: "POST", form: { key: "wrong" } });
  ok(badLogin.status === 401, "wrong op key rejected", String(badLogin.status));
  const purge = await call("/api/admin/purge", { method: "POST", headers: admin });
  ok(purge.status === 200 && purge.json.removed > 0, "purge removes test cases", JSON.stringify(purge.json));
  const after = await call("/api/cases", { headers: admin });
  ok(after.json.cases.length === 0, "all test cases removed", String(after.json.cases.length));
}

console.log(`\n== ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
