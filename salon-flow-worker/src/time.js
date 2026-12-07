// KST(UTC+9) 고정 시간 유틸. 슬롯 표기는 항상 "YYYY-MM-DDTHH:MM" (KST 로컬 문자열).
const KST_OFFSET_MS = 9 * 3600 * 1000;
const SLOT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function nowMs() {
  return Date.now();
}

export function isSlot(v) {
  return typeof v === "string" && SLOT_RE.test(v);
}

// "2026-12-08T15:00" (KST) → epoch ms
export function slotToMs(v) {
  if (!isSlot(v)) return NaN;
  const [d, t] = v.split("T");
  const [y, mo, da] = d.split("-").map(Number);
  const [h, mi] = t.split(":").map(Number);
  if (mo < 1 || mo > 12 || da < 1 || da > 31 || h > 23 || mi > 59) return NaN;
  const ms = Date.UTC(y, mo - 1, da, h, mi) - KST_OFFSET_MS;
  // 역변환이 같아야 실제 존재하는 날짜(2/30 등 배제)
  return fmtSlot(ms) === v ? ms : NaN;
}

// epoch ms → "YYYY-MM-DDTHH:MM" (KST)
export function fmtSlot(ms) {
  const d = new Date(ms + KST_OFFSET_MS);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

// 사람이 읽는 표기: "Mon 8 Dec · 15:00 KST"
export function humanSlot(v, lang = "en") {
  const ms = slotToMs(v);
  if (Number.isNaN(ms)) return v;
  const d = new Date(ms + KST_OFFSET_MS);
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()];
  const wdk = ["일", "월", "화", "수", "목", "금", "토"][d.getUTCDay()];
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  if (lang === "ko") return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${wdk}) ${hh}:${mi}`;
  return `${wd} ${d.getUTCDate()} ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getUTCMonth()]} · ${hh}:${mi}`;
}

export function humanStamp(ms, lang = "en") {
  if (!ms) return "";
  return humanSlot(fmtSlot(ms), lang) + " KST";
}

export function addHours(ms, h) {
  return ms + h * 3600 * 1000;
}

// 다음 7일 (오늘 포함) — 입력 UI용
export function upcomingDays(count = 7) {
  const base = nowMs();
  const out = [];
  for (let i = 0; i < count; i++) out.push(fmtSlot(base + i * 86400000).slice(0, 10));
  return out;
}

export function dayLabel(day, lang = "en") {
  const ms = slotToMs(day + "T12:00");
  const d = new Date(ms + KST_OFFSET_MS);
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()];
  const wdk = ["일", "월", "화", "수", "목", "금", "토"][d.getUTCDay()];
  if (lang === "ko") return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${wdk})`;
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${wd}`;
}

export function minutesOf(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function isWithinHours(slot, hours) {
  const t = slot.split("T")[1];
  const m = minutesOf(t);
  const open = minutesOf(hours.open);
  const last = minutesOf(hours.lastStart);
  const close = minutesOf(hours.close === "24:00" ? "00:00" : hours.close) || 24 * 60;
  return m >= open && m <= last && (hours.close === "24:00" ? true : m < close);
}

export function hourOptions(hours) {
  const open = Math.floor(minutesOf(hours.open) / 60);
  const last = Math.floor(minutesOf(hours.lastStart) / 60);
  const out = [];
  for (let h = open; h <= last; h++) out.push(String(h).padStart(2, "0"));
  return out;
}
