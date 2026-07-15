const {
  normalizeAgentResult,
  normalizeTcv,
  parseAgentJson,
} = require("../services/agentResponseNormalizer");

describe("agent response normalization", () => {
  test("repairs malformed JSON without changing punctuation inside strings", () => {
    expect(parseAgentJson(`{
      "mode": "complete",
      filled_fields: { "summary": "Revenue, cost, and GP: retained", },
    }`, "complete")).toEqual({
      mode: "complete",
      filled_fields: { summary: "Revenue, cost, and GP: retained" },
    });
  });

  test("rejects revenue estimates returned as TCV", () => {
    expect(normalizeTcv("$3.4M estimated from 2025 YTD revenue")).toBeNull();
    expect(normalizeTcv("$8.5M formal TCV")).toBe("$8.5M formal TCV");
  });

  test("removes null warnings and normalizes repeated leadership examples", () => {
    const repeated = "Client Focus: I aligned client stakeholders.";
    const result = normalizeAgentResult({
      warnings: [null, "", "Exact TCV is missing"],
      filled_fields: {
        leadershipBehaviors: {
          customerRelationships: repeated,
          communicationSkills: repeated,
        },
      },
    });

    expect(result.warnings).toEqual(["Exact TCV is missing"]);
    expect(result.filled_fields.leadershipBehaviors).toEqual({ customerRelationships: repeated });
  });

  test("preserves structured situation, action, and result leadership responses", () => {
    const result = normalizeAgentResult({
      filled_fields: {
        leadershipBehaviors: {
          negotiation: {
            situation: "The client challenged the proposed scope.",
            action: "I negotiated priorities and documented the trade-offs.",
            result: "Both parties approved the revised plan.",
          },
        },
      },
    });

    expect(result.filled_fields.leadershipBehaviors.negotiation).toBe(
      "Situation: The client challenged the proposed scope. Action: I negotiated priorities and documented the trade-offs. Result: Both parties approved the revised plan."
    );
  });

  test("normalizes alternate labels and nested action-impact objects", () => {
    const result = normalizeAgentResult({
      filled_fields: {
        leadershipBehaviors: {
          "Communication Skills": {
            whatIDid: "I established weekly steering communication.",
            impact: "Risks were resolved before milestones were affected.",
          },
        },
      },
    });
    expect(result.filled_fields.leadershipBehaviors.communicationSkills).toContain("Action: I established weekly steering communication.");
    expect(result.filled_fields.leadershipBehaviors.communicationSkills).toContain("Result: Risks were resolved");
  });
});
