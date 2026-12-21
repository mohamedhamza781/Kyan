# Threat model — story 4: Hybrid Purchase Tracking & Invoice Verification

What we protect: Private invoice images, OCR pipeline integrity, and purchase-to-points approval workflow.

| Threat (STRIDE)        | How it could happen here                                          | Control                                                                | Test or check                              |
| :--------------------- | :---------------------------------------------------------------- | :--------------------------------------------------------------------- | :----------------------------------------- |
| Spoofing               | Submitting another customer's or fabricated invoice image         | Duplicate hash/invoice-number check + anomaly detection + staff review | `ac_4_2` duplicate & anomaly routing tests |
| Tampering              | Client altering OCR-extracted total or auto-approving submission  | Server-side OCR only; points awarded strictly on staff `Approved`      | `ac_4_1` & `ac_4_3` approval gate tests    |
| Repudiation            | Staff denies approving or rejecting a suspicious invoice          | Audit log records reviewer `staffId`, decision, and UTC timestamp      | `ac_4_3` decision audit tests              |
| Information disclosure | Public URLs exposing sensitive customer invoice images            | Private `ObjectStoragePort` with short-lived signed URLs               | Storage adapter access-control tests       |
| Denial of service      | Uploading oversized/malformed files to overwhelm OCR worker queue | File MIME/size validation at Express boundary + async Redis queue      | Upload size/type rejection tests           |
| Elevation of privilege | Customer or AI assistant invoking the purchase approval endpoint  | Only authorized business staff RBAC roles can approve/reject           | Staff-only approval authorization tests    |

Questions for the agent-written code review: Is every input validated at the boundary? Is every query parameterised? Does any log or error include personal data?
