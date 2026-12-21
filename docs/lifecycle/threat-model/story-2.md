# Threat model — story 2: Business Workspace, Branches, Custom RBAC & Audit Logging

What we protect: Business workspace configuration, branch boundaries, RBAC permissions, and immutable audit logs.

| Threat (STRIDE)        | How it could happen here                                        | Control                                                              | Test or check                          |
| :--------------------- | :-------------------------------------------------------------- | :------------------------------------------------------------------- | :------------------------------------- |
| Spoofing               | Staff impersonating Business Owner or another branch manager    | Authenticated staff session with signed `staffId`, `businessId`      | Auth middleware & session tests        |
| Tampering              | Modifying RBAC role permissions or deleting Audit Log entries   | Append-only `AuditLog` port; only Business Owner can edit roles      | `ac_2_3` audit log immutability tests  |
| Repudiation            | Staff denies performing sensitive point or role modification    | Mandatory `AuditLog` entry with actor ID, business ID, UTC timestamp | `ac_2_3` audit coverage tests          |
| Information disclosure | Branch Manager reading analytics or customers of another branch | Enforce `allowedBranchIds` scope on all branch-restricted queries    | `ac_2_1` & `ac_2_2` branch scope tests |
| Denial of service      | Mass role/permission updates exhausting DB connections          | Rate limit admin mutations and validate payload sizes at Express     | Input validation & rate-limit tests    |
| Elevation of privilege | Staff invoking owner-only endpoints or escalating own role      | Explicit RBAC permission guard rejecting unauthorized actions        | `ac_2_2` typed `Forbidden` error tests |

Questions for the agent-written code review: Is every input validated at the boundary? Is every query parameterised? Does any log or error include personal data?
