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
        link_url: link.href,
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

  // Tally kept only as the checkout fallback (if the PayPal SDK fails to load).
  var bookingPathnames = ['/r/vXr0r0', '/r/rDPE2X', '/r/kbEZKZ', '/r/NqoMbl'];
  document.querySelectorAll('a[href^="https://tally.so/r/"]').forEach(function (link) {
    var bookingUrl = new URL(link.href, location.href);
    if (bookingUrl.origin !== 'https://tally.so' || bookingPathnames.indexOf(bookingUrl.pathname) === -1) return;
    bindBookingClick(link);
  });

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
