const { normalizeLeadershipBehaviors } = require("./leadershipNormalizer");
const { normalizeExportData } = require("./exportValidator");
const { inferDeliveryType } = require("./deliveryRequirements");

/**
 * templateFiller.js — v5
 *
 * Updated for the new template with 154 <complete> tokens (after Pass 1 normalisation).
 *
 * TOKEN MAP (154 tokens, confirmed from XML analysis after Pass 1 normalisation):
 *  #1        Intro marker
 *  #2        Candidate Name
 *  #3        Email ID
 *  #4        Market
 *  #5        Service Line
 *  #6        Practice
 *  #7        Client Name (top summary)
 *  #8        Program/Project Title (WBS short description)
 *  #9        Owning Service Line
 *  #10       IPPF WBS ID / Contract IDs
 *  #11       Complex Y/N
 *  #12       Primary Role
 *  #13       TCV Total
 *  #14       Start Date
 *  #15       End Date
 *  #16       FTEs Total
 *  #17       FTEs onshore
 *  #18       FTEs offshore
 *  #19       # Contracts
 *  #20       Client Name (profile table)
 *  #21       Manager Name + Email
 *  #22       Overall Program Title
 *  #23       Profile Project Name
 *  #24       IPPF Contract IDs (overall program)
 *  #25       IPPF Contract IDs (profile scope)
 *  #26       Start Date (overall program col)
 *  #27       Start Date (profile scope col)
 *  #28       End Date (overall program col)
 *  #29       End Date (profile scope col)
 *  #30       Owning Service Line (profile table)
 *  #31       Complex Y/N (IPPF col)
 *  #32       Complex Y/N (by IPPF col)
 *  #33       Primary Role (overall program)
 *  #34       Primary Role (work managed)
 *  #35       TCV Total (profile table row)
 *  #36       TCV Managed (profile table row)
 *  #37       FTEs (profile table)
 *  #38       FTEs Total (profile table)
 *  #39       FTEs split by location
 *  #40–49    Org diagram shape labels (manager/team names in org chart)
 *  #50       Phase 1 name
 *  #51       Phase 1 duration
 *  #52       Phase 1 from date
 *  #53       Phase 1 to date
 *  #54       Phase 1 description
 *  #55–62    Phase 1 detail rows (e2e, scope, delivery model, solution, tech, commercial, genAI, AO)
 *  #63       Phase 2 name
 *  #64       Phase 2 duration
 *  #65       Phase 2 from date
 *  #66       Phase 2 to date
 *  #67       Phase 2 description
 *  #68       Phase 3 name
 *  #69       Phase 3 duration
 *  #70       Phase 3 from date
 *  #71       Phase 3 to date
 *  #72       Phase 3 description
 *  #73       E2E responsibility Y/N
 *  #74       If N — exact responsibilities
 *  #75       Scope & Responsibilities narrative
 *  #76–83    Service line specific (AO, HCD, SAP) — N/A for most
 *  #84–92    SAP-specific rows
 *  #93–99    Additional scope/org detail rows
 *  #100      Leadership: Customer Relationships
 *  #101      Leadership: Embracing Change
 *  #102      Leadership: Negotiation
 *  #103      Leadership: Communication Skills
 *  #104      Leadership: Problem Solving
 *  #105      Leadership: Collaboration
 *  #106      Leadership: Mentoring
 *  #107      Leadership: Delegation
 *  #108      Leadership: Leadership
 *  #109–110  Complexity FOAK: elaboration, actions
 *  #111–112  Complexity CSI: elaboration, actions
 *  #113–114  Complexity Cross-Brand: elaboration, actions
 *  #115–116  Complexity Project Delivery: elaboration, actions
 *  #117–118  Complexity Client Environment: elaboration, actions
 *  #119–120  Complexity Client Transformation: elaboration, actions
 *  #121–122  Complexity Contract Terms: elaboration, actions
 *  #123–124  Complexity Inclusion: elaboration, actions
 *  #125      Project Outcomes
 *  #126      Other Outcomes / NPS
 *  #127      VaC% / Financial Baseline intro
 *  #128–131  Financial table header cells
 *  #132      Planned/Actual label
 *  #133–136  Revenue (4 cols)
 *  #137–140  Cost (4 cols)
 *  #141–144  GP (4 cols)
 *  #145–148  GP% (4 cols)
 *  #149      Variance reason
 *  #150      Variance management
 *  #151      Commercial Construct
 *  #152      Risk/Reward
 *  #153      Penalties / contract notes
 *  #154      IPPF screenshot notes
 */

