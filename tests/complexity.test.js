/**
 * tests/complexity.test.js
 *
 * Tests for:
 *  - normaliseCFKey   — maps any factor name string to canonical IBM category ID
 *  - mergeComplexityFactors — 4-case merge of Mode 2 output with _cfState/Mode 1 data
 *
 * Both functions are pure logic extracted from renderer/index.html.
 * They are redefined here (matching the renderer source exactly) so these
 * tests can run in Node.js without a DOM.
 */

// ── Pure function copies (must stay in sync with renderer/index.html) ─────────

function normaliseCFKey(factorName) {
  const n = (factorName || "").toLowerCase();
  if (["foak","csi","cbdm","pd","ce","ct","cts","ide"].includes(n)) return n;
  if (n.includes("first") || n.includes("foak"))                                    return "foak";
  if (n.includes("integrat") || n.includes("csi"))                                  return "csi";
  if (n.includes("cross") || n.includes("multi"))                                   return "cbdm";
  // ide before pd because inclusion/quality governance labels can mention delivery governance
  if (n.includes("inclusion") || n.includes("excellence") || n.startsWith("ide"))   return "ide";
  if (n.includes("delivery") || n.includes("proj"))                                 return "pd";
  if (n.includes("client env") || n.includes("psu") || n.includes("regulat") || n.includes("environ")) return "ce";
  if (n.includes("transform") || n.includes("change"))                              return "ct";
  if (n.includes("contract") || n.includes("term") || n.includes("commercial"))     return "cts";
  return null;
}

function hasComplexityEvidence(key, t) {
  const has = re => re.test(t);
  switch (key) {
    case "pd":
      return has(/\b(?:50\+|[5-9]\d|1\d{2,})\s*(?:fte|ftes|resources|people)\b|headcount\s*:\s*total|3\s+or\s+more\s+delivery\s+sites|multiple\s+(?:geograph|geo|market|delivery site|location|vendor|service provider)|onshore|offshore|vendor relationships?|ramp\s+down|delivery governance|dependency on other (?:third party|client|ibm) projects/i);
    case "cbdm":
      return has(/cross[- ]brand(?: delivery)?|multiple ibm (?:brands|service lines|delivery units|units) (?:involved|coordinated|delivering|delivery)|delivery across multiple ibm (?:brands|service lines|units)/i)
        || (has(/\b(?:(?:ibm|offshore)\s+)?garage(?:\s+team|\s+offshore\s+pm)?\b/i)
          && has(/multiple (?:ibm )?(?:teams|delivery teams|service lines|delivery units)|(?:bi|data engineering|platform|cloud|software) (?:delivery )?teams/i));
    case "ct":
      return has(/significant client transformation|client transformation|digital transformation|cloud transformation|cognitive transformation|mobile transformation|operating model change|change maturity|organizational change|organisational change|large numbers of impacted (?:business units|employees|users|ftes)|impacted functions|impacted processes|adoption planning|new ways of working/i)
        || [
          /transformation journey/i, /decommission(?:ing)?(?: journey)?/i,
          /moderni[sz]ation/i, /cloud migration/i, /insourcing/i,
          /talent transformation|cross[- ]training|upskilling/i,
        ].filter(re => re.test(t)).length >= 2;
    default:
      return false;
  }
}

