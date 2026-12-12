import { describe, expect, it, vi } from "vitest";

vi.mock("../indianKanoon", () => ({
  searchKanoon: vi.fn(async (q: string) => ({
    results: q.startsWith("Ram Prasad")
      ? [{ tid: "77", title: "Ram Prasad Garg vs State Of U.P. on 2 December, 2026", date: "2026-12-02" }]
      : [{ tid: "88", title: "Satish Kumar vs The State Nct Of Delhi on 12 March, 2019", date: "2019-03-12" }],
  })),
}));
vi.mock("../logger", () => ({ logger: { warn: () => {} } }));

const { checkJudgmentsOnKanoon } = await import("../judgmentCheck");

describe("checkJudgmentsOnKanoon", () => {
  it("verifies only judgments whose name and date match Indian Kanoon", async () => {
    const found = new Map([["9850681", "Satish Kumar vs The State Nct Of Delhi on 20 August, 2025"]]);
    const answer = [
      "Body.",
      "## Judgments referred to",
      "- **Satish Kumar v. The State NCT of Delhi** (Supreme Court of India, 4 December 2026) – bail.",
      "- **Ram Prasad Garg v. State of Uttar Pradesh** (Supreme Court of India, 2 December 2026) – recovery.",
    ].join("\n");
    const { answer: out, unverified } = await checkJudgmentsOnKanoon(answer, found, 1);
    const lines = out.split("\n");
    const satish = lines.findIndex((l) => l.includes("Satish Kumar"));
    expect(lines[satish]).not.toContain("indiankanoon.org");
    expect(unverified.has("Satish Kumar v. The State NCT of Delhi")).toBe(true);
    expect(out).toContain("Ram Prasad Garg v. State of Uttar Pradesh** (Supreme Court of India, 2 December 2026) – recovery. [Indian Kanoon](https://indiankanoon.org/doc/77/)");
    expect(out).not.toContain("Indian Kanoon check");
    expect(found.get("77")).toBe("Ram Prasad Garg v. State of Uttar Pradesh");
  });
});
