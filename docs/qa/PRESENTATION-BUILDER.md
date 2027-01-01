# Presentation builder QA

## Automated checks

- 48 tests pass, including the existing account/ownership, translation, illustration and Stripe-disable regressions.
- New tests cover legacy defaults, persisted story/slide settings, rejected executable configuration, bounded canvas/timing values, reduced motion, vertical markup, fragments, JSON-in-script escaping and formatted export templates.
- Hosted API tests save settings, recreate the service, read them back, create/control/stop/expire live sessions, reject a second workspace's control requests, and verify that audience responses contain no speaker notes.
- `npm run check` and `npm run build:hosted` pass.
- `node scripts/check-presentation-builder.mjs` passes against the compiled Worker on localhost with its isolated database. It creates original test content and checks an independent export, including local maths/fonts and third-party notices. This script deliberately targets localhost only.

## Browser checks

Tested the compiled Worker and an independently served extracted ZIP using Chromium through the shared browser:

| Journey | Result |
| --- | --- |
| Public demo without authentication | Loads original six-slide demo and presentation tools |
| Alt-click title, press Escape | Zooms to 2× and returns |
| Presentation tools → Search | Official search field opens |
| New story → Presentation → Review → Start writing | Saves chosen moon theme and fade transition; opens editor |
| Reopen editor/settings | Moon theme and settings retained |
| HTML slide with script and inline LaTeX | Script removed; maths rendered; no runtime/CSP errors |
| Code highlighting and line focus | Highlighted code and line-number steps generated |
| Presenter and audience in separate tabs | Slide/fragment state synchronises; audience navigation disabled |
| Stop audience session | Audience shows session ended; API subsequently returns 404 |
| Independent ZIP on a separate local HTTP origin | Runs without app APIs; includes vertical slides, maths, sanitised HTML, Markdown and code steps |
| Print mode | Four slides generate four `.pdf-page` containers; no print job submitted |
| German presentation tools | Localised toolbar and menu labels display correctly |
| Story editor at 390px viewport | Document width and scroll width both 390px; modal 370px; settings fit |

Post-deployment checks passed on polygraphic.app for Alt-click zoom, Escape to return, slide search and the public feature reference. All six public language API checks passed (136 stories and six demo slides each), Stripe remained disabled, and the live-session table was verified in the hosted database.

All temporary viewport overrides were cleared. Browser popup creation for speaker notes was not observable through the in-app browser; the official Notes plugin is enabled and its open action was exercised without a logged error, but a separate speaker window still needs a normal browser with popups permitted. Fullscreen and real print-dialog output depend on the browser/user gesture and are not represented as automated exports.

## Operational notes

Stripe remains hard-disabled. The public library and live demo remain anonymous. No production customer stories, email accounts or credentials were used for local QA. Audience synchronisation is POLYGRAPHIC's 1.5-second polling implementation, not the separate official Socket.io multiplex server. Live sessions must be explicitly started and expire after 24 hours.

The full feature map, licensing distinctions, export instructions and supported authoring boundaries are in [PRESENTATION-BUILDER.md](../PRESENTATION-BUILDER.md).
