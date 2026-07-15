/**
 * tests/templateFiller.test.js
 *
 * Tests for services/templateFiller.js
 * Covers: token count, field positions, findCF matching, end-to-end template fill.
 */

const path    = require("path");
const AdmZip  = require("adm-zip");
const { buildReplacements, fillTemplate, WORKFLOW_FIELD_TOKEN_MAP } = require("../services/templateFiller");

// ── Helpers ──────────────────────────────────────────────────────────────────

function sampleData(overrides = {}) {
  return {
    candidateName:         "Jane Doe",
    email:                 "jane.doe@ibm.com",
    market:                "India",
    serviceLine:           "Technology",
    practice:              "Cloud",
    clientName:            "ACME Corp",
    programTitle:          "Digital Transformation Program",
    owningServiceLine:     "Technology",
    ippfContractIds:       "WBS-12345",
    isComplex:             "Yes",
    primaryRole:           "Program Manager",
    tcvTotal:              "12.5",
    tcvManaged:            "8.0",
    startDate:             "Jan 2022",
    endDate:               "Dec 2024",
    fteTotal:              "45",
    fteOnshore:            "20",
    fteOffshore:           "25",
    fteContract:           "5",
    managerName:           "John Smith",
    managerEmail:          "john.smith@ibm.com",
    scopeAndResponsibilities: "Led end-to-end delivery across three service towers.",
    projectOutcomes:       "Delivered on time; NPS 72.",
    phases: [
      { name:"Mobilise", duration:"6m", fromDate:"Jan 2022", toDate:"Jun 2022",
        description:"Initial scoping and team onboarding." },
    ],
    complexityFactors: [
      { factor:"Complex Systems Integration", elaboration:"Integrated 12 legacy systems.", actions:"Established integration test layers." },
      { factor:"Client Transformation",        elaboration:"Major operating model change.", actions:"Built change management plan." },
      { factor:"Project Delivery",             elaboration:"Fixed price, 45 FTEs globally.", actions:"Ran weekly risk reviews." },
    ],
    leadershipBehaviors: {
      customerRelationships: "Maintained weekly C-suite updates.",
      negotiation:           "Negotiated SLA extensions during peak.",
    },
    revenueActual: "12.5M",
    costActual:    "9.0M",
    gpActual:      "3.5M",
    gpPercent:     "28%",
    ...overrides,
  };
}

// ── Suite 1: buildReplacements count and key positions ───────────────────────

