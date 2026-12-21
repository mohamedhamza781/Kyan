# Governance Verification Report

> **Verdict:** **[VERDICT: REJECTED]**  
> **Summary:** 1 required verification gate(s) failed: Automated Test Suite  
> **Timestamp:** 2026-11-28T09:16:21.608Z (10637ms)  
> **Content Digest (SHA-256):** `44b1392a8331ad09abb9409439a9b035090a766f50cdb916a75cf461ce18c206`  
> **Evidence Digital Attestation:** Unsigned (Unsigned (Integrity guaranteed via SHA-256 Content Digest; run 'governance evidence:sign' to attest))  
> **Git Commit Attestation:** Unsigned

---

## Evidence Integrity & Attestation

- **Content Digest Algorithm:** `sha256`
- **Digest Value:** `44b1392a8331ad09abb9409439a9b035090a766f50cdb916a75cf461ce18c206`
- **Detached GPG Attestation:** Unsigned (Unsigned (Integrity guaranteed via SHA-256 Content Digest; run 'governance evidence:sign' to attest))
- **Signature File:** `none (run 'governance evidence:sign')`

## Git Provenance & Commit Attestation

- **Committer:** Non-Git User <non-git@local>
- **Git Commit:** `0000000000` (Tree: `0000000000`)
- **Git Commit Signature:** Unsigned
- **State Head Anchor:** `a20156651d8c94f2...`
- **Policy Profile:** `standard` (Fail on warning: false)

## Detected Engineering Stacks

- **Node.js / TypeScript** (node)

---

## Gate Verification Matrix

| Gate                                         | Requirement | Status          | Diagnostics & Proof                                                                                                                       |
| :------------------------------------------- | :---------- | :-------------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| [PASS] Specification & Criteria Lock         | Required    | PASSED          | Acceptance Criteria integrity intact (no tampering detected)                                                                              |
| [PASS] Threat Model Coverage                 | Required    | PASSED          | Threat model coverage verified for active stories                                                                                         |
| [PASS] Secret Leaks & Token Scanning         | Required    | PASSED          | No secret leaks detected                                                                                                                  |
| [PASS] Dependency Version Pinning & Approval | Required    | PASSED          | All dependencies pinned and verified                                                                                                      |
| [PASS] Conventional Commit & Git Hygiene     | Required    | PASSED          | Git commit conventions and history valid                                                                                                  |
| [WARN] Code Formatting                       | Optional    | REQUIRES_REVIEW | [WARN] Code Formatting check failed (optional gate, non-blocking): Code Formatting (Node.js / TypeScript) failed (exit code: 1)           |
| [WARN] Static Analysis & Linting             | Optional    | REQUIRES_REVIEW | [WARN] Static Analysis & Linting check failed (optional gate, non-blocking): Static Analysis (Node.js / TypeScript) failed (exit code: 1) |
| [FAIL] Automated Test Suite                  | Required    | FAILED          | Test Suite (Node.js / TypeScript) failed (exit code: 1)                                                                                   |
| [SKIP] UI Design Tokens & System Compliance  | Optional    | SKIPPED         | [INFO] UI Design Tokens & System Compliance skipped: No frontend templates or UI stylesheets found (Not Applicable)                       |

---

_Generated automatically by AI Governance Platform — "No code without proof"_
