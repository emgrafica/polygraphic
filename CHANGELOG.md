# Changelog

## Current testing release — 9 December 2026

- Selected responsive layout A as the default after owner comparison; retained B as a separate reusable controller and `?layout=b` option.
- Stabilised A’s expansion illustration by separating the animated rounded shell from measured content dimensions and coordinating illustration position/size independently.

- Established POLYGRAPHIC at polygraphic.app and moved the complete product/history to emgrafica/polygraphic.
- Built the public, filterable story library with 12 starter templates, animated expansion/reflow, consistent story-type colours and 24px corners.
- Replaced custom FLIP transitions with the reference’s Muuri 0.9.5 engine: persistent 300px tiles, synchronous gap filling, matching layout/fade timing, stationary expanded controls, live reduced-motion handling and wrapping previous/next navigation.
- Corrected continuous window resizing: retain card elements and the current layout until a 150ms pause, then animate from visible positions over 1100ms without repeatedly rebuilding the library or fading open-story controls.
- Modernised presentation playback and standalone exports with reveal.js 5.
- Added durable private drafts, editing/reordering, notes, presentation launches and explicit public links.
- Added cross-device email accounts while retaining existing platform accounts and safely linking guest workspaces.
- Connected Resend domain verification and a restricted sending key held in hosting secrets.
- Added verification, resend, password reset, expiring single-use links and old-session invalidation.
- Completed live browser testing from sign-up through presentation playback using a synthetic customer and simulated email recipient.
- Corrected verification/reset navigation when an email link reuses an existing product tab.
- Kept the library/demo public and hosted Stripe endpoints disabled throughout testing.
- Added a current-product local preview command and complete setup, architecture, content, account, deployment and testing documentation.

The retained Node server and static preview are alternative implementations, not the current production backend. Historical migration findings are in docs/ASSESSMENT.md.
