// 순수 코드 상태 머신 + KV 저장소. AI/LLM 호출 0. 외부 전송 0(메신저 문안은 운영자가 복사).
import { getSalon, POLICIES, FlowError } from "./config.js";
import { nowMs, slotToMs, isSlot, isWithinHours, fmtSlot } from "./time.js";

const ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const ACTIVE = new Set(["awaiting_shop", "offer_retry", "confirmed", "refund_due"]);

export function keyOf(id) {
  return `case:${id}`;
}

export function newId(test) {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  let s = "";
  for (const b of bytes) s += ID_ALPHABET[b % ID_ALPHABET.length];
  return (test ? "TEST-" : "SH-") + s;
}

export async function loadCase(env, id) {
  if (typeof id !== "string" || !/^(TEST-|SH-)[A-Z0-9]{6}$/.test(id)) return null;
  const raw = await env.KV.get(keyOf(id));
  return raw ? JSON.parse(raw) : null;
}

export async function saveCase(env, c) {
  c.updatedAt = nowMs();
  await env.KV.put(keyOf(c.id), JSON.stringify(c));
  return c;
}

export async function listCases(env, limit = 300) {
  const ids = [];
  let cursor;
  do {
    const page = await env.KV.list({ prefix: "case:", cursor, limit: Math.min(limit, 1000) });
    for (const k of page.keys) ids.push(k.name.slice(5));
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor && ids.length < limit);
  const out = [];
  for (const id of ids) {
    const c = await loadCase(env, id);
    if (c) out.push(c);
  }
  out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return out;
}

function cleanSlots(salon, input, label) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 3) {
    throw new FlowError("slots_shape", `${label}: 1~3개의 희망 시간이 필요합니다.`);
  }
  const seen = new Set();
  for (const s of input) {
    if (!isSlot(s)) throw new FlowError("slot_format", `${label}: 시간 형식이 올바르지 않습니다.`);
    const ms = slotToMs(s);
    if (Number.isNaN(ms)) throw new FlowError("slot_invalid", `${label}: 존재하지 않는 시간입니다.`);
    if (ms <= nowMs()) throw new FlowError("slot_past", `${label}: 지난 시간은 선택할 수 없습니다.`);
    if (seen.has(s)) throw new FlowError("slot_dup", `${label}: 같은 시간이 중복되었습니다.`);
    if (!isWithinHours(s, salon.hours)) {
      throw new FlowError("slot_hours", `${label}: 운영시간(${salon.hours.open}–${salon.hours.close}) 밖입니다.`);
    }
    seen.add(s);
  }
  return input.slice();
}

export async function createCase(env, body, { origin } = {}) {
  const salon = getSalon(body.salon || "spa_heum");
  const party = Number(body.party ?? 1);
  if (!Number.isInteger(party) || party < 1 || party > 4) {
    throw new FlowError("party", "인원은 1~4명입니다.");
  }
  const slots = cleanSlots(salon, body.slots, "희망 시간");
  const flags = Array.isArray(body.flags) ? [...new Set(body.flags)] : [];
  for (const f of flags) if (!salon.screening[f]) throw new FlowError("flag", `알 수 없는 사전확인 항목: ${f}`);

  const lang = body.lang === "ko" ? "ko" : "en";
  const policyId = salon.policy;
  const policy = POLICIES[policyId];
  if (!policy) throw new FlowError("policy", "지원하지 않는 정책입니다.");

  const test = body.test === true || body.test === "true" || body.test === 1;
  const id = newId(test);
  const t = nowMs();
  const c = {
    id,
    salon: salon.id,
    party,
    policy: policyId,
    state: "awaiting_payment",
    round: 1,
    slots: { 1: slots, 2: [] },
    chosen: null,
    marks: { 1: {}, 2: {} },
    contact: sanitizeContact(body.contact),
    flags,
    lang,
    source: typeof body.source === "string" ? body.source.slice(0, 120) : "",
    test,
    createdAt: t,
    paidAt: null,
    due: null,
    history: [{ at: t, step: "created" }],
  };
  await saveCase(env, c);
  return c;
}

function sanitizeContact(v) {
  const out = { channel: "none", value: "" };
  if (!v || typeof v !== "object") return out;
  const value = String(v.value || "").trim().slice(0, 120);
  if (!value) return out;
  if (v.channel === "email" && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) return { channel: "email", value };
  if (v.channel === "messenger" || v.channel === "kakao" || v.channel === "whatsapp") {
    return { channel: "messenger", value };
  }
  return out;
}

function audit(c, step) {
  c.history.push({ at: nowMs(), step });
  if (c.history.length > 80) c.history = c.history.slice(-80);
}

function dueFor(c, salon) {
  const policy = POLICIES[c.policy];
  if (!policy.replyHours) return null;
  const earliest = c.slots[1].map(slotToMs).filter((n) => !Number.isNaN(n)).sort((a, b) => a - b)[0];
  const byReply = nowMs() + policy.replyHours * 3600 * 1000;
  if (!earliest) return byReply;
  const byLead = earliest - (policy.leadHours || 0) * 3600 * 1000;
  return Math.min(byReply, byLead);
}

