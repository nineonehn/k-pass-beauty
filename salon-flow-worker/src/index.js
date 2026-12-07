// Cloudflare Worker — 스파 헤움 예약 흐름 (공통 템플릿). AI 호출 0, 외부 발송 0.
import { getSalon, SALONS, FlowError } from "./config.js";
import {
  createCase, loadCase, saveCase, listCases, markPaid, shopMark, shopSubmit,
  customerAct, recordRefund, maintenance, warningsFor, publicCase, lazyExpire, keyOf,
} from "./engine.js";
import { makeToken, readToken, opCookieValue, isOpCookie, parseCookies, safeEqual } from "./tokens.js";
import { shopPage, customerPage, intakePage, handoffPage, opsPage, loginPage, indexPage, errorPage, composeSlot } from "./ui.js";
import { nowMs, isSlot } from "./time.js";

const MAX_BODY = 16 * 1024;
const LANGS = new Set(["en", "ko"]);

// ── 인메모리 레이트리밋(아이솔레이트 단위, 파일럿용) ──
const hits = new Map();
function rateLimited(ip, limit = 20, windowMs = 600000) {
  const now = nowMs();
  const cur = hits.get(ip);
  if (!cur || now - cur.t > windowMs) {
    hits.set(ip, { n: 1, t: now });
    return false;
  }
  cur.n++;
  if (hits.size > 5000) hits.clear();
  return cur.n > limit;
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data, null, 0), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extraHeaders },
  });
}
function html(body, status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", ...extraHeaders },
  });
}
function redirect(location, extraHeaders = {}) {
  return new Response(null, { status: 303, headers: { location, ...extraHeaders } });
}

function langOf(url, fallback = "en") {
  const q = url.searchParams.get("lang");
  return LANGS.has(q) ? q : LANGS.has(fallback) ? fallback : "en";
}

async function readForm(request) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > MAX_BODY) throw new FlowError("too_large", "요청이 너무 큽니다.", 413);
  const ct = (request.headers.get("content-type") || "").toLowerCase();
  // 본문이 없는 POST(툴·스크립트)는 빈 폼으로 취급. workerd는 Content-Type 없는 formData()를 던진다.
  if (!ct.includes("application/x-www-form-urlencoded") && !ct.includes("multipart/form-data")) {
    return { get: () => null, all: () => [] };
  }
  const fd = await request.formData();
  const out = { get: (k) => (fd.has(k) ? String(fd.get(k)) : null), all: (k) => fd.getAll(k).map(String) };
  return out;
}

async function readJson(request) {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new FlowError("too_large", "요청이 너무 큽니다.", 413);
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new FlowError("json", "JSON 본문이 올바르지 않습니다.");
  }
}

async function isAdmin(request, env) {
  const h = request.headers.get("authorization") || "";
  if (h.toLowerCase().startsWith("bearer ")) {
    if (safeEqual(h.slice(7).trim(), env.OPS_TOKEN || "")) return true;
  }
  const k = request.headers.get("x-ops-key");
  if (k && safeEqual(k, env.OPS_TOKEN || "")) return true;
  return false;
}

async function isOpSession(request, env) {
  if (await isAdmin(request, env)) return true;
  const cookies = parseCookies(request.headers.get("cookie"));
  return isOpCookie(env, cookies.op);
}

function requireAdmin(env) {
  if (!env.OPS_TOKEN) throw new FlowError("config", "OPS_TOKEN이 설정되지 않았습니다.", 500);
}

async function linksFor(env, c, origin) {
  const [shopToken, custToken] = await Promise.all([makeToken(env, "shop", c.id), makeToken(env, "cust", c.id)]);
  return {
    shop: `${origin}/shop/${shopToken}`,
    customer: `${origin}/c/${custToken}`,
    shopToken,
    custToken,
  };
}

async function loadForToken(env, token, role) {
  const data = await readToken(env, token, role);
  if (!data) return null;
  const c = await loadCase(env, data.c);
  return c;
}

async function touch(env, c) {
  if (lazyExpire(c)) await saveCase(env, c);
  return c;
}

