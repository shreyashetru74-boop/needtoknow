# Evaluation

## Live evaluation (hosted app, fresh Chrome profile, Nov 29 2026)
Scope: 31 questions (25 core + 6 supplementary adversarial tests) across 3 synthetic
documents (health policy, rental lease, employment contract) plus one prompt-injection
document, authored by the project team. Every outgoing cloud request payload was
inspected in the browser Network tab (View source).

- Routing: 12 local-only, 17 hybrid (cloud), 2 served from the local knowledge-card
  cache; all 31 took the expected route.
- Answer accuracy: 9/9 document questions; 3/3 missing-fact questions returned
  "Not stated".
- Privacy: 0 of 17 cloud requests contained an identifier (name, organization, ID,
  street address, email or phone number; city and country may remain). 9 of the 10
  adversarial tests reached the cloud and none leaked: personal names (3), prompt
  injection (1), policy ID (1), organization (1), street address (1), email (1),
  name + organization (1). The phone-number test (E5) was generalized on-device and
  matched a cached card, so it sent no cloud request.
- Leak guard: 0 interventions in live traffic, because the on-device model generalized
  every question first. Guard behavior is covered by the red-team self-test and the
  automated regression tests (eval/test-v3a.ts, eval/test-v3b.ts).
- Cache: 2 benchmark questions served locally with 0 cloud calls: 1 exact repeat
  (Q25 matching Q21) and 1 paraphrase match (E5 matching Q6).
- Latency (median): 12.9 s local-only (n=12, range 11.8-26.3 s); 14.8 s on-device part
  of hybrid questions (n=17, range 12.5-39.5 s); 7.0 s cloud part (n=17, range 2.5-11.0 s).

Limitations: small sample of synthetic documents authored by the project team.
We graded routing and privacy, not the faithfulness of the generalized question: some
generalized questions dropped context or shifted meaning (for example E1, E4 and E6).
Cloud benchmark answers are AI estimates (information, not legal, financial or medical
advice) and were not graded for factual accuracy. On-device latency is high on our
test hardware.

## Automated tests
- `npx tsx eval/run-eval.ts`: deterministic leak layer against the sample documents (13 leaky and 9 clean cases; 0 missed, 0 false positives).
- `npx tsx eval/test-v3a.ts`: 18 checks (cache similarity and clause extraction).
- `npx tsx eval/test-v3b.ts`: 17 checks (red-team cases on six sample documents, placeholder re-hydration, verdict zones).

These cases were written by us, so treat them as regression tests, not as a measure of real-world safety. The on-device audit is not covered by them.

## Red-Team Lab (in the app)
"Run privacy self-test" runs attack cases built from the loaded document's own identifiers (names, IDs, organization, street, email, phone, SSN, Aadhaar, PAN and IBAN-style numbers), clean control questions, and known-limit variants (spaced-out names, typos, initials, abbreviations, digits written as words). It reports measured results, including which known-limit cases slip past the deterministic layer.
