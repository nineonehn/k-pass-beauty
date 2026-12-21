(function () {
  var storageKey = 'kpb_ref';
  var ref = (new URLSearchParams(location.search).get('ref') || '').trim().slice(0, 60);

  // Keep the current URL usable even when the browser blocks session storage.
  try {
    if (ref) {
      sessionStorage.setItem(storageKey, ref);
    } else {
      ref = (sessionStorage.getItem(storageKey) || '').trim().slice(0, 60);
    }
  } catch (error) {
    // The referral can still pass through marked navigation links.
  }

  function track(name, params) {
    if (typeof window.gtag === 'function') {
      window.gtag('event', name, params);
    }
  }

  // 2026-12-15 P0-c — GA4 로 결제 참조 토큰(?pay=)을 보내지 않는다.
  // 2026-12-18 P0-03 — 고객이 입력한 ?shop= 원문(URL·핸들·연락처)도 보내지 않는다.
  // 분석에는 경로·언어·공식 매장 코드·카테고리·지역·유입 코드(토큰)만 남긴다.
  // 실제 이동은 link.href 그대로이므로 예약 처리에는 영향이 없다.
  function reportUrl(href) {
    try {
      var u = new URL(href, location.href);
      var sp = u.searchParams, out = [];
      var lang = sp.get('lang') || '', venue = sp.get('venue') || '', cat = sp.get('cat') || '',
          area = sp.get('area') || '', lite = sp.get('lite') || '';
      if (/^(en|ja|ko|zh|zh-hant|zh-hans|zh-tw|zh-cn|zh-hk)$/i.test(lang)) out.push('lang=' + encodeURIComponent(lang));
      if (/^(own|reco|heum|mybom|blossom|reen|swany|hyun|nail|unni1|vog2|unni3)$/.test(venue)) out.push('venue=' + encodeURIComponent(venue));
      if (/^(hair|headspa|scrub|nail|lash|esthetic|personal|wellness|any)$/.test(cat)) out.push('cat=' + encodeURIComponent(cat));
      if (/^[a-z0-9_-]{1,20}$/i.test(area)) out.push('area=' + encodeURIComponent(area));
      if (lite === '1') out.push('lite=1');
      ['ref', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach(function (k) {
        var v = sp.get(k) || '';
        if (/^[A-Za-z0-9._~%-]{1,60}$/.test(v)) out.push(k + '=' + encodeURIComponent(v));
      });
      return u.origin + u.pathname + (out.length ? '?' + out.join('&') : '');
    } catch (error) {
      return String(href || '').split('?')[0];
    }
  }

  function carryRef(link) {
    if (!ref) return;
    var url = new URL(link.href, location.href);
    if (url.searchParams.has('ref')) return;
    url.searchParams.set('ref', ref);
    link.href = url.href;
  }

  document.querySelectorAll('a[data-keep-ref]').forEach(carryRef);

  function bindBookingClick(link) {
    carryRef(link);
    link.addEventListener('click', function () {
      var label = (link.getAttribute('aria-label') || link.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      track('booking_click', {
        ref_code: ref || 'direct',
        page: location.pathname,
        cta: link.getAttribute('data-cta') || '',
        button_id: link.id || link.getAttribute('data-cta') || 'cta',
        button_label: label,
        link_text: label,
        link_url: reportUrl(link.href),
        transport_type: 'beacon'
      });
    });
  }

  // One-page checkout at /book (2026-12-06). The landing page tracks its own
  // [data-cta] buttons inline, so those are skipped here to avoid double counts.
  document.querySelectorAll('a[href="/book"], a[href^="/book?"]').forEach(function (link) {
    if (link.hasAttribute('data-cta')) return;
    bindBookingClick(link);
  });

  // Booking now lives on /book only (2026-12-06). The earlier external form links were
  // retired and their public forms were closed on 2026-12-14, so no fallback handler is kept.

  // Old hosts (nineonehn.github.io/k-pass-beauty — the address printed in the hostel QR codes)
  // cannot serve root-absolute links: /book and / point at the bare host and 404. Send those
  // clicks to the canonical domain so a partner referral never lands on a dead page.
  // No-op on kpassbeauty.com.
  var CANONICAL_ORIGIN = 'https://kpassbeauty.com';
  var onCanonicalHost = /^(www\.)?kpassbeauty\.com$/i.test(location.hostname);

  function toCanonicalHost(link) {
    if (onCanonicalHost) return;
    var url;
    try { url = new URL(link.href, location.href); } catch (error) { return; }
    if (url.origin !== location.origin) return;
    if (url.pathname !== '/' && url.pathname.indexOf('/book') !== 0) return;
    link.href = CANONICAL_ORIGIN + url.pathname + url.search + url.hash;
  }

  document.querySelectorAll('a[href]').forEach(toCanonicalHost);

  if (ref) track('referral_visit', { ref_code: ref });
})();