function mergeComplexityDraftState(derivedFactors, savedDraft, removedKeys) {
  const names = {
    foak:"First-of-a-Kind (FOAK) Implementation", csi:"Complex Systems Integration (CSI)",
    cbdm:"Cross Brand Delivery Management", pd:"Project Delivery",
    ce:"Client Environment", ct:"Client Transformation",
    cts:"Contract Terms/Structure", ide:"Inclusion by Quality, SDL or Partner/AP",
  };
  const removed = new Set((removedKeys || []).map(normaliseCFKey).filter(Boolean));
  const merged = {};
  (derivedFactors || []).forEach(cf => {
    const key = normaliseCFKey(cf?.factor || cf?.name || cf?.category);
    if (!key || removed.has(key)) return;
    merged[key] = {
      factor: names[key], name: names[key],
      elaboration: String(cf.elaboration || ""), actions: String(cf.actions || ""),
      derived: true, editing: false,
    };
  });
  Object.entries(savedDraft || {}).forEach(([savedKey, saved]) => {
    if (!saved || typeof saved !== "object") return;
    const key = normaliseCFKey(savedKey) || normaliseCFKey(saved.factor || saved.name || saved.category);
    if (!key || removed.has(key)) return;
    const current = merged[key];
    merged[key] = current ? {
      ...current,
      elaboration: String(saved.elaboration || "") || current.elaboration,
      actions: String(saved.actions || "") || current.actions,
      editing: Boolean(saved.editing),
    } : {
      factor: names[key], name: names[key],
      elaboration: String(saved.elaboration || ""), actions: String(saved.actions || ""),
      derived: Boolean(saved.derived), editing: Boolean(saved.editing),
    };
  });
  return merged;
}

function mergeComplexityFactors(mode2cf, formCF, analysisCF) {
  const named = (formCF?.length ? formCF : analysisCF || [])
    .filter(c => (c.factor || c.name || "").trim().length > 1);

  const isNamed = c => {
    const n = (c.factor || c.name || "").trim();
    return n.length > 2 && n !== "—";
  };

  // Case A: Mode 2 has proper names
  if (Array.isArray(mode2cf) && mode2cf.length > 0 && mode2cf.some(isNamed)) {
    return mode2cf.map((c, i) => isNamed(c) ? c : {
      ...c,
      factor: named[i]?.factor || named[i]?.name || c.factor || "",
    });
  }

  if (!named.length) return Array.isArray(mode2cf) && mode2cf.length ? mode2cf : [];

  // Case B: same count → positional merge
  if (Array.isArray(mode2cf) && mode2cf.length > 0 && mode2cf.length === named.length) {
    return named.map((nf, i) => ({
      factor:      nf.factor || nf.name,
      elaboration: mode2cf[i].elaboration || mode2cf[i].description || nf.elaboration || "",
      actions:     mode2cf[i].actions     || mode2cf[i].mitigations  || nf.actions     || "",
    }));
  }

  // Case C: different count → keyword-match
  if (Array.isArray(mode2cf) && mode2cf.length > 0) {
    const CF_KEYWORDS = {
      foak: ["first","foak","novel","greenfield","no template","new capability"],
      csi:  ["integrat","systems","platform","vendor","api","middleware","pipeline"],
      cbdm: ["cross","brand","multi","lob","service line","geograph"],
      pd:   ["project","delivery","timeline","team","scale","fixed price","agile"],
      ce:   ["client env","psu","government","regulat","political","stakeholder"],
      ct:   ["transform","change","operating model","culture","technology landscape"],
      cts:  ["contract","term","commercial","risk.reward","sla","outcome.based"],
      ide:  ["inclusion","excellence","diversity","partner","associate","ide"],
    };
    const used = new Set();
    return named.map(nf => {
      const id  = normaliseCFKey(nf.factor || nf.name || "");
      const kws = CF_KEYWORDS[id] || [];
      const m2match = mode2cf.find((m, mi) => {
        if (used.has(mi)) return false;
        const txt = ((m.elaboration||"")+" "+(m.actions||"")+" "+(m.description||"")).toLowerCase();
        return kws.some(kw => txt.includes(kw));
      });
      const mi = mode2cf.indexOf(m2match);
      if (m2match && mi >= 0) used.add(mi);
      return {
        factor:      nf.factor || nf.name,
        elaboration: m2match?.elaboration || m2match?.description || nf.elaboration || "",
        actions:     m2match?.actions     || m2match?.mitigations  || nf.actions     || "",
      };
    });
  }

  // Case D: Mode 2 empty
  return named;
}

