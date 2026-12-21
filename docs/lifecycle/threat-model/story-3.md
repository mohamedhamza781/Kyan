# Threat model — story 3: Multi-Level Dynamic QR Management & Visit Tracking

What we protect: Dynamic QR destinations, visit records, and business-wide visit cooldown integrity.

| Threat (STRIDE)        | How it could happen here                                              | Control                                                                | Test or check                                |
| :--------------------- | :-------------------------------------------------------------------- | :--------------------------------------------------------------------- | :------------------------------------------- |
| Spoofing               | Forging fake branch QR scan payloads to farm visit points             | Signed/opaque QR code IDs verified against active `DynamicQr` records  | `ac_3_1` inactive/invalid QR rejection tests |
| Tampering              | Open redirect by injecting malicious external URLs into QR target     | Validate QR destination against allowlisted routes/domains             | QR destination validation tests              |
| Repudiation            | Customer disputes whether a visit was recorded or points awarded      | Immutable visit record with `customerId`, `branchId`, UTC timestamp    | `ac_3_2` visit ledger tests                  |
| Information disclosure | Exposing detailed purchase line items in visit history endpoint       | Visit history DTO strictly excludes purchase line-item details         | `ac_3_4` visit DTO projection tests          |
| Denial of service      | Rapid repeated QR scans across multiple branches of the same business | Business-wide `VisitCooldown` enforced in Redis/DB across all branches | `ac_3_3` cross-branch cooldown tests         |
| Elevation of privilege | Staff from Branch A modifying or disabling Branch B's QR codes        | Enforce RBAC + branch ownership on QR management mutations             | Branch-scoped QR permission tests            |

Questions for the agent-written code review: Is every input validated at the boundary? Is every query parameterised? Does any log or error include personal data?