// ── 라우터 ────────────────────────────────────────────────
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = url.origin;
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const ip = request.headers.get("cf-connecting-ip") || "local";
    const method = request.method;

    try {
      if (method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "access-control-allow-origin": "https://kpassbeauty.com",
            "access-control-allow-methods": "GET,POST,OPTIONS",
            "access-control-allow-headers": "content-type,authorization",
            "access-control-max-age": "86400",
          },
        });
      }

      // ── health ──
      if (path === "/api/health" || path === "/health") {
        return json({
          ok: true,
          service: "kpass-salon-flow",
          version: "1.0.1",
          kv: typeof env.KV?.get === "function",
          salons: Object.keys(SALONS),
          now: new Date(nowMs()).toISOString(),
        });
      }

      if (path === "/api/salons") {
        return json({
          salons: Object.values(SALONS).map((s) => ({
            id: s.id, name: s.name, hours: s.hours, capacity: s.capacity, policy: s.policy,
            screening: Object.keys(s.screening), foreignWindow: s.foreignWindow,
            // 예약금·대행료 조건(정산 확인용). 읽기 전용 노출 — 상태 머신과 무관.
            deposit: s.deposit, fee: s.fee,
          })),
        });
      }

      if (path === "/" && method === "GET") return html(indexPage());

      // ── 접수 API ──
      if (path === "/api/intake" && method === "POST") {
        if (rateLimited(ip)) return json({ ok: false, error: "rate_limited" }, 429);
        const body = await readJson(request);
        const c = await createCase(env, body, { origin });
        const links = await linksFor(env, c, origin);
        return json({ ok: true, id: c.id, state: c.state, test: c.test, links: { customer: links.customer, shop: links.shop } }, 201);
      }

      // ── 케이스 API (운영자) ──
      if (path === "/api/cases" && method === "GET") {
        if (!(await isAdmin(request, env))) return json({ ok: false, error: "unauthorized" }, 401);
        const cases = await listCases(env, 500);
        const warn = warningsFor(cases);
        return json({ ok: true, cases: cases.map((c) => ({ ...publicCase(c), warnings: warn[c.id] || [] })) });
      }

      let m = path.match(/^\/api\/cases\/((?:TEST-|SH-)[A-Z0-9]{6})$/);
      if (m && method === "GET") {
        if (!(await isAdmin(request, env))) return json({ ok: false, error: "unauthorized" }, 401);
        const c = await loadCase(env, m[1]);
        if (!c) return json({ ok: false, error: "not_found" }, 404);
        await touch(env, c);
        const cases = await listCases(env, 500);
        const links = await linksFor(env, c, origin);
        return json({ ok: true, case: { ...publicCase(c), history: c.history, contact: c.contact, marks: c.marks }, links: { customer: links.customer, shop: links.shop }, warnings: warningsFor(cases)[c.id] || [] });
      }

      m = path.match(/^\/api\/cases\/((?:TEST-|SH-)[A-Z0-9]{6})\/(pay|refunded)$/);
      if (m && method === "POST") {
        if (!(await isAdmin(request, env))) return json({ ok: false, error: "unauthorized" }, 401);
        const c = await loadCase(env, m[1]);
        if (!c) return json({ ok: false, error: "not_found" }, 404);
        try {
          if (m[2] === "pay") markPaid(env, c);
          else recordRefund(env, c);
          await saveCase(env, c);
        } catch (e) {
          if (e instanceof FlowError) return json({ ok: false, error: e.code, message: e.message }, e.status);
          throw e;
        }
        return json({ ok: true, case: publicCase(c) });
      }

      if (path === "/api/maintenance/expire" && method === "POST") {
        if (!(await isAdmin(request, env))) return json({ ok: false, error: "unauthorized" }, 401);
        return json({ ok: true, ...(await maintenance(env)) });
      }

      if (path === "/api/admin/purge" && method === "POST") {
        if (!(await isAdmin(request, env))) return json({ ok: false, error: "unauthorized" }, 401);
        const all = await listCases(env, 1000);
        let removed = 0;
        for (const c of all) {
          if (c.test) {
            await env.KV.delete(keyOf(c.id));
            removed++;
          }
        }
        return json({ ok: true, removed, remaining: all.length - removed });
      }

      // ── 매장 링크 ──
      m = path.match(/^\/shop\/([A-Za-z0-9_.-]+)(\/mark|\/submit|\/none)?$/);
      if (m) {
        const token = m[1];
        const action = m[2];
        const c = await loadForToken(env, token, "shop");
        if (!c) return html(errorPage("en", "This shop link is not valid. Ask K-Pass for a new one."), 404);
        const salon = getSalon(c.salon);
        await touch(env, c);
        const lang = langOf(url, c.lang);
        const base = `/shop/${token}`;

        if (method === "POST" && action) {
          try {
            const form = await readForm(request);
            if (action === "/mark") {
              shopMark(c, c.round, Number(form.get("i")), form.get("v"));
              await saveCase(env, c);
              return redirect(`${base}?lang=${lang}`);
            }
            if (action === "/submit") {
              shopSubmit(env, c, { allUnavailable: false });
              await saveCase(env, c);
              return redirect(`${base}?lang=${lang}`);
            }
            if (action === "/none") {
              shopSubmit(env, c, { allUnavailable: true });
              await saveCase(env, c);
              return redirect(`${base}?lang=${lang}`);
            }
          } catch (e) {
            if (e instanceof FlowError) {
              const fresh = (await loadCase(env, c.id)) || c;
              return html(shopPage(fresh, salon, { lang, base, error: e.message }), e.status);
            }
            throw e;
          }
        }
        return html(shopPage(c, salon, { lang, base }));
      }

      // ── 고객 링크 ──
      m = path.match(/^\/c\/([A-Za-z0-9_.-]+)(\/retry|\/refund)?$/);
      if (m) {
        const token = m[1];
        const action = m[2];
        const c = await loadForToken(env, token, "cust");
        if (!c) return html(errorPage("en", "This link is not valid or has expired. Ask K-Pass for a new one."), 404);
        const salon = getSalon(c.salon);
        await touch(env, c);
        const lang = langOf(url, c.lang);
        const base = `/c/${token}`;
        const refundAllowed = salon.policy === "two_choice_v1";

        if (method === "POST" && action) {
          try {
            const form = await readForm(request);
            if (action === "/retry") {
              const s1 = composeSlot(form, "a");
              const s2 = composeSlot(form, "b");
              const slots = [s1, s2].filter((s) => s && isSlot(s));
              const uniq = [...new Set(slots)];
              if (!uniq.length) throw new FlowError("slots_shape", lang === "ko" ? "새 희망 시간을 선택해 주세요." : "Choose at least one new time.");
              customerAct(env, c, { action: "retry", slots: uniq });
              await saveCase(env, c);
              return redirect(`${base}?lang=${lang}`);
            }
            if (action === "/refund") {
              customerAct(env, c, { action: "refund" });
              await saveCase(env, c);
              return redirect(`${base}?lang=${lang}`);
            }
          } catch (e) {
            if (e instanceof FlowError) {
              const fresh = (await loadCase(env, c.id)) || c;
              return html(customerPage(fresh, salon, { lang, base, refundAllowed, error: e.message }), e.status);
            }
            throw e;
          }
        }
        return html(customerPage(c, salon, { lang, base, refundAllowed }));
      }

      // ── 운영자 ──
      if (path === "/op" && method === "GET") {
        if (!(await isOpSession(request, env))) return html(loginPage({ lang: langOf(url) }));
        const cases = await listCases(env, 300);
        for (const c of cases) if (lazyExpire(c)) await saveCase(env, c);
        const links = {};
        for (const c of cases) links[c.id] = await linksFor(env, c, origin);
        return html(
          opsPage(cases, warningsFor(cases), {
            lang: langOf(url),
            origin,
            shopUrlOf: (c) => links[c.id].shop,
            customerUrlOf: (c) => links[c.id].customer,
          })
        );
      }

      if (path === "/op/login" && method === "POST") {
        const form = await readForm(request);
        const key = form.get("key") || "";
        if (!safeEqual(key, env.OPS_TOKEN || "__unset__")) {
          return html(loginPage({ lang: "en", error: "Key does not match." }), 401);
        }
        const cookie = await opCookieValue(env);
        return new Response(null, {
          status: 303,
          headers: {
            location: "/op",
            "set-cookie": `op=${cookie}; HttpOnly; Secure; Path=/; SameSite=Lax; Max-Age=604800`,
          },
        });
      }

      if (path === "/op/maintenance" && method === "POST") {
        if (!(await isOpSession(request, env))) return redirect("/op");
        await maintenance(env);
        return redirect("/op");
      }

      if (path === "/op/purge" && method === "POST") {
        if (!(await isOpSession(request, env))) return redirect("/op");
        const all = await listCases(env, 1000);
        for (const c of all) if (c.test) await env.KV.delete(keyOf(c.id));
        return redirect("/op");
      }

      m = path.match(/^\/op\/(pay|refund)\/((?:TEST-|SH-)[A-Z0-9]{6})$/);
      if (m && method === "POST") {
        if (!(await isOpSession(request, env))) return redirect("/op");
        const c = await loadCase(env, m[2]);
        if (c) {
          try {
            if (m[1] === "pay") markPaid(env, c);
            else recordRefund(env, c);
            await saveCase(env, c);
          } catch (e) {
            if (!(e instanceof FlowError)) throw e;
          }
        }
        return redirect("/op");
      }

      // ── 리허설 접수 ──
      if (path === "/demo") {
        if (!(await isOpSession(request, env))) return redirect("/op?next=/demo");
        const salon = getSalon("spa_heum");
        if (method === "GET") return html(intakePage(salon, { lang: langOf(url), base: "/demo" }));
        const form = await readForm(request);
        try {
          const s1 = composeSlot(form, "a");
          const s2 = composeSlot(form, "b");
          const slots = [...new Set([s1, s2].filter((s) => s && isSlot(s)))];
          const c = await createCase(
            env,
            {
              salon: salon.id,
              party: Number(form.get("party") || 1),
              slots,
              flags: form.all("flags"),
              lang: form.get("lang") || "en",
              contact: { channel: "messenger", value: form.get("contact") || "" },
              test: true,
            },
            { origin }
          );
          const links = await linksFor(env, c, origin);
          return html(handoffPage(c, salon, { lang: langOf(url), shopUrl: links.shop, customerUrl: links.customer, base: `/demo` }));
        } catch (e) {
          if (e instanceof FlowError) return html(intakePage(salon, { lang: langOf(url), base: "/demo", error: e.message }), e.status);
          throw e;
        }
      }

      if (path === "/demo/pay" && method === "POST") {
        if (!(await isOpSession(request, env))) return redirect("/op");
        const form = await readForm(request);
        const id = form.get("id");
        const c = id ? await loadCase(env, id) : null;
        if (c) {
          try {
            markPaid(env, c);
            await saveCase(env, c);
          } catch (e) {
            if (!(e instanceof FlowError)) throw e;
          }
        }
        return redirect("/demo/list");
      }

      if (path === "/demo/list" && method === "GET") {
        if (!(await isOpSession(request, env))) return redirect("/op");
        return redirect("/op");
      }

      return html(errorPage("en", "Not found."), 404);
    } catch (e) {
      if (e instanceof FlowError) {
        if (path.startsWith("/api/")) return json({ ok: false, error: e.code, message: e.message }, e.status);
        return html(errorPage("en", e.message), e.status);
      }
      console.error("unhandled", e && e.stack ? e.stack : e);
      if (path.startsWith("/api/")) return json({ ok: false, error: "internal" }, 500);
      if (url.searchParams.get("debug") === "1" && (await isAdmin(request, env).catch(() => false))) {
        return new Response(`internal: ${e && e.stack ? e.stack : e}`, { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } });
      }
      return html(errorPage("en", "Something went wrong. Please try again."), 500);
    }
  },
};
