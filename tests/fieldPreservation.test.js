function isMeaningfulAgentValue(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") {
    const text = value.trim();
    return !!text
      && !/^[\s\u2013\u2014-]+$/.test(text)
      && !/^(unknown|n\/?a|none|null|not stated|not provided|not found|not available)$/i.test(text);
  }
  if (Array.isArray(value)) return value.some(isMeaningfulAgentValue);
  if (typeof value === "object") return Object.values(value).some(isMeaningfulAgentValue);
  return true;
}

function cloneAgentValue(value) {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value));
}

function mergePreservingAgentFields(base, overlay) {
  if (Array.isArray(base) || Array.isArray(overlay)) {
    const baseArray = Array.isArray(base) ? base : [];
    const overlayArray = Array.isArray(overlay) ? overlay : [];
    if (!isMeaningfulAgentValue(overlayArray)) return cloneAgentValue(baseArray);
    const length = Math.max(baseArray.length, overlayArray.length);
    return Array.from({ length }, (_, index) =>
      mergePreservingAgentFields(baseArray[index], overlayArray[index])
    ).filter(value => value !== undefined);
  }
  const baseIsObject = base && typeof base === "object";
  const overlayIsObject = overlay && typeof overlay === "object";
  if (baseIsObject || overlayIsObject) {
    const left = baseIsObject ? base : {};
    const right = overlayIsObject ? overlay : {};
    return Object.fromEntries(
      [...new Set([...Object.keys(left), ...Object.keys(right)])]
        .map(key => [key, mergePreservingAgentFields(left[key], right[key])])
        .filter(([, value]) => value !== undefined)
    );
  }
  return isMeaningfulAgentValue(overlay) ? cloneAgentValue(overlay) : cloneAgentValue(base);
}

function parseFteAnswer(value) {
  const raw = value == null ? "" : String(value).trim();
  if (!raw) return {};
  const total = raw.match(/^(\d+)/);
  const onshore = raw.match(/(\d+)\s*onshore/i);
  const offshore = raw.match(/(\d+)\s*offshore/i);
  const contract = raw.match(/(\d+)\s*contract/i);
  return {
    ...(total ? { fteTotal: total[1] } : {}),
    ...(onshore ? { fteOnshore: onshore[1] } : {}),
    ...(offshore ? { fteOffshore: offshore[1] } : {}),
    ...(contract ? { fteContract: contract[1] } : {}),
  };
}

function selectLeadershipPrefills(leadershipBehaviors) {
  const entries = Object.entries(leadershipBehaviors || {})
    .filter(([, value]) => typeof value === "string" && value.length > 20);
  const patterns = [
    /client|customer|stakeholder|relationship|negotiat|communication/i,
    /problem|risk|issue|escalat|pressure|change|decision|ownership|accountability/i,
    /mentor|talent|delegat|coach|upskill|certif|cross[- ]training|capability/i,
  ];
  const used = new Set();
  const selected = patterns.map(pattern => {
    const index = entries.findIndex(([key, value], i) => !used.has(i) && pattern.test(`${key} ${value}`));
    if (index < 0) return "";
    used.add(index);
    return entries[index][1];
  });
  for (let slot = 0; slot < selected.length; slot++) {
    if (selected[slot]) continue;
    const index = entries.findIndex(([, value], i) => !used.has(i) && value.trim());
    if (index >= 0) {
      used.add(index);
      selected[slot] = entries[index][1];
    }
  }
  return selected;
}

describe("mergePreservingAgentFields", () => {
  test("preserves every analyzed section omitted by completion", () => {
    const analyzed = {
      candidateName:"Candidate One", tcvManaged:"8.5M", scopeAndResponsibilities:"Owned delivery.",
      revenueActual:"$5M", projectOutcomes:"Reached production.", lessonsLearned:"Govern dependencies early.",
    };
    const completed = { scopeAndResponsibilities:"I owned end-to-end delivery." };

    expect(mergePreservingAgentFields(analyzed, completed)).toEqual({
      ...analyzed,
      scopeAndResponsibilities:"I owned end-to-end delivery.",
    });
  });

  test("does not let null, blank, or placeholder output erase grounded fields", () => {
    const analyzed = { email:"candidate@ibm.com", practice:"Data", endDate:"Present", tcvTotal:"9M" };
    const completed = { email:null, practice:"", endDate:"Not found", tcvTotal:"—" };

    expect(mergePreservingAgentFields(analyzed, completed)).toEqual(analyzed);
  });

  test("recursively merges leadership behaviors instead of replacing the object", () => {
    const analyzed = {
      leadershipBehaviors: {
        customerRelationships:"Existing customer example",
        mentoring:"Existing mentoring example",
      },
    };
    const completed = {
      leadershipBehaviors: {
        customerRelationships:"Enhanced customer example",
        problemSolving:"New problem-solving example",
      },
    };

    expect(mergePreservingAgentFields(analyzed, completed).leadershipBehaviors).toEqual({
      customerRelationships:"Enhanced customer example",
      mentoring:"Existing mentoring example",
      problemSolving:"New problem-solving example",
    });
  });

  test("merges phase objects by position and preserves omitted phases", () => {
    const analyzed = { phases:[
      { name:"Transition", fromDate:"01/2022", toDate:"03/2022", technology:"A" },
      { name:"Run", fromDate:"04/2022", toDate:"Present", technology:"B" },
    ] };
    const completed = { phases:[
      { name:"Transition and Mobilization", technology:null },
    ] };

    expect(mergePreservingAgentFields(analyzed, completed).phases).toEqual([
      { name:"Transition and Mobilization", fromDate:"01/2022", toDate:"03/2022", technology:"A" },
      { name:"Run", fromDate:"04/2022", toDate:"Present", technology:"B" },
    ]);
  });
});

describe("parseFteAnswer", () => {
  test.each([
    [86, { fteTotal:"86" }],
    ["100 FTE", { fteTotal:"100" }],
    ["100 (20 onshore, 80 offshore)", { fteTotal:"100", fteOnshore:"20", fteOffshore:"80" }],
    ["100 total, 15 contract", { fteTotal:"100", fteContract:"15" }],
  ])("parses %p without assuming a string", (input, expected) => {
    expect(parseFteAnswer(input)).toEqual(expected);
  });
});

describe("leadership example selection", () => {
  const points = [
    "Client centricity: Maintained continuous stakeholder engagement and aligned delivery with client priorities.",
    "Ownership and accountability: Took end-to-end responsibility for delivery risks and financial outcomes.",
    "Innovation: Drove automation and observability initiatives across the portfolio.",
    "Collaboration: Coordinated delivery teams and product owners across the account.",
    "Talent development: Led certifications, cross-training, upskilling, and mentoring for practitioners.",
  ];

  test("selects three distinct themes from array-based agent output", () => {
    const result = selectLeadershipPrefills(points);
    expect(result[0]).toContain("Client centricity");
    expect(result[1]).toContain("Ownership and accountability");
    expect(result[2]).toContain("Talent development");
    expect(new Set(result).size).toBe(3);
  });

  test("returns empty prompts instead of generic invented prose when the agent found nothing", () => {
    expect(selectLeadershipPrefills([])).toEqual(["", "", ""]);
  });
});
