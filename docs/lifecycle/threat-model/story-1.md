# Threat model — story 1: Unified Customer OTP Authentication & Tenant Isolation

What we protect: Customer phone numbers, OTP sessions, and strict isolation of per-business customer profiles.

| Threat (STRIDE)        | How it could happen here                                           | Control                                                                 | Test or check                                |
| :--------------------- | :----------------------------------------------------------------- | :---------------------------------------------------------------------- | :------------------------------------------- |
| Spoofing               | Brute-forcing OTP codes or replaying expired OTPs                  | Short OTP TTL, max attempt lockout, constant-time OTP hash verification | `ac_1_1` OTP expiry & brute-force tests      |
| Tampering              | Manipulating `businessId` parameter to alter another tenant's data | Bind `TenantContext` from verified route/QR token and scope all queries | `ac_1_2` cross-tenant isolation tests        |
| Repudiation            | Customer denies login or session creation                          | Log `customerId` + UTC timestamp + auth event without PII phone numbers | Auth audit log unit tests                    |
| Information disclosure | Leaking Business B wallet/visits inside Business A or logs         | Repository queries require `businessId`; logger redacts phone numbers   | `ac_1_2` isolation & log redaction tests     |
| Denial of service      | SMS/OTP flooding against target phone numbers or IPs               | Per-phone and per-IP rate limiting in Redis                             | Rate-limiter boundary tests                  |
| Elevation of privilege | Accessing global business directory or another customer's profile  | No directory endpoint exists; session `customerId` enforced on reads    | `ac_1_3` directory absence & ownership tests |

Questions for the agent-written code review: Is every input validated at the boundary? Is every query parameterised? Does any log or error include personal data?
