// 서버 렌더 HTML — 의존 0, JS 0(폼 POST만). 네이티브 select/datepicker 미사용(칩 UI).
// 톤: 미니멀·리퀴드글라스(Apple/Toss) — 장식 배지·무목적 카드 없음.
import { humanSlot, humanStamp, upcomingDays, dayLabel, hourOptions, isSlot } from "./time.js";

export function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

const T = {
  shop_title: { en: "Spa Heum · availability", ko: "스파 헤움 · 가능 여부" },
  shop_h1: { en: "Which times work?", ko: "가능한 시간을 알려 주세요" },
  case: { en: "Request", ko: "접수" },
  round: { en: "Round", ko: "회차" },
  guest: { en: "guest", ko: "명" },
  guests: { en: "guests", ko: "명" },
  rank: { en: "Choice", ko: "순위" },
  available: { en: "Available", ko: "가능" },
  unavailable: { en: "Not available", ko: "불가" },
  send: { en: "Send result", ko: "결과 보내기" },
  all_no: { en: "None of these work", ko: "모두 불가" },
  hint_mark: { en: "Tap Available or Not available for each choice, then send once.", ko: "후보마다 가능/불가를 누른 뒤 한 번만 보내 주세요." },
  already: { en: "This request has already been handled.", ko: "이미 처리된 접수입니다." },
  confirmed_line: { en: "Confirmed", ko: "확정" },
  screening: { en: "Before the visit (shop rules)", ko: "방문 전 확인 (매장 기준)" },
  shop_note: { en: "The shop decides each case; a request may not be confirmed.", ko: "최종 판단은 매장이 하며, 이 접수는 확정되지 않을 수 있습니다." },
  foreign: { en: "Foreign guests: weekday 12:00–17:00 window first.", ko: "외국인 게스트: 평일 12:00–17:00 창구 우선." },
  cap: { en: "2 guests per time slot (a 3rd only when a slot is spare).", ko: "타임당 2명(빈 타임은 3명까지)." },
  deadline: { en: "Reply by", ko: "응답 기한" },
  rehearsal: { en: "Rehearsal", ko: "리허설" },
  testonly: { en: "Test request — no real booking or payment.", ko: "테스트 접수 — 실제 예약·결제 없음." },
  status: {
    awaiting_payment: { en: "Waiting for the deposit check", ko: "결제 확인 대기" },
    awaiting_shop: { en: "The shop is checking", ko: "매장 확인 중" },
    offer_retry: { en: "New times needed", ko: "새 시간 필요" },
    confirmed: { en: "Confirmed", ko: "확정" },
    refund_due: { en: "Full refund pending", ko: "전액 환불 대기" },
    refunded: { en: "Refund recorded", ko: "환불 완료" },
    manual_review: { en: "With the team", ko: "담당자 확인 중" },
  },
  your_times: { en: "Your times", ko: "희망 시간" },
  new_times: { en: "Your new times", ko: "새 희망 시간" },
  waiting_pay_body: {
    en: "We check the $9.90 booking fee payment before the shop can review your times.",
    ko: "매장 검토 전에 대행료 $9.90 결제를 확인합니다.",
  },
  waiting_shop_body: {
    en: "Nothing is confirmed yet. We will let you know as soon as the shop answers.",
    ko: "아직 확정되지 않았습니다. 매장 답변이 오면 바로 알려드립니다.",
  },
  offer_body: {
    en: "None of your times works for the shop. You can send one or two new times once, or take a full refund now.",
    ko: "제시한 시간이 모두 어려워요. 새 시간을 1~2개 한 번만 보내시거나, 지금 전액 환불을 선택하실 수 있어요.",
  },
  confirmed_body: {
    en: "Your appointment is held. We will send the visit details separately.",
    ko: "예약이 확정되었습니다. 방문 안내는 별도로 보내드립니다.",
  },
  refund_body: {
    en: "A full refund is being prepared. A person on our team processes it and will confirm when it is done.",
    ko: "전액 환불을 준비하고 있습니다. 담당자가 직접 처리한 뒤 완료를 안내드립니다.",
  },
  refunded_body: { en: "The full refund has been recorded.", ko: "전액 환불 처리가 기록되었습니다." },
  review_body: {
    en: "A person on our team is reviewing this request and will contact you.",
    ko: "담당자가 이 접수를 확인하고 연락드립니다.",
  },
  first_choice: { en: "1st choice", ko: "1순위" },
  second_choice: { en: "2nd choice", ko: "2순위" },
  add_time: { en: "Optional second time", ko: "두 번째 시간 (선택)" },
  send_times: { en: "Send new times", ko: "새 시간 보내기" },
  refund_now: { en: "Take a full refund", ko: "전액 환불 받기" },
  refund_wait: { en: "Don't wait — full refund", ko: "기다리지 않고 전액 환불" },
  refund_while_shop: { en: "You can also stop here and take a full refund.", ko: "여기서 멈추고 전액 환불을 받으실 수도 있어요." },
  cancel_rule: { en: "Cancellation", ko: "취소 규정" },
  lang_switch: { en: "한국어", ko: "English" },
  err: { en: "Please check the highlighted part.", ko: "입력하신 내용을 확인해 주세요." },
  intake_title: { en: "Rehearsal intake", ko: "리허설 접수" },
  party: { en: "Guests", ko: "인원" },
  screening_title: { en: "Shop rules (12/05)", ko: "매장 기준 사전 확인 (12/05)" },
  contact: { en: "Kakao or email for the reply (optional)", ko: "답변 받을 카카오톡/이메일 (선택)" },
  submit_request: { en: "Create request", ko: "접수 만들기" },
  note_rehearsal: {
    en: "Rehearsal only. No message is sent and no money moves.",
    ko: "리허설 전용입니다. 메시지 발송·금전 이동이 없습니다.",
  },
  shop_link: { en: "Shop link", ko: "매장 링크" },
  customer_link: { en: "Customer link", ko: "고객 링크" },
  mark_paid: { en: "Mark deposit checked", ko: "결제 확인 처리" },
  copy: { en: "Copy", ko: "복사" },
  ops_title: { en: "Operations", ko: "운영" },
  ops_token: { en: "Operations key", ko: "운영 키" },
  sign_in: { en: "Sign in", ko: "들어가기" },
  refund_done: { en: "Record refund", ko: "환불 완료 기록" },
  tidy: { en: "Apply deadlines", ko: "기한 만료 정리" },
  purge: { en: "Delete test requests", ko: "테스트 접수 삭제" },
  none: { en: "No requests yet.", ko: "접수가 없습니다." },
  warnings: { en: "Checks", ko: "확인 사항" },
};