// ── Suite 1: normaliseCFKey ───────────────────────────────────────────────────

describe("normaliseCFKey", () => {
  const cases = [
    ["First-of-a-Kind (FOAK) Implementation", "foak"],
    ["foak",                             "foak"],
    ["FIRST OF A KIND",                  "foak"],
    ["Complex Systems Integration (CSI)", "csi"],
    ["CSI",                              "csi"],
    ["Integration Platform",             "csi"],
    ["Cross Brand Delivery Management",  "cbdm"],
    ["Multi-service line",               "cbdm"],
    ["Project Delivery",                 "pd"],
    ["Large scale project",              "pd"],
    ["Client Environment",               "ce"],
    ["PSU / Government client",          "ce"],
    ["Highly regulated environment",     "ce"],
    ["Client Transformation",            "ct"],
    ["Major change programme",           "ct"],
    ["Contract Terms/Structure",         "cts"],
    ["Commercial terms complexity",      "cts"],
    ["Inclusion by Quality, SDL or Partner/AP", "ide"],
    ["IDE flagged",                      "ide"],
    ["Something completely unknown",     null],
    ["",                                 null],
    [null,                               null],
    [undefined,                          null],
  ];

  test.each(cases)('normaliseCFKey("%s") → "%s"', (input, expected) => {
    expect(normaliseCFKey(input)).toBe(expected);
  });
});

// ── Suite 2: mergeComplexityFactors — Case A (Mode 2 has names) ───────────────

describe("mergeComplexityFactors — Case A: Mode 2 has proper names", () => {
  const formCF = [
    { factor:"First-of-a-Kind (FOAK)", elaboration:"Old elab.", actions:"Old actions." },
  ];
  const mode2cf = [
    { factor:"First-of-a-Kind (FOAK)", elaboration:"AI enhanced elab.", actions:"AI enhanced actions." },
  ];

  test("uses Mode 2 output when names are present", () => {
    const result = mergeComplexityFactors(mode2cf, formCF, null);
    expect(result[0].elaboration).toBe("AI enhanced elab.");
    expect(result[0].actions).toBe("AI enhanced actions.");
  });

  test("factor name is preserved from Mode 2", () => {
    const result = mergeComplexityFactors(mode2cf, formCF, null);
    expect(result[0].factor).toBe("First-of-a-Kind (FOAK)");
  });

  test("patches blank name in otherwise-named Mode 2 output from formCF", () => {
    const mixed = [
      { factor:"Complex Systems Integration", elaboration:"Good elab.", actions:"Good act." },
      { factor:"",  elaboration:"Has text.", actions:"Has act." },  // one blank name
    ];
    const namedCF = [
      { factor:"Complex Systems Integration" },
      { factor:"Project Delivery" },
    ];
    const result = mergeComplexityFactors(mixed, namedCF, null);
    expect(result[0].factor).toBe("Complex Systems Integration");
    expect(result[1].factor).toBe("Project Delivery"); // patched from formCF
    expect(result[1].elaboration).toBe("Has text.");   // content from Mode 2
  });
});

// ── Suite 3: mergeComplexityFactors — Case B (no names, same count) ───────────

