# Render MVP smoke-check plan

Updated: 2026-11-18

## Goal

Check that the deployed staging API and emulator sign-in work, then run a two-role owner ↔ professional smoke flow using authorized demo accounts. This is a smoke check, not a full PRD acceptance pass.

## Guardrails

- Target only `https://meraceo-api-staging.onrender.com` and the existing Android emulator.
- Do not print, copy, or commit credentials, tokens, or `.env` values.
- Use the existing authorized demo accounts and the existing open demo need. Do not create accounts, accept new terms, post a duplicate need, or edit either profile.
- The user authorized a two-role owner ↔ professional smoke check. Sending one request for the existing need to the existing Professional account, accepting/declining it, and a minimal chat test message are in scope; do not send real contact details.
- The user authorized using any available Google identity for the role-switch check. If the alternate identity enters new-account onboarding, stop before submitting profile details or terms and report that result.
- Do not modify the developer's local `.env`; point a temporary Expo process at staging if emulator routing is needed.

## Checks

1. Confirm the Render service is live and `GET /health` returns HTTP 200.
2. Inspect route registrations and verify a small public/read-only surface (for example health, app config, or discovery metadata) with expected status and response shape.
3. Exercise authentication without mutating account data: first validate rejected/invalid auth input, then use an existing authorized demo account only if its current emulator session/provider allows it.
4. With an authenticated session, check one or more read-only profile/session/discovery endpoints. Redact all tokens and personal data from notes and output.
5. If the emulator is pointed at local API, start a separate Metro instance with the staging base URL and open/reload the installed dev client from the terminal; do not stop the user's other Metro processes.
6. Record each result as PASS, FAIL, or NOT CHECKED, including the exact endpoint/flow and any blocker. Summarize remaining stakeholder-critical verification.

## Completion criteria

- Render health and basic public API checks pass.
- Authentication is either demonstrated with a pre-existing authorized account, or explicitly marked not checked with the exact external prerequisite.
- No owner/professional profile or need is changed. Only the explicitly authorized test request and chat message may be persisted; any temporary match-suggestions opt-in must be restored to its original value.
- The emulator's target API (staging vs local) is stated clearly.

## Two-role follow-up authorized by the user

1. Sign out of the active owner session on the emulator without changing the account record.
2. Use the alternate Google identity selected by the user and confirm that it resolves to the existing Professional demo profile.
3. From the owner account, send one request for the existing open need to the selected Professional account; verify it on both sides and respond from the Professional account.
4. Verify accepted state and chat from both sides; attempt a dummy contact-info message and confirm the UI/API blocks it. Do not send real phone numbers, emails, or external handles.
5. Leave the app signed into the owner demo account, with local `.env` unchanged, and record all outcomes.

### Follow-up results (2026-11-18)

| Check | Result | Evidence |
| --- | --- | --- |
| Fresh Google login for existing owner | PASS | Selected the existing owner identity; app returned to Find experts with the saved owner need and expert results. |
| Owner-side request and consultation | PASS | Owner used the existing Demo growth plan to send a request to the existing Professional account. The owner later saw it as Accepted in Consultations. |
| Contact-info guard in chat | PASS | Entered the dummy number word `one`; the app displayed the contact-info warning. Pressing send did not add it to the conversation. |
| Professional-side login | PASS | After the user authorized using any available Google identity, the alternate identity signed in to an existing approved Professional profile. |
| Professional opportunity data | PASS | The Professional Opportunities page loaded two matches, including the existing Demo growth plan at 100% match. |
| Owner discoverability of this Professional | PASS AFTER TEMPORARY OPT-IN | It appeared as the sole search match at 100% for Demo growth plan after the user authorized enabling Match suggestions; the setting was restored to off after the request flow. |
| Two-role request/consultation | PASS | Owner sent one request for the existing need; Professional saw it in Requests, accepted it, and both sides showed the accepted consultation. No time was scheduled. |
| Two-role chat | PASS | Professional sent `Staging smoke test%message`; it appeared in the owner's conversation. The dummy number-word attempt was blocked before send. |
| Privacy restoration | PASS | After the request flow, the Professional's Match suggestions setting was toggled back off and visibly verified off. |
| Other writes | NOT CHECKED | No new need, profile edits, schedule selection, uploads, or payment actions were performed. |

The emulator currently remains signed in to the Owner account on the new chat. The temporary Professional Match suggestions opt-in was restored to off. On 2026-11-18, the user authorized the temporary opt-in to perform this flow.

## Results

Checked on 2026-11-18:

| Area | Result | Evidence |
| --- | --- | --- |
| Render health | PASS | `GET /health` returned HTTP 200 and `{"ok":true}`. |
| Support config | PASS | `GET /support` returned HTTP 200 and the configured public support address. |
| Auth required | PASS | `GET /me` without a session returned HTTP 401 `unauthorized`. |
| Google auth validation | PASS | Empty Google sign-in body returned HTTP 400; malformed ID token returned HTTP 401 `invalid_token`. |
| Session restore on Android | PASS | Temporary Metro on port 8082 used the staging API URL; the existing session restored and owner profile, Discover experts, need, Requests, Consultations, and existing conversation data loaded. |
| Video-call affordance | PASS | Tapping the chat video icon displayed “Video calling is coming soon.” No call was started. |
| Fresh Google credential exchange | PASS | Google sign-in succeeded for both existing demo accounts. |
| Authorized request/message writes | PASS | One request for the existing need was sent and accepted; `Staging smoke test%message` was sent and received. |
| Other writes and external integrations | NOT CHECKED | No new need, schedule selection, profile edit, upload, or payment action was attempted. |

The local `apps/mobile/.env` was left unchanged (`10.0.2.2:3000`). The temporary staging Metro process is serving the emulator on port 8082.