const fs     = require("fs");
const AdmZip = require("adm-zip");

const WORKFLOW_FIELD_TOKEN_MAP = Object.freeze({
  candidateName:[2], email:[3], market:[4], serviceLine:[5,9,30], practice:[6],
  clientName:[7,20,41], programTitle:[8,22,23,50,127,128], owningServiceLine:[9,30],
  ippfContractIds:[10,24,25], isComplex:[11,31,32], primaryRole:[12,33,34],
  tcvTotal:[13,35], tcvManaged:[36], startDate:[14,26,27,51,52,130],
  endDate:[15,28,29,51,53,131], fteTotal:[16,37,38,129], fteOnshore:[17,39],
  fteOffshore:[18,39], fteContract:[19,39], managerName:[21,42], managerEmail:[21],
  overallProgramTitle:[22,128], profileProjectName:[23,127], orgStructure:[40],
  phases:[50,51,52,53,54,63,64,65,66,67,68,69,70,71,72],
  deliveryModel:[58], solutionTechnology:[59,60], technology:[60],
  program_goal:[54], project_scope:[54], candidate_scope:[56,74,75],
  scopeAndResponsibilities:[54,56,74,75], financialBaseline:[149], financial_summary:[149],
  financialVariance:[149], financial_variance:[149], financial_performance:[149],
  financialManagementSystem:[150], financial_system:[150], financialManagementNarrative:[150],
  revenueOriginal:[133], revenuePlanned:[133,134], revenueApproved:[134], revenueAtJoin:[135], revenueActual:[136],
  costOriginal:[137], costPlanned:[137,138], costApproved:[138], costAtJoin:[139], costActual:[140],
  gpOriginal:[141], gpPlanned:[141,142], gpApproved:[142], gpAtJoin:[143], gpActual:[144],
  gpPercentOriginal:[145], gpPercentPlanned:[145,146], gpPercentApproved:[146], gpPercentAtJoin:[147], gpPercent:[148],
  variancePercent:[132], vacPercent:[132], varianceReason:[149], varianceManagement:[150],
  commercialConstruct:[60,151], riskReward:[152], complexityFactors:[109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124],
  complexity_factors:[109,111,113,115,117,119,121,123], projectOutcomes:[125],
  outcome_milestones:[125], contractualDeliverables:[125], lessonsLearned:[125],
  otherOutcomes:[126], outcome_csat:[126], outcome_value:[126], outcome_recognition:[126],
  penalties:[153], contractNotes:[153], ippfEvidenceNotes:[154], evidenceNotes:[154],
  deliveryType:[76,79,84],
  aoMaintainRunService:[77], aoManagedServiceTypes:[78],
  hcdLearningPlan:[80], hcdDeliveredOfferings:[81], hcdEcosystemCollaboration:[82], hcdGenAiFoundation:[83],
  sapPhasesOfDelivery:[85], sapMethods:[86,93], sapIndustryCertification:[87,94], sapEducation:[88,95],
  sapGiveBack:[89,96], sapFteManaged:[90,97], sapGenAiProductivitySolutions:[91,98], sapCleanCoreSolution:[92,99],
});

