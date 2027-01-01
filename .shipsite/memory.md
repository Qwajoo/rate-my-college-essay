# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
- 2027-01-01 · QA keeps finding: commerce:site-payment-redirect: the site's checkout session (GET /api/pay/checkout) did not reach Waffo's hosted checkout (at /api/pay/checkout, HTTP 500): {"error":"internal_error"} — fix the site's ow — why: it blocked 4 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 4×] (from run_8c24a5c0-bfd-infra-qa)
- 2027-01-01 · Payments state after repair: preview Worker (ratemycollegeessay-com-preview) has PAYMENT_TEST_MERCHANT_ID + PAYMENT_TEST_PRIVATE_KEY bound and /api/pay/status reports keysBound=true, mode=test, ready, products pro/pro-an — why: check_site_setup 2027-01-01 + Waffo store command (production_binding, 1 candidate, correct project); owner-accounts.md store contract; memory open issue commerce:site-payment-redirect needs a post-deploy re-test to close. (from run_3b77a73e-eb7)

## Lessons
- 2027-01-01 · Checkout with moment=page threw before session lookup: MOMENTS is a Set; validate with .has, not RegExp.test. — why: Reproduced HTTP 500 with the pricing query; corrected handler reached Waffo sandbox via 302 with authenticated test session. (from run_11a71b7d-929)
- 2027-01-01 · The primary keyword must land at 1-3% of visible words, spread one natural mention per section, never twice in one sentence. — why: QA sent it back on / (from copy agent)
- 2027-01-01 · Rate My College Essay (run 3): the direction is the "bluebook exam desk" — ultramarine #2338C9 field, white score sheet with the live rubric card as its right pane, #C8203C red pen only for the lowest bar and rule flags, — why: Earlier runs lost turns rediscovering the palette/type and re-breaking the phone header and control edges; the home render in run 3 measured the narrow stacked paste column, native select widget and sideways-scrolling header, all three fixed in the design syst (from run_4af03670-f0a)
- 2027-01-01 · Rate My College Essay design: ultramarine #2338C9 exam field, white two-pane scorecard, #C8203C red pen, Bodoni Moda + Karla; control edge must be #6E7794 (not #9AA3C4) for 3:1 on white/paper; phone header folds 4 links  — why: The home's first render measured faint control borders (2.4:1), a wrapped phone header, a crushed scorecard and the report below the fold; all fixes are now in the design_system variant_defaults and prose so the build does not repeat them. (from run_2c2b0c46-b4d)
