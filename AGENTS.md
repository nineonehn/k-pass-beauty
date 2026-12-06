# K-Pass Beauty landing

- Start from the source that actually serves https://kpassbeauty.com/. Compare its HTML and booking behavior to the repository head before replacing either. The historical branch `main` is unsuitable as the landing baseline.
- Review `docs/design-seed-v3.md` before changing the landing or its stylesheet.
- Keep the booking route, shop and category parameters, referral propagation, GA4 events, language guides, canonical metadata and structured data through visual changes. Preserve the current fee, refund and venue payment terms.
- Check the landing at narrow phone, tablet and desktop sizes. Verify content width, image decoding, category and booking-mode controls, keyboard-operated disclosures, and referral-aware booking links. Use a test browser with analytics delivery intercepted. Open booking screens read-only.
- Verify the production project's configuration and record its current deployment ID before deploying. The V3 review branch only contains the landing and static assets. Apply the landing patch to the complete deployment source so the booking service and its server-side integrations survive. After deployment, check the public custom domain and the booking entry.