export function t(lang, key) {
  const v = T[key];
  if (!v) return key;
  return v[lang] || v.en;
}

function statusPill(state, lang) {
  const label = (T.status[state] || { en: state, ko: state })[lang] || state;
  return `<span class="pill pill-${esc(state)}">${esc(label)}</span>`;
}

function layout({ title, lang, salon, body, otherLangHref }) {
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<style>
:root{
  --bg:#f6f6f8; --ink:#111114; --muted:#6b6b73; --line:#e3e3e8; --card:rgba(255,255,255,.72);
  --tint:#111114; --ok:#0f7a4d; --warn:#a25b00; --err:#b3261e; --radius:18px;
}
@media (prefers-color-scheme: dark){
  :root{ --bg:#0e0e10; --ink:#f2f2f5; --muted:#9a9aa3; --line:#2a2a30; --card:rgba(28,28,32,.72); --tint:#f2f2f5; --ok:#4fd39a; --warn:#e0a355; --err:#ff8a80; }
}
*{box-sizing:border-box}
html,body{margin:0}
body{
  background:radial-gradient(1200px 600px at 50% -10%, rgba(120,140,255,.16), transparent 60%), var(--bg);
  color:var(--ink); font:16px/1.55 -apple-system,BlinkMacSystemFont,"SF Pro Text","Pretendard","Apple SD Gothic Neo","Segoe UI",Roboto,sans-serif;
  -webkit-font-smoothing:antialiased; min-height:100vh;
}
.wrap{max-width:560px;margin:0 auto;padding:28px 20px 64px}
header.top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:22px}
.brand{display:flex;flex-direction:column;gap:2px}
.brand strong{font-size:15px;letter-spacing:.01em}
.brand span{font-size:12px;color:var(--muted)}
a{color:inherit}
.lang{font-size:13px;color:var(--muted);text-decoration:none;border:1px solid var(--line);border-radius:999px;padding:6px 12px}
.card{background:var(--card);backdrop-filter:blur(18px) saturate(140%);-webkit-backdrop-filter:blur(18px) saturate(140%);border:1px solid var(--line);border-radius:var(--radius);padding:22px}
h1{font-size:22px;line-height:1.3;margin:0 0 6px;letter-spacing:-.01em}
h2{font-size:15px;margin:0 0 10px;letter-spacing:.01em}
p{margin:0 0 12px}
.muted{color:var(--muted);font-size:14px}
.meta{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px;font-size:13px;color:var(--muted)}
.pill{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:4px 11px;font-size:13px;border:1px solid var(--line);background:rgba(127,127,127,.08)}
.pill::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.6}
.pill-confirmed{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 35%,var(--line))}
.pill-refund_due,.pill-manual_review{color:var(--warn);border-color:color-mix(in srgb,var(--warn) 35%,var(--line))}
.pill-refunded{color:var(--muted)}
.rows{display:flex;flex-direction:column;gap:10px;margin:14px 0}
.row{display:flex;align-items:center;gap:12px;border:1px solid var(--line);border-radius:14px;padding:12px 14px;background:rgba(255,255,255,.35)}
@media (prefers-color-scheme: dark){.row{background:rgba(255,255,255,.03)}}
.rank{width:24px;height:24px;border-radius:8px;display:grid;place-items:center;background:rgba(127,127,127,.14);font-size:12px;font-weight:600;flex:none}
.row .slot{flex:1;font-variant-numeric:tabular-nums;font-size:15px}
.actions{display:flex;gap:8px}
button{font:inherit;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.6);color:var(--ink);padding:10px 14px;cursor:pointer}
@media (prefers-color-scheme: dark){button{background:rgba(255,255,255,.06)}}
button:hover{border-color:color-mix(in srgb,var(--ink) 22%,var(--line))}
button.primary{background:var(--tint);color:var(--bg);border-color:var(--tint);font-weight:600}
button.primary:hover{opacity:.9}
button.ghost{background:transparent}
button.small{padding:7px 12px;font-size:14px;border-radius:10px}
button[aria-pressed="true"].ok{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 55%,var(--line));background:color-mix(in srgb,var(--ok) 10%,transparent)}
button[aria-pressed="true"].no{color:var(--err);border-color:color-mix(in srgb,var(--err) 45%,var(--line));background:color-mix(in srgb,var(--err) 8%,transparent)}
.choices{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 6px}
.choices+.choices{margin-top:-0px}
.chip{position:relative;display:inline-flex}
.chip input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.chip>span{display:inline-flex;align-items:center;justify-content:center;min-width:44px;padding:8px 10px;border-radius:999px;border:1px solid var(--line);font-size:13.5px;cursor:pointer;background:rgba(255,255,255,.4)}
@media (prefers-color-scheme: dark){.chip>span{background:rgba(255,255,255,.04)}}
.chip input:checked+span{background:var(--tint);color:var(--bg);border-color:var(--tint);font-weight:600}
.chip input:focus-visible+span{outline:2px solid color-mix(in srgb,var(--ink) 35%,transparent);outline-offset:2px}
.field{display:block;margin:14px 0 4px}
.field>label{display:block;font-size:13px;color:var(--muted);margin-bottom:7px}
input[type=text],input[type=email]{width:100%;font:inherit;padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.55);color:var(--ink)}
@media (prefers-color-scheme: dark){input[type=text],input[type=email]{background:rgba(255,255,255,.05)}}
.notice{border-left:3px solid var(--warn);padding:10px 12px;border-radius:8px;background:color-mix(in srgb,var(--warn) 8%,transparent);font-size:14px;margin:12px 0}
.notice.ok{border-color:var(--ok);background:color-mix(in srgb,var(--ok) 8%,transparent)}
.notice.err{border-color:var(--err);background:color-mix(in srgb,var(--err) 8%,transparent)}
.stamp{font-variant-numeric:tabular-nums}
ul.plain{list-style:none;padding:0;margin:8px 0}
ul.plain li{padding:6px 0;border-bottom:1px solid var(--line);font-size:15px}
ul.plain li:last-child{border-bottom:0}
.foot{margin-top:22px;font-size:12px;color:var(--muted);text-align:center}
.linkbox{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;word-break:break-all;background:rgba(127,127,127,.09);border-radius:10px;padding:9px 11px;margin:4px 0 10px}
.opcase{border:1px solid var(--line);border-radius:16px;padding:16px;margin-bottom:12px;background:var(--card)}
.ophead{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:8px}
.opid{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px}
.tag{font-size:12px;border:1px solid var(--line);border-radius:6px;padding:2px 7px;color:var(--muted)}
.warn{font-size:13px;color:var(--warn)}
.warn.error{color:var(--err)}
form.inline{display:inline}
.stack{display:flex;flex-direction:column;gap:10px}
.split{display:flex;gap:10px;flex-wrap:wrap}
@media (max-width:380px){.wrap{padding:20px 14px 48px} .card{padding:18px} .row{padding:11px 12px} h1{font-size:20px}}
</style>
</head>
<body>
<div class="wrap">
<header class="top">
  <div class="brand"><strong>${esc(salon ? salon.name[lang] || salon.name.en : "K-Pass Beauty")}</strong><span>${lang === "ko" ? "예약 자동화 · 리허설" : "Booking flow · rehearsal"}</span></div>
  ${otherLangHref ? `<a class="lang" href="${esc(otherLangHref)}">${esc(t(lang, "lang_switch"))}</a>` : ""}
