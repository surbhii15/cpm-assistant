const { normalizeLeadershipBehaviors } = require("./leadershipNormalizer");

function parseAgentJson(text, mode = "unknown") {
  let clean = String(text || "")
    .replace(/^\uFEFF/, "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();

  const firstObject = clean.indexOf("{");
  const lastObject = clean.lastIndexOf("}");
  if (firstObject >= 0 && lastObject > firstObject) clean = clean.slice(firstObject, lastObject + 1);

  try {
    return JSON.parse(clean);
  } catch (originalError) {
    try {
      const parsed = JSON.parse(repairJsonText(clean));
      console.warn(`[agent-json-repair] mode=${mode} repaired malformed JSON: ${originalError.message}`);
      return parsed;
    } catch (repairError) {
      const err = new Error(`The AI returned malformed JSON and automatic repair failed: ${repairError.message}`);
      err.cause = originalError;
      throw err;
    }
  }
}

function repairJsonText(input) {
  let output = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inString) {
      output += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }

    if (ch === '"') {
      inString = true;
      output += ch;
      continue;
    }

    if (ch === ",") {
      let next = i + 1;
      while (/\s/.test(input[next] || "")) next++;
      if (input[next] === "}" || input[next] === "]") continue;
    }

    if (ch === "{" || ch === ",") {
      output += ch;
      let keyStart = i + 1;
      while (/\s/.test(input[keyStart] || "")) {
        output += input[keyStart];
        keyStart++;
      }
      if (/[A-Za-z_$]/.test(input[keyStart] || "")) {
        let keyEnd = keyStart + 1;
        while (/[A-Za-z0-9_$-]/.test(input[keyEnd] || "")) keyEnd++;
        let colon = keyEnd;
        while (/\s/.test(input[colon] || "")) colon++;
        if (input[colon] === ":") {
          output += `"${input.slice(keyStart, keyEnd)}"${input.slice(keyEnd, colon)}:`;
          i = colon;
          continue;
        }
      }
      i = keyStart - 1;
      continue;
    }

    if (/[A-Za-z]/.test(ch)) {
      let end = i + 1;
      while (/[A-Za-z]/.test(input[end] || "")) end++;
      const token = input.slice(i, end);
      const replacements = { None:"null", True:"true", False:"false" };
      output += replacements[token] || token;
      i = end - 1;
      continue;
    }

    output += ch;
  }
  return output;
}

function normalizeTcv(value) {
  if (value == null || value === "") return null;
  const descriptor = typeof value === "object"
    ? `${value.units || ""} ${value.description || ""} ${value.type || ""} ${value.label || ""}`
    : String(value);
  if (/(?:revenue|cost|gross profit|\bgp\b|savings|budget|run rate)/i.test(descriptor)) return null;
  if (typeof value === "object") return value.value ?? value.amount ?? null;
  return String(value).trim() || null;
}

function normalizeAgentResult(result) {
  if (!result || typeof result !== "object") return result;

  if (Array.isArray(result.projects)) {
    result.projects = result.projects.map(project => ({ ...project, tcv: normalizeTcv(project?.tcv) }));
  }

  const fields = result.filled_fields || result.filledFields;
  if (fields && typeof fields === "object") {
    fields.tcvTotal = normalizeTcv(fields.tcvTotal);
    fields.tcvManaged = normalizeTcv(fields.tcvManaged);
    const leadership = fields.leadershipBehaviors || fields.leadership_behaviors;
    if (leadership) fields.leadershipBehaviors = normalizeLeadershipBehaviors(leadership);
  }

  const warnings = Array.isArray(result.warnings) ? result.warnings : [result.warnings];
  result.warnings = warnings
    .map(value => value == null ? "" : String(value).trim())
    .filter(value => value && !/^(?:null|none|n\/?a|undefined)$/i.test(value));
  return result;
}

module.exports = { normalizeAgentResult, normalizeTcv, parseAgentJson, repairJsonText };
