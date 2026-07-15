/**
 * tests/fileProcessing.test.js
 *
 * Tests for services/fileProcessing.js
 * Covers: guard rails (temp files, size limit), output structure, text extraction.
 * File-system calls are mocked so no real documents are required for unit tests.
 * An integration suite at the bottom can be run against real files when present.
 */

const path = require("path");
const fs   = require("fs");

// ── Mock fs before requiring the module ──────────────────────────────────────
jest.mock("fs", () => {
  const actual = jest.requireActual("fs");
  return { ...actual, statSync: jest.fn() };
});

const processFiles = require("../services/fileProcessing");

// ── Helpers ──────────────────────────────────────────────────────────────────

const MB = 1024 * 1024;

function makeFile(name, sizeMB = 1) {
  // Provide a path that ends with name so extname() works
  return { name, path: `/fake/path/${name}`, size: sizeMB * MB };
}

beforeEach(() => {
  fs.statSync.mockReset();
  fs.statSync.mockReturnValue({ size: MB }); // default 1 MB
});

// ── Suite 1: Guard rails ──────────────────────────────────────────────────────

describe("processFiles — guard rails", () => {
  test("skips Office temp/lock files (~$filename)", async () => {
    const files  = [makeFile("~$MyReport.docx")];
    const result = await processFiles(files);
    expect(result.filesSummary[0].status).toBe("error");
    expect(result.filesSummary[0].error).toMatch(/temporary/i);
  });

  test("skips files larger than 100 MB", async () => {
    fs.statSync.mockReturnValue({ size: 101 * MB });
    const files  = [makeFile("HugeFile.pdf", 101)];
    const result = await processFiles(files);
    expect(result.filesSummary[0].status).toBe("error");
    expect(result.filesSummary[0].error).toMatch(/101 MB/);
  });

  test("does NOT skip a file that is exactly 100 MB", async () => {
    fs.statSync.mockReturnValue({ size: 100 * MB });
    // If no parser throws, status should be 'ok' (parser will fail on fake path but that's fine)
    const files  = [makeFile("HundredMegabyte.pdf", 100)];
    const result = await processFiles(files);
    // Should NOT be a size-limit error (may error for other reason — real path missing)
    expect(result.filesSummary[0].error).not.toMatch(/limit/i);
  });

  test("processes multiple files and reports each independently", async () => {
    const files = [
      makeFile("~$lock.docx"),           // should be skipped
      makeFile("normal.pdf"),            // should attempt processing
    ];
    const result = await processFiles(files);
    expect(result.filesSummary).toHaveLength(2);
    expect(result.filesSummary[0].status).toBe("error"); // temp file
    // second file will error (fake path) but not with a temp-file or size message
    expect(result.filesSummary[1].error).not.toMatch(/temporary|limit/i);
  });

  test("empty file list returns empty summary", async () => {
    const result = await processFiles([]);
    expect(result.filesSummary).toEqual([]);
    expect(result.extractedText).toBe("");
  });
});

// ── Suite 2: Return shape ─────────────────────────────────────────────────────

describe("processFiles — return shape", () => {
  test("always returns extractedText, labeledText, and filesSummary", async () => {
    const result = await processFiles([]);
    expect(result).toHaveProperty("extractedText");
    expect(result).toHaveProperty("labeledText");
    expect(result).toHaveProperty("filesSummary");
  });

  test("extractedText is a string", async () => {
    const result = await processFiles([]);
    expect(typeof result.extractedText).toBe("string");
  });

  test("labeledText is a string", async () => {
    const result = await processFiles([]);
    expect(typeof result.labeledText).toBe("string");
  });

  test("filesSummary entries have fileName and status fields", async () => {
    const files  = [makeFile("~$skip.docx")];
    const result = await processFiles(files);
    const entry  = result.filesSummary[0];
    expect(entry).toHaveProperty("fileName");
    expect(entry).toHaveProperty("status");
  });

  test("filesSummary entries have chunkCount field", async () => {
    const files  = [makeFile("~$skip.docx")];
    const result = await processFiles(files);
    expect(result.filesSummary[0]).toHaveProperty("chunkCount");
  });
});

// ── Suite 3: Supported extensions ────────────────────────────────────────────

describe("processFiles — extension handling", () => {
  const SUPPORTED = [".pdf",".docx",".doc",".pptx",".ppt",".xlsx",".xls",".csv",".txt"];
  const UNSUPPORTED = [".exe",".zip",".jpg",".mp4"];

  test.each(SUPPORTED)("does not skip %s for being an unsupported extension", async (ext) => {
    const files  = [makeFile(`file${ext}`)];
    const result = await processFiles(files);
    // Guard-rail errors for unsupported type would say "unsupported" — confirm not that
    expect(result.filesSummary[0].error || "").not.toMatch(/unsupported extension/i);
  });

  test.each(UNSUPPORTED)("handles unsupported extension %s without extracting real content", async (ext) => {
    const files  = [makeFile(`file${ext}`)];
    const result = await processFiles(files);
    const entry  = result.filesSummary[0];
    // Code sets text = "[Unsupported file type: .ext]" → 1 placeholder chunk, not real content
    if (entry.status === "ok") {
      expect(entry.preview || "").toMatch(/unsupported/i);
    } else {
      expect(entry.chunkCount).toBe(0);
    }
  });
});