describe("buildReplacements", () => {
  const data = sampleData();
  const R    = buildReplacements(data);

  test("returns exactly 154 entries", () => {
    expect(R).toHaveLength(154);
  });

  test("#1 is the intro/completion marker", () => {
    expect(R[0]).toMatch(/Completed/i);
  });

  test("#2 is candidateName", () => {
    expect(R[1]).toBe("Jane Doe");
  });

  test("#3 is email", () => {
    expect(R[2]).toBe("jane.doe@ibm.com");
  });

  test("#4 is market", () => {
    expect(R[3]).toBe("India");
  });

  test("#5 is serviceLine", () => {
    expect(R[4]).toBe("Technology");
  });

  test("#6 is practice", () => {
    expect(R[5]).toBe("Cloud");
  });

  test("#7 is clientName", () => {
    expect(R[6]).toBe("ACME Corp");
  });

  test("#8 is programTitle", () => {
    expect(R[7]).toBe("Digital Transformation Program");
  });

  test("#11 is isComplex", () => {
    expect(R[10]).toBe("Yes");
  });

  test("normalizes boolean complexity and does not duplicate currency symbols", () => {
    const normalized = buildReplacements(sampleData({ isComplex: true, tcvManaged: "$8.0M" }));
    expect(normalized[10]).toBe("Yes");
    expect(normalized[30]).toBe("Yes");
    expect(normalized[31]).toBe("Yes");
    expect(normalized[35]).toBe("$8.0M");
  });

  test("does not invent organization, delivery model, commercial, or end-to-end claims", () => {
    const sparse = buildReplacements({ candidateName: "Candidate" });
    expect(sparse.slice(41, 49)).toEqual(Array(8).fill("Not available"));
    expect(sparse[54]).toBe("Not available");
    expect(sparse[57]).toBe("Not available");
    expect(sparse[60]).toBe("Not available");
  });

  test("maps Phase 1 detail values to the actual labeled template rows", () => {
    const R = buildReplacements(sampleData({
      endToEndResponsibility:"Yes",
      candidate_scope:"CANDIDATE-SCOPE",
      commercialConstruct:"COMMERCIAL-CONSTRUCT",
      genAIExperience:"GENAI-EVIDENCE",
      phases:[{
        name:"Run", scopeDescription:"PHASE-SCOPE", deliveryModel:"DELIVERY-MODEL",
        solution:"SOLUTION", technology:"TECHNOLOGY",
      }],
    }));
    expect(R.slice(54, 62)).toEqual([
      "Yes", "Not applicable - end-to-end responsibility confirmed.", "PHASE-SCOPE", "DELIVERY-MODEL",
      "SOLUTION", "TECHNOLOGY", "COMMERCIAL-CONSTRUCT", "GENAI-EVIDENCE",
    ]);
    expect(R[72]).toBe("Yes");
  });

  test("normalizes phase aliases used by the agent", () => {
    const R = buildReplacements(sampleData({
      phases:[{
        phaseName:"Build", startDate:"01/2024", endDate:"06/2024",
        phaseDescription:"Delivered the build phase.", delivery_model:"Global agile",
        solutionTechnology:"SAP S/4HANA", commercialContractDetails:"Fixed price",
        genAIExperience:"AI-assisted testing",
      }],
    }));
    expect(R[49]).toBe("Build");
    expect(R[50]).toBe("01/2024 - 06/2024");
    expect(R[57]).toBe("Global agile");
    expect(R[58]).toBe("SAP S/4HANA");
    expect(R[59]).toBe("SAP S/4HANA");
    expect(R[60]).toBe("Fixed price");
    expect(R[61]).toBe("AI-assisted testing");
  });

  test.each([
    ["AO", { aoMaintainRunService:"AO-SLA", aoManagedServiceTypes:"AO-TYPES" }, 75, ["Yes","AO-SLA","AO-TYPES"]],
    ["HCD", { hcdLearningPlan:"HCD-LEARN", hcdDeliveredOfferings:"HCD-OFFER", hcdEcosystemCollaboration:"HCD-ECO", hcdGenAiFoundation:"HCD-AI" }, 78, ["Yes","HCD-LEARN","HCD-OFFER","HCD-ECO","HCD-AI"]],
    ["SAP", { sapPhasesOfDelivery:"SAP-PHASES", sapMethods:"SAP-METHODS", sapIndustryCertification:"SAP-CERT", sapEducation:"SAP-EDU", sapGiveBack:"SAP-GIVEBACK", sapFteManaged:"SAP-FTE", sapGenAiProductivitySolutions:"SAP-AI", sapCleanCoreSolution:"SAP-CLEAN" }, 83, ["Yes","SAP-PHASES","SAP-METHODS","SAP-CERT","SAP-EDU","SAP-GIVEBACK","SAP-FTE","SAP-AI","SAP-CLEAN"]],
  ])("maps %s delivery evidence only into its applicable template section", (deliveryType, fields, offset, expected) => {
    const R = buildReplacements(sampleData({ deliveryType, deliveryTypeConfirmed:true, ...fields }));
    expect(R.slice(offset, offset + expected.length)).toEqual(expected);
  });

  test("suppresses AO fields when agent AO conflicts with primary HCD scope", () => {
    const R = buildReplacements(sampleData({ deliveryType:"AO", programTitle:"Enterprise Data & Analytics Landscape", scopeAndResponsibilities:"AMS and AD delivery across data engineering and data platforms.", aoMaintainRunService:"AO content that must not leak", hcdDeliveredOfferings:"Data platform delivery" }));
    expect(R.slice(75, 78)).toEqual(["Not applicable to this profile.", "Not applicable to this profile.", "Not applicable to this profile."]);
    expect(R[78]).toBe("Yes");
    expect(R[80]).toBe("Data platform delivery");
  });

  test("#12 is primaryRole", () => {
    expect(R[11]).toBe("Program Manager");
  });

  test("#13 is tcvTotal with $ prefix", () => {
    expect(R[12]).toBe("$12.5");
  });

  test("#14 is startDate", () => {
    expect(R[13]).toBe("Jan 2022");
  });

  test("#15 is endDate", () => {
    expect(R[14]).toBe("Dec 2024");
  });

  test("#16 is fteTotal", () => {
    expect(R[15]).toBe("45");
  });

  test("#26-27 are startDate (profile table date cols — NOT tcvTotal)", () => {
    expect(R[25]).toBe("Jan 2022");
    expect(R[26]).toBe("Jan 2022");
  });

  test("#28-29 are endDate (profile table date cols — NOT tcvManaged)", () => {
    expect(R[27]).toBe("Dec 2024");
    expect(R[28]).toBe("Dec 2024");
  });

  test("#35 is tcvTotal in profile table row", () => {
    expect(R[34]).toBe("$12.5");
  });

  test("#36 is tcvManaged in profile table row", () => {
    expect(R[35]).toBe("$8.0");
  });

  test("#154 does not invent an IPPF evidence statement", () => {
    expect(R[153]).toBe("Not available");
  });

  test("missing optional fields default to 'Not available'", () => {
    const sparse = buildReplacements({ candidateName:"Test" });
    expect(sparse[2]).toBe("Not available"); // email
    expect(sparse[3]).toBe("Not available"); // market
  });

  test("missing tcvTotal produces NV not '$undefined'", () => {
    const sparse = buildReplacements({});
    expect(sparse[12]).not.toMatch(/\$undefined/);
    expect(sparse[12]).toBe("Not available");
  });

  test("maps leadership arrays once and leaves unsupported behaviours unavailable", () => {
    const client = "Client Focus: I aligned client stakeholders and maintained CSAT.";
    const risk = "Risk Management and Governance: I resolved delivery risks and protected SLAs.";
    const collaboration = "Collaboration and Influence: I coordinated cross-team decisions.";
    const R = buildReplacements(sampleData({ leadershipBehaviors: [client, risk, collaboration] }));

    expect(R[99]).toBe(client);
    expect(R[103]).toBe(risk);
    expect(R[104]).toBe(collaboration);
    expect(R[102]).toBe("Not available");
    expect(R[106]).toBe("Not available");
    const populated = R.slice(99, 108).filter(value => value !== "Not available");
    expect(new Set(populated).size).toBe(populated.length);
  });

  test("preserves non-leadership workflow narratives in their DOCX sections", () => {
    const R = buildReplacements(sampleData({
      orgStructure:"ORG-STRUCTURE-EVIDENCE",
      program_goal:"PROGRAM-GOAL-EVIDENCE",
      project_scope:"PROJECT-SCOPE-EVIDENCE",
      candidate_scope:"CANDIDATE-SCOPE-EVIDENCE",
      scopeAndResponsibilities:"SCOPE-RESPONSIBILITY-EVIDENCE",
      phases:["Phase one", "Phase two", "Phase three", "Phase four", "Phase five"],
      projectOutcomes:"PROJECT-OUTCOME-EVIDENCE",
      outcome_milestones:"MILESTONE-EVIDENCE",
      contractualDeliverables:"CONTRACT-DELIVERABLE-EVIDENCE",
      lessonsLearned:"LESSON-EVIDENCE",
      otherOutcomes:"OTHER-OUTCOME-EVIDENCE",
      outcome_csat:"CSAT-EVIDENCE",
      outcome_value:"VALUE-EVIDENCE",
      outcome_recognition:"RECOGNITION-EVIDENCE",
      financialBaseline:"BASELINE-EVIDENCE",
      financial_summary:"FINANCIAL-SUMMARY-EVIDENCE",
      financial_performance:"FINANCIAL-PERFORMANCE-EVIDENCE",
      financialVariance:"FINANCIAL-VARIANCE-EVIDENCE",
      financial_variance:"VARIANCE-DETAIL-EVIDENCE",
      varianceReason:"VARIANCE-REASON-EVIDENCE",
      financialManagementSystem:"FINANCIAL-SYSTEM-EVIDENCE",
      financialManagementNarrative:"FINANCIAL-MANAGEMENT-EVIDENCE",
      varianceManagement:"VARIANCE-MANAGEMENT-EVIDENCE",
    }));

    expect(R[39]).toContain("ORG-STRUCTURE-EVIDENCE");
    expect(R[53]).toContain("PROGRAM-GOAL-EVIDENCE");
    expect(R[53]).toContain("PROJECT-SCOPE-EVIDENCE");
    expect(R[55]).toContain("end-to-end responsibility confirmed");
    expect(R[56]).toContain("CANDIDATE-SCOPE-EVIDENCE");
    expect(R[71]).toContain("Phase four");
    expect(R[71]).toContain("Phase five");
    expect(R[74]).toContain("SCOPE-RESPONSIBILITY-EVIDENCE");
    expect(R[124]).toContain("MILESTONE-EVIDENCE");
    expect(R[124]).toContain("CONTRACT-DELIVERABLE-EVIDENCE");
    expect(R[124]).toContain("LESSON-EVIDENCE");
    expect(R[125]).toContain("CSAT-EVIDENCE");
    expect(R[125]).toContain("VALUE-EVIDENCE");
    expect(R[125]).toContain("RECOGNITION-EVIDENCE");
    expect(R[148]).toContain("BASELINE-EVIDENCE");
    expect(R[148]).toContain("FINANCIAL-PERFORMANCE-EVIDENCE");
    expect(R[148]).toContain("VARIANCE-DETAIL-EVIDENCE");
    expect(R[149]).toContain("FINANCIAL-SYSTEM-EVIDENCE");
    expect(R[149]).toContain("FINANCIAL-MANAGEMENT-EVIDENCE");
  });

  test("maps the financial summary row to its real template columns", () => {
    const R = buildReplacements(sampleData({ variancePercent:"2%" }));
    expect(R.slice(126, 132)).toEqual([
      "Digital Transformation Program",
      "Digital Transformation Program",
      "45",
      "Jan 2022",
      "Dec 2024",
      "2%",
    ]);
  });
});

