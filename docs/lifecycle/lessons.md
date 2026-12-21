# Lessons — long-term memory for agents and people

Each entry: what we learned, when, and how to check it is still true.
Delete an entry when its check fails. A stale lesson is worse than none.

| Date       | Lesson                                                                                        | Still true if                                         |
| ---------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 2026-11-09 | Test runner needs the glob quoted: `tsx --test "tests/**/*.test.ts"`                          | `npm test` passes                                     |
| 2026-11-09 | Arabic search must go through `normalizeArabic`; never compare raw strings                    | `grep -r "normalizeArabic"` shows one definition      |
| 2026-11-23 | Tests at round numbers miss boundaries: add a case exactly AT every limit                     | Mutation tests show 0 survivors on boundaries         |
| 2026-11-23 | Agents suggest packages that do not exist; every dependency goes through `dependencies.md`    | `npm run deps` passes                                 |
| 2026-11-28 | Never let a log line carry a phone number or PII; log opaque IDs (`customerId`, `businessId`) | Logger redaction tests pass                           |
| 2026-11-28 | AI Assistant and Workflow Engine must never directly mutate points, invoices, or rewards      | `ai-assistant` / `workflows` import no mutation ports |
| 2026-11-28 | Clinics & Pharmacies health data must never leak into cross-business targeting                | `HealthDataScope` guard tests pass                    |
