# NeedToKnow

**Ask questions about your own paperwork without uploading it.** NeedToKnow answers from your health insurance policy, lease, or employment contract on your device, and sends the cloud only a generalized question with no personal identifiers. The app shows exactly what was sent.

**Live app:** https://needtoknow-90eeb.web.app (desktop Chrome 139+)

Built for the #BuildHybridAI challenge on Firebase AI Logic hybrid inference.

## The problem and why hybrid

People hold documents they can't safely paste into a chatbot, yet they want to know what a clause says and whether it is normal.
- A **local-only** model can read your document but has no market knowledge.
- A **cloud-only** model knows the market but would need your document and numbers.

NeedToKnow splits each question. The on-device model answers the private half from your text. The cloud answers only a generalized public question (or, for the Scorecard, region and clause names only). The browser merges the two.

## How a question flows

1. A PDF (text-based) is parsed in the browser (pdf.js) and stored in IndexedDB as overlapping chunks. Protected terms (names, organizations, IDs, addresses) are extracted locally.
2. BM25 retrieves the top chunks for the question.
3. One on-device call returns structured JSON: private answer with page citations, whether world knowledge is needed, a generalized public question, jurisdiction, confidence.
4. Benchmark wording ("normal", "typical", "compare"...) forces the cloud path even if the small model skipped it.
5. A similar earlier question is answered from the local knowledge-card cache with no cloud call.
6. A fail-closed leak guard checks the outgoing sentence (protected terms, ID regex patterns, currency rounding, on-device audit). Any hit blocks the call until you approve.
7. One `gemini-3.5-flash-lite` request goes through Firebase AI Logic. Offline questions are queued and sent on reconnect.
8. The Split View shows the device answer, the exact sentence sent, and the cloud answer, with lane badges and latency.

## Features

- Local document vault, sample documents, scanned-PDF detection, BM25 retrieval
- Split View Q&A with page citations and "Not stated in your document" for missing facts
- Fairness Scorecard: clause values extracted on-device, cloud returns estimated 10th/50th/90th percentile ranges (AI estimates), your marker is placed in the browser
- Pushback note: the cloud returns a template with placeholders; names and figures are filled in on-device (with a "what the cloud saw" toggle)
- Compare Two Documents: two documents on one range bar, one cloud request
- Red-Team Lab: attack cases built from the loaded document's identifiers, clean controls, and measured known limits
- Privacy panel (local KB vs the exact last cloud payload), identifier chips, "Simulate a model slip"
- Graduated Knowledge Cards (content-word similarity with number and qualifier safety rules), Privacy Ledger
- Cloud Mode (never / ask / auto), offline queue, Manual Airlock Mode when no local model exists, Remote Config kill switch

## Where Firebase AI Logic is used (runtime)

| What | File | Look for |
|---|---|---|
| Hybrid model setup, on-device and cloud | `src/config/aiModels.ts` | `getGenerativeModel`, `InferenceMode.ONLY_ON_DEVICE`, `InferenceMode.ONLY_IN_CLOUD`, `inCloudParams` |
| Firebase init, App Check, Auth, Remote Config | `src/config/firebase.ts` | `getAI`, `initializeAppCheck`, `ReCaptchaEnterpriseProvider` |
| On-device splitter call | `src/core/ai/splitter.ts` | `getLocalSplitterModel().generateContent` |
| On-device leak audit | `src/core/ai/leakGuard.ts` | `getLocalLeakAuditModel().generateContent` |
| Cloud benchmark call | `src/hooks/useHybridQuery.ts` | `getCloudBenchmarkModel().generateContent` |
| Scorecard and Compare cloud call | `src/core/audit/benchmark.ts` | `getCloudJsonModel().generateContent` |
| Pushback template | `src/core/audit/pushback.ts` | `getCloudLetterModel().generateContent` |

Other Firebase products: App Check, anonymous Auth, Firestore (knowledge cards and counters only; rules in `firestore.rules`), Remote Config, Hosting.

## Tech stack

React 18, TypeScript, Vite, Tailwind CSS, pdf.js, idb (IndexedDB), Firebase JS SDK 12.5+ (`firebase/ai`).

## Setup

1. Desktop Chrome 139+ with the on-device model available (see Firebase's hybrid web guide; you may need the Prompt API flags and a one-time model download).
2. Create a Firebase project. Enable Firebase AI Logic (Gemini Developer API), App Check, anonymous Auth, Firestore, Remote Config.
3. `cp .env.example .env` and fill in your web app config. For local development set `VITE_APPCHECK_DEBUG_TOKEN=true`, run the app once, copy the token printed in the console, and register it under App Check, Manage debug tokens. The debug token is only used in development builds.
4. For a hosted build, create a reCAPTCHA Enterprise (Fraud Defense) website key, register it in App Check, and set `VITE_RECAPTCHA_SITE_KEY`.
5. `npm install`, then `npm run dev`.
6. Deploy: `npm run build`, then `firebase use <project-id>` and `firebase deploy --only hosting,firestore:rules`.

Remote Config keys (all optional, defaults in code): `cloud_model`, `enable_search_grounding` (default off), `cloud_kill_switch`, `leak_guard_regex_patterns`, `splitter_system_prompt`.

## Tests and evaluation

```
npx tsx eval/run-eval.ts     # deterministic leak layer: 13 leaky + 9 clean cases
npx tsx eval/test-v3a.ts     # cache matching and clause extraction
npx tsx eval/test-v3b.ts     # red-team cases, re-hydration, verdict zones
```
A live evaluation of the hosted app (31 questions, every cloud payload inspected) is in [docs/evaluation.md](docs/evaluation.md).

## Limitations

- Ranges are AI estimates, not official statistics or legal, financial, or medical advice. Search grounding is off by default (it failed on the free tier).
- Clause extraction is label-based and works best on clearly labeled documents. Scanned PDFs are not supported.
- Protected-term extraction is heuristic. The on-device audit and regex layer back it up but are not perfect.
- On-device answers are slow on our test hardware (about 13 seconds).
- The free-tier cloud quota is shared by all users of the demo.

## Prior art

Private/cloud collaboration is an active research area. See [docs/prior-art.md](docs/prior-art.md).

## License

Apache License 2.0. See [LICENSE](LICENSE).
