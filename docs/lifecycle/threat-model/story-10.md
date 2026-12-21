# Threat model — story 10: Bilingual Messaging & Conversation Rating

What we protect: Chat transcripts, private file/image attachments, and post-conversation ratings.

| Threat (STRIDE)        | How it could happen here                                          | Control                                                               | Test or check                               |
| :--------------------- | :---------------------------------------------------------------- | :-------------------------------------------------------------------- | :------------------------------------------ |
| Spoofing               | Sending messages into a conversation owned by another customer    | Verify `conversation.customerId === session.customerId` on send/read  | Ownership & session authorization tests     |
| Tampering              | Forging `Delivered`/`Seen` timestamps or uploading voice audio    | Server-set UTC timestamps; reject audio/voice MIME types in v1        | `ac_10_1` & `ac_10_2` voice rejection tests |
| Repudiation            | Staff or customer denies sending a message or rating              | Immutable message records with sender type/ID and UTC timestamp       | `ac_10_1` & `ac_10_3` persistence tests     |
| Information disclosure | Exposing chat attachments via guessable public cloud storage URLs | Private `ObjectStoragePort` with authorized, time-limited signed URLs | Attachment access-control tests             |
| Denial of service      | Flooding chat with oversized attachments or rapid message bursts  | Attachment size/MIME allowlist + WebSocket/HTTP message rate limits   | Attachment & rate-limit validation tests    |
| Elevation of privilege | Staff from Business B reading Business A's support conversations  | Enforce `businessId` + RBAC support permission on all staff endpoints | Cross-tenant chat isolation tests           |

Questions for the agent-written code review: Is every input validated at the boundary? Is every query parameterised? Does any log or error include personal data?
