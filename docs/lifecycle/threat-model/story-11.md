# Threat model — story 11: Interactive Catalog & Customer Feedback

What we protect: Business catalog integrity, customer reviews/complaints, and private complaint attachments.

| Threat (STRIDE)        | How it could happen here                                                | Control                                                              | Test or check                               |
| :--------------------- | :---------------------------------------------------------------------- | :------------------------------------------------------------------- | :------------------------------------------ |
| Spoofing               | Submitting fake product reviews without valid business customer profile | Require authenticated `BusinessCustomerProfile` for feedback/ratings | Customer profile verification tests         |
| Tampering              | XSS payloads in catalog descriptions or feedback comments               | Sanitize/escape all user/merchant text; strict React rendering       | Input validation & XSS sanitization tests   |
| Repudiation            | Customer or business disputes complaint submission or resolution time   | Store immutable submission and status-change timestamps in UTC       | `ac_11_2` feedback audit trail tests        |
| Information disclosure | Exposing private complaint attachments or internal sentiment notes      | Private storage for attachments; internal notes restricted to staff  | Complaint attachment & RBAC isolation tests |
| Denial of service      | Unbounded catalog search queries or spam feedback submissions           | Paginated search, normalized Arabic indexing, and submission limits  | `ac_11_1` pagination & rate-limit tests     |
| Elevation of privilege | Staff without catalog permissions modifying product prices/items        | Enforce RBAC catalog permissions on all write endpoints              | Catalog RBAC authorization tests            |

Questions for the agent-written code review: Is every input validated at the boundary? Is every query parameterised? Does any log or error include personal data?
