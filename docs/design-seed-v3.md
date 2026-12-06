# K-Pass Beauty V3 design seed

December 6, 2026 · English landing

The first screen establishes what the service does, what the $9.90 pays for, and which action starts a request. The photographed salon anchors the landing in Seoul. The visual hierarchy gives the booking controls priority while keeping the existing copy, verified shop details and language links.

| Element | Placement and spacing | Design reason |
| --- | --- | --- |
| Brand and languages | One desktop header row. Separate compact rows on narrow phones. Each language link has at least a 44 px height. | Readers can switch languages before reading the English landing. An underline marks the active language. |
| Hero | Adjacent message and image on a wide screen. Stacked image, headline and fee on a narrow screen. | The photo gives context. The opaque type area keeps the price and offer readable across image crops. |
| Intro and categories | Short gap from the intro into service selection. Six categories in one wide row or two phone rows. | Visitors pick a service before moving into the existing link or verified-shop flow. Icon labels and selected state stay visible. |
| Booking | A single bordered region groups mode tabs, the labelled field, paste control, fee, action and refund information. | Each booking path sits alongside the price and terms. On narrow screens the input and action stack, with room for touch and focus outlines. |
| Verified shops | Quiet dividers separate venues. Photo shortcuts follow the venue list and use the current /book categories. | Shop names, prices and practical details take precedence over card decoration. The three restored photos show services, with their previous illustrative caption. |
| Evidence and FAQs | Body sections use a readable text measure and repeated gutters. Areas and FAQs retain native disclosures. The two fee blocks sit together. | Visitors can scan proof, venue prices and answers at their own pace. Layout makes the venue amount and booking fee easy to distinguish. |
| Bottom booking action | The bottom action uses a nearly opaque blurred surface and safe-area padding. It yields once the booking button is visible above the dock. | Blur identifies the moving overlay while keeping the checkout entry readable. Inline sections use opaque surfaces. |

Use the existing Playfair Display and Pretendard families with system fallbacks. Keep text selectable, preserve focus styling and use the native controls with the site's visual treatment. Preserve the accessible names and alt text of existing content. Flag any proposed copy or commercial changes for separate review.

## Deployment and recovery

- Historical GitHub Pages baseline is `585c253f4ba311c738406b238cce68a92df21d97`. The pre-V3 custom-domain HTML has SHA-256 `50ff975d700496fcf2499101369c4eb8c06424a1c2c4b4ac0c39f09aaa43813e`. These identify different releases.
- Capture the custom-domain host's previous successful production deployment ID and verify its recovery option. Preserve the booking source, build configuration and existing environment bindings in the complete release.
- Apply the V3 changes to the matching live source and test the resulting preview. Verify the V3 stylesheet on the custom domain and do a read-only booking and language smoke test after production deploy. Restore the recorded previous deployment if the landing, booking flow or analytics regress.
- The conversion effect has not been measured.
