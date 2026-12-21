# Threat model — story 9: Isolated Per-Business AI Assistant & Human Handoff

What we protect: Per-business Knowledge Base, AI prompt/action boundaries, and conversation handoff context.

| Threat (STRIDE)        | How it could happen here                                               | Control                                                                  | Test or check                                |
| :--------------------- | :--------------------------------------------------------------------- | :----------------------------------------------------------------------- | :------------------------------------------- |
| Spoofing               | Prompt injection tricking AI into impersonating staff or another brand | Enforce system-level persona + unified platform AI identity              | Prompt injection & persona boundary tests    |
| Tampering              | Prompt injection causing AI to adjust points or approve invoices       | AI has read-only KB retrieval; zero write/mutation tools exposed to LLM  | `ac_9_2` zero-mutation enforcement tests     |
| Repudiation            | Owner cannot audit why AI gave a wrong answer or handed off            | Persist full conversation transcript, confidence score, and handoff log  | `ac_9_3` & `ac_9_4` AI analytics/audit tests |
| Information disclosure | RAG/vector retrieval leaking Business B's Knowledge Base to Business A | Mandatory `businessId` metadata filter on every KB query & ingestion     | `ac_9_1` cross-tenant KB isolation tests     |
| Denial of service      | Malicious large PDF/Word uploads or rapid AI chat flooding             | File size/type limits, async KB indexing queue, and per-user rate limits | Upload & chat rate-limit tests               |
| Elevation of privilege | Unauthorized staff viewing or editing another business's KB            | Scope KB management and handoff claim endpoints by `businessId` + RBAC   | `ac_9_3` staff handoff authorization tests   |

Questions for the agent-written code review: Is every input validated at the boundary? Is every query parameterised? Does any log or error include personal data?