export function markPaid(env, c) {
  if (c.state !== "awaiting_payment") {
    if (c.paidAt) return c; // 멱등
    throw new FlowError("state", "결제 대기 상태가 아닙니다.");
  }
  c.paidAt = nowMs();
  c.state = "awaiting_shop";
  audit(c, "payment_matched");
  return c;
}

export function shopMark(c, round, index, value) {
  if (!["ok", "no"].includes(value)) throw new FlowError("mark", "가능/불가 중 하나입니다.");
  const slots = c.slots[round] || [];
  if (!Number.isInteger(index) || index < 0 || index >= slots.length) {
    throw new FlowError("mark_index", "후보 순위를 확인하세요.");
  }
  if (c.state !== "awaiting_shop" || c.round !== round) {
    throw new FlowError("state", "이미 처리된 건입니다.");
  }
  c.marks[round] = c.marks[round] || {};
  c.marks[round][index] = value;
  audit(c, `shop_mark:r${round}:${index}:${value}`);
  return c;
}

export function shopSubmit(env, c, { allUnavailable = false } = {}) {
  const salon = getSalon(c.salon);
  const policy = POLICIES[c.policy];
  const round = c.round;
  if (c.state !== "awaiting_shop") throw new FlowError("state", "이미 처리된 건입니다.");
  const slots = c.slots[round] || [];
  const marks = c.marks[round] || {};
  if (allUnavailable) for (let i = 0; i < slots.length; i++) marks[i] = "no";
  const unmarked = slots.map((_, i) => i).filter((i) => !marks[i]);
  if (unmarked.length) throw new FlowError("unmarked", "모든 후보에 가능/불가를 표시해 주세요.");

  const okIndex = slots.map((_, i) => i).find((i) => marks[i] === "ok");
  if (okIndex !== undefined) {
    const chosen = slots[okIndex];
    const chosenMs = slotToMs(chosen);
    if (Number.isNaN(chosenMs) || chosenMs <= nowMs()) {
      throw new FlowError("slot_past", "이미 지난 시간은 확정할 수 없습니다. 고객에게 새 시간을 안내하거나 환불 대기로 전환하세요.");
    }
    c.state = "confirmed";
    c.chosen = chosen;
    c.due = null;
    audit(c, `shop:confirmed:${chosen}`);
    return c;
  }

  // 모두 불가
  if (round === 1) {
    c.state = "offer_retry";
    c.due = policy.replyHours ? dueFor(c, salon) : null;
    audit(c, "shop:offer_retry");
  } else {
    c.state = "refund_due";
    c.due = null;
    audit(c, "shop:refund_due:second_round_unavailable");
  }
  return c;
}

export function customerAct(env, c, { action, slots } = {}) {
  const salon = getSalon(c.salon);
  const policy = POLICIES[c.policy];
  if (action === "retry") {
    if (c.state !== "offer_retry" || c.round !== 1) {
      throw new FlowError("state", "새 시간을 제안할 수 있는 단계가 아닙니다.");
    }
    if (c.due && nowMs() > c.due) {
      c.state = policy.unanswered === "manual_review" ? "manual_review" : "refund_due";
      c.due = null;
      audit(c, "customer:retry_after_deadline");
      return c;
    }
    const picked = cleanSlots(salon, slots, "새 희망 시간");
    if (picked.length > 2) throw new FlowError("slots_shape", "새 희망 시간은 1~2개입니다.");
    if (picked.some((s) => c.slots[1].includes(s))) {
      throw new FlowError("slot_reuse", "이미 불가한 시간 대신 새로운 후보를 입력하세요.");
    }
    c.slots[2] = picked;
    c.round = 2;
    c.state = "awaiting_shop";
    c.due = null;
    audit(c, "customer:retry");
    return c;
  }

  if (action === "refund") {
    if (!policy.customerRefundChoice) {
      throw new FlowError("no_refund_choice", "이 정책에는 즉시 환불 선택이 없습니다. 담당자 검토로 넘깁니다.");
    }
    const allowed =
      c.state === "offer_retry" ||
      (c.state === "awaiting_shop" && c.round === 1);
    if (!allowed) throw new FlowError("state", "이 단계에서는 환불을 선택할 수 없습니다.");
    c.state = "refund_due";
    c.due = null;
    audit(c, "customer:refund");
    return c;
  }

  throw new FlowError("action", "알 수 없는 요청입니다.");
}

export function recordRefund(env, c) {
  if (c.state === "refunded") return c;
  if (c.state !== "refund_due") throw new FlowError("state", "환불 대기 건이 아닙니다.");
  c.state = "refunded";
  audit(c, "refund_recorded");
  return c;
}