describe("mergeComplexityFactors — Case B: no names, same count → positional merge", () => {
  const formCF = [
    { factor:"First-of-a-Kind (FOAK)", elaboration:"Old FOAK elab.",  actions:"Old FOAK act."  },
    { factor:"Project Delivery",       elaboration:"Old PD elab.",    actions:"Old PD act."    },
    { factor:"Client Transformation",  elaboration:"Old CT elab.",    actions:"Old CT act."    },
  ];
  const mode2cf = [
    { factor:null, elaboration:null, actions:"Enhanced FOAK actions from Mode 2." },
    { factor:null, elaboration:"Enhanced PD elaboration.",   actions:"Enhanced PD actions."   },
    { factor:null, elaboration:"Enhanced CT elaboration.",   actions:"Enhanced CT actions."   },
  ];

  let result;
  beforeAll(() => { result = mergeComplexityFactors(mode2cf, formCF, null); });

  test("all three factors retain their canonical names", () => {
    expect(result[0].factor).toBe("First-of-a-Kind (FOAK)");
    expect(result[1].factor).toBe("Project Delivery");
    expect(result[2].factor).toBe("Client Transformation");
  });

  test("Mode 2 enhanced actions are used", () => {
    expect(result[0].actions).toBe("Enhanced FOAK actions from Mode 2.");
    expect(result[1].actions).toBe("Enhanced PD actions.");
  });

  test("Mode 2 enhanced elaboration is used when present", () => {
    expect(result[1].elaboration).toBe("Enhanced PD elaboration.");
  });

  test("falls back to formCF elaboration when Mode 2 elaboration is null", () => {
    expect(result[0].elaboration).toBe("Old FOAK elab.");
  });

  test("no factor has a dash '—' or null name", () => {
    result.forEach(c => {
      expect(c.factor).toBeTruthy();
      expect(c.factor).not.toBe("—");
    });
  });
});

// ── Suite 4: mergeComplexityFactors — Case C (no names, diff count) ───────────

describe("mergeComplexityFactors — Case C: no names, count mismatch → keyword match", () => {
  const formCF = [
    { factor:"First-of-a-Kind (FOAK)",     elaboration:"FOAK elab.",   actions:"FOAK act."  },
    { factor:"Complex Systems Integration", elaboration:"CSI elab.",    actions:"CSI act."   },
    { factor:"Project Delivery",            elaboration:"PD elab.",     actions:"PD act."    },
  ];
  // Mode 2 returns 2 unnamed items (count mismatch with formCF's 3)
  const mode2cf = [
    { factor:null, elaboration:"We had to integrate multiple systems and apis.", actions:"Structured integration testing in layers." },
    { factor:null, elaboration:"Novel greenfield first of a kind approach.",     actions:"Built delivery framework from scratch."   },
  ];

  let result;
  beforeAll(() => { result = mergeComplexityFactors(mode2cf, formCF, null); });

  test("returns same number of factors as named source (3)", () => {
    expect(result).toHaveLength(3);
  });

  test("FOAK is matched to Mode 2 item with 'greenfield/first' keywords", () => {
    const foak = result.find(r => normaliseCFKey(r.factor) === "foak");
    expect(foak).toBeDefined();
    expect(foak.elaboration).toContain("greenfield");
  });

  test("CSI is matched to Mode 2 item with 'integrat/api' keywords", () => {
    const csi = result.find(r => normaliseCFKey(r.factor) === "csi");
    expect(csi).toBeDefined();
    expect(csi.elaboration).toContain("integrate");
  });

  test("PD falls back to formCF content when no Mode 2 item matches", () => {
    const pd = result.find(r => normaliseCFKey(r.factor) === "pd");
    expect(pd).toBeDefined();
    expect(pd.elaboration).toBe("PD elab."); // no Mode 2 match → formCF content kept
  });

  test("each Mode 2 item is used at most once (no double-assignment)", () => {
    const elab0 = mode2cf[0].elaboration;
    const matchCount = result.filter(r => r.elaboration === elab0).length;
    expect(matchCount).toBeLessThanOrEqual(1);
  });

  test("no factor has a null or dash name", () => {
    result.forEach(c => {
      expect(c.factor).toBeTruthy();
      expect(c.factor).not.toBe("—");
    });
  });
});

// ── Suite 5: mergeComplexityFactors — Case D (Mode 2 empty) ──────────────────

