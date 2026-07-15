const LEADERSHIP_KEYS = [
  "customerRelationships",
  "embracingChange",
  "negotiation",
  "communicationSkills",
  "problemSolving",
  "collaboration",
  "mentoring",
  "delegation",
  "leadership",
];

const SIGNALS = {
  customerRelationships: [
    ["customer relationships", 14], ["client focus", 14], ["client relationship", 12],
    ["customer", 7], ["client", 5], ["relationship", 5],
  ],
  embracingChange: [
    ["embracing change", 14], ["continuous improvement", 12], ["change leadership", 10],
    ["innovation", 9], ["adapt", 7], ["transformation", 5],
  ],
  negotiation: [
    ["negotiation", 14], ["negotiated", 14], ["commercial negotiation", 13],
    ["influence", 6], ["win-win", 6],
  ],
  communicationSkills: [
    ["communication skills", 14], ["communication", 10], ["presenting", 8],
    ["presentation", 7], ["messaging", 6],
  ],
  problemSolving: [
    ["problem solving", 14], ["risk management", 12], ["decision under pressure", 11],
    ["issue resolution", 10], ["escalation", 7], ["resolved", 6],
  ],
  collaboration: [
    ["collaboration", 14], ["cross-team", 11], ["cross team", 11],
    ["teamwork", 10], ["joint decision", 7],
  ],
  mentoring: [
    ["mentoring", 14], ["coaching", 14], ["talent development", 13],
    ["people leadership", 11], ["developed people", 9], ["cross-training", 7],
  ],
  delegation: [
    ["delegation", 14], ["delegated", 14], ["empowerment", 12],
    ["empowered", 12], ["assigned ownership", 10],
  ],
  leadership: [
    ["strategic direction", 14], ["transformation leadership", 13],
    ["financial leadership", 12], ["ownership and accountability", 10],
    ["leadership", 7], ["accountability", 6],
  ],
};

function meaningfulText(value) {
  const text = String(value ?? "").trim();
  return text && !/^(?:unknown|n\/?a|none|null|not stated|not provided|not found|not available)$/i.test(text)
    ? text
    : "";
}

function textValue(value) {
  if (typeof value === "string" || typeof value === "number") return meaningfulText(value);
  if (!value || typeof value !== "object") return "";
  if (Array.isArray(value)) {
    return [...new Set(value.map(textValue).filter(Boolean))].join(" ");
  }

  const direct = meaningfulText(
    value.text || value.description || value.summary || value.narrative || value.example
  );
  if (direct) return direct;

  const parts = [
    ["Situation", value.situation || value.context || value.challenge],
    ["Action", value.action || value.actions || value.whatIDid || value.what_i_did || value.approach],
    ["Result", value.result || value.results || value.outcome || value.impact || value.value],
  ].map(([label, item]) => [label, textValue(item)])
    .filter(([, text]) => text);
  if (parts.length) return parts.map(([label, text]) => `${label}: ${text}`).join(" ");

  const nested = Object.entries(value)
    .filter(([key]) => !/^(?:key|name|label|category|behaviou?r)$/i.test(key))
    .map(([, item]) => textValue(item))
    .filter(Boolean);
  return [...new Set(nested)].join(" ");
}

function normalizedLabel(value, fallback = "") {
  const text = textValue(value);
  const label = text.includes(":") ? text.slice(0, text.indexOf(":")) : fallback;
  return String(label || "").toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

function scoreCandidate(candidate, key) {
  const label = candidate.label;
  const body = candidate.text.toLowerCase();
  return SIGNALS[key].reduce((score, [phrase, weight]) => {
    if (label.includes(phrase)) return score + weight * 4;
    if (body.includes(phrase)) return score + weight;
    return score;
  }, 0);
}

function normalizeLeadershipBehaviors(value) {
  if (!value) return {};

  const result = {};
  const candidates = [];
  const usedTexts = new Set();
  const entries = Array.isArray(value) ? value.map((item, index) => [String(index), item]) : Object.entries(value);

  for (const [rawKey, rawValue] of entries) {
    const text = textValue(rawValue);
    if (!text) continue;
    if (LEADERSHIP_KEYS.includes(rawKey)) {
      if (usedTexts.has(text)) continue;
      result[rawKey] = text;
      usedTexts.add(text);
      continue;
    }
    candidates.push({ id: candidates.length, text, label: normalizedLabel(rawValue, rawKey) });
  }

  const matches = [];
  for (const candidate of candidates) {
    for (const key of LEADERSHIP_KEYS) {
      if (result[key]) continue;
      const score = scoreCandidate(candidate, key);
      if (score > 0) matches.push({ candidate, key, score });
    }
  }

  matches.sort((a, b) => b.score - a.score || LEADERSHIP_KEYS.indexOf(a.key) - LEADERSHIP_KEYS.indexOf(b.key));
  const usedCandidates = new Set();
  for (const match of matches) {
    if (usedCandidates.has(match.candidate.id) || result[match.key] || usedTexts.has(match.candidate.text)) continue;
    result[match.key] = match.candidate.text;
    usedCandidates.add(match.candidate.id);
    usedTexts.add(match.candidate.text);
  }

  return result;
}

module.exports = { LEADERSHIP_KEYS, normalizeLeadershipBehaviors, textValue };