async function fillTemplate(data, templatePath, outputPath) {
  data = normalizeExportData(data);
  // Pass a buffer rather than a path so adm-zip never tries to open the file
  // itself — important when the path is inside an Electron .asar archive.
  const zip      = new AdmZip(fs.readFileSync(templatePath));
  const docEntry = zip.getEntry("word/document.xml");
  if (!docEntry) throw new Error("Template missing word/document.xml");
  let xml = docEntry.getData().toString("utf8");

  // Pass 1 — normalise split-run <complete> markers
  xml = xml.replace(
    /<w:t>&lt;<\/w:t>([\s\S]*?)<w:t>complete&gt;<\/w:t>/g,
    (_, m) => `<w:t>&lt;complete&gt;</w:t>${m}<w:t></w:t>`
  );
  xml = xml.replace(
    /<w:t>&lt;<\/w:t>([\s\S]*?)<w:t>complete<\/w:t>([\s\S]*?)<w:t>&gt;<\/w:t>/g,
    (_, b, a) => `<w:t>&lt;complete&gt;</w:t>${b}<w:t></w:t>${a}<w:t></w:t>`
  );

  // Pass 2 — replace all 154 tokens in order (lowercase <complete> only)
  const R = buildReplacements(data);
  let idx = 0;
  xml = xml.replace(/&lt;complete&gt;[ \u00a0]*/g, () => {
    const val = R[idx] !== undefined ? R[idx] : "";
    idx++;
    return sanitise(String(val || ""));
  });
  if (idx !== R.length) {
    throw new Error(`Template contract mismatch: expected ${R.length} fields but found ${idx}.`);
  }
  const firstPhase = Array.isArray(data.phases) && data.phases[0] && typeof data.phases[0] === "object"
    ? data.phases[0]
    : {};
  xml = fillEmptyPhaseNameCell(xml, firstPhase.name || data.programTitle || "Full Delivery");
  console.log(`Pass 2: ${idx} tokens replaced`);

  // Pass 3 — strip remaining guidance/example/SAP placeholder text
  // Note: XML encodes & as &amp; so [^&] stops too early — use xmlPh() to match
  // any placeholder content including embedded &amp; sequences.
  const xmlPh = prefix => new RegExp(`&lt;${prefix}(?:[^&]|&amp;)*&gt;`, "gi");

  xml = xml.replace(xmlPh("e\\.g\\."), "");
  xml = xml.replace(xmlPh("description up to"), "");
  xml = xml.replace(/&lt;Guidance&gt;[\s\S]*?&lt;\/Guidance&gt;/g, "");
  xml = xml.replace(/&lt;(?:[^&]|&amp;){0,120}\/(?:[^&]|&amp;){0,120}&gt;/g, "");
  xml = xml.replace(xmlPh("Provide evidence|Complete where applicable"), "");
  xml = xml.replace(xmlPh("If this is a Program"), "");
  xml = xml.replace(xmlPh("Successfully led"), "");
  xml = xml.replace(xmlPh("Completed Industry Certification"), "");
  xml = xml.replace(xmlPh("Experience"), "");
  xml = xml.replace(xmlPh("Knowledge"), "");
  xml = xml.replace(xmlPh("Describe what specific"), "");
  xml = xml.replace(xmlPh("Refer to Describing"), "");
  xml = xml.replace(xmlPh("What made it complex\\?"), "");
  xml = xml.replace(xmlPh("Not applicable"), "");
  // Final catch-all: remove any remaining <...> template placeholder (up to 200 chars)
  xml = xml.replace(/&lt;(?:[^&]|&amp;){1,200}&gt;/g, "");

  zip.updateFile("word/document.xml", Buffer.from(xml, "utf8"));
  updateCoreProps(zip, data);
  zip.writeZip(outputPath);

  const rem = (xml.match(/&lt;complete&gt;/gi) || []).length;
  if (rem) throw new Error(`Generated document still contains ${rem} unfilled template field(s).`);
  console.log(`✅ Done — ${rem} tokens remaining unfilled`);
}

