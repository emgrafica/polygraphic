# Knowledge illustrations — release QA

## Content and assets

- 114 approved lessons have three original illustrations each: 342 unique SVGs, 219.43 MiB of source vector artwork.
- All342 source/SVG hash, path-only markup, transparent-edge and six-language alt checks pass. No held story has artwork in the publication manifest.
- All compositions were visually reviewed. Rejected crops, internal fades, graphite washes and questionable historical props were replaced before final assembly; rejected variants remain outside the repository’s publication paths.
- Historical records identify a selected formative context rather than inventing one origin for every tradition. Reviewed corrections include Old Kingdom papyrus instead of bound books, early-modern Italian clothing/beam models, and medieval parchment instead of a doubtful table clock.
- The 114 lessons’ text-only hashes match the pre-artwork baseline: wording, speaker notes, citations and canonical metadata are unchanged.
- The existing372 world-story SVGs are unchanged. Total illustrated-library artwork is714 SVGs.

## Automated checks

`npm run check`, `npm run build:hosted`, `npm test`, `npm run content:verify` and `npm run knowledge:verify` pass. The full suite contains61 passing tests with zero failures. New coverage checks approved-only artwork, staged readiness without hiding stories, authored accessibility localisation without new DeepL calls, private-translation isolation, and saved/published/R2-exported illustrated templates.

The compiled Worker is3.21 MiB compressed; SVGs are delivered from managed storage rather than embedded in the deployment archive. The runtime allowlist uses the lean generated artwork dictionary, while full generation and historical provenance remains in the source manifests.

The compiled local release passed:

```json
{"passed":true,"publicStories":250,"approvedDecks":114,"slides":684,"heldBlocked":25,"researchFilesPublic":false,"billingReady":false,"knowledgeIllustrations":342}
```

## Browser checks

The expanded Galileo card loaded its frontispiece and two gallery illustrations with transparent computed backgrounds and zero image corner radii. Its public reveal.js presentation launched without an account and advanced to the illustrated third slide with the period caption visible. Card collapse/re-expansion worked without a browser error.

At1280px and320px the document had no horizontal overflow. All three SVGs loaded at both sizes; temporary viewport overrides were reset. Responsive layout A and preserved layout B engines are unchanged.

## Production rollout

The deployment uses a staged upload: keep all250 stories and text demos public while new artwork is withheld, upload/hash-check all342 bucket objects and public SVG responses, then enable `KNOWLEDGE_ART_READY=1` and remove the temporary upload secret. Keep `STORY_ART_READY=1` for the established collection and Stripe disabled.

Run the unauthenticated release check with `--artwork` and the public six-language check after activation. New artwork uses authored accessibility translations, preserving existing story/cache text arrays and DeepL usage. No production customer database migration is required.
