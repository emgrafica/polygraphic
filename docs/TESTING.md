# Testing

## Automated checks

```sh
npm ci
npm run check
npm test
npm run build
npm run build:hosted
```

The current test suite contains 29 tests including nested cases. GitHub Actions runs checks and both builds on `main` pushes and pull requests.

| Test file              | Coverage                                                                                                                                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `test/hosted.test.js`  | Durable drafts, ownership, guest/account linking, multiple browsers, revision conflicts, publishing/export, email credentials, verification/reset, expiry, replay protection, session invalidation, disabled billing and anonymous content. |
| `test/mail.test.js`    | Resend request format, canonical account links, idempotency and safe provider failures.                                                                                                                                                     |
| `test/service.test.js` | Separate Node service, membership/billing boundary, signed events, ownership, export and plain-text validation.                                                                                                                             |

Tests use isolated databases, captured email transports or mocked Stripe behaviour; they do not need production secrets. Some Node tests start a loopback HTTP server, so the environment must allow local listening.

## Hosted local smoke check

Run `npm run dev:hosted`, then open `http://127.0.0.1:4318`. Verify the library, anonymous demo, draft creation, editing, reload persistence and presentation launch. The local adapter intentionally disables real email delivery and billing. Use a separate local database path to check fresh migrations without disturbing existing local drafts.

## Full customer journey

Use a dedicated synthetic customer and Resend's supported `delivered+label@resend.dev` recipient when testing provider delivery events without emailing a person. Review the sent message in Resend to follow the generated link. This simulates delivery and does not establish real mailbox placement or spam filtering.

1. While signed out, load the library and advance the public demo.
2. Sign up through the UI and confirm the inbox message appears.
3. In Resend, confirm delivery and open the verification URL. Confirm the address in the app; account settings should show **Email verified**.
4. Request a reset through **Forgot your password?** or account settings.
5. Follow the reset email, enter a new password twice and submit.
6. Confirm the old password fails and the new password succeeds.
7. Create a private story; edit a heading, body text and notes; save.
8. Reload, reopen the draft and confirm all edits remain.
9. Launch the presentation and verify the saved content and slide navigation.
10. Reuse consumed verification/reset links and confirm rejection. Check new-tab and existing-tab link navigation.
11. Sign out. The library/demo must remain public and the private presentation must no longer load.
12. Confirm `/api/config` reports email ready and billing not ready. Hosted billing routes must reject requests.

Do not change a real customer's password or open a customer's bearer links for testing. Never publish test drafts accidentally, include credentials in a report or use unsupported example email domains for live sends.

## Recorded results and limits

See [CUSTOMER-JOURNEY-QA.md](CUSTOMER-JOURNEY-QA.md) for the completed live journey. It includes a same-tab email-link defect that was corrected and rechecked. The synthetic user was signed out afterward; its test story stayed private.

Provider acceptance/simulated delivery, application link handling and browser playback have been tested. Real mailbox placement, large-scale load, exhaustive device coverage, accessibility conformance and disaster recovery are separate validation work; do not claim these passed from the smoke test.

## Reference grid comparison and regression

Compared both live sites in Chrome, then replaced the custom layout animation with the reference's pinned Muuri 0.9.5 engine. The motion contract is 1100ms layout with `cubic-bezier(0.45,0,0.2,1)`, 500ms show/400ms hide fades and 150ms resize debounce. Fixed 300px tiles pack into the available columns; POLYGRAPHIC keeps its own 16px gaps, bright colours and 24px corners. This intentionally means column thresholds differ from the reference's 1px gaps. Open panels are sized immediately and surrounding tiles animate, as on the reference; opening does not stretch text through a scale animation.

Browser checks covered 1400/1300/1000/800/540px viewports, rapid 800/1100/800 changes with an open story, filtering and clearing during motion, previous/next story navigation, closing with the button and Escape, empty keyword results/reset, grid/list switching and no horizontal page overflow. Existing outer tiles survive these actions; filter controls retain focus. Rectangles and Muuri positioning classes were inspected while moving and after settling. A browser-emulated reduced-motion preference was also enabled: closing/filtering settled immediately with hidden cards excluded, then the emulation and viewport were reset.

For future changes, compare actual movement with anti-pattern.ai rather than relying only on `data-layout-state`. Test repeated resizing, reversing an unfinished filter transition, filtering an expanded story, sorting, keyboard navigation, list view, narrow screens and reduced motion. Verify hidden cards cannot be focused. Application-specific spacing, content and colours are intentionally retained.

## Selected responsive layout A and illustration regression

The owner selected A for fluid squares, responsive text wrapping and viewport adaptation. A is now the default; B remains reachable at `?layout=b` with its independent Muuri controller. See [LAYOUT-OPTIONS.md](LAYOUT-OPTIONS.md).

The illustration fix was checked at 1300, 1000, 800 and 540px, including expansion, contraction, filtering and grid/list changes. At 1300px, the first card settled at 293px square and expanded to 911px square; at 1000px, it settled at 304px square, confirming fluid sizing. Mobile expansion retained wrapping content without horizontal page overflow.

For the first card, 45 DOM rectangle samples during opening and 45 during closing showed no reversals in the illustration's vertical movement (0.5px tolerance). The content surface held a single measured size throughout each sampled transition: 911px square while opening and 293px square while closing. Settled geometry matched the destination. This checks the reflow mechanism behind the reported shake; the samples are not a claim of exhaustive frame capture across every browser/device.

Recheck multiple illustration types, an open panel during resize, normal closing and Escape, filters, list view, narrow viewports and reduced motion when changing this code. Preserve the separation between the animated shell and measured content; reintroducing per-frame text reflow can recreate the illustration jump.

The selected A controller was also checked with browser-emulated reduced motion: closing and filtering settled immediately with two visible Brand stories. The emulation was cleared afterward. Previous/next navigation was verified after the panel settled.