// ─────────────────────────────────────────────────────────────────────────────
function buildReplacements(d) {
  d = normalizeExportData(d);
  const lb = normalizeLeadershipBehaviors(d.leadershipBehaviors || d.leadership_behaviors || {});
  const rawCf = Array.isArray(d.complexityFactors) ? d.complexityFactors : [];

  const NV = "Not available";
  const na = "Not applicable to this profile.";
  const valueText = value => {
    if (value == null) return "";
    if (Array.isArray(value)) return value.map(valueText).filter(Boolean).join(", ");
    return String(value).trim();
  };
  const joinSections = sections => {
    const seen = [];
    const comparable = value => value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    const overlaps = value => {
      const normalized = comparable(value);
      if (!normalized) return true;
      return seen.some(previous => {
        if (previous === normalized || previous.includes(normalized) || normalized.includes(previous)) return true;
        const left = new Set(previous.split(" ").filter(word => word.length > 3));
        const right = new Set(normalized.split(" ").filter(word => word.length > 3));
        if (!left.size || !right.size) return false;
        const common = [...left].filter(word => right.has(word)).length;
        return common / Math.min(left.size, right.size) >= 0.8;
      });
    };
    return sections.flatMap(([label, value]) => {
      const text = valueText(value);
      if (!text || overlaps(text)) return [];
      seen.push(comparable(text));
      return [`${label}: ${text}`];
    }).join("\n\n") || NV;
  };
  const contractIds = valueText(d.ippfContractIds) || NV;
  const yesNo = value => {
    if (value === true) return "Yes";
    if (value === false) return "No";
    const text = valueText(value);
    if (/^true$/i.test(text)) return "Yes";
    if (/^false$/i.test(text)) return "No";
    if (/^(?:yes\b|i (?:own|owned|have|had|hold|held|lead|led|manage|managed)\b.*\bend[- ]to[- ]end\b)/i.test(text)) return "Yes";
    if (/^no\b/i.test(text)) return "No";
    return text || NV;
  };
  const money = value => {
    const text = valueText(value);
    if (!text) return NV;
    return /^(?:\$|usd\b)/i.test(text) ? text : `$${text}`;
  };
  const categoryKey = value => {
    const text = valueText(value).toLowerCase();
    if (/first[- ]of[- ](?:a|its|the)[- ]kind|foak/.test(text)) return "foak";
    if (/complex systems integration|\bcsi\b|integration.*systems|systems.*integration|deep integration/.test(text)) return "csi";
    if (/cross[- ]?brand|multi[- ]lob/.test(text)) return "cbdm";
    if (/project delivery/.test(text)) return "pd";
    if (/client environment/.test(text)) return "ce";
    if (/client transformation/.test(text)) return "ct";
    if (/contract terms|contract structure/.test(text)) return "cts";
    if (/inclusion by|quality.*sdl|partner\/ap/.test(text)) return "ide";
    return "";
  };
  const summaryForCategory = key => {
    const summary = valueText(d.complexity_factors);
    if (!summary) return "";
    const parts = summary.split(/(?<=[.!?;])\s+/).filter(Boolean);
    const terms = {
      foak:[/first[- ]of[- ]a[- ]kind|foak/i], csi:[/complex systems integration|integrat/i],
      cbdm:[/cross[- ]?brand|multi[- ]bundle|multiple ibm/i], pd:[/project delivery|fte|delivery scale/i],
      ce:[/client environment|client.*challeng|stakeholder|insourcing|budget reduction/i],
      ct:[/client transformation|moderni[sz]|decommission|ai adoption/i],
      cts:[/contract terms|commercial|fixed price|msa|sla/i], ide:[/inclusion|quality|sdl|partner\/ap/i],
    }[key] || [];
    return parts.filter(part => terms.some(term => term.test(part))).join(" ");
  };
  const cf = rawCf.map(item => {
    if (typeof item === "string") {
      const key = categoryKey(item);
      return { factor:item, elaboration:summaryForCategory(key), actions:"" };
    }
    if (!item || typeof item !== "object") return {};
    const factor = item.factor || item.name || item.category || "";
    const key = categoryKey(factor || `${valueText(item.elaboration || item.description)} ${valueText(item.actions || item.mitigations)}`);
    return {
      ...item,
      factor,
      elaboration:item.elaboration || item.description || summaryForCategory(key),
      actions:item.actions || item.mitigations || "",
    };
  });

  const factorsByCategory = Object.fromEntries(cf.map(factor => [
    categoryKey(factor.factor || factor.name || `${valueText(factor.elaboration)} ${valueText(factor.actions)}`),
    factor,
  ]).filter(([key]) => key));
  const foak = factorsByCategory.foak || {};
  const csi  = factorsByCategory.csi  || {};
  const cbdm = factorsByCategory.cbdm || {};
  const pd   = factorsByCategory.pd   || {};
  const ce   = factorsByCategory.ce   || {};
  const ct   = factorsByCategory.ct   || {};
  const cts  = factorsByCategory.cts  || {};
  const ide  = factorsByCategory.ide  || {};

  // Financial — use null-check (not falsy ||) so 0 is kept, not replaced with NV
  const fin = (v) => (v != null && v !== "") ? v : NV;
  const revOriginal = fin(d.revenueOriginal ?? d.revenuePlanned);
  const revApproved = fin(d.revenueApproved ?? d.revenuePlanned);
  const revAtJoin   = fin(d.revenueAtJoin);
  const revActual   = fin(d.revenueActual);
  const costOriginal = fin(d.costOriginal ?? d.costPlanned);
  const costApproved = fin(d.costApproved ?? d.costPlanned);
  const costAtJoin   = fin(d.costAtJoin);
  const costActual   = fin(d.costActual);
  const gpOriginal = fin(d.gpOriginal ?? d.gpPlanned);
  const gpApproved = fin(d.gpApproved ?? d.gpPlanned);
  const gpAtJoin   = fin(d.gpAtJoin);
  const gpActual   = fin(d.gpActual);
  const gpPctOriginal = fin(d.gpPercentOriginal ?? d.gpPercentPlanned);
  const gpPctApproved = fin(d.gpPercentApproved ?? d.gpPercentPlanned);
  const gpPctAtJoin   = fin(d.gpPercentAtJoin);
  const gpPctAct      = fin(d.gpPercent);

  const financialBaselineNarrative = joinSections([
    ["Financial baseline", d.financialBaseline],
    ["Financial summary", d.financial_summary],
  ]);
  const financialPerformanceNarrative = joinSections([
    ["Financial performance", d.financial_performance],
    ["Variance against baseline", d.financialVariance],
    ["Variance detail", d.financial_variance],
    ["Variance explanation", d.varianceReason],
  ]);
  const financialManagementNarrative = joinSections([
    ["Financial management system", d.financialManagementSystem || d.financial_system],
    ["Financial management approach", d.financialManagementNarrative],
    ["Variance management", d.varianceManagement],
  ]);
  const varR = joinSections([
    ["Approved baseline", financialBaselineNarrative === NV ? "" : financialBaselineNarrative],
    ["Performance and variance", financialPerformanceNarrative === NV ? "" : financialPerformanceNarrative],
  ]);
  const varM = financialManagementNarrative;
  const comm = d.commercialConstruct || NV;
  const rr = d.riskReward || NV;

  // Normalise phase — agent may return phases as strings, objects, or primitives
  const normPhase = (p) => {
    if (!p) return {};
    if (typeof p === "string") return { name: p, description: p };
    if (typeof p !== "object") return {};  // guard: number/boolean/etc. → safe empty
    return {
      ...p,
      name: p.name || p.phaseName || "",
      duration: p.duration || "",
      fromDate: p.fromDate || p.startDate || p.from || "",
      toDate: p.toDate || p.endDate || p.to || "",
      description: p.description || p.phaseDescription || "",
      e2eResponsibility: p.e2eResponsibility || p.hasE2EResponsibility || "",
      exactResponsibilities: p.exactResponsibilities || p.responsibilityBoundary || "",
      scopeDescription: p.scopeDescription || p.scope || "",
      deliveryModel: p.deliveryModel || p.delivery_model || "",
      solution: p.solution || p.solutionTechnology || "",
      technology: p.technology || p.technologyStack || p.solutionTechnology || "",
      commercial: p.commercial || p.commercialContractDetails || "",
      genAI: p.genAI || p.genAIExperience || "",
    };
  };
  const phases = Array.isArray(d.phases) ? d.phases.map(normPhase) : [];
  const ph1 = phases[0] || {};
  const ph2 = phases[1] || {};
  const ph3 = phases[2] || {};
  const phaseDuration = phase => phase.duration || [phase.fromDate, phase.toDate].filter(Boolean).join(" - ") || NV;
  const extraPhases = phases.slice(3).map(phase => phase.description || phase.name).filter(Boolean);
  const phase3Description = [ph3.description, ...extraPhases].filter(Boolean).join(" | ");
  const projectContext = joinSections([
    ["Program goal", d.program_goal],
    ["Project scope", d.project_scope],
  ]);
  const candidateScope = valueText(d.candidate_scope) || valueText(d.scopeAndResponsibilities) || NV;
  const e2eResponsibility = d.endToEndResponsibility
    || ph1.e2eResponsibility
    || (/end[- ]to[- ]end/i.test(valueText(d.scopeAndResponsibilities)) ? "Yes" : NV);
  const e2eAnswer = yesNo(e2eResponsibility);
  const exactResponsibilityBoundary = e2eAnswer === "No"
    ? (ph1.exactResponsibilities || candidateScope)
    : "Not applicable - end-to-end responsibility confirmed.";
  const phase1Description = [
    valueText(ph1.description),
    projectContext === NV ? "" : `Program context: ${projectContext}`,
  ].filter(Boolean).join("\n\n") || NV;
  const scopeNarrative = joinSections([
    ["Scope and responsibilities", d.scopeAndResponsibilities],
    ["Candidate-owned scope", d.candidate_scope],
  ]);
  const orgNarrative = valueText(d.orgStructure) || NV;
  const outcomesNarrative = joinSections([
    ["Project outcomes", d.projectOutcomes],
    ["Outcome milestones", d.outcome_milestones],
    ["Contractual deliverables", d.contractualDeliverables],
    ["Lessons learned", d.lessonsLearned],
  ]);
  const otherOutcomesNarrative = joinSections([
    ["Other outcomes", d.otherOutcomes],
    ["Client satisfaction", d.outcome_csat],
    ["Business value", d.outcome_value],
    ["Recognition", d.outcome_recognition],
  ]);

  const fteOnshore  = d.fteOnshore  || NV;
  const fteOffshore = d.fteOffshore || NV;
  const fteContract = d.fteContract || NV;
  const fteSplit    = `Onshore: ${fteOnshore}  Offshore: ${fteOffshore}  Contract: ${fteContract}`;
  const deliveryType = inferDeliveryType(d).type;
  const applies = type => deliveryType === type ? "Yes" : na;

  return [
    /* 001 */ "Completed — CPM Application Assistant",
    /* 002 */ d.candidateName        || NV,
    /* 003 */ d.email                || NV,
    /* 004 */ d.market               || NV,
    /* 005 */ d.serviceLine          || NV,
    /* 006 */ d.practice             || NV,
    /* 007 */ d.clientName           || NV,
    /* 008 */ d.programTitle         || NV,
    /* 009 */ d.owningServiceLine    || d.serviceLine || NV,
    /* 010 */ contractIds,
    /* 011 */ yesNo(d.isComplex),
    /* 012 */ d.primaryRole          || NV,
    /* 013 */ money(d.tcvTotal),
    /* 014 */ d.startDate            || NV,
    /* 015 */ d.endDate              || NV,
    /* 016 */ fin(d.fteTotal),
    /* 017 */ fteOnshore,
    /* 018 */ fteOffshore,
    /* 019 */ fteContract,
    /* 020 */ d.clientName           || NV,
    /* 021 */ (d.managerName||NV) + "  |  " + (d.managerEmail||NV),
    /* 022 */ d.overallProgramTitle  || d.programTitle || NV,
    /* 023 */ d.profileProjectName   || d.programTitle || NV,
    /* 024 */ contractIds,
    /* 025 */ contractIds,
    /* 026 */ d.startDate            || NV,
    /* 027 */ d.startDate            || NV,
    /* 028 */ d.endDate              || NV,
    /* 029 */ d.endDate              || NV,
    /* 030 */ d.owningServiceLine    || d.serviceLine || NV,
    /* 031 */ yesNo(d.isComplex),
    /* 032 */ yesNo(d.isComplex),
    /* 033 */ d.primaryRole          || NV,
    /* 034 */ d.primaryRole          || NV,
    /* 035 */ money(d.tcvTotal),
    /* 036 */ money(d.tcvManaged),
    /* 037 */ fin(d.fteTotal),
    /* 038 */ fin(d.fteTotal),
    /* 039 */ fteSplit,
    // Org diagram (#40-49)
    /* 040 */ orgNarrative,
    /* 041 */ d.clientName           || "Client",
    /* 042 */ d.managerName          || NV,
    /* 043 */ NV,
    /* 044 */ NV,
    /* 045 */ NV,
    /* 046 */ NV,
    /* 047 */ NV,
    /* 048 */ NV,
    /* 049 */ NV,
    // Phase 1 (#50-62)
    /* 050 */ ph1.name        || d.programTitle || "Full Delivery",
    /* 051 */ phaseDuration({ ...ph1, fromDate:ph1.fromDate || d.startDate, toDate:ph1.toDate || d.endDate }),
    /* 052 */ ph1.fromDate    || d.startDate    || NV,
    /* 053 */ ph1.toDate      || d.endDate      || NV,
    /* 054 */ phase1Description,
    /* 055 */ e2eAnswer,
    /* 056 */ exactResponsibilityBoundary,
    /* 057 */ ph1.scopeDescription      || candidateScope,
    /* 058 */ ph1.deliveryModel         || d.deliveryModel || NV,
    /* 059 */ ph1.solution              || d.solutionTechnology || NV,
    /* 060 */ ph1.technology            || d.technology || d.solutionTechnology || NV,
    /* 061 */ ph1.commercial            || d.commercialConstruct || NV,
    /* 062 */ ph1.genAI                 || d.genAIExperience || na,
    // Phase 2 (#63-67)
    /* 063 */ ph2.name        || NV,
    /* 064 */ phaseDuration(ph2),
    /* 065 */ ph2.fromDate    || NV,
    /* 066 */ ph2.toDate      || NV,
    /* 067 */ ph2.description || NV,
    // Phase 3 (#68-72)
    /* 068 */ ph3.name        || NV,
    /* 069 */ phaseDuration(ph3),
    /* 070 */ ph3.fromDate    || NV,
    /* 071 */ ph3.toDate      || NV,
    /* 072 */ phase3Description || NV,
    /* 073 */ e2eAnswer,
    /* 074 */ exactResponsibilityBoundary,
    /* 075 */ scopeNarrative,
    // Service-line specific: AO (#76-78), HCD (#79-83), SAP (#84-99)
    /* 076 */ applies("AO"),
    /* 077 */ deliveryType === "AO" ? valueText(d.aoMaintainRunService) || NV : na,
    /* 078 */ deliveryType === "AO" ? valueText(d.aoManagedServiceTypes) || NV : na,
    /* 079 */ applies("HCD"),
    /* 080 */ deliveryType === "HCD" ? valueText(d.hcdLearningPlan) || NV : na,
    /* 081 */ deliveryType === "HCD" ? valueText(d.hcdDeliveredOfferings) || NV : na,
    /* 082 */ deliveryType === "HCD" ? valueText(d.hcdEcosystemCollaboration) || NV : na,
    /* 083 */ deliveryType === "HCD" ? valueText(d.hcdGenAiFoundation) || NV : na,
    /* 084 */ applies("SAP"),
    /* 085 */ deliveryType === "SAP" ? valueText(d.sapPhasesOfDelivery) || NV : na,
    /* 086 */ deliveryType === "SAP" ? valueText(d.sapMethods) || NV : na,
    /* 087 */ deliveryType === "SAP" ? valueText(d.sapIndustryCertification) || NV : na,
    /* 088 */ deliveryType === "SAP" ? valueText(d.sapEducation) || NV : na,
    /* 089 */ deliveryType === "SAP" ? valueText(d.sapGiveBack) || NV : na,
    /* 090 */ deliveryType === "SAP" ? valueText(d.sapFteManaged) || NV : na,
    /* 091 */ deliveryType === "SAP" ? valueText(d.sapGenAiProductivitySolutions) || NV : na,
    /* 092 */ deliveryType === "SAP" ? valueText(d.sapCleanCoreSolution) || NV : na,
    /* 093 */ deliveryType === "SAP" ? valueText(d.sapMethods) || NV : na,
    /* 094 */ deliveryType === "SAP" ? valueText(d.sapIndustryCertification) || NV : na,
    /* 095 */ deliveryType === "SAP" ? valueText(d.sapEducation) || NV : na,
    /* 096 */ deliveryType === "SAP" ? valueText(d.sapGiveBack) || NV : na,
    /* 097 */ deliveryType === "SAP" ? valueText(d.sapFteManaged) || NV : na,
    /* 098 */ deliveryType === "SAP" ? valueText(d.sapGenAiProductivitySolutions) || NV : na,
    /* 099 */ deliveryType === "SAP" ? valueText(d.sapCleanCoreSolution) || NV : na,
    // Leadership Behaviours (#100-108)
    /* 100 */ lb.customerRelationships || NV,
    /* 101 */ lb.embracingChange || NV,
    /* 102 */ lb.negotiation || NV,
    /* 103 */ lb.communicationSkills || NV,
    /* 104 */ lb.problemSolving || NV,
    /* 105 */ lb.collaboration || NV,
    /* 106 */ lb.mentoring || NV,
    /* 107 */ lb.delegation || NV,
    /* 108 */ lb.leadership || NV,
    // Complexity (#109-124) — pairs of elaboration + actions
    /* 109 */ foak.elaboration || NV,  /* 110 */ foak.actions || NV,
    /* 111 */ csi.elaboration  || NV,  /* 112 */ csi.actions  || NV,
    /* 113 */ cbdm.elaboration || NV,  /* 114 */ cbdm.actions || NV,
    /* 115 */ pd.elaboration   || NV,  /* 116 */ pd.actions   || NV,
    /* 117 */ ce.elaboration   || NV,  /* 118 */ ce.actions   || NV,
    /* 119 */ ct.elaboration   || NV,  /* 120 */ ct.actions   || NV,
    /* 121 */ cts.elaboration  || NV,  /* 122 */ cts.actions  || NV,
    /* 123 */ ide.elaboration  || NV,  /* 124 */ ide.actions  || NV,
    // Outcomes (#125-126)
    /* 125 */ outcomesNarrative,
    /* 126 */ otherOutcomesNarrative,
    // Financial summary table (#127-132)
    /* 127 */ d.profileProjectName || d.programTitle || NV,
    /* 128 */ d.overallProgramTitle || d.programTitle || NV,
    /* 129 */ fin(d.fteTotal),
    /* 130 */ d.startDate  || NV,
    /* 131 */ d.endDate    || NV,
    /* 132 */ d.variancePercent || d.vacPercent || NV,
    // Financial data rows — 4 cols each: Orig Plan | Approved Plan | When Joined | Final Actual
    /* 133 */ revOriginal,   /* 134 */ revApproved,   /* 135 */ revAtJoin,   /* 136 */ revActual,
    /* 137 */ costOriginal,  /* 138 */ costApproved,  /* 139 */ costAtJoin,  /* 140 */ costActual,
    /* 141 */ gpOriginal,    /* 142 */ gpApproved,    /* 143 */ gpAtJoin,    /* 144 */ gpActual,
    /* 145 */ gpPctOriginal, /* 146 */ gpPctApproved, /* 147 */ gpPctAtJoin, /* 148 */ gpPctAct,
    // Variance, commercial, risk, penalties, notes (#149-154)
    /* 149 */ varR,
    /* 150 */ varM,
    /* 151 */ comm,
    /* 152 */ rr,
    /* 153 */ d.penalties || d.contractNotes || NV,
    /* 154 */ d.ippfEvidenceNotes || d.evidenceNotes || NV,
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
function sanitise(str) {
  if (!str) return "";
  return String(str)
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-").replace(/\u2248/g, "~")
    .replace(/\u00a0/g, " ").replace(/[\u2022\u2023]/g, "-")
    .replace(/[^\x00-\x7F]/g, c => {
      const k = "àáâãäåæçèéêëìíîïðñòóôõöùúûüýþÿÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖÙÚÛÜÝÞŸ";
      return k.includes(c) ? c : "";
    })
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function fillEmptyPhaseNameCell(xml, phaseName) {
  const marker = xml.indexOf(">Phase Name: ");
  if (marker < 0 || !phaseName) return xml;
  const firstCellEnd = xml.indexOf("</w:tc>", marker);
  const secondCell = xml.indexOf("<w:tc", firstCellEnd);
  const paragraphEnd = xml.indexOf("</w:p>", secondCell);
  if (firstCellEnd < 0 || secondCell < 0 || paragraphEnd < 0) return xml;
  const run = `<w:r><w:t>${sanitise(String(phaseName))}</w:t></w:r>`;
  return xml.slice(0, paragraphEnd) + run + xml.slice(paragraphEnd);
}

function updateCoreProps(zip, data) {
  const entry = zip.getEntry("docProps/core.xml");
  if (!entry) return;
  let core = entry.getData().toString("utf8");
  const now   = new Date().toISOString();
  const title = sanitise(`CPM Profile - ${data.candidateName||"Candidate"} - ${data.programTitle||"Program"}`);
  core = core
    .replace(/<dc:title>[\s\S]*?<\/dc:title>/,     `<dc:title>${title}</dc:title>`)
    .replace(/<dc:creator>[\s\S]*?<\/dc:creator>/,  `<dc:creator>${sanitise(data.candidateName||"")}</dc:creator>`)
    .replace(/<cp:lastModifiedBy>[\s\S]*?<\/cp:lastModifiedBy>/, `<cp:lastModifiedBy>CPM agent</cp:lastModifiedBy>`)
    .replace(/<dcterms:modified[^>]*>[\s\S]*?<\/dcterms:modified>/, `<dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>`);
  zip.updateFile("docProps/core.xml", Buffer.from(core, "utf8"));
}

module.exports = { fillTemplate, buildReplacements, WORKFLOW_FIELD_TOKEN_MAP };
