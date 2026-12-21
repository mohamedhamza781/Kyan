# Threat model — story 12: Platform Administration, Subscriptions & Commissions

What we protect: Super Admin controls, subscription billing state, commission rules, and retained platform data.

| Threat (STRIDE)        | How it could happen here                                             | Control                                                                   | Test or check                                |
| :--------------------- | :------------------------------------------------------------------- | :------------------------------------------------------------------------ | :------------------------------------------- |
| Spoofing               | Forging payment gateway webhooks to activate `Pro`/`Enterprise`      | Verify cryptographic webhook signatures via `PaymentGatewayPort`          | Payment webhook signature verification tests |
| Tampering              | Business altering its own package limits, grace period, or rates     | Package, grace period, and commission mutations restricted to Super Admin | `ac_12_1` Super Admin-only mutation tests    |
| Repudiation            | Admin disputes manual payment approval or commission rate change     | Log every Super Admin billing/retention action in platform Audit Log      | Billing & commission audit log tests         |
| Information disclosure | Exposing one business's billing invoices or retention data to others | Strict `Super Admin` or owning `businessId` scope on billing reads        | Billing tenant isolation tests               |
| Denial of service      | Unauthenticated or repeated billing webhook replays                  | Idempotency keys on payment events + webhook rate limiting                | Webhook idempotency tests                    |
| Elevation of privilege | Business Owner accessing Super Admin platform endpoints or metrics   | Separate `SuperAdmin` role guard isolated from tenant RBAC                | `ac_12_1` & `ac_12_2` privilege guard tests  |

Questions for the agent-written code review: Is every input validated at the boundary? Is every query parameterised? Does any log or error include personal data?