describe("mergeComplexityFactors — Case D: Mode 2 returns nothing → use named source", () => {
  const formCF = [
    { factor:"First-of-a-Kind (FOAK)", elaboration:"FOAK elab.", actions:"FOAK act." },
    { factor:"Client Transformation",  elaboration:"CT elab.",   actions:"CT act."   },
  ];

  test("returns formCF unchanged when mode2cf is empty array", () => {
    const result = mergeComplexityFactors([], formCF, null);
    expect(result).toHaveLength(2);
    expect(result[0].factor).toBe("First-of-a-Kind (FOAK)");
    expect(result[0].elaboration).toBe("FOAK elab.");
  });

  test("returns formCF unchanged when mode2cf is null", () => {
    const result = mergeComplexityFactors(null, formCF, null);
    expect(result[1].factor).toBe("Client Transformation");
  });

  test("falls back to analysisCF when formCF is also empty", () => {
    const analysisCF = [
      { factor:"Project Delivery", elaboration:"PD from analysis.", actions:"PD act." },
    ];
    const result = mergeComplexityFactors(null, [], analysisCF);
    expect(result[0].factor).toBe("Project Delivery");
    expect(result[0].elaboration).toBe("PD from analysis.");
  });

  test("returns empty array when all sources are empty", () => {
    const result = mergeComplexityFactors(null, [], null);
    expect(result).toEqual([]);
  });
});

// ── Suite 6: Edge cases — normaliseCFKey null, collisions, duplicates ─────────

describe("mergeComplexityFactors — edge cases", () => {
  // TG-9: factor with unrecognised name → normaliseCFKey returns null → Case C fallback
  test("TG-9: unrecognised factor name falls back gracefully without throwing", () => {
    const formCF = [
      { factor:"Completely Unknown Factor", elaboration:"Some text.", actions:"Some actions." },
    ];
    const mode2cf = [
      { factor:null, elaboration:"Related to governance.", actions:"Board reviews." },
    ];
    expect(() => mergeComplexityFactors(mode2cf, formCF, null)).not.toThrow();
    const result = mergeComplexityFactors(mode2cf, formCF, null);
    expect(result[0].factor).toBe("Completely Unknown Factor");
  });

  // TG-10: CF keyword collision — "contract integration" matches CSI and CTS
  // The first category to run its find() wins; the second factor falls back to formCF
  test("TG-10: keyword collision — each Mode 2 item used at most once", () => {
    const formCF = [
      { factor:"Complex Systems Integration", elaboration:"CSI text.", actions:"CSI act." },
      { factor:"Contract Terms/Structure",    elaboration:"CTS text.", actions:"CTS act." },
    ];
    const mode2cf = [
      { factor:null, elaboration:"Required contract integration across all systems.", actions:"Layered testing." },
    ];
    const result = mergeComplexityFactors(mode2cf, formCF, null);
    // mode2cf has 1 item but formCF has 2 → Case C keyword-match
    // The same Mode 2 item must not appear in both slots
    const elaborations = result.map(r => r.elaboration);
    const uniqueWithMode2 = elaborations.filter(e => e === mode2cf[0].elaboration);
    expect(uniqueWithMode2.length).toBeLessThanOrEqual(1);
    // Total result length matches formCF
    expect(result).toHaveLength(2);
  });

  // TG-11: duplicate factor names in formCF — both preserved with distinct content
  test("TG-11: duplicate factor names in formCF — both entries kept", () => {
    const formCF = [
      { factor:"First-of-a-Kind (FOAK)", elaboration:"FOAK elab 1.", actions:"FOAK act 1." },
      { factor:"First-of-a-Kind (FOAK)", elaboration:"FOAK elab 2.", actions:"FOAK act 2." },
    ];
    const result = mergeComplexityFactors(null, formCF, null);
    // Case D: Mode 2 empty → return named source as-is
    expect(result).toHaveLength(2);
    expect(result[0].factor).toBe("First-of-a-Kind (FOAK)");
    expect(result[1].factor).toBe("First-of-a-Kind (FOAK)");
    // Elaborations must be distinct
    expect(result[0].elaboration).not.toBe(result[1].elaboration);
  });
});

// ── Suite 7: Invariants — result never has display-breaking names ─────────────

