const PLACEHOLDER = /^(?:unknown|n\/?a|none|null|not stated|not provided|not found|not available|not applicable(?: to this profile)?)[.!]?$/i;
const { DELIVERY_FIELD_KEYS, inferDeliveryType } = require("./deliveryRequirements");

function hasValue(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") {
    const text = value.trim();
    return !!text && !/^[\s\u2013\u2014-]+$/.test(text) && !PLACEHOLDER.test(text);
  }
  if (Array.isArray(value)) return value.some(hasValue);
  if (typeof value === "object") return Object.values(value).some(hasValue);
  return true;
}

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function numberValue(value) {
  const match = String(value ?? "").replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function yesNoValue(value) {
  if (value === true) return "Yes";
  if (value === false) return "No";
  const text = String(value ?? "").trim();
  if (/^(?:yes\b|i (?:own|owned|have|had|hold|held|lead|led|manage|managed)\b.*\bend[- ]to[- ]end\b)/i.test(text)) return "Yes";
  if (/^(?:no\b)/i.test(text)) return "No";
  return text;
}

function textSimilarity(left, right) {
  const words = value => new Set(String(value || "").toLowerCase().match(/[a-z0-9]+/g)?.filter(word => word.length > 3) || []);
  const a = words(left);
  const b = words(right);
  if (!a.size || !b.size) return 0;
  const common = [...a].filter(word => b.has(word)).length;
  return common / Math.min(a.size, b.size);
}

function normalizeExportData(input = {}) {
  const data = clone(input) || {};
  const scopeText = [data.scopeAndResponsibilities, data.candidate_scope]
    .filter(hasValue)
    .join(" ");
  const explicitE2e = hasValue(data.endToEndResponsibility)
    ? data.endToEndResponsibility
    : (/\bend[- ]to[- ]end\b/i.test(scopeText) ? "Yes" : null);

  if (explicitE2e) data.endToEndResponsibility = yesNoValue(explicitE2e);
  const delivery = inferDeliveryType(data);
  if (!hasValue(data.deliveryType) && delivery.type) data.deliveryType = delivery.type;
  if (Array.isArray(data.phases) && data.phases[0] && typeof data.phases[0] === "object") {
    if (!hasValue(data.phases[0].e2eResponsibility) && explicitE2e) {
      data.phases[0].e2eResponsibility = yesNoValue(explicitE2e);
    }
    if (!hasValue(data.phases[0].scopeDescription) && hasValue(scopeText)) {
      data.phases[0].scopeDescription = scopeText;
    }
    const phase = data.phases[0];
    if (!hasValue(phase.deliveryModel) && hasValue(data.deliveryModel)) phase.deliveryModel = data.deliveryModel;
    if (!hasValue(phase.solution) && hasValue(data.solutionTechnology)) phase.solution = data.solutionTechnology;
    if (!hasValue(phase.technology) && hasValue(data.technology || data.solutionTechnology)) {
      phase.technology = data.technology || data.solutionTechnology;
    }
    if (!hasValue(phase.commercial) && hasValue(phase.commercialContractDetails || data.commercialConstruct)) {
      phase.commercial = phase.commercialContractDetails || data.commercialConstruct;
    }
    if (!hasValue(phase.genAI) && hasValue(phase.genAIExperience || data.genAIExperience)) {
      phase.genAI = phase.genAIExperience || data.genAIExperience;
    }
  }
  return data;
}

function validateExportData(input = {}) {
  const data = normalizeExportData(input);
  const errors = [];
  const warnings = [];
  const addWarning = (field, question) => warnings.push({ field, question });

  const total = numberValue(data.fteTotal);
  const splits = ["fteOnshore", "fteOffshore", "fteContract"]
    .map(field => ({ field, value: numberValue(data[field]) }))
    .filter(item => item.value !== null);
  if (total !== null) {
    splits.forEach(item => {
      if (item.value > total) errors.push(`${item.field} (${item.value}) exceeds total FTEs (${total}).`);
    });
    const splitTotal = splits.reduce((sum, item) => sum + item.value, 0);
    if (splits.length > 1 && splitTotal > total) {
      errors.push(`FTE split total (${splitTotal}) exceeds total FTEs (${total}).`);
    }
  }
  if (hasValue(data.fteTotal) && splits.length < 3) {
    addWarning("fteSplit", "Confirm the onshore, offshore and contract FTE split. Use Not provided for any genuinely unavailable component.");
  }

  [
    ["email", "What is the candidate's IBM email address?"],
    ["market", "Which IBM market does the candidate belong to?"],
    ["serviceLine", "What is the candidate's service line?"],
    ["practice", "What is the candidate's practice or team?"],
    ["tcvTotal", "What is the formal total program TCV in USD millions?"],
    ["tcvManaged", "What formal TCV did the candidate personally manage in USD millions?"],
    ["ippfContractIds", "What are the IPPF contract or work-item IDs for this profile scope?"],
    ["financialBaseline", "What was the approved FMB or price-case baseline?"],
    ["commercialConstruct", "What commercial construct governed the candidate's scope?"],
  ].forEach(([field, question]) => {
    if (!hasValue(data[field])) addWarning(field, question);
  });

  if (!hasValue(data.endToEndResponsibility)) {
    addWarning("endToEndResponsibility", "Did the candidate have end-to-end responsibility for delivery and financial performance?");
  }

  const delivery = inferDeliveryType(data);
  if (!delivery.type) {
    addWarning("deliveryType", "Which service-line delivery section applies: AO, Hybrid Cloud & Data, or SAP?");
  } else {
    DELIVERY_FIELD_KEYS[delivery.type].forEach(field => {
      if (field === "hcdGenAiFoundation") return;
      if (!hasValue(data[field])) addWarning(field, `Provide the missing ${delivery.type} delivery evidence for ${field}.`);
    });
  }

  const phases = Array.isArray(data.phases) ? data.phases : [];
  phases.slice(0, 3).forEach((phase, index) => {
    if (!phase || typeof phase !== "object") return;
    [["name","name"],["fromDate","start date"],["toDate","end date"],["description","description"]].forEach(([field, label]) => {
      const aliases = field === "fromDate" ? [phase.fromDate, phase.startDate, phase.from]
        : field === "toDate" ? [phase.toDate, phase.endDate, phase.to]
        : field === "description" ? [phase.description, phase.phaseDescription]
        : [phase.name, phase.phaseName];
      if (!aliases.some(hasValue)) addWarning(`phases.${index}.${field}`, `Provide phase ${index + 1} ${label}.`);
    });
  });

  const sectionPairs = [
    ["orgStructure", "scopeAndResponsibilities"],
    ["scopeAndResponsibilities", "projectOutcomes"],
    ["scopeAndResponsibilities", "otherOutcomes"],
    ["projectOutcomes", "otherOutcomes"],
  ];
  sectionPairs.forEach(([left, right]) => {
    if (hasValue(data[left]) && hasValue(data[right]) && textSimilarity(data[left], data[right]) >= 0.8) {
      addWarning(`${left}:${right}`, `${left} and ${right} repeat substantially similar content; tailor each section to its purpose.`);
    }
  });

  const leadership = data.leadershipBehaviors || data.leadership_behaviors || {};
  [
    ["customerRelationships", "Customer Relationships"], ["embracingChange", "Embracing Change"],
    ["negotiation", "Negotiation"], ["communicationSkills", "Communication Skills"],
    ["problemSolving", "Problem Solving"], ["collaboration", "Collaboration"],
    ["mentoring", "Mentoring"], ["delegation", "Delegation"], ["leadership", "Leadership"],
  ].forEach(([field, label]) => {
    if (!hasValue(leadership[field])) addWarning(`leadershipBehaviors.${field}`, `Provide a distinct ${label} example with situation, personal action and result.`);
  });

  return { data, errors, warnings };
}

module.exports = { hasValue, normalizeExportData, numberValue, textSimilarity, validateExportData, yesNoValue };