// 읽기 시점의 지연 만료 — 유휴 건이 영원히 waiting으로 남지 않게.
export function lazyExpire(c) {
  const now = nowMs();
  const policy = POLICIES[c.policy];
  let changed = false;
  if (c.state === "offer_retry" && c.due && now > c.due) {
    c.state = policy.unanswered === "manual_review" ? "manual_review" : "refund_due";
    c.due = null;
    audit(c, `expire:reply_deadline→${c.state}`);
    changed = true;
  }
  if (c.state === "awaiting_shop" && c.round === 2) {
    const last = (c.slots[2] || []).map(slotToMs).filter((n) => !Number.isNaN(n)).sort((a, b) => b - a)[0];
    if (last && last < now) {
      if (policy.id === "two_choice_v1") {
        c.state = "refund_due";
        audit(c, "expire:second_round_candidates_elapsed");
      } else {
        c.state = "manual_review";
        audit(c, "expire:candidates_elapsed");
      }
      c.due = null;
      changed = true;
    }
  }
  return changed;
}

export async function maintenance(env) {
  const cases = await listCases(env, 1000);
  let changed = 0;
  for (const c of cases) {
    if (["refunded", "confirmed", "manual_review"].includes(c.state)) continue;
    if (lazyExpire(c)) {
      await saveCase(env, c);
      changed++;
    }
  }
  return { scanned: cases.length, changed };
}

// 운영자 경고: 중복 시각·1차 무응답·정원 초과
export function warningsFor(cases) {
  const byId = {};
  for (const c of cases) byId[c.id] = [];
  const active = cases.filter((c) => ACTIVE.has(c.state));
  const salonOf = (c) => getSalon(c.salon);

  for (const c of active) {
    const salon = salonOf(c);
    if (c.state === "awaiting_shop" && c.round === 1) {
      const last = Math.max(...c.slots[1].map(slotToMs).filter((n) => !Number.isNaN(n)));
      if (last < nowMs()) byId[c.id].push({ level: "warn", code: "round1_overdue", text: "1차 후보 시각이 모두 지났습니다 — 매장 회신 확인 또는 환불 검토." });
    }
    // 같은 시각에 다른 건
    const mine = new Set([...(c.slots[1] || []), ...(c.slots[2] || [])]);
    for (const o of active) {
      if (o.id === c.id) continue;
      const shared = [...mine].filter((s) => (o.slots[1] || []).includes(s) || (o.slots[2] || []).includes(s));
      if (!shared.length) continue;
      for (const s of shared) {
        if (c.chosen === s && o.chosen === s) {
          byId[c.id].push({ level: "error", code: "duplicate_confirmed", text: `${s} 에 두 건이 확정되었습니다 (${o.id}).` });
        } else if (c.chosen === s || o.chosen === s) {
          byId[c.id].push({ level: "warn", code: "overlap_confirmed", text: `${s} 확정 건과 다른 진행 건이 겹칩니다 (${o.id}).` });
        }
      }
    }
    // 타임 정원
    for (const s of [...new Set([...(c.slots[1] || []), ...(c.slots[c.round] || [])])]) {
      const count = active.filter((o) => (o.slots[1] || []).includes(s) || (o.slots[2] || []).includes(s));
      if (count.length > salon.capacity.perSlot) {
        byId[c.id].push({ level: "warn", code: "slot_capacity", text: `${s} 에 진행 중인 건이 ${count.length}건 — 타임 정원 ${salon.capacity.perSlot}명 초과.` });
      }
      const day = s.slice(0, 10);
      const dayCount = active.filter((o) => [...(o.slots[1] || []), ...(o.slots[2] || [])].some((x) => x.slice(0, 10) === day));
      if (dayCount.length > salon.capacity.perDay) {
        byId[c.id].push({ level: "warn", code: "day_capacity", text: `${day} 진행 건 ${dayCount.length}건 — 하루 정원 ${salon.capacity.perDay}명 초과.` });
      }
    }
    if (c.flags && c.flags.length) {
      byId[c.id].push({ level: "info", code: "screening", text: `사전확인: ${c.flags.join(", ")}` });
    }
  }
  // 중복 제거
  for (const id of Object.keys(byId)) {
    const seen = new Set();
    byId[id] = byId[id].filter((w) => {
      const k = w.code + w.text;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  return byId;
}

export function publicCase(c) {
  return {
    id: c.id,
    salon: c.salon,
    party: c.party,
    policy: c.policy,
    state: c.state,
    round: c.round,
    slots: { 1: c.slots[1], 2: c.slots[2] },
    chosen: c.chosen,
    flags: c.flags,
    lang: c.lang,
    test: c.test,
    createdAt: c.createdAt,
    paidAt: c.paidAt,
    due: c.due,
    updatedAt: c.updatedAt,
  };
}

export function nextStepTime(c) {
  const salon = getSalon(c.salon);
  return fmtSlot(nowMs() + 3600 * 1000 * 2);
}
