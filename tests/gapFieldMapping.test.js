const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "../renderer/index.html"), "utf8");

describe("dynamic gap field mapping", () => {
  test("uses stable field keys instead of positional basic and program ids", () => {
    expect(html).toContain('getPromptValue("basics", "candidateName")');
    expect(html).toContain('getPromptValue("basics", "email")');
    expect(html).toContain('getPromptValue("basics", "serviceLine")');
    expect(html).toContain('getPromptValue("basics", "practice")');
    expect(html).toContain('getPromptValue("program_basics", "startDate")');
    expect(html).toContain('getPromptValue("program_basics", "fteTotal")');
    expect(html).not.toContain('v("mp_basics_0")');
    expect(html).not.toContain('v("mp_program_basics_0")');
  });

  test("renders each dynamic control with its canonical field key", () => {
    expect(html).toContain('const promptKey = String(p.key || pi)');
    expect(html).toContain('data-field-key="${promptKey}"');
    expect(html).toContain('prompts.push({ key: prompt.key || keys[0], ...prompt })');
  });

  test("asks only for missing canonical leadership behaviours", () => {
    expect(html).toContain("const missingLeadership = leadershipDefinitions.filter");
    expect(html).toContain("canonicalLeadership(ff.leadershipBehaviors");
    expect(html).toContain("window._leadershipGapKeys = missingLeadership.map");
    expect(html).not.toContain("ans.leadership_star1");
    expect(html).not.toContain("leadership.customerRelationships = answers.leadership_star1");
  });

  test("normalizes the final leadership object before Review and export", () => {
    expect(html).toContain("result.filled_fields.leadershipBehaviors = canonicalLeadership");
    expect(html).toContain("const lb = canonicalLeadership(d.leadershipBehaviors");
  });

  test("creates missing-only AO, HCD, SAP and phase questions", () => {
    expect(html).toContain("DELIVERY_REQUIREMENT_FIELDS");
    expect(html).toContain('title:"Service-Line Delivery Evidence"');
    expect(html).toContain('title:"Delivery Phases"');
    expect(html).toContain('title:"Delivery Solution Details"');
    expect(html).toContain('getPromptValue("service_line", key)');
    expect(html).toContain('getPromptValue("phases", `phase${index}_${answerKey}`)');
  });
});