</header>
${body}
<div class="foot">${esc(t(lang, "note_rehearsal"))}</div>
</div>
</body>
</html>`;
}

export function partyLabel(n, lang) {
  if (lang === "ko") return `${n}명`;
  return `${n} ${n === 1 ? "guest" : "guests"}`;
}

function slotRow(rank, slot, lang, extra = "") {
  return `<div class="row"><span class="rank">${rank}</span><span class="slot">${esc(humanSlot(slot, lang))} <span class="muted">KST</span></span>${extra}</div>`;
}

// ── 매장 화면 ─────────────────────────────────────────────
export function shopPage(c, salon, { lang = "en", base, error } = {}) {
  const t_ = (k) => t(lang, k);
  const round = c.round;
  const slots = c.slots[round] || [];
  const marks = (c.marks && c.marks[round]) || {};
  const rankName = (i) => String.fromCharCode(65 + i);
  let body = `<div class="card">
  <div class="meta"><span class="opid">${esc(c.id)}</span><span>· ${esc(t_("round"))} ${round}</span><span>· ${esc(partyLabel(c.party, lang))}</span>${c.test ? `<span class="tag">${esc(t_("rehearsal"))}</span>` : ""}</div>
  <h1>${esc(t_("shop_h1"))}</h1>
  <p class="muted">${esc(humanStamp(c.createdAt, lang))}</p>`;

  if (c.flags && c.flags.length) {
    body += `<div class="notice"><strong>${esc(t_("screening"))}</strong><br>${c.flags
      .map((f) => esc(`${(salon.screening[f] || {}).label?.[lang] || f} — ${(salon.screening[f] || {}).shopNote?.[lang] || ""}`))
      .join("<br>")}
      <br><small>${esc(t_("shop_note"))}</small></div>`;
  }

  const pending = c.state === "awaiting_shop" && c.round === round;
  if (!pending) {
    const line = c.state === "confirmed" ? `${esc(t_("confirmed_line"))} · ${esc(humanSlot(c.chosen, lang))}` : statusPill(c.state, lang);
    body += `<div class="notice ok">${line}</div><p class="muted">${esc(t_("already"))}</p>`;
  } else {
    body += `<h2>${esc(t_("rank"))}</h2><div class="rows">`;
    slots.forEach((s, i) => {
      const m = marks[i];
      body += `<div class="row"><span class="rank">${rankName(i)}</span><span class="slot">${esc(humanSlot(s, lang))} <span class="muted">KST</span></span>
      <form class="inline" method="post" action="${esc(base)}/mark"><input type="hidden" name="i" value="${i}"><input type="hidden" name="v" value="ok"><button class="small ok" type="submit" aria-pressed="${m === "ok"}" aria-label="${esc(t_("available"))} ${i + 1}">${esc(t_("available"))}</button></form>
      <form class="inline" method="post" action="${esc(base)}/mark"><input type="hidden" name="i" value="${i}"><input type="hidden" name="v" value="no"><button class="small no" type="submit" aria-pressed="${m === "no"}" aria-label="${esc(t_("unavailable"))} ${i + 1}">${esc(t_("unavailable"))}</button></form></div>`;
    });
    body += `</div>
    <p class="muted">${esc(t_("hint_mark"))}</p>
    <div class="split">
      <form method="post" action="${esc(base)}/submit"><button class="primary" type="submit">${esc(t_("send"))}</button></form>
      <form method="post" action="${esc(base)}/none"><button class="ghost" type="submit">${esc(t_("all_no"))}</button></form>
    </div>`;
  }

  body += `<ul class="plain muted" style="margin-top:16px">
    <li>${esc(t_("cap"))}</li>
    <li>${esc(salon.foreignWindow.note[lang] || salon.foreignWindow.note.en)}</li>
  </ul>`;
  if (error) body += `<div class="notice err">${esc(error)}</div>`;
  body += `</div>`;
  return layout({ title: `${salon.name.en} · ${c.id}`, lang, salon, body, otherLangHref: `?lang=${lang === "en" ? "ko" : "en"}` });
}

// ── 고객 화면 ─────────────────────────────────────────────
function chipGroup(name, items, selected, lang) {
  return items
    .map(
      (it) =>
        `<label class="chip"><input type="radio" name="${esc(name)}" value="${esc(it.value)}"${it.value === selected ? " checked" : ""}><span>${esc(it.label)}</span></label>`
    )
    .join("");
}

export function timePicker(prefix, lang, defaults, salon) {
  const days = upcomingDays(7).map((d) => ({ value: d, label: dayLabel(d, lang) }));
  const hours = hourOptions(salon.hours);
  const mins = ["00", "30"];
  const dft = defaults || { day: days[1] ? days[1].value : days[0].value, hour: "15", min: "00" };
  return `<div class="field"><label>${prefix.label}</label>
    <div class="choices">${chipGroup(`${prefix.i}_day`, days, dft.day, lang)}</div>
    <div class="choices">${chipGroup(`${prefix.i}_hour`, hours.map((h) => ({ value: h, label: h })), dft.hour, lang)}</div>
    <div class="choices">${chipGroup(`${prefix.i}_min`, mins.map((m) => ({ value: m, label: ":" + m })), dft.min, lang)}</div>
  </div>`;
}

export function composeSlot(vals, i) {
  const day = vals.get(`${i}_day`);
  const hour = vals.get(`${i}_hour`);
  const min = vals.get(`${i}_min`);
  if (!day || !hour || !min) return null;
  const s = `${day}T${hour}:${min}`;
  return isSlot(s) ? s : null;
}

export function customerPage(c, salon, { lang = "en", base, error, refundAllowed } = {}) {
  const t_ = (k) => t(lang, k);
  const state = c.state;
  let body = `<div class="card">
  <div class="meta"><span class="opid">${esc(c.id)}</span><span>· ${esc(partyLabel(c.party, lang))}</span>${c.test ? `<span class="tag">${esc(t_("rehearsal"))}</span>` : ""}</div>
  <div class="meta">${statusPill(state, lang)}${state === "awaiting_shop" ? `<span>· ${esc(t_("round"))} ${c.round}</span>` : ""}</div>
  <h1>${esc(statusLabel(state, lang))}</h1>`;
  const title = { awaiting_payment: "waiting_pay_body", awaiting_shop: "waiting_shop_body", offer_retry: "offer_body", confirmed: "confirmed_body", refund_due: "refund_body", refunded: "refunded_body", manual_review: "review_body" }[state];

  if (c.flags && c.flags.length) {
    body += `<div class="notice"><strong>${esc(t_("screening"))}</strong><br>${c.flags
      .map((f) => esc(`${(salon.screening[f] || {}).label?.[lang] || f} — ${(salon.screening[f] || {}).shopNote?.[lang] || ""}`))
      .join("<br>")}</div>`;
  }

  body += `<p>${esc(t(lang, title || "waiting_shop_body"))}</p>`;

  body += `<h2 style="margin-top:18px">${esc(c.round === 2 ? t_("new_times") : t_("your_times"))}</h2><ul class="plain">`;
  const list = c.round === 2 && c.slots[2].length ? c.slots[2] : c.slots[1];
  list.forEach((s, i) => {
    body += `<li>${esc(humanSlot(s, lang))} <span class="muted">KST</span>${c.chosen === s ? ` · <strong>${esc(t_("confirmed_line"))}</strong>` : ""}</li>`;
  });
  body += `</ul>`;

  if (state === "offer_retry") {
    if (c.due) body += `<p class="muted">${esc(t_("deadline"))}: <span class="stamp">${esc(humanStamp(c.due, lang))}</span></p>`;
    body += `<form method="post" action="${esc(base)}/retry">
      ${timePicker({ i: "a", label: t_("first_choice") }, lang, null, salon)}
      ${timePicker({ i: "b", label: t_("add_time") }, lang, null, salon)}
      <div class="split"><button class="primary" type="submit">${esc(t_("send_times"))}</button></div>
    </form>`;
    if (refundAllowed) {
      body += `<form method="post" action="${esc(base)}/refund" style="margin-top:12px"><button class="ghost" type="submit">${esc(t_("refund_now"))}</button></form>`;
    }
  }

  if (state === "awaiting_shop" && c.round === 1 && refundAllowed) {
    body += `<p class="muted" style="margin-top:16px">${esc(t_("refund_while_shop"))}</p>
    <form method="post" action="${esc(base)}/refund"><button class="ghost" type="submit">${esc(t_("refund_wait"))}</button></form>`;
  }

  if (state === "refund_due") {
    body += `<div class="notice">${esc(t_("refund_body"))}</div>`;
  }

  body += `<div class="notice" style="margin-top:18px"><strong>${esc(t_("cancel_rule"))}</strong><br>${esc(salon.cancel.rule[lang] || salon.cancel.rule.en)}${
    salon.cancel.morningStrict ? `<br><small>${esc(salon.cancel.morningStrict[lang] || salon.cancel.morningStrict.en)}</small>` : ""
  }</div>`;
  if (error) body += `<div class="notice err">${esc(error)}</div>`;
  body += `</div>`;
  return layout({ title: `${salon.name.en} · ${c.id}`, lang, salon, body, otherLangHref: `?lang=${lang === "en" ? "ko" : "en"}` });
}

export function statusLabel(state, lang) {
  const v = T.status[state] || { en: state, ko: state };
  return v[lang] || v.en;
}

// ── 접수(리허설) 화면 ────────────────────────────────────
export function intakePage(salon, { lang = "en", base, error, values } = {}) {
  const t_ = (k) => t(lang, k);
  const partyChips = [1, 2, 3, 4].map((n) => ({ value: String(n), label: `${n}${lang === "ko" ? "명" : ""}` }));
  const screenChips = Object.entries(salon.screening)
    .map(([k, v]) => `<label class="chip"><input type="checkbox" name="flags" value="${esc(k)}"><span>${esc(v.label[lang] || v.label.en)}</span></label>`)
    .join("");
  const body = `<div class="card">
  <h1>${esc(t_("intake_title"))}</h1>
  <p class="muted">${esc(salon.name[lang] || salon.name.en)} · KST</p>
  ${error ? `<div class="notice err">${esc(error)}</div>` : ""}
  <form method="post" action="${esc(base)}">
    <div class="field"><label>${esc(t_("party"))}</label><div class="choices">${chipGroup("party", partyChips, (values && values.party) || "1", lang)}</div></div>
    ${timePicker({ i: "a", label: t_("first_choice") }, lang, null, salon)}
    ${timePicker({ i: "b", label: t_("add_time") }, lang, null, salon)}
    <div class="field"><label>${esc(t_("screening_title"))}</label><div class="choices">${screenChips}</div></div>
    <div class="field"><label for="contact">${esc(t_("contact"))}</label><input id="contact" type="text" name="contact" value="${esc((values && values.contact) || "")}" autocomplete="off"></div>
    <input type="hidden" name="lang" value="${esc(lang)}">
    <div class="split" style="margin-top:18px"><button class="primary" type="submit">${esc(t_("submit_request"))}</button></div>
  </form>
