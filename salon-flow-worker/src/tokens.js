// 건별 서명 링크 토큰 — HMAC-SHA256 (Web Crypto). 비밀키는 Worker secret(LINK_SECRET)에만.
// 토큰에는 케이스 ID와 역할만 담고, 서버 저장소를 조회하지 않아도 위조 여부를 알 수 있다.

const enc = new TextEncoder();

function b64url(bytes) {
  let s = "";
  const b = new Uint8Array(bytes);
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function unb64url(str) {
  const s = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const raw = atob(s);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function key(env) {
  const secret = env.LINK_SECRET;
  if (!secret) throw new Error("LINK_SECRET missing");
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function sign(env, text) {
  const k = await key(env);
  return b64url(await crypto.subtle.sign("HMAC", k, enc.encode(text)));
}

export async function makeToken(env, role, id) {
  const payload = b64url(enc.encode(JSON.stringify({ r: role, c: id, v: 1 })));
  return `${payload}.${await sign(env, payload)}`;
}

export async function readToken(env, token, expectRole) {
  if (typeof token !== "string" || token.length > 512) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const want = await sign(env, payload);
  // 길이·내용 상수시간 비교
  if (want.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return null;
  let data;
  try {
    data = JSON.parse(new TextDecoder().decode(unb64url(payload)));
  } catch {
    return null;
  }
  if (data.v !== 1 || data.r !== expectRole || typeof data.c !== "string") return null;
  return data;
}

export async function opCookieValue(env) {
  return sign(env, "op-session-v1");
}

export async function isOpCookie(env, value) {
  if (!value) return false;
  const want = await opCookieValue(env);
  if (value.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < value.length; i++) diff |= value.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
