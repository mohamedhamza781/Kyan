# Threat model — story 14: Bilingual PWA, Multi-Currency & UTC Localization

What we protect: Monetary accuracy (`currencyCode`), UTC timestamp consistency, and safe bilingual (`RTL`/`LTR`) UI rendering.

| Threat (STRIDE)        | How it could happen here                                            | Control                                                                | Test or check                             |
| :--------------------- | :------------------------------------------------------------------ | :--------------------------------------------------------------------- | :---------------------------------------- |
| Spoofing               | Displaying misleading currency symbol or mismatched locale digits   | Bind explicit ISO `currencyCode` from `Money` value object on display  | `ac_14_2` currency code binding tests     |
| Tampering              | Client submitting local timezone timestamps causing expiry bypass   | Server ignores client clock; uses `Clock.now()` in `UTC` for all rules | `ac_14_2` UTC server-clock tests          |
| Repudiation            | Ambiguous local timestamps in audit logs or reward expirations      | All persisted timestamps stored as ISO-8601 `UTC`                      | Timestamp serialization unit tests        |
| Information disclosure | Service Worker caching authenticated private responses across users | Cache only public static PWA assets; never cache private API payloads  | PWA Service Worker cache policy review    |
| Denial of service      | Malformed `locale` or `currencyCode` crashing `Intl` formatters     | Validate against supported locales (`ar`, `en`) and ISO currency codes | `ac_14_1` & `ac_14_2` boundary validation |
| Elevation of privilege | Client-side locale/CSS injection altering UI layout security        | Strict TypeScript localization keys (`check-i18n`) + logical CSS rules | `ac_14_1` RTL/LTR & design-system audit   |

Questions for the agent-written code review: Is every input validated at the boundary? Is every query parameterised? Does any log or error include personal data?
