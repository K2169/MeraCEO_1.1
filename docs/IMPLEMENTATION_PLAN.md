# MeraCEO Implementation Plan

Updated 2026-12-04. This plan aligns implementation with **MeraCEO Master PRD V3.0** and the owner-approved technical decisions in [DECISIONS.md](DECISIONS.md).

## 1. Source of truth

- PRD V3's original MVP commitments define Release A. Its later screen specifications describe the full product and do not automatically add features to the MVP.
- The V1.0 and V2.0 proposals inside the consolidated PRD are product references. Where the PRD leaves technology open, use the owner's current decision in [DECISIONS.md](DECISIONS.md): Expo/React Native, Fastify + TypeScript API, MongoDB, Google sign-in, and Backblaze B2 for files.
- The old v2 plan in Downloads is historical. Its Supabase, PostgreSQL, RLS, SQL RPC and Edge Function instructions are superseded.
- [CLICKUP_TASKS.md](CLICKUP_TASKS.md) is a dated task snapshot, not a live task source. Refresh it before using it for current status.

## 2. Release A: MVP marketplace loop

### Goal

Enable a real business owner to publish a need, find a relevant eligible professional, send a consultation request, and see the professional's response. Both roles must see the same request status.

### Scope

1. **Identity and roles:** approved sign-in, session handling, role selection, and server-side role/ownership checks.
2. **Profiles and onboarding:** owner and professional profiles with resumable entry, validation, review/edit, and consent. Keep the four logical onboarding stages in the PRD visible in the screen flow; reconcile the existing 8-step owner and 7-step professional forms before expanding them.
3. **Needs and opportunities:** owners create, retrieve, edit, and close only their own open needs; eligible professionals can open an authorized P8 detail page for matching open needs. Return only permitted business identity/context, need details, timeline, budget, mode, and match signals; reject closed, inaccessible, or non-matching needs. P9 expression of interest remains a separate approval-dependent flow.
4. **Discovery:** basic filters and explainable, rules-based matching. Do not claim a match is guaranteed or fabricate profile metrics.
5. **Consultation requests:** request, accept, decline, cancel, and track status. Treat a professional's expression of interest as a separate flow from a booked consultation; include that flow only if its scope is approved.
6. **Dashboards and core settings:** real counts, clear empty/error/retry states, support and privacy controls needed for the pilot.
7. **Trust operations:** profile review/moderation and a visible grievance contact before users can sign up.

### MVP exit gate

- Owner can complete onboarding and publish a need.
- An eligible professional can discover that need.
- Owner can submit one request; the professional can accept or decline it.
- Both roles see a consistent state after refresh or navigation.
- A controlled pilot can measure signup completion, profile readiness, first meaningful action, and accepted requests.

Payments are not required to pass this gate.

## 3. Release A work order

1. **Close product and compliance decisions:** answer the owner questions in W1-01; confirm D-U-N-S and store-account path; engage legal review for privacy, consent, verification, and cross-border data handling. Do not invent these decisions in code.
2. **Set up the chosen architecture:** choose hosting and region; provision MongoDB and API secrets; configure Google OAuth clients. Keep secrets server-side and out of Git.
3. **Define data and access rules:** document MongoDB collections and indexes; implement authorization in Fastify routes/repositories; test role, ownership, private-field, and invalid-transition boundaries.
4. **Complete the marketplace loop:** reconcile existing onboarding with the PRD, then close gaps in needs, discovery, request lifecycle, and role dashboards. Keep API contracts in packages/shared.
5. **Close trust and usability gaps:** notices before data sharing, credential-upload explanation and limits, grievance reporting/contact, privacy controls, and actionable error states.
6. **Pilot readiness:** finalize legal copy only after lawyer approval; recruit real consenting testers; prepare QA, monitoring, support, store disclosures, and release accounts.

The ClickUp W1-W8 IDs remain useful for tracking, but their old dates and Supabase-specific acceptance criteria are not authoritative. Re-date work after dependencies and scope are confirmed.

## 4. Later releases: require approval before implementation

### Release B — transactional marketplace

Only after provider, legal, tax, security, and support readiness: confirmed availability/booking, payment collection, invoices/receipts, ledger and settlement, consultation delivery, chat, and feedback. Payment callbacks must be verified server-side; payment and booking states remain separate; no payout or refund is complete until the provider confirms it.

### Release C — optimization

