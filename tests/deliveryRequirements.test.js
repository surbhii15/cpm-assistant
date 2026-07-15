const { inferDeliveryType, normalizeDeliveryType } = require("../services/deliveryRequirements");

describe("delivery requirement classification", () => {
  test("classifies Data & Analytics and data-platform delivery as HCD", () => {
    expect(inferDeliveryType({
      programTitle:"Data & Analytics Landscape",
      scopeAndResponsibilities:"Led data engineering and data platform delivery.",
    })).toEqual({ type:"HCD", source:"scope", needsConfirmation:true });
  });

  test("classifies primary SAP implementation as SAP", () => {
    expect(inferDeliveryType({ programTitle:"SAP S/4HANA implementation and rollout" }).type).toBe("SAP");
  });

  test("does not classify a mixed technology list as SAP", () => {
    expect(inferDeliveryType({ technology:"SAP, Oracle and Power BI reporting" }).type).toBeNull();
  });

  test("classifies explicit Application Operations service", () => {
    expect(inferDeliveryType({ serviceLine:"Application Operations" }).type).toBe("AO");
  });

  test("normalizes user-facing delivery labels", () => {
    expect(normalizeDeliveryType("Hybrid Cloud & Data")).toBe("HCD");
  });

  test("does not let an agent AO label override a primary Data and Analytics scope", () => {
    expect(inferDeliveryType({ deliveryType:"AO", programTitle:"Enterprise Data & Analytics Landscape", scopeAndResponsibilities:"Managed AMS and AD delivery across data engineering and data platforms." })).toEqual({ type:"HCD", source:"scope-conflict", needsConfirmation:true });
  });

  test("preserves a delivery type explicitly confirmed by the user", () => {
    expect(inferDeliveryType({ deliveryType:"AO", deliveryTypeConfirmed:true, programTitle:"Enterprise Data & Analytics Landscape" })).toEqual({ type:"AO", source:"confirmed", needsConfirmation:false });
  });
});