describe("mergeComplexityFactors — output invariants", () => {
  const allCases = [
    // Case A
    [
      [{ factor:"FOAK", elaboration:"e.", actions:"a." }],
      [{ factor:"First-of-a-Kind" }],
      null,
    ],
    // Case B (same count)
    [
      [{ factor:null, elaboration:"e.", actions:"a." }],
      [{ factor:"First-of-a-Kind (FOAK)" }],
      null,
    ],
    // Case D
    [
      null,
      [{ factor:"Project Delivery", elaboration:"e.", actions:"a." }],
      null,
    ],
  ];

  test.each(allCases)("result factors are never null, undefined, or '—'", (m2, form, analysis) => {
    const result = mergeComplexityFactors(m2, form, analysis);
    result.forEach(c => {
      expect(c.factor).toBeDefined();
      expect(c.factor).not.toBeNull();
      expect(c.factor).not.toBe("—");
      expect(typeof c.factor).toBe("string");
    });
  });
});

describe("mergeComplexityDraftState", () => {
  const detected = [
    { factor:"Complex Systems Integration", elaboration:"CSI evidence", actions:"CSI action" },
    { factor:"Cross-Brand / Multi-LOB", elaboration:"Cross-brand evidence", actions:"Cross-brand action" },
    { factor:"Project Delivery", elaboration:"Delivery evidence", actions:"Delivery action" },
    { factor:"Client Environment", elaboration:"Client evidence", actions:"Client action" },
  ];

  test("migrates a one-factor saved draft without suppressing newly detected factors", () => {
    const saved = {
      ce: {
        factor:"Client Environment", elaboration:"User-edited client wording",
        actions:"User-edited client action", derived:true,
      },
    };
    const result = mergeComplexityDraftState(detected, saved, []);

    expect(Object.keys(result)).toEqual(["csi", "cbdm", "pd", "ce"]);
    expect(result.ce.elaboration).toBe("User-edited client wording");
    expect(result.cbdm.factor).toBe("Cross Brand Delivery Management");
    expect(result.pd.factor).toBe("Project Delivery");
  });

  test("keeps a manually added canonical factor alongside detected factors", () => {
    const saved = {
      cts: {
        factor:"Contract Terms/Structure", elaboration:"Manual contract evidence",
        actions:"Manual contract action", derived:false,
      },
    };
    const result = mergeComplexityDraftState(detected, saved, []);

    expect(Object.keys(result)).toEqual(["csi", "cbdm", "pd", "ce", "cts"]);
    expect(result.cts.derived).toBe(false);
  });

  test("honours explicit removals and accepts canonical category IDs", () => {
    const result = mergeComplexityDraftState(detected, {}, ["cbdm", "pd"]);

    expect(Object.keys(result)).toEqual(["csi", "ce"]);
    expect(normaliseCFKey("cbdm")).toBe("cbdm");
    expect(normaliseCFKey("pd")).toBe("pd");
  });
});

describe("fresh analyze evidence gates", () => {
  const tracedEvidence = [
    "Garage Team and Garage Offshore PM worked with the account delivery organization.",
    "I managed a large-scale portfolio of 100 FTEs covering AMS and AD workstreams.",
    "I oversaw end-to-end delivery across multiple BI, data engineering, and platform teams.",
    "The transformation journey included modernization, decommissioning, cloud migration, cross-training, and upskilling.",
  ].join(" ").toLowerCase();

  test("recognizes Cross Brand Delivery Management from Garage plus IBM delivery teams", () => {
    expect(hasComplexityEvidence("cbdm", tracedEvidence)).toBe(true);
  });

  test("recognizes Project Delivery from the documented FTE scale", () => {
    expect(hasComplexityEvidence("pd", tracedEvidence)).toBe(true);
  });

  test("recognizes Client Transformation only when multiple concrete change signals exist", () => {
    expect(hasComplexityEvidence("ct", tracedEvidence)).toBe(true);
    expect(hasComplexityEvidence("ct", "a modernization idea was discussed")).toBe(false);
  });
});
