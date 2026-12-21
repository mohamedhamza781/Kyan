# Threat model — story 5: FEFO Loyalty Engine & Tier Management

What we protect: PointBatch balances, FEFO expiration order, tier rules, and manual adjustment integrity.

| Threat (STRIDE)        | How it could happen here                                          | Control                                                                | Test or check                               |
| :--------------------- | :---------------------------------------------------------------- | :--------------------------------------------------------------------- | :------------------------------------------ |
| Spoofing               | Concurrent redemption requests causing double-spend of points     | Atomic DB transaction with row-level locking on `PointBatch` deduction | Concurrent FEFO race-condition tests        |
| Tampering              | Customer selecting specific point batches or bypassing FEFO order | Domain service enforces strict FEFO sorting; no batch selection API    | `ac_5_1` FEFO ordering & boundary tests     |
| Repudiation            | Unauthorized or unlogged manual point adjustment / return         | Require authorized approver + mandatory `AuditLog` entry               | `ac_5_4` manual adjustment audit tests      |
| Information disclosure | Exposing Business A's point balances or tier rules to Business B  | Scope all loyalty queries by `businessId` + `customerId`               | `ac_5_2` tenant wallet isolation tests      |
| Denial of service      | Large batch fragmentation slowing down wallet balance calculation | Indexed `PointBatch` queries (`businessId, customerId, expiresAt`)     | Query performance & batch aggregation tests |
| Elevation of privilege | Unprivileged staff or AI modifying customer points or tiers       | Strict RBAC check for manual adjustments; AI has zero mutation ports   | `ac_5_4` RBAC & AI boundary tests           |

Questions for the agent-written code review: Is every input validated at the boundary? Is every query parameterised? Does any log or error include personal data?
