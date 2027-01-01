# Language, cookies and membership

The proposed membership price is **€10 per month**. Production billing remains disabled and access is free during testing. The public story library and live presentation demo remain open without an account. No checkout or payment collection is enabled by this release.

## Language

A prominent language selector appears below the main header, including on mobile. Core interface strings ship in English, French, German, Spanish, Portuguese and Italian. The first supported entry in `navigator.languages` is selected, falling back to English. A manually selected language takes priority for the current visit. `?lang=fr` (or another supported language code) can select a language for testing or a link.

The language setting comes from the browser, not cookies belonging to other websites. The optional `polygraphic_language` local-storage preference is read and written only after choosing **Remember my language**. **Necessary only** removes it; subsequent visits use the browser preference. Cookie settings in the footer reopen the declaration at any time.

Interface dictionaries are in `src/locales.js`; browser detection, reversible UI translation and preference controls are in `src/preferences.js`. English source strings remain the canonical form values, so translating select labels does not change story types or categories saved to the server. Customer-written text and library narratives are excluded from interface translation. Cards keep their source text and stable identifiers. The library grid's existing animation engines are preserved.

**DeepL integration:** `worker/translation.js` calls DeepL from the server with a secret `DEEPL_API_KEY`. The suffix `:fx` selects the official Free endpoint; other keys use the Pro endpoint. The core interface ships locally; catalogue text, demonstration slides, speaker notes and explicitly requested draft translations use DeepL. The initial launch targets the same six languages; additional languages and complete interface coverage are future work.

Until `DEEPL_API_KEY` is configured, the interface works, originals remain public and translation controls clearly indicate unavailability. No text is sent to DeepL without that server configuration. Configure the key as a **secret** in Sites production environment settings, then redeploy. Do not commit the key or put it in a browser environment variable.

Public editorial catalogue translations are cached in D1 by source-content hash and target language. Private draft translations are never stored in that shared cache. The draft editor sends the current text and speaker notes only when the customer chooses **Translate draft**, and leaves the saved version unchanged until they review and save it. Ownership and same-origin checks apply to translation requests. Saved translations retain their language; downloaded presentations carry that HTML language setting.

Usage reservations are durable and conservative: failed requests still count toward the application allowance. Defaults are 250,000 characters/day and 500,000/month across the site, configurable through `DEEPL_DAILY_CHARACTER_LIMIT` and `DEEPL_MONTHLY_CHARACTER_LIMIT`. Cached public material does not consume another reservation. These are application limits; DeepL also applies its own plan quotas and billing. Provider errors are sanitised, requests time out, and the library/original demo remain usable when translation is unavailable.

Live DeepL validation passed using a private test story: English title, description, slide text and speaker notes translated to French, saved successfully, survived a full editor reload, and launched as a two-slide reveal.js presentation. The presentation selector now reflects the loaded story’s saved language, including after a translation failure falls back to original content. Automated tests additionally use a provider stub for request shaping, public caching, private-draft isolation, usage ceilings and safe errors. Translation quality still requires editorial review before customer publication.

## Cookie declaration

The declaration appears until a choice is saved, using the existing IISA orange, Swiss typography and 24px corners. Both choices have equal visual weight. It is an informational panel rather than a blocking sign-in or cookie wall. It discloses these application-controlled storage items:

| Storage                              | Purpose                                      | Duration                                                     |
| ------------------------------------ | -------------------------------------------- | ------------------------------------------------------------ |
| `story_workspace` cookie             | Access to the browser's saved drafts         | Up to 365 days                                               |
| `polygraphic_session` cookie         | Email sign-in session                        | Up to 7 days                                                 |
| `polygraphic_cookie_choice` cookie   | Necessary-only or language preference choice | 180 days                                                     |
| `polygraphic_language` local storage | Optional preferred interface language        | Until withdrawal or choice expiry, cleared on the next visit |

Authentication cookies remain HttpOnly, SameSite=Lax and Secure on HTTPS. The declaration adds no analytics, advertising, fingerprinting, embedded social SDKs or tracking cookies. Social sharing uses ordinary links, activated by the visitor. Existing hosting infrastructure may manage its own operational storage; this table describes application code.

## Validation

Browser QA covers all six share destinations, canonical direct links, successful copy fallback, pagination, accented titles, 320px layout, both grid variants, language switching, remembered-language reload, withdrawal and necessary-only reload. Existing account, ownership, saving, presentation and artwork tests remain applicable.

## Six-language public regression checks

The public library and live demo support `en`, `fr`, `de`, `es`, `pt` and `it`. Regional browser locales (including `en-GB`, `fr-FR`, `de-DE`, `es-ES`, `pt-BR` and `it-IT`) resolve to these supported languages. An explicit `?lang=` choice takes priority, followed by a remembered choice if language persistence was accepted, then the first supported browser preference. Unsupported preferences fall back to English.

Manual switches update the language URL so filtering, reloads and navigation retain the choice. Translated filter labels keep their canonical values. The public catalogue reports loading or translation failure without relabelling untranslated story text as translated. UI controls still switch language if the provider is unavailable. Repeated source strings are sent once per translation request and expanded back into all their original positions; public-cache keys and contents remain compatible with existing cached translations.

Validation includes the unauthenticated catalogue and six-slide Lion and Mouse demo in all six languages, browser-language simulation, manual switching, consented preference reload/withdrawal, locale-aware filtering and 320px layouts. Live machine translations should still receive editorial review before customer publication.