Prioritize from pilot evidence: richer matching, analytics/insights, localization, advanced reviews, and other improvements. AI matching and advanced communication remain deferred until explicitly approved.

## 5. Product decisions still open

Record decisions in [DECISIONS.md](DECISIONS.md) before treating them as requirements:

- Commercial model, fee payer, taxes, and when monetization begins. The PRD's 5% fee and INR examples are illustrative, not approved prices or tax calculations.
- One-time consultation versus ongoing advisory; cancellation, no-show, refund, and dispute rules.
- Professional verification evidence, review process, profile visibility, and moderation.
- Request-only communication versus chat in the MVP.
- Necessity and retention of DOB/gender data; the PRD asks to confirm whether these fields are needed.
- Android-first versus simultaneous Android/iOS launch; language rollout and tester targets.
- Payment, consultation, notification, hosting, and data-residency providers where still undecided.

## 6. Cross-cutting acceptance rules

- Enforce authentication, role, ownership, and participant access on the server. Expose only explicitly allowlisted public profile fields.
- Minimize personal data. Do not expose DOB, contact details, PAN/GST documents, payout details, or private credentials in public views, logs, or analytics.
- Make writes idempotent where retries can duplicate accounts, requests, payments, or notifications. Use transactions/locking for concurrent booking or ledger operations.
- Keep consent versioned and auditable; account deletion, data correction, and grievance retention follow lawyer-approved policy.
- Provide loading, empty, offline/error, and retry states for data-driven screens. Support accessibility and Android/iOS layouts.
- Do not hard-code illustrative fees, invent metrics, or show a verification badge before the review criteria are met.

## 7. Current implementation checkpoint

The codebase already contains the core auth, profile/onboarding, discovery, request lifecycle, moderation, and privacy foundations described in [HANDOFF.md](HANDOFF.md). Continue from that state; audit against this plan and the PRD instead of rebuilding completed work. Known gaps and implementation locations are tracked in the handoff.

## 8. Follow-up work from the 1 December feedback

The 4 December implementation covers these five items in the development build, plus the Activity tab, first-load skeletons, and in-app notification banners and inbox. No release has been requested.

- P9 stores proposals separately from consultations. One proposal is stored for each professional and posted need, including after a decline. Acceptance opens participant text chat. It does not reserve a consultation slot.
- Feedback is recorded per participant and currently visible only to its author in the app. Public ratings and aggregates remain subject to the visibility and moderation decision.
- Email opens a local mail draft without sending it. The current consultation contact-sharing consent applies only to accepted or completed consultations, so a P9-only connection can use in-app chat. The recipient must have a verified email and an active sharing choice.
- The clock picker uses the platform-native Android dial and iOS wheel. Consultation booking retains valid slot choices and server-side conflict checks.

Verification on 4 December: 119 automated tests passed, with two Mongo integration tests skipped. A separate Android demo emulator verified professional sign-in, the Activity and Opportunities tabs, the proposal sheet, and the native clock dial. Owner acceptance, chat authorization, rating eligibility, and email consent were exercised in the API tests. Full device walkthroughs for both roles and iOS verification remain open.

Visual correction on 4 December: the `get-started` screen has been rebuilt on Pixel 4 with the supplied Sharmaji portrait, role selection, Google sign-in, email/phone sign-in, account creation, and demo access. The design board now uses a real Pixel 4 capture for the owner welcome frame and labels the remaining access frames as proposals. Other board frames remain design proposals; they must be checked against the running app screen by screen before being described as implemented.

### Profile access wherever a person or business is shown

- Make the name and avatar open the appropriate profile in Home recommendations, Discover and Saved, Opportunities, Requests and Consultations, and Messages. Offer the same profile entry wherever a notification or other screen displays a tappable identity. Keep the main card or row action going to its original destination, such as the conversation, request, or need.
- Reuse the professional profile screen. Add a business owner profile view for professionals that shows the business and only the owner details permitted by the viewer's relationship to it. Use the existing allowlisted profile and opportunity data as the starting point, and enforce visibility on the API.
- **Acceptance.** Both roles can open an eligible profile and return to the originating list or thread in place. A hidden or unavailable profile has a clear unavailable state. A direct link applies the same visibility checks.

### Ratings after a completed consultation

