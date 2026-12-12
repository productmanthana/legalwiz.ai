import type { AiTool } from "./ai";
import type { PagePassage } from "./assistantContext";
import { round2 } from "./finance";
import { amountOf, fuzzyNameMatch, queryRange, regularCredits, searchRows, sumRows, type RegularCreditQuery, type RowQuery, type SearchQuery, type StoredRow } from "./statementRows";
import { buildStatementTables } from "./statementTables";
import type { MappingRun } from "./statementStore";
import { searchDocuments, type DocSearchQuery } from "./documentSearch";
import { getKanoonDocument, getKanoonFragments, searchKanoon, type KanoonBudget } from "./indianKanoon";
import { logger } from "./logger";

const strList = { type: "array", items: { type: "string" } };

/**
 * Tools that let the assistant get exact totals computed in code instead of adding numbers itself.
 * `tables` collects statement tables built during the answer, keyed by their marker id (S1, S2…).
 */
type LedgerTxn = { id: number; txnDate: string; description: string; debit: number; credit: number; documentIds: number[] };

/** Maps one statement document's rows to heads; null when the document has no statement rows. */
export type StatementMapper = (documentId: number, remap: boolean) => Promise<MappingRun | null>;

export function assistantTools(
  passages: PagePassage[],
  /** Every transaction row of the case's statement documents, as stored (corrections included). */
  rows: StoredRow[],
  ledger: LedgerTxn[] = [],
  kanoon?: KanoonBudget,
  mapStatement?: StatementMapper,
): { tools: AiTool[]; tables: Map<string, Record<string, string>>; judgments: Map<string, string> } {
  const tables = new Map<string, Record<string, string>>();
  let mappings = 0;
  // tid → case name, for every judgment this answer actually found, so its copy can download as a PDF.
  const judgments = new Map<string, string>();
  const tools: AiTool[] = [
    {
      name: "search_transactions",
      description:
        `Finds EVERY transaction, debits and credits together, in all uploaded statements (${rows.length} rows) and the case ledger (${ledger.length} transactions), across all years. ` +
        "Use it for questions about a person, party or account (e.g. every transaction with \"Jayappa\" — a 2022 debit and a 2025 credit are both returned), or about a particular day (onDate) or period. " +
        "A row matches when its particulars match ANY includeAny keyword, tolerating OCR misreads and cut-off names (pass each name and its distinctive parts separately, e.g. for \"Sri Kalaveerabhadreshwara Traders\" pass [\"kalaveerabhadreshwara\", \"kalaveera\", \"bhadreshwara\", \"traders\"]; Kannada spellings and exact amounts such as \"4107\" also work; empty = all rows), NO excludeAny keyword, and its date is in range. " +
        "Returns statement rows with documentId and page (for citing the page), totals by year, total debit, total credit and net, plus matching ledger transactions.",
      parameters: {
        type: "object",
        properties: {
          includeAny: strList,
          excludeAny: strList,
          onDate: { type: "string", description: "YYYY-MM-DD, a single day" },
          fromDate: { type: "string", description: "YYYY-MM-DD (or YYYY / YYYY-MM for the start of that year/month), inclusive" },
          toDate: { type: "string", description: "YYYY-MM-DD (or YYYY / YYYY-MM for the end of that year/month), inclusive" },
        },
      },
      run: (args) => {
        const q = args as SearchQuery;
        const inc = (q.includeAny ?? []).filter((s) => s.trim());
        const exc = (q.excludeAny ?? []).map((s) => s.toLowerCase()).filter(Boolean);
        const { from, to } = queryRange(q);
        const amounts = inc.map(amountOf).filter((n): n is number => n !== null);
        const led = ledger.filter((t) => {
          if (inc.length && !inc.some((k) => fuzzyNameMatch(t.description, k)) && !amounts.some((a) => t.debit === a || t.credit === a)) return false;
          if (exc.some((k) => t.description.toLowerCase().includes(k))) return false;
          if (from && t.txnDate < from) return false;
          if (to && t.txnDate > to) return false;
          return true;
        }).sort((a, b) => a.txnDate.localeCompare(b.txnDate));
        return {
          statementRows: searchRows(rows, q),
          ledgerTransactions: {
            matched: led.length,
            totalDebit: round2(led.reduce((s, t) => s + t.debit, 0)),
            totalCredit: round2(led.reduce((s, t) => s + t.credit, 0)),
            rows: led.slice(0, 500).map((t) => ({ transactionId: t.id, date: t.txnDate, description: t.description.slice(0, 120), debit: t.debit, credit: t.credit, documentIds: t.documentIds })),
          },
          note: "Ledger transactions may be the same entries as statement rows (imported from the same statement): match them by date and amount and never add both.",
        };
      },
    },
    {
      name: "search_documents",
      description:
        `Searches the COMPLETE text of every page of every uploaded document (${passages.length} pages) — sale deeds, salary slips, pension papers, ITRs, FIR/charge sheets, statements — for lines matching ANY keyword (tolerates OCR misspellings; pass names, survey numbers, account numbers, amounts and their variants). ` +
        "Returns every hit with document, page and surrounding lines, and which documents had no hit. Use it before saying something is not in the documents.",
      parameters: {
        type: "object",
        properties: {
          includeAny: strList,
          documentIds: { type: "array", items: { type: "integer" } },
          contextLines: { type: "integer", description: "Lines of context around each hit (default 2, max 10)" },
        },
        required: ["includeAny"],
      },
      run: (args) => searchDocuments(passages, args as DocSearchQuery),
    },
    {
      name: "sum_statement_rows",
      description:
        `Exact total of bank-statement transaction rows (${rows.length} rows available) in the debit or credit column. ` +
        "Either pass rowRefs (\"documentId:rowNo\" as returned in each row's ref) to total exactly those rows, or filter: a row matches when its particulars or ref match ANY includeAny keyword (case-insensitive, tolerating OCR misreads and names cut off by the bank; empty = all rows), NO excludeAny keyword, and falls in the date range. Returns the total, the count and every matched row.",
      parameters: {
        type: "object",
        properties: {
          column: { type: "string", enum: ["credit", "debit"] },
          rowRefs: strList,
          includeAny: strList,
          excludeAny: strList,
          documentIds: { type: "array", items: { type: "integer" } },
          fromDate: { type: "string", description: "YYYY-MM-DD, inclusive" },
          toDate: { type: "string", description: "YYYY-MM-DD, inclusive" },
        },
        required: ["column"],
      },
      run: (args) => sumRows(rows, args as unknown as RowQuery),
    },
    {
      name: "find_regular_credits",
      description:
        "Finds a salary, wage, rent, pension or other income paid into the account month after month, including the credits whose narration does NOT name the payer. " +
        "Pass in includeAny the payer's name with its spelling variants and fragments (employer, firm, proprietor), plus any narration words the user names (e.g. \"imps\", \"neft\"). The credits that match are the named ones; code then adds the unnamed credits (cheque clearing such as \"BY INST 012996 : MICR OUT\", IMPS codes, transfer references) of similar amount that continue the same series without a break of more than maxGapDays (default 100), and leaves out credits reversed the same day. " +
        "Returns every credit in the series (namesPayer true/false), a month-by-month list from the first to the last month including months with no credit, totals, and markers for the month-wise table and the full list. Put [[<id>:monthly]] and [[<id>:entries]] on their own lines in the answer; the server inserts the tables. Never write those rows yourself.",
      parameters: {
        type: "object",
        properties: {
          includeAny: strList,
          excludeAny: strList,
          fromDate: { type: "string", description: "YYYY-MM-DD, inclusive" },
          toDate: { type: "string", description: "YYYY-MM-DD, inclusive" },
          maxGapDays: { type: "integer", description: "Longest break allowed inside the series, in days (31–200, default 100)" },
          creditLabel: { type: "string", description: "Column name for the credits, e.g. \"Salary credited\"" },
        },
        required: ["includeAny"],
      },
      run: (args) => {
        const a = args as RegularCreditQuery & { creditLabel?: string };
        const found = regularCredits(rows, a);
        if ("error" in found) return found;
        const built = buildStatementTables(rows, found.refs, [], a.creditLabel || "Credited", undefined);
        const id = `S${tables.size - mappings + 1}`;
        tables.set(id, built.tables);
        const { refs: _refs, ...rest } = found;
        return { id, markers: [`[[${id}:monthly]]`, `[[${id}:entries]]`], ...rest };
      },
    },
    {
      name: "build_statement_tables",
      description:
        "Builds, in code, a month-wise table (every month from first to last entry, with entry count, credits, debits, net, dates and amounts, year subtotals and grand total) and a full list of every entry, from exactly the rows you choose. " +
        "Pass creditRefs (rows counted in the credit column) and debitRefs (related debits, e.g. recoveries). Returns a marker id and the exact totals. Put [[<id>:monthly]] and/or [[<id>:entries]] on their own line in your answer where each table belongs; the server inserts the full table there. Never write those rows yourself.",
      parameters: {
        type: "object",
        properties: {
          creditRefs: strList,
          debitRefs: strList,
          creditLabel: { type: "string", description: "Column name for credits, e.g. \"Credited\"" },
          debitLabel: { type: "string", description: "Column name for debits, e.g. \"Recovered\"" },
        },
        required: ["creditRefs"],
      },
      run: (args) => {
        const a = args as { creditRefs?: string[]; debitRefs?: string[]; creditLabel?: string; debitLabel?: string };
        const built = buildStatementTables(rows, a.creditRefs ?? [], a.debitRefs ?? [], a.creditLabel || undefined, a.debitLabel || undefined);
        const id = `S${tables.size - mappings + 1}`;
        tables.set(id, built.tables);
        return { id, markers: [`[[${id}:monthly]]`, `[[${id}:entries]]`], ...built.summary };
      },
    },
    ...(mapStatement
      ? [{
          name: "map_statement_rows",
          description:
            "Maps EVERY row of one bank-statement document to a head (salary, rent, loan, household spending, property, investment, transfers and so on). The rows are classified in batches and code checks that each row got a result, asks again for any that did not, and lists whatever is still unmapped, so no row is skipped. " +
            "Use it whenever the user asks to map, classify, categorise or group the entries of a statement. Returns a marker id, the coverage (rows mapped out of rows in the statement), head-wise totals and the unmapped rows. " +
            "Put [[<id>:summary]] (head-wise totals) and [[<id>:rows]] (every row with its head) on their own lines in the answer; the server inserts the tables. Never write those rows yourself. The heads are suggestions until a person approves them.",
          parameters: {
            type: "object",
            properties: {
              documentId: { type: "integer", description: "A statement document listed in context.statements" },
              remap: { type: "boolean", description: "true only when the user asks to map again from scratch; otherwise earlier suggestions are kept" },
            },
            required: ["documentId"],
          },
          run: async (args: Record<string, unknown>) => {
            const documentId = Number(args.documentId);
            try {
              const run = await mapStatement(documentId, args.remap === true);
              if (!run) return { error: "This document has no statement rows. Use a documentId from context.statements." };
              const id = `M${++mappings}`;
              tables.set(id, run.tables);
              return {
                id,
                markers: [`[[${id}:summary]]`, `[[${id}:rows]]`],
                document: run.document,
                rowsInStatement: run.coverage.total,
                rowsMapped: run.coverage.mapped,
                mappedByKeywordRule: run.coverage.byRule,
                rowsNotMapped: run.coverage.unmapped.length,
                byHead: run.byHead,
                unmappedRows: run.unmappedRows.slice(0, 200).map((r) => ({ ref: `${documentId}:${r.rowNo}`, page: r.page, date: r.date, particulars: r.particulars, debit: r.debit, credit: r.credit, why: r.reason })),
              };
            } catch (e) {
              logger.warn({ documentId, err: e instanceof Error ? e.message : String(e) }, "assistant map_statement_rows failed");
              return { error: "The mapping could not be completed. Say so; do not map the rows yourself." };
            }
          },
        }]
      : []),
    ...(kanoon ? kanoonTools(kanoon, judgments) : []),
    {
      name: "add_numbers",
      description: "Exact sum of a list of amounts. Use for any total not covered by sum_statement_rows.",
      parameters: { type: "object", properties: { values: { type: "array", items: { type: "number" } } }, required: ["values"] },
      run: (args) => {
        const values = (Array.isArray(args.values) ? args.values : []).map(Number).filter(Number.isFinite);
        return { count: values.length, total: round2(values.reduce((s, v) => s + v, 0)) };
      },
    },
  ];
  return { tools, tables, judgments };
}