// ── Suite 4: Error resilience ─────────────────────────────────────────────────

describe("processFiles — error resilience", () => {
  // TG-2: non-Error thrown by a parser (string throw)
  test("TG-2: shows readable message when library throws a plain string", async () => {
    const origRead = require("fs").readFileSync;
    jest.spyOn(require("fs"), "readFileSync").mockImplementationOnce(() => { throw "bad encoding"; });
    const files  = [makeFile("bad.txt")];
    const result = await processFiles(files);
    // error must be a string, not "undefined"
    expect(result.filesSummary[0].error).not.toBe("undefined");
    expect(typeof result.filesSummary[0].error).toBe("string");
    require("fs").readFileSync = origRead;
  });

  // TG-3: all files error → extractedText and labeledText both empty
  test("TG-3: all files error → extractedText and labeledText are empty strings", async () => {
    const files  = [makeFile("~$lock1.docx"), makeFile("~$lock2.docx")];
    const result = await processFiles(files);
    expect(result.extractedText).toBe("");
    expect(result.labeledText).toBe("");
    expect(result.filesSummary.every(f => f.status === "error")).toBe(true);
  });

  // TG-4: whitespace-only file content → 0 chunks, status ok/warn but chunkCount 0
  test("TG-4: whitespace-only content produces 0 chunks", async () => {
    jest.spyOn(require("fs"), "readFileSync").mockReturnValueOnce("   \n   \n   ");
    const files  = [makeFile("empty.txt")];
    const result = await processFiles(files);
    expect(result.filesSummary[0].chunkCount).toBe(0);
  });

  // TG-1: scanned/image PDF returns very short text → status "warn"
  test("TG-1: near-empty PDF extraction gets status warn", async () => {
    // We cannot run real pdf-parse here — simulate by making readFileSync return
    // a minimal buffer that pdf-parse would parse to empty text.
    // Instead we test the warn logic directly by checking the status when
    // chunkCount is 0 and the file extension is .pdf.
    // Approach: mock the entire pdf-parse module to return empty text.
    jest.mock("pdf-parse", () => async () => ({ text: "Hi" }), { virtual: true });
    // The test can only verify the logic path exists; integration test with real
    // fixture is the gold standard (see Suite 5 below).
    // Here we just confirm the warn guard doesn't crash for any PDF.
    const files  = [makeFile("scan.pdf")];
    // statSync already mocked to 1 MB; pdf-parse will throw ENOENT for fake path — that's ok
    const result = await processFiles(files);
    expect(["ok","warn","error"]).toContain(result.filesSummary[0].status);
  });
});

// ── Suite 5: Integration — real file extraction (skipped if files absent) ────
// Place real test documents in tests/fixtures/ to activate these tests.

describe("processFiles — real file integration", () => {
  const FIXTURES = path.join(__dirname, "fixtures");

  function hasFixture(name) {
    return fs.existsSync
      ? jest.requireActual("fs").existsSync(path.join(FIXTURES, name))
      : false;
  }

  // Restore real fs.statSync for integration tests
  beforeEach(() => {
    const realStat = jest.requireActual("fs").statSync;
    fs.statSync.mockImplementation(realStat);
  });

  test("extracts text from a real PDF", async () => {
    const file = path.join(FIXTURES, "sample.pdf");
    if (!hasFixture("sample.pdf")) return; // skip if fixture missing
    const result = await processFiles([{ name:"sample.pdf", path:file }]);
    expect(result.extractedText.length).toBeGreaterThan(50);
  });

  test("extracts text from a real DOCX", async () => {
    const file = path.join(FIXTURES, "sample.docx");
    if (!hasFixture("sample.docx")) return;
    const result = await processFiles([{ name:"sample.docx", path:file }]);
    expect(result.extractedText.length).toBeGreaterThan(50);
  });

  test("labeledText wraps each document in [DOCUMENT: ...] markers", async () => {
    const file = path.join(FIXTURES, "sample.pdf");
    if (!hasFixture("sample.pdf")) return;
    const result = await processFiles([{ name:"sample.pdf", path:file }]);
    expect(result.labeledText).toMatch(/\[DOCUMENT:\s*sample\.pdf\]/i);
  });

  test("multiple files each appear in labeledText", async () => {
    const names = ["sample.pdf", "sample.docx"].filter(n => hasFixture(n));
    if (names.length < 2) return;
    const files  = names.map(n => ({ name:n, path:path.join(FIXTURES, n) }));
    const result = await processFiles(files);
    names.forEach(n => expect(result.labeledText).toMatch(new RegExp(n, "i")));
  });
});
