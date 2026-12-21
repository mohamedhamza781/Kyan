/**
 * Fills owner-authored bot templates. Unknown placeholders are left empty.
 * Supported keys: customerName, estName, points, balance, signupPoints,
 * photoPoints, ratingPoints, visitEndPoints, total.
 */
function fillBotTemplate(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => {
    const value = vars[key];
    return value == null ? "" : String(value);
  });
}

/**
 * Short phrases the owner listed as an accepted customer reply.
 * Long sentences are ignored so a description does not become a required quote.
 */
function expectedReplyPhrases(expected) {
  return String(expected || "")
    .split(/[,،\n|/]+/)
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length > 0 && part.length <= 40);
}

function matchesExpectedKeywords(body, expected) {
  const phrases = expectedReplyPhrases(expected);
  if (!phrases.length) return false;
  const normalized = String(body || "").trim().toLowerCase();
  if (!normalized) return false;
  return phrases.some((phrase) => normalized === phrase || normalized.startsWith(phrase));
}

module.exports = { fillBotTemplate, matchesExpectedKeywords };
