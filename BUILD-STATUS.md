# Elementary Music Success Scorecard release checklist

Updated December 2, 2026. Production runs from `main` in `btarbet-TEN/quiz`. The public address is https://audit.thatmusicteacher.com/.

## Live

- Teachers answer 25 statements. When the lowest scores tie, they choose a Growth Pillar before signup. The selected pillar controls the form, training recommendations and PDF.
- All five Flodesk forms, pillar guidance, speaker portraits, approved share image and home-screen icon are in use.
- Meta, GA4 and Clarity load on entry. Lead and EDGE click events include Growth Pillar. Answers are saved on the device for about six months. The public privacy policy describes the scorecard.
- Review Mode is built only for Vercel previews. Scores and PDF creation run in the browser.

## Tested

- All five production form submissions displayed success and opened the correct results on December 2. One test mailbox was reused across forms, including Teacher Fulfillment chosen from an all-five tie.
- The release suite checks scoring, ties, mobile and desktop navigation, partial and late signup forms, email keyboard and autofill hints, repeated completions, saved progress, PDF content, and tagged heading structure.
- The PDF library URL includes its version. Change the filename and loader together when updating it.
- The browser build uses two variable Inter subsets and a smaller TEN web logo. The print PDF uses the original image.

## Still to verify

| Growth Pillar | Form success | Expected Flodesk segment | Workflow delivery and inbox arrival |
|---|---|---|---|
| Expectations & Procedures | Confirmed | QUIZ/EXPECTATIONS | Pending |
| Approaches & Pedagogy | Confirmed | QUIZ/APPROACHES | Pending |
| Inclusion & Differentiation | Confirmed | QUIZ/INCLUSION | Pending |
| Curriculum & Planning | Confirmed | QUIZ/CURRICULUM | Pending |
| Teacher Fulfillment | Confirmed after tie choice | QUIZ/FULFILLMENT | Pending |

Check the test subscriber's activity in Flodesk for each segment, workflow enrollment, send time and delivery status. Compare the subject and arrival time with the test mailbox. Existing contacts can have different workflow re-entry rules. Keep subscriber details out of this repository.

On a real iPhone in Safari and a real Android phone in Chrome, check the email keyboard and saved-name suggestions. For every release that changes downloads, save and reopen a named and an all-equal PDF on iPhone Safari. Use VoiceOver to navigate the title, scores, tie explanation and recommendations in order.

## Campaign monitoring

Use GA4 event counts for the same dates as the five Flodesk workflow reports. Compare daily during a campaign.

| Measure | Source |
|---|---|
| Gate visits | GA4 event `signup_gate_view` |
| Teachers choosing a fallback | GA4 event `signup_gate_fallback`, with reason `unavailable` or `unconfirmed` |
| Form-confirmed signups | GA4 `generate_lead` plus Flodesk form activity |
| Emails delivered | Flodesk reports for the five pillar workflows, using delivered counts and bounce data |

If the fallback share rises, check the live form on a phone. If signups continue while deliveries drop, check workflow activation, enrollment and bounces for that pillar. Browser blockers, repeated contacts and workflow delays can make these totals differ. A confirmed form alone does not establish delivery.

## Release procedure

Run `npm ci`, `npm test`, and `npm run screenshots` with Chromium installed. Vercel runs the same unit and browser checks before creating the deployable site. The GitHub check is named **Scorecard release checks**. Use a passing preview for review before promoting to production. Record the date and device for manual Safari checks.