</div>`;
  return layout({ title: t_("intake_title"), lang, salon, body, otherLangHref: `?lang=${lang === "en" ? "ko" : "en"}` });
}

// 접수 직후 — 양쪽 링크와 가상 결제 확인
export function handoffPage(c, salon, { lang = "en", shopUrl, customerUrl, base } = {}) {
  const t_ = (k) => t(lang, k);
  const body = `<div class="card">
  <div class="meta"><span class="opid">${esc(c.id)}</span>${c.test ? `<span class="tag">${esc(t_("rehearsal"))}</span>` : ""}</div>
  <h1>${esc(t_("shop_link"))} · ${esc(t_("customer_link"))}</h1>
  <p class="muted">${esc(t_("case"))} ${esc(c.id)}</p>
  <label class="muted">${esc(t_("customer_link"))}</label>
  <div class="linkbox">${esc(customerUrl)}</div>
  <label class="muted">${esc(t_("shop_link"))}</label>
  <div class="linkbox">${esc(shopUrl)}</div>
  <div class="split">
    ${c.state === "awaiting_payment" ? `<form method="post" action="/demo/pay"><input type="hidden" name="id" value="${esc(c.id)}"><button class="primary" type="submit">${esc(t_("mark_paid"))}</button></form>` : ""}
    <a class="lang" href="${esc(customerUrl)}">${esc(t_("customer_link"))} →</a>
    <a class="lang" href="${esc(shopUrl)}">${esc(t_("shop_link"))} →</a>
  </div>