describe("workflow-to-DOCX field contract", () => {
  test("maps every non-leadership field returned by the completion workflow", () => {
    const completionFields = [
      "candidateName","email","market","serviceLine","practice","primaryRole","clientName","programTitle",
      "overallProgramTitle","profileProjectName","owningServiceLine","ippfContractIds","isComplex","tcvTotal",
      "tcvManaged","startDate","endDate","fteTotal","fteOnshore","fteOffshore","fteContract","managerName",
      "managerEmail","orgStructure","phases","scopeAndResponsibilities","candidate_scope","project_scope",
      "program_goal","financialBaseline","financial_summary","financialVariance","financial_variance",
      "financialManagementSystem","financial_system","revenueActual","costActual","gpActual","gpPercent",
      "varianceReason","varianceManagement","commercialConstruct","riskReward","financial_performance",
      "contractualDeliverables","outcome_milestones","projectOutcomes","outcome_csat","otherOutcomes",
      "outcome_value","outcome_recognition","lessonsLearned","complexityFactors","complexity_factors",
      "financialManagementNarrative",
      "deliveryModel","solutionTechnology","technology","deliveryType",
      "aoMaintainRunService","aoManagedServiceTypes","hcdLearningPlan","hcdDeliveredOfferings",
      "hcdEcosystemCollaboration","hcdGenAiFoundation","sapPhasesOfDelivery","sapMethods",
      "sapIndustryCertification","sapEducation","sapGiveBack","sapFteManaged",
      "sapGenAiProductivitySolutions","sapCleanCoreSolution",
    ];
    const unmapped = completionFields.filter(field => !WORKFLOW_FIELD_TOKEN_MAP[field]?.length);
    expect(unmapped).toEqual([]);
  });

  test("all mapped token numbers are valid for the 154-token template", () => {
    for (const tokens of Object.values(WORKFLOW_FIELD_TOKEN_MAP)) {
      expect(tokens.every(token => Number.isInteger(token) && token >= 1 && token <= 154)).toBe(true);
    }
  });
});