- Add **Rate consultation** to the completed consultation detail for each participant. Follow S15 and P13 in the PRD with an accessible 1–5 star control and an optional comment of up to 500 characters. Save owner-to-professional and professional-to-owner ratings independently.
- Store one rating per reviewer and completed consultation. Validate participant identity and completion on the server and make submission retry-safe. Confirm visibility, moderation, and edit rules before showing ratings or aggregates on profile pages.
- **Acceptance.** Each participant can rate a completed consultation once. Pending, cancelled, and unrelated consultations reject a rating. A duplicate submission does not increase the count. The rating stays optional and does not affect completion or payout.

### Opportunity requests from working professionals

- Master PRD V3 explicitly defines the professional-to-owner connection request. The professional opens a posted need from **Opportunities (P5/P8)**, submits **Express interest (P9)**, and the owner receives it in **Pending requests (S9)**. See PDF pages 4, 15, 33, and 48–52. Page 4 lists P9 in the full journey with release approval required.
- Show **Express interest** directly on each eligible opportunity card; tapping it opens the proposal sheet without requiring a detour through the detail screen. Keep the same action in the opportunity detail, and show the sent/accepted/declined state back in the feed.
- Show the need summary, a proposal field, and an optional proposed fee in P9. Show the submission status in Opportunities, send an in-app notification to the owner, and link it to the incoming proposal in S9.
- Show the professional's profile with **Accept** and **Decline** in S9. Acceptance establishes the connection and enables participant chat as specified in the PRD; extend the current consultation-based chat eligibility to accepted connections when this flow ships. An owner-initiated consultation follows its own approval and booking flow, and any proposed fee is advisory until booking terms are confirmed.
- **Acceptance.** Only an eligible professional can submit against an accessible open need. Only the business owner who owns the need can respond. Both sides see the same status, and retrying or submitting twice creates at most one active interest for that professional and need.

### Clock picker for every time-of-day input

- Use one shared clock picker anywhere the app asks for a time of day. Cover consultation requests, initial scheduling and rescheduling, and the start and end times of weekly availability in professional onboarding, Edit Profile, and Set Availability. Reuse the picker for future time-of-day fields.
- In scheduling, bind the picker to the available slots. Keep the date, professional's time zone, session duration, and accessible slot list visible. Reuse the availability, occupied-slot, and server conflict checks in [REQUEST_SLOT_SAFETY_PLAN.md](REQUEST_SLOT_SAFETY_PLAN.md). If a slot becomes unavailable before confirmation, refresh the choices and keep the selected date visible.
- In weekly availability, let professionals choose the start and end times for each window. Load saved and draft values into the picker, keep validation for end-before-start and overlapping windows, and save values in the existing format.
- **Acceptance.** Every time-of-day field opens the shared picker, including fields in both roles' scheduling flows and all professional availability forms. Confirming updates the field, and cancelling preserves its previous value. Verify time-zone boundaries, AM/PM and 24-hour display, TalkBack and VoiceOver, slot conflicts, and Android/iOS behavior.

### Email from Messages

- Add **Email** to the conversation actions for both roles. Open a pre-addressed draft that the user can review and send. Keep the subject and preview generic and leave message history out of the draft.
- Provide the recipient address only through a participant-authorized action and only when the recipient has enabled the applicable contact sharing. Use a verified contact address. The existing free-text chat policy blocks direct contact exchange. The development build uses the explicitly shared address, scoped to eligible consultation participants. See [CHAT_IMPLEMENTATION_PLAN.md](CHAT_IMPLEMENTATION_PLAN.md).
- **Acceptance.** Authorized participants can open the composer when email is available. A nonparticipant, revoked consent, or missing verified address cannot retrieve the address. An unavailable mail handler leaves the conversation usable and shows a clear recovery message.

### Suggested implementation order

1. Ship profile entry points and the shared clock picker across scheduling, onboarding, and availability editing.
2. Add professional interest and owner response together, with API, mobile, and notification coverage for both roles.
3. Add completed-consultation ratings with the agreed visibility rules. Add Email in Messages once the contact-sharing behavior is decided.

## 9. Cross-screen visual consistency pass (4 December)

### Plan

1. Audit the existing mobile palette, type scale, spacing/radius tokens, and shared controls against the current screen patterns and supplied MeraCEO references. Keep this pass limited to visual consistency; do not alter navigation, copy, role flows, or business behavior.
2. Tighten the central tokens and shared controls so typography, field height, chip density, borders, and selected/disabled states use predictable scales in light and dark themes.
3. Remove component-local color/type choices where an existing semantic token applies. Preserve intentional brand artwork, logo colors, and platform-owned controls.
4. Review the resulting changes for contrast and layout regressions, then run the mobile lint and typecheck required by `apps/mobile/AGENTS.md`.

