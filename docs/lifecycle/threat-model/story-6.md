# Threat model — story 6: Digital Rewards Issuance & Redemption Lifecycle

What we protect: RewardCode uniqueness, point-deduction atomicity, and redemption state transitions.

| Threat (STRIDE)        | How it could happen here                                             | Control                                                                | Test or check                        |
| :--------------------- | :------------------------------------------------------------------- | :--------------------------------------------------------------------- | :----------------------------------- |
| Spoofing               | Guessing or replaying a `RewardCode` QR/coupon                       | Cryptographically random single-use token; `Active -> Redeemed` once   | `ac_6_3` single-use redemption tests |
| Tampering              | Attempting partial point + cash split or customer self-cancellation  | Enforce full point deduction; reject customer cancellation/auto-refund | `ac_6_1` & `ac_6_2` invariant tests  |
| Repudiation            | Staff or customer disputes whether a reward was redeemed             | Record redeeming `staffId`, `branchId`, and UTC timestamp              | Redemption audit trail tests         |
| Information disclosure | Leaking active reward codes in list endpoints of other customers     | Only owning `customerId` and scoped business staff can view code       | Ownership & tenant isolation tests   |
| Denial of service      | Repeatedly initiating redemptions to lock points                     | Atomic `Pending -> Active` transaction with `InsufficientPoints` check | `ac_6_1` atomic deduction tests      |
| Elevation of privilege | Customer marking their own `RewardCode` as `Redeemed` or `Cancelled` | State transition `Active -> Redeemed` restricted to authorized staff   | Staff-only redemption guard tests    |

Questions for the agent-written code review: Is every input validated at the boundary? Is every query parameterised? Does any log or error include personal data?