// ── Suite 2: findCF — matching by name and body text ─────────────────────────

describe("findCF (via buildReplacements complexity section)", () => {
  // Build a data set where each factor has a distinctive elaboration for body-text testing
  function makeData(factors) {
    return sampleData({ complexityFactors: factors });
  }

  // Access the complexity slots: foak=R[108/109], csi=R[110/111], etc.
  // Indices (0-based): #109=idx108, #110=idx109 (elaboration/actions pairs)
  const CF_OFFSETS = {
    foak: [108, 109],
    csi:  [110, 111],
    cbdm: [112, 113],
    pd:   [114, 115],
    ce:   [116, 117],
    ct:   [118, 119],
    cts:  [120, 121],
    ide:  [122, 123],
  };

  test("matches FOAK by name 'First-of-a-Kind'", () => {
    const R = buildReplacements(makeData([
      { factor:"First-of-a-Kind (FOAK)", elaboration:"Novel delivery.", actions:"Built from scratch." },
    ]));
    expect(R[CF_OFFSETS.foak[0]]).toBe("Novel delivery.");
    expect(R[CF_OFFSETS.foak[1]]).toBe("Built from scratch.");
  });

  test("matches CSI by name 'Complex Systems Integration (CSI)'", () => {
    const R = buildReplacements(makeData([
      { factor:"Complex Systems Integration (CSI)", elaboration:"12 platforms.", actions:"Layered testing." },
    ]));
    expect(R[CF_OFFSETS.csi[0]]).toBe("12 platforms.");
  });

  test("matches Cross Brand Delivery Management by name", () => {
    const R = buildReplacements(makeData([
      { factor:"Cross Brand Delivery Management", elaboration:"Three service lines.", actions:"Governance board." },
    ]));
    expect(R[CF_OFFSETS.cbdm[0]]).toBe("Three service lines.");
  });

  test("matches Project Delivery by name", () => {
    const R = buildReplacements(makeData([
      { factor:"Project Delivery", elaboration:"Fixed-price 3yr.", actions:"Risk register weekly." },
    ]));
    expect(R[CF_OFFSETS.pd[0]]).toBe("Fixed-price 3yr.");
  });

  test("matches Client Environment by name", () => {
    const R = buildReplacements(makeData([
      { factor:"Client Environment", elaboration:"PSU entity strict rules.", actions:"Established protocols." },
    ]));
    expect(R[CF_OFFSETS.ce[0]]).toBe("PSU entity strict rules.");
  });

  test("matches Client Transformation by name", () => {
    const R = buildReplacements(makeData([
      { factor:"Client Transformation", elaboration:"Operating model shift.", actions:"Change management plan." },
    ]));
    expect(R[CF_OFFSETS.ct[0]]).toBe("Operating model shift.");
  });

  test("matches Contract Terms by name", () => {
    const R = buildReplacements(makeData([
      { factor:"Contract Terms/Structure", elaboration:"Outcome-based SLAs.", actions:"SLA tracking dashboard." },
    ]));
    expect(R[CF_OFFSETS.cts[0]]).toBe("Outcome-based SLAs.");
  });

  test("matches Inclusion by name", () => {
    const R = buildReplacements(makeData([
      { factor:"Inclusion by Quality, SDL or Partner/AP", elaboration:"Quality review flagged.", actions:"Governance target." },
    ]));
    expect(R[CF_OFFSETS.ide[0]]).toBe("Quality review flagged.");
  });

  test("falls back to body-text match when factor name is blank", () => {
    const R = buildReplacements(makeData([
      // No factor name — but elaboration contains 'integrat' keyword
      { factor:"", elaboration:"Required deep integration across 8 systems.", actions:"Layered E2E tests." },
    ]));
    // Should land in CSI slot via body-text fallback
    expect(R[CF_OFFSETS.csi[0]]).toBe("Required deep integration across 8 systems.");
  });

  test("falls back to body-text match for actions-only unnamed factor", () => {
    const R = buildReplacements(makeData([
      { factor:null, elaboration:"", actions:"Led first of its kind greenfield implementation." },
    ]));
    expect(R[CF_OFFSETS.foak[1]]).toBe("Led first of its kind greenfield implementation.");
  });

  test("unmatched factor does not bleed into another category", () => {
    const R = buildReplacements(makeData([
      { factor:"Completely Unrelated", elaboration:"Something irrelevant.", actions:"Nothing specific." },
    ]));
    // FOAK, CSI etc. should all be Not available — no cross-match
    expect(R[CF_OFFSETS.foak[0]]).toBe("Not available");
    expect(R[CF_OFFSETS.csi[0]]).toBe("Not available");
  });

  test("each category uses its own distinct factor — no overlap", () => {
    const R = buildReplacements(makeData([
      { factor:"First-of-a-Kind (FOAK) Implementation", elaboration:"FOAK elab.",  actions:"FOAK act."  },
      { factor:"Complex Systems Integration (CSI)",      elaboration:"CSI elab.",   actions:"CSI act."   },
      { factor:"Cross Brand Delivery Management",        elaboration:"CBDM elab.",  actions:"CBDM act."  },
      { factor:"Project Delivery",                  elaboration:"PD elab.",    actions:"PD act."    },
      { factor:"Client Environment",                elaboration:"CE elab.",    actions:"CE act."    },
      { factor:"Client Transformation",             elaboration:"CT elab.",    actions:"CT act."    },
      { factor:"Contract Terms/Structure",          elaboration:"CTS elab.",   actions:"CTS act."   },
      { factor:"Inclusion by Quality, SDL or Partner/AP", elaboration:"IDE elab.", actions:"IDE act." },
    ]));
    expect(R[CF_OFFSETS.foak[0]]).toBe("FOAK elab.");
    expect(R[CF_OFFSETS.csi[0]]).toBe("CSI elab.");
    expect(R[CF_OFFSETS.cbdm[0]]).toBe("CBDM elab.");
    expect(R[CF_OFFSETS.pd[0]]).toBe("PD elab.");
    expect(R[CF_OFFSETS.ce[0]]).toBe("CE elab.");
    expect(R[CF_OFFSETS.ct[0]]).toBe("CT elab.");
    expect(R[CF_OFFSETS.cts[0]]).toBe("CTS elab.");
    expect(R[CF_OFFSETS.ide[0]]).toBe("IDE elab.");
  });
});