### Acceptance

- Shared screens and controls read as one restrained, professional MeraCEO system with compact hierarchy and consistent spacing.
- Existing app-bar titles, onboarding step navigation, tab destinations, loading states, and role-specific emphasis remain intact.
- Light and dark palettes use the same semantic meanings; no feature behavior or PRD scope changes in this pass.

### Outcome

- Updated the shared light/dark palette, compact type scale, and shared buttons, fields, search, chips, and selection controls. Kept navigation and business flows unchanged.
- `pnpm --dir apps/mobile typecheck` and `pnpm --dir apps/mobile lint` exit successfully. Full lint reports 55 warnings and no errors; focused ESLint on the edited components reports no warnings.
- Primary, muted, and semantic text/action color contrast checks pass in both palettes.
- Device screenshot review remains pending: the local ADB daemon could not start in this session, so the emulator view was not captured.

## 10. Network and API recovery states (4 December)

### Plan

1. Separate connectivity failures, service responses/timeouts, and true empty states; do not present a failed fetch as an empty result.
2. Add a shared, accessible recovery state with a short, specific explanation and an explicit reconnect action that shows its in-progress state immediately.
3. Replace retry-only failures first in session startup, dashboards/discovery, Opportunities, Activity, Messages, and record/detail screens. Keep any previously loaded content visible during refresh failures and avoid claiming an uncertain write did or did not reach the server.
4. Add matching English and Hindi copy, then verify typecheck, translation parity, lint, and the current Android emulator screen.

### Acceptance

- People can tell whether MeraCEO could not connect, the service did not respond, or a section has no data.
- Every failed load explains the affected content and offers an immediate, stateful recovery action; retry is not the only explanation.
- A failed refresh does not clear content already on screen. Empty states remain separate from error states.
- Retry behavior is safe for reads and does not imply that a timed-out write was rolled back.

## 11. Owner and professional UI consistency (4 December)

### Plan

1. Review the owner and professional dashboard, Activity, and profile surfaces in the running Android app against the approved role requirements in the PRD.
2. Fix visible inconsistencies that create duplicate signals or unequal density: keep unread notification counts on the notification control, show each owner metric once, make both guides opt-in, and make profile readiness a compact status rather than a full empty card.
3. Preserve role-specific content, navigation, and API behavior; use shared spacing and semantic states where both roles have the same intent.
4. Revisit both demo roles on the emulator, then run mobile lint and typecheck.

### Acceptance

- The Activity destination has the same icon and no duplicate notification count in both role tab bars.
- Owner and professional dashboards use the same hero/guide rhythm without repeating information or showing a large guide by default.
- The professional profile-ready state is visible but compact, and completed profile sections do not repeat their completion status.
- Both role dashboards and shared Activity surfaces remain readable in the emulator's dark theme and follow the approved Release A scope.

### Outcome

- Reviewed the owner and professional dashboards, owner and professional Activity, and professional Opportunities on Pixel 4 (`emulator-5554`) in the running Android app.
- Removed duplicate unread badges from both Activity tabs, made both guides opt-in, removed the duplicated owner open-needs count from the hero, compacted professional profile readiness, and removed repeated “Profile ready” labels from completed account sections.
- Verified the owner’s “Incoming proposals” section keeps its own API recovery state separate from the actual “Your requests” empty state; the professional Opportunities feed displayed six real demo opportunities.
- `pnpm --dir apps/mobile typecheck` passes. `pnpm --dir apps/mobile lint` passes with 57 warnings and no errors.

## 12. Diagnose and fix proposal API failures (4 December)

### Plan

1. Trace the owner’s incoming-proposals request through the mobile client, the configured API base URL, and the currently deployed Render API version.
2. Fix the specific environment or backend mismatch that makes this request fail; preserve truthful recovery states for unrelated real API failures.
3. Reopen the owner Proposals section on Android and confirm the endpoint returns data or a genuine empty result without a false failure card.
4. Record any deployment step separately if the required API code is not yet present on the deployed service.

### Acceptance

- The emulator and released app target a reachable API service for their intended environment.
- Owner incoming proposals load from the backend; true network/service failures remain visible with actionable recovery.
- An absent endpoint is fixed at its source rather than hidden by UI copy or an empty-state fallback.