/**
 * Indian Kanoon judgment search and reading, shared by the case assistant and the general legal chat.
 * Every judgment found or read is recorded in `judgments` (tid → case name) so its copy can be linked.
 */
export function kanoonTools(kanoon: KanoonBudget, judgments: Map<string, string>): AiTool[] {
  return [{
          name: "search_judgments",
          description:
            "Searches Indian Kanoon — the Supreme Court, every High Court and the tribunals — for real judgments. Use it to support the judicial-precedents section with judgments that actually exist, and whenever the user asks what the courts have held. " +
            `You may call it at most ${kanoon.remaining} time(s) in this answer: make each query count, then answer with what you have. Results are cached for a day, so repeating the same query is free. ` +
            "Results are newest first by default. When the user asks about recent or latest law, also pass fromDate (one year back) so this year's decisions are found. " +
            "Returns case name, court, date and a short excerpt. Never invent a citation: quote only what the tool returned.",
          parameters: {
            type: "object",
            properties: {
              query: { type: "string", description: "Search words on the legal issue, e.g. \"alibi call detail records tower location\" or \"disproportionate assets known sources of income\", or a case name. Combine words with ANDD, ORR and NOTT (capitalised, spaces around), e.g. \"disproportionate assets ANDD NOTT income tax\"." },
              doctypes: { type: "string", description: "Narrow to a court, tribunal or statute set: supremecourt, highcourts, tribunals, judgments, laws (Central Acts and Rules), delhidc, or a court such as karnataka, delhi, bombay, chennai, madhyapradesh, patna; or a tribunal such as itat, cat, greentribunal, consumer, cci, sebisat, tdsat, aptel, drat, cic, clb, ipab. Comma-separate to combine, e.g. \"highcourts,cci\"." },
              fromDate: { type: "string", description: "YYYY-MM-DD: only judgments published on or after this date" },
              toDate: { type: "string", description: "YYYY-MM-DD: only judgments published on or before this date" },
              cite: { type: "string", description: "Citation lookup, e.g. \"1993 AIR\"" },
              author: { type: "string", description: "Judgments written by this judge, e.g. \"arijit pasayat\"" },
              bench: { type: "string", description: "Judgments where this judge sat on the bench" },
              title: { type: "string", description: "Words that must appear in the case title" },
              sortBy: { type: "string", enum: ["mostrecent", "relevance"], description: "mostrecent (default) lists the latest judgments first; use relevance only for a leading case on a principle" },
            },
            required: ["query"],
          },
          run: async (args: Record<string, unknown>) => {
            if (kanoon.remaining <= 0) return { error: "Judgment search limit for this answer reached. Answer with the judgments already returned." };
            kanoon.remaining -= 1;
            const query = String(args.query ?? "").trim();
            const cite = String(args.cite ?? "").trim();
            if (query.length < 3 && cite.length < 3) return { error: "Query too short" };
            const str = (k: string) => String(args[k] ?? "").trim() || undefined;
            const date = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(str(k) ?? "") ? str(k) : undefined);
            try {
              const filters = {
                doctypes: str("doctypes"),
                fromDate: date("fromDate"),
                toDate: date("toDate"),
                cite: cite || undefined,
                author: str("author"),
                bench: str("bench"),
                title: str("title"),
                ...(str("sortBy") === "relevance" ? {} : { sortBy: "mostrecent" as const }),
              };
              let r = await searchKanoon(query || cite, { userId: kanoon.userId, filters });
              if (r.results.length === 0 && (filters.fromDate || filters.toDate)) {
                r = await searchKanoon(query || cite, {
                  userId: kanoon.userId,
                  filters: { ...filters, fromDate: undefined, toDate: undefined },
                });
              }
              const results = r.results.slice(0, 10);
              for (const x of results) judgments.set(x.tid, x.title);
              return { query, cached: r.cached, found: r.found, results: results.map((x) => ({ tid: x.tid, title: x.title, court: x.court, date: x.date, excerpt: x.summary, url: x.url })) };
            } catch (e) {
              const message = e instanceof Error ? e.message : "Judgment search failed";
              logger.warn({ query, err: message }, "assistant search_judgments failed");
              return { error: message };
            }
          },
        },
        {
          name: "read_judgment",
          description:
            "Reads one judgment from Indian Kanoon by the tid returned by search_judgments. With `query`, returns only the paragraphs that match it (fast and cheap — use it to quote the holding). Without `query`, returns the opening of the full text plus the judgments it cites and the later judgments that cite it, so you can see whether it is still good law. " +
            `Each call counts against the same limit of ${kanoon.remaining} judgment call(s) for this answer.`,
          parameters: {
            type: "object",
            properties: {
              tid: { type: "string", description: "The judgment id from search_judgments" },
              query: { type: "string", description: "Words to find in this judgment, e.g. \"known sources of income burden of proof\". Omit to read the text and the citation map." },
            },
            required: ["tid"],
          },
          run: async (args: Record<string, unknown>) => {
            if (kanoon.remaining <= 0) return { error: "Judgment call limit for this answer reached. Answer with what you already have." };
            kanoon.remaining -= 1;
            const tid = String(args.tid ?? "").trim();
            if (!tid) return { error: "tid is required" };
            const q = String(args.query ?? "").trim();
            try {
              if (q.length >= 2) {
                const f = await getKanoonFragments(tid, q, kanoon.userId);
                return { tid, query: q, cached: f.cached, fragments: f.fragments.slice(0, 8), note: f.fragments.length ? undefined : "No paragraph matched; try other words or read the full text." };
              }
              const r = await getKanoonDocument(tid, kanoon.userId, { withCites: true });
              judgments.set(r.doc.tid, r.doc.title);
              const brief = (x: { tid: string; title: string; court: string | null; url: string }) => ({ tid: x.tid, title: x.title, court: x.court, url: x.url });
              return {
                tid,
                title: r.doc.title,
                court: r.doc.court,
                date: r.doc.date,
                url: r.doc.url,
                text: r.doc.text.slice(0, 14000),
                truncated: r.doc.text.length > 14000,
                cites: r.citations.citeList.slice(0, 5).map(brief),
                citedby: r.citations.citedbyList.slice(0, 5).map(brief),
              };
            } catch (e) {
              return { error: e instanceof Error ? e.message : "Judgment could not be read" };
            }
          },
        }];
}