// ── Suite 3: Edge-case inputs to buildReplacements ───────────────────────────

describe("buildReplacements — edge case inputs", () => {
  // TG-5: zero financial values must NOT become "Not available"
  // Slots: #135/#136 = revenueActual (index 134/135), #139/#140 = costActual (index 138/139),
  //        #147/#148 = gpPctAct (index 146/147)
  test("TG-5: zero financial values are kept as-is, not replaced with Not available", () => {
    const R = buildReplacements(sampleData({
      revenueActual: 0, costActual: 0, gpPercent: 0,
    }));
    expect(R[134]).toBe("Not available"); // #135 actual when joined is unknown
    expect(R[135]).toBe(0);               // #136 current/final actual
    expect(R[138]).toBe("Not available"); // #139 actual when joined is unknown
    expect(R[139]).toBe(0);               // #140 current/final actual
    expect(R[146]).toBe("Not available"); // #147 GP% when joined is unknown
    expect(R[147]).toBe(0);               // #148 current/final GP%
  });

  // TG-6a: empty phases array → all phase slots should be NV, no TypeError
  test("TG-6a: empty phases array does not throw", () => {
    expect(() => buildReplacements(sampleData({ phases: [] }))).not.toThrow();
  });

  test("TG-6a: empty phases — phase 2 and 3 names are Not available (no fallback)", () => {
    const R = buildReplacements(sampleData({ phases: [] }));
    // Phase 2 name = slot #063 (index 62), Phase 3 name = slot #068 (index 67)
    // Phase 1 name (#050) falls back to programTitle by design — that's correct.
    // Phase 2 and 3 have no fallback and must show Not available when phases is empty.
    expect(R[62]).toBe("Not available");   // ph2.name || NV
    expect(R[67]).toBe("Not available");   // ph3.name || NV
  });

  // TG-6b: phases[0] as a primitive number → normPhase guard, no TypeError
  test("TG-6b: non-object phase entry does not crash buildReplacements", () => {
    expect(() => buildReplacements(sampleData({ phases: [42, null] }))).not.toThrow();
  });

  // TG-7: corrupt template file throws a clear error (not unhandled)
  test("TG-7: non-ZIP template throws a descriptive error", async () => {
    const tmpFile = require("path").join(require("os").tmpdir(), "_not_a_zip.docx");
    require("fs").writeFileSync(tmpFile, "this is not a zip");
    const output  = require("path").join(require("os").tmpdir(), "_out.docx");
    try {
      await expect(
        require("../services/templateFiller").fillTemplate(sampleData(), tmpFile, output)
      ).rejects.toThrow();
    } finally {
      try { require("fs").unlinkSync(tmpFile); } catch {}
      try { require("fs").unlinkSync(output);  } catch {}
    }
  });

  // TG-8: overlapping body-text keywords — both CSI and CTS match "contract integration"
  // Expected behavior: both categories get the data (stateless findCF has no cross-category dedup)
  test("TG-8: overlapping body-text — at least one matching category receives the elaboration", () => {
    const R = buildReplacements(sampleData({
      complexityFactors: [
        { factor: "", elaboration: "Required contract integration across systems.", actions: "Testing." },
      ],
    }));
    const CF_OFFSETS = { csi:[110,111], cts:[120,121] };
    const csiElab = R[CF_OFFSETS.csi[0]];
    const ctsElab = R[CF_OFFSETS.cts[0]];
    // At least one of CSI/CTS should have matched via body-text
    const matched = [csiElab, ctsElab].filter(v => v !== "Not available");
    expect(matched.length).toBeGreaterThanOrEqual(1);
    expect(matched[0]).toContain("contract integration");
  });
});

