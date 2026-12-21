# Threat model — story 7: Offers, Campaigns & Sponsored Ads

What we protect: Campaign budgets, single-use discount codes, tier targeting, and ad/organic transparency.

| Threat (STRIDE)        | How it could happen here                                            | Control                                                          | Test or check                               |
| :--------------------- | :------------------------------------------------------------------ | :--------------------------------------------------------------- | :------------------------------------------ |
| Spoofing               | Disguising paid `Sponsored Offers` as organic business content      | Mandatory `isSponsored` / `adLabel` metadata enforced in API DTO | `ac_7_2` sponsored label invariant tests    |
| Tampering              | Reusing a single-use discount code or applying expired offer        | Atomic code consumption flag + UTC schedule validation           | `ac_7_1` & `ac_7_3` code reuse/expiry tests |
| Repudiation            | Business disputes campaign attribution or ad billing                | Immutable campaign attribution & impression/redemption event log | Attribution & audit log tests               |
| Information disclosure | Rendering Business B's private offers inside Business A's workspace | Strict `businessId` filter on all business offer queries         | `ac_7_2` workspace offer isolation tests    |
| Denial of service      | High-volume campaign dispatch blocking API request threads          | Offload campaign fan-out to Redis background job queues          | Async queue dispatch tests                  |
| Elevation of privilege | Business Owner creating Platform-wide campaigns                     | Platform Campaigns restricted strictly to `Super Admin` role     | `ac_7_1` Super Admin role guard tests       |

Questions for the agent-written code review: Is every input validated at the boundary? Is every query parameterised? Does any log or error include personal data?
