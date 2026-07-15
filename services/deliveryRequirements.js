const DELIVERY_TYPES = Object.freeze({ AO: "AO", HCD: "HCD", SAP: "SAP" });

const DELIVERY_FIELD_KEYS = Object.freeze({
  AO: ["aoMaintainRunService", "aoManagedServiceTypes"],
  HCD: ["hcdLearningPlan", "hcdDeliveredOfferings", "hcdEcosystemCollaboration", "hcdGenAiFoundation"],
  SAP: [
    "sapPhasesOfDelivery", "sapMethods", "sapIndustryCertification", "sapEducation",
    "sapGiveBack", "sapFteManaged", "sapGenAiProductivitySolutions", "sapCleanCoreSolution",
  ],
});

function text(value) {
  if (value == null) return "";
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join(" ");
  if (typeof value === "object") return Object.values(value).map(text).filter(Boolean).join(" ");
  return String(value).trim();
}

function normalizeDeliveryType(value) {
  const source = text(value).toLowerCase();
  if (!source) return null;
  if (/\bsap\b|s\/4\s*hana|s4\s*hana/.test(source)) return DELIVERY_TYPES.SAP;
  if (/hybrid cloud\s*(?:&|and)\s*data|\bhcd\b|cloud and data/.test(source)) return DELIVERY_TYPES.HCD;
  if (/application operations|\bapp(?:lication)?\s*ops\b|\bao\b/.test(source)) return DELIVERY_TYPES.AO;
  return null;
}

function inferDeliveryType(input = {}) {
  const explicit = normalizeDeliveryType(input.deliveryType || input.applicableDeliveryType);
  if (explicit && input.deliveryTypeConfirmed === true) {
    return { type: explicit, source: "confirmed", needsConfirmation: false };
  }

  const organization = [input.serviceLine, input.owningServiceLine, input.practice].map(text).join(" ");
  const organizationalType = normalizeDeliveryType(organization);

  const scope = [
    input.programTitle, input.overallProgramTitle, input.profileProjectName, input.projectTitle,
    input.project_scope, input.candidate_scope, input.scopeAndResponsibilities,
    input.solutionTechnology, input.technology, input.deliveryModel,
  ].map(text).join(" ").toLowerCase();

  const scopedType = /\bsap\b.{0,40}(?:implementation|rollout|migration|conversion)|(?:s\/4\s*hana|s4\s*hana).{0,40}(?:implementation|rollout|migration|conversion)/.test(scope)
    ? DELIVERY_TYPES.SAP
    : /data\s*(?:&|and)\s*analytics|data platform|data engineering|hybrid cloud|cloud platform|cloud migration|cloud modernization|cloud modernisation/.test(scope)
      ? DELIVERY_TYPES.HCD
      : /application operations|custom ams|aiops services|quality engineering services|ams for (?:sap|oracle|isv)/.test(scope)
        ? DELIVERY_TYPES.AO
        : null;
  if (scopedType) {
    const conflict = Boolean(explicit && explicit !== scopedType);
    return { type: scopedType, source: conflict ? "scope-conflict" : "scope", needsConfirmation: conflict || !explicit };
  }
  if (organizationalType) return { type: organizationalType, source: "organization", needsConfirmation: false };
  if (explicit) return { type: explicit, source: "explicit", needsConfirmation: false };
  return { type: null, source: "none", needsConfirmation: true };
}

module.exports = { DELIVERY_FIELD_KEYS, DELIVERY_TYPES, inferDeliveryType, normalizeDeliveryType };
