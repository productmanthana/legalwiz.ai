import { describe, expect, it } from "vitest";
import { DRAFT_TYPES, detectDraftIntent, normaliseRequest } from "../draftLibrary";
import { DRAFT_SYNONYMS } from "../draftSynonyms";

const cases: [string, string][] = [
  ["my son was arrested yesterday, need bail", "bail"],
  ["need jamanat for my client in sessions court", "bail"],
  ["police may arrest my husband, file anticipatory bail", "anticipatory-bail"],
  ["pls give application u/s 438 Cr.P.C. for my client", "anticipatory-bail"],
  ["application under section 482 BNSS for my client", "anticipatory-bail"],
  ["want to quash false FIR against my brother", "quashing"],
  ["petition u/s 482 crpc to quash the proceedings for my client", "quashing"],
  ["revision under section 438 BNSS against magistrate order, please", "criminal-revision"],
  ["chargesheet not filed in 90 days, need bail u/s 187(3) BNSS", "default-bail"],
  ["cheque bounced, send notice to him", "cheque-bounce-complaint"],
  ["I received a cheque bounce notice, need reply", "section-138-reply"],
  ["file a complaint u/s 138 N.I. Act for my client", "cheque-bounce-complaint"],
  ["tenant not vacating my house, need petition", "eviction-petition"],
  ["need rental agreement for 11 months", "lease-deed"],
  ["make my will for my property to children", "will"],
  ["vasiyatnama banao", "will"],
  ["wife left home, I want her back - file petition", "restitution-conjugal"],
  ["we both want divorce, prepare papers", "mutual-consent-divorce"],
  ["need maintenance for my mother from my brother", "maintenance-petition"],
  ["kharcha pani case for wife and child", "maintenance-petition"],
  ["need stay order to stop construction by neighbour", "temporary-injunction"],
  ["application under Order XXXIX Rule 1 and 2 CPC for my client", "temporary-injunction"],
  ["got GST DRC-01 notice, need reply", "gst-reply"],
  ["reply to show cause notice from department for my client", "show-cause-reply"],
  ["bank auction notice under SARFAESI, help me stop the auction", "sarfaesi-s17"],
  ["rti not replied in 30 days, need appeal", "rti-first-appeal"],
  ["need gpa for my brother to sell my plot", "power-of-attorney"],
  ["insurance claim rejected, file consumer case", "consumer-complaint"],
  ["road accident death claim for compensation, need petition", "mact-claim"],
  ["terminated from job without enquiry, want labour case", "labour-claim"],
  ["khata transfer application after father death", "mutation-application"],
  ["NBW issued against me, need recall application", "nbw-recall"],
  ["release of seized vehicle from police station, please draft", "property-return"],
  ["appeal against assessment order to CIT(A)", "income-tax-appeal"],
  ["send legal notice to builder for delay in possession", "legal-notice"],
  ["draft SLP", "slp"],
  ["writ petition for mandamus against BBMP", "writ-226"],
  ["need vakalath", "vakalatnama"],
  ["appoint an arbitrator, the other side is not responding - file petition", "arbitration-s11"],
  ["challenge the arbitral award u/s 34 of the Arbitration Act, for my client", "arbitration-s34"],
];

describe("draft detection from plain language", () => {
  it.each(cases)("%s → %s", (q, id) => {
    const r = detectDraftIntent(q);
    expect(r.type?.id).toBe(id);
    expect(r.drafting).toBe(true);
  });

  it("does not treat plain questions as drafting requests", () => {
    for (const q of [
      "what is anticipatory bail",
      "explain the difference between bail and anticipatory bail",
      "latest Supreme Court judgments on section 138 NI Act",
      "when can a divorce be granted on cruelty",
      "how to file a consumer complaint",
      "I will meet the client tomorrow",
    ]) expect(detectDraftIntent(q).drafting, q).toBe(false);
  });

  it("still treats explicit drafting words as drafting even without a known type", () => {
    expect(detectDraftIntent("draft a letter to the bank manager").drafting).toBe(true);
  });

  it("normalises section references", () => {
    expect(normaliseRequest("u/s 438 Cr.P.C.")).toContain("sec438crpc");
    expect(normaliseRequest("Section 187(3) of the BNSS")).toContain("sec187bnss");
    expect(normaliseRequest("Order XXXIX Rule 1")).toContain("o39r1");
  });

  it("has synonyms only for known document types", () => {
    const ids = new Set(DRAFT_TYPES.map((t) => t.id));
    for (const id of Object.keys(DRAFT_SYNONYMS)) expect(ids.has(id), id).toBe(true);
  });
});