// ── Suite 4: fillTemplate integration — token consumption ────────────────────

describe("fillTemplate integration", () => {
  const TEMPLATE = path.join(__dirname, "../templates/CPM_Program_Profile_Template_2025_for_CIC_India_1_.docx");
  const OUTPUT   = path.join(__dirname, "../templates/_test_output.docx");

  afterAll(() => {
    // Clean up test output file
    try { require("fs").unlinkSync(OUTPUT); } catch (_) {}
  });

  test("fills template without throwing", async () => {
    await expect(fillTemplate(sampleData(), TEMPLATE, OUTPUT)).resolves.not.toThrow();
  });

  test("output file is created and is a valid ZIP (DOCX)", () => {
    const zip   = new AdmZip(OUTPUT);
    const entry = zip.getEntry("word/document.xml");
    expect(entry).not.toBeNull();
  });

  test("zero lowercase <complete> tokens remain in output", () => {
    const zip = new AdmZip(OUTPUT);
    const xml = zip.getEntry("word/document.xml").getData().toString("utf8");
    const remaining = (xml.match(/&lt;complete&gt;/g) || []).length;
    expect(remaining).toBe(0);
  });

  test("candidateName appears in output XML", () => {
    const zip = new AdmZip(OUTPUT);
    const xml = zip.getEntry("word/document.xml").getData().toString("utf8");
    expect(xml).toContain("Jane Doe");
  });

  test("email appears in output XML", () => {
    const zip = new AdmZip(OUTPUT);
    const xml = zip.getEntry("word/document.xml").getData().toString("utf8");
    expect(xml).toContain("jane.doe@ibm.com");
  });

  test("fills the detailed phase-name cell that has no complete token", () => {
    const zip = new AdmZip(OUTPUT);
    const xml = zip.getEntry("word/document.xml").getData().toString("utf8");
    const marker = xml.indexOf(">Phase Name: ");
    expect(marker).toBeGreaterThan(0);
    expect(xml.slice(marker, marker + 3500)).toContain("Mobilise");
  });

  test("market appears in output XML and is NOT in the email slot", () => {
    const zip    = new AdmZip(OUTPUT);
    const xml    = zip.getEntry("word/document.xml").getData().toString("utf8");
    const plain  = xml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    // "India" should appear after email, not before it (proving no 1-position shift)
    const emailIdx  = plain.indexOf("jane.doe@ibm.com");
    const marketIdx = plain.indexOf("India");
    expect(emailIdx).toBeGreaterThan(0);
    expect(marketIdx).toBeGreaterThan(emailIdx);
  });
});