</div>`;
  return layout({ title: c.id, lang, salon, body });
}

export function errorPage(lang, message, salon) {
  const body = `<div class="card"><h1>${esc(lang === "ko" ? "링크를 확인해 주세요" : "Check this link")}</h1><p>${esc(message)}</p></div>`;
  return layout({ title: "Link", lang, salon: salon || null, body });
}

export function indexPage() {
  const body = `<div class="card">
  <h1>K-Pass Beauty · Salon flow</h1>
  <p class="muted">Per‑case signed links for shop replies and customer re‑offers. Code-only state machine on Cloudflare Workers + KV.</p>
  <div class="split"><a class="lang" href="/demo">Rehearsal intake →</a><a class="lang" href="/op">Operations →</a></div>
</div>`;
  return layout({ title: "K-Pass Salon flow", lang: "en", salon: null, body });
}

// ── 운영자 화면 ───────────────────────────────────────────
export function loginPage({ lang = "en", error } = {}) {
  const body = `<div class="card">
  <h1>${esc(t(lang, "ops_title"))}</h1>
  ${error ? `<div class="notice err">${esc(error)}</div>` : ""}
  <form method="post" action="/op/login">
    <div class="field"><label for="key">${esc(t(lang, "ops_token"))}</label><input id="key" type="text" name="key" autocomplete="off"></div>
    <button class="primary" type="submit">${esc(t(lang, "sign_in"))}</button>
  </form>
