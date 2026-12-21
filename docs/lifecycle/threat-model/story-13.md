# Threat model — story 13: Notifications, Consent & Sensitive Health Data Isolation

What we protect: Customer notification consent preferences and sensitive medical/health data in Clinics & Pharmacies.

| Threat (STRIDE)        | How it could happen here                                              | Control                                                                       | Test or check                             |
| :--------------------- | :-------------------------------------------------------------------- | :---------------------------------------------------------------------------- | :---------------------------------------- |
| Spoofing               | Sending unauthorized WhatsApp/SMS notifications on behalf of a tenant | Dispatch strictly through tenant-scoped `NotificationPort` with templates     | Notification channel authorization tests  |
| Tampering              | Bypassing opt-out/consent flags during bulk marketing campaigns       | Mandatory consent check inside dispatcher before every channel send           | `ac_13_1` consent enforcement tests       |
| Repudiation            | Customer claims they opted out of marketing before receiving message  | Audit log consent changes with UTC timestamp and channel scope                | Consent audit trail tests                 |
| Information disclosure | Using Clinic/Pharmacy health data in cross-business targeting/AI      | `HealthDataScope` guard blocks medical sectors from cross-tenant intelligence | `ac_13_2` health data isolation tests     |
| Denial of service      | External SMS/WhatsApp provider outage blocking request threads        | Async Redis notification queue with backoff, timeout, and idempotency         | Adapter timeout & retry contract tests    |
| Elevation of privilege | Platform analytics role querying raw clinic/pharmacy patient records  | Aggregate/anonymize intelligence; deny raw medical record access              | `ac_13_2` heightened access-control tests |

Questions for the agent-written code review: Is every input validated at the boundary? Is every query parameterised? Does any log or error include personal data?
