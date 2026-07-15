const { normalizeExportData, textSimilarity, validateExportData } = require("../services/exportValidator");

describe("export data normalization", () => {
  test("uses one end-to-end value consistently across the profile and first phase", () => {
    const result = normalizeExportData({
      scopeAndResponsibilities: "I owned end-to-end delivery and financial performance.",
      phases: [{ name: "Run" }],
    });
    expect(result.endToEndResponsibility).toBe("Yes");
    expect(result.phases[0].e2eResponsibility).toBe("Yes");
    expect(result.phases[0].scopeDescription).toContain("end-to-end delivery");
  });

  test("does not overwrite explicit phase evidence", () => {
    const result = normalizeExportData({
      endToEndResponsibility: "No",
      scopeAndResponsibilities: "Owned a bounded delivery workstream.",
      phases: [{ e2eResponsibility: "No", scopeDescription: "Explicit phase scope" }],
    });
    expect(result.phases[0]).toEqual({ e2eResponsibility: "No", scopeDescription: "Explicit phase scope" });
  });
});

describe("export cross-field validation", () => {
  test("rejects impossible FTE splits", () => {
    const result = validateExportData({ fteTotal: "100", fteOnshore: "20", fteOffshore: "80", fteContract: "15" });
    expect(result.errors).toContain("FTE split total (115) exceeds total FTEs (100).");
  });

  test("requests confirmation when a labeled FTE split is incomplete", () => {
    const result = validateExportData({ fteTotal: "100", fteContract: "15" });
    expect(result.warnings.some(item => item.field === "fteSplit")).toBe(true);
  });

  test("returns targeted questions only for unresolved export fields", () => {
    const result = validateExportData({
      email: "candidate@ibm.com", market: "India", serviceLine: "HCD", practice: "Data",
      tcvTotal: "10", tcvManaged: "8", ippfContractIds: "WBS-1",
      financialBaseline: "Approved GP 25%", commercialConstruct: "T&M",
      endToEndResponsibility: "Yes",
    });
    expect(result.warnings.some(item => item.field === "email")).toBe(false);
    expect(result.warnings.some(item => item.field === "leadershipBehaviors.negotiation")).toBe(true);
  });
});

describe("delivery and repetition validation", () => {
  test("normalizes narrative end-to-end ownership and phase aliases", () => {
    const data = normalizeExportData({
      endToEndResponsibility:"I own end-to-end delivery and financial performance.",
      deliveryModel:"Global onshore-offshore",
      solutionTechnology:"Data platform",
      phases:[{}],
    });
    expect(data.endToEndResponsibility).toBe("Yes");
    expect(data.phases[0]).toMatchObject({ deliveryModel:"Global onshore-offshore", solution:"Data platform", technology:"Data platform" });
  });

  test("warns only for missing fields in the applicable HCD track", () => {
    const result = validateExportData({ deliveryType:"HCD", hcdLearningPlan:"Completed", phases:[] });
    const fields = result.warnings.map(item => item.field);
    expect(fields).toContain("hcdDeliveredOfferings");
    expect(fields).not.toContain("hcdGenAiFoundation");
    expect(fields).not.toContain("sapMethods");
    expect(fields).not.toContain("aoMaintainRunService");
  });

  test("detects substantially repeated section content", () => {
    const content = "I led global delivery across multiple teams and managed risks, financial performance, stakeholders and outcomes.";
    expect(textSimilarity(content, `${content} Additional wording.`)).toBeGreaterThanOrEqual(0.8);
    const result = validateExportData({ scopeAndResponsibilities:content, projectOutcomes:`${content} Additional wording.` });
    expect(result.warnings.some(item => item.field === "scopeAndResponsibilities:projectOutcomes")).toBe(true);
  });
});