</div>`;
  return layout({ title: t(lang, "ops_title"), lang, salon: null, body });
}

export function opsPage(cases, warnings, { lang = "en", shopUrlOf, customerUrlOf, origin } = {}) {
  const t_ = (k) => t(lang, k);
  const counts = cases.reduce((a, c) => ((a[c.state] = (a[c.state] || 0) + 1), a), {});
  let body = `<div class="card">
  <div class="ophead"><h1>${esc(t_("ops_title"))}</h1><span class="muted">${cases.length}</span></div>
  <div class="meta">${Object.entries(counts)
    .map(([k, v]) => `<span class="pill pill-${esc(k)}">${esc(statusLabel(k, lang))} ${v}</span>`)
    .join("")}</div>
  <div class="split">
    <form method="post" action="/op/maintenance"><button class="small" type="submit">${esc(t_("tidy"))}</button></form>
    <form method="post" action="/op/purge" onsubmit="return confirm('Delete all TEST- requests?')"><button class="small ghost" type="submit">${esc(t_("purge"))}</button></form>
  </div></div>`;

  if (!cases.length) body += `<div class="card" style="margin-top:12px"><p class="muted">${esc(t_("none"))}</p></div>`;

  for (const c of cases) {
    const salon = c.salon === "spa_heum" ? "Spa Heum" : c.salon;
    const w = warnings[c.id] || [];
    body += `<div class="opcase">
      <div class="ophead"><span class="opid">${esc(c.id)}</span><span>${statusPill(c.state, lang)}</span></div>
      <div class="meta"><span>${esc(salon)}</span><span>· ${esc(partyLabel(c.party, lang))}</span><span>· ${esc(t_("round"))} ${c.round}</span><span>· ${esc(c.policy)}</span>${c.test ? `<span class="tag">TEST</span>` : ""}</div>
      <ul class="plain">${(c.slots[c.round] || c.slots[1] || []).map((s) => `<li>${esc(humanSlot(s, lang))} KST${c.chosen === s ? " · <strong>✓</strong>" : ""}</li>`).join("")}</ul>
      ${c.due ? `<p class="muted">${esc(t_("deadline"))}: ${esc(humanStamp(c.due, lang))}</p>` : ""}
      ${w.map((x) => `<p class="warn ${esc(x.level)}">· ${esc(x.text)}</p>`).join("")}
      <div class="split" style="margin-top:10px">
        ${c.state === "awaiting_payment" ? `<form method="post" action="/op/pay/${esc(c.id)}"><button class="small" type="submit">${esc(t_("mark_paid"))}</button></form>` : ""}
        ${c.state === "refund_due" ? `<form method="post" action="/op/refund/${esc(c.id)}"><button class="small" type="submit">${esc(t_("refund_done"))}</button></form>` : ""}
        <a class="lang" href="${esc(shopUrlOf(c))}" target="_blank" rel="noopener">${esc(t_("shop_link"))} ↗</a>
        <a class="lang" href="${esc(customerUrlOf(c))}" target="_blank" rel="noopener">${esc(t_("customer_link"))} ↗</a>
      </div>
    </div>`;
  }
  return layout({ title: t(lang, "ops_title"), lang, salon: null, body });
}
