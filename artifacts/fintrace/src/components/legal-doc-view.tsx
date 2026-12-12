/**
 * On-screen copy of the PDF/Word export (api-server lib/legalRender.ts): an A4 sheet in Times,
 * same cause title, continuous paragraph numbering, lettered sub-lists, tables, verification,
 * place/date and signature block. Keep the two in step when either changes.
 */

type Block =
  | { type: "heading"; text: string }
  | { type: "para"; text: string }
  | { type: "list"; items: string[] }
  | { type: "table"; columns: string[]; rows: string[][]; numeric: number[]; boldRows: number[] };

export type LegalDocument = {
  kind: "pleading" | "letter" | "note";
  title: string;
  forum: string[];
  causeTitle: string[];
  submissionLine?: string;
  caseLine?: string;
  subject?: string;
  reference?: string;
  addressee?: string[];
  salutation?: string;
  body: Block[];
  verification?: string[];
  place: string;
  date: string;
  signature?: { name: string; lines: string[] };
  records?: { columns: string[]; rows: string[][] };
  note?: string;
};

const ALPHA = "abcdefghijklmnopqrstuvwxyz";
const letter = (i: number) => (i < 26 ? ALPHA[i]! : `${ALPHA[i % 26]!}${Math.floor(i / 26)}`);

function DocTable({ columns, rows, numeric, boldRows }: { columns: string[]; rows: string[][]; numeric: number[]; boldRows: number[] }) {
  return (
    <div className="my-3 overflow-x-auto">
      <table className="w-full border-collapse text-[11px] leading-snug">
        <thead>
          <tr className="bg-[#ececec]">
            {columns.map((c, i) => <th key={i} className="border-b border-[#8a8a8a] px-1.5 py-1 text-left font-bold">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className={boldRows.includes(ri) ? "font-bold" : undefined}>
              {r.map((cell, ci) => (
                <td key={ci} className={`border-b border-[#8a8a8a] px-1.5 py-1 align-top ${numeric.includes(ci) ? "text-right tabular-nums" : ""}`}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Head = ({ children }: { children: React.ReactNode }) => (
  <div className="mt-4 mb-2 text-[13px] font-bold uppercase underline underline-offset-2 break-after-avoid">{children}</div>
);

export function LegalDocView({ doc }: { doc: LegalDocument }) {
  // Number paragraphs exactly as the export does: enclosures keep their own 1., 2., … list.
  let n = 0;
  let enclosures = false;
  let encl = 0;
  const body = doc.body.map((b, i) => {
    if (b.type === "heading") {
      enclosures = /^enclosures?$/i.test(b.text);
      return <Head key={i}>{b.text}</Head>;
    }
    if (b.type === "para") {
      const label = enclosures ? `${++encl}.` : `${++n}.`;
      return enclosures ? (
        <div key={i} className="mb-1.5 flex gap-2 pl-7 text-justify"><span className="w-6 shrink-0">{label}</span><p className="min-w-0 flex-1">{b.text}</p></div>
      ) : (
        <div key={i} className="mb-2.5 flex gap-2 text-justify"><span className="w-6 shrink-0 font-bold">{label}</span><p className="min-w-0 flex-1">{b.text}</p></div>
      );
    }
    if (b.type === "list") {
      return (
        <div key={i} className="mb-2.5">
          {b.items.map((x, j) => (
            <div key={j} className="mb-1.5 flex gap-2 pl-7 text-justify">
              <span className="w-6 shrink-0">{enclosures ? `${++encl}.` : `(${letter(j)})`}</span>
              <p className="min-w-0 flex-1">{x}</p>
            </div>
          ))}
        </div>
      );
    }
    return <DocTable key={i} {...b} />;
  });
  const last = n;

  return (
    <div className="rounded-md bg-[#e9e9e6] p-2 sm:p-4" data-testid="legal-doc-view">
      <article
        className="mx-auto w-full max-w-[794px] bg-white text-black shadow-md px-6 py-8 sm:px-[72px] sm:py-[60px] text-[14px] leading-[1.6]"
        style={{ fontFamily: '"Times New Roman", Times, "Liberation Serif", serif' }}
      >
        {/* Cause title block */}
        <div className="text-center tracking-[0.02em]">
          {doc.forum.map((l, i) => <div key={i} className="font-bold underline underline-offset-2 text-[15px]">{l}</div>)}
          {!!doc.forum.length && <div className="h-3" />}
          <div className="font-bold underline underline-offset-2 text-[15px]">{doc.title}</div>
          <div className="h-3" />
          {!!doc.causeTitle.length && (
            <div className="mb-2">
              <div className="font-bold text-[13px]">{doc.causeTitle[0]}</div>
              {doc.causeTitle.slice(1).map((l, i) => <div key={i}>{l}</div>)}
            </div>
          )}
          {doc.submissionLine && <div className="italic text-[13px]">{doc.submissionLine}</div>}
          {doc.caseLine && <div className="text-[13px]">{doc.caseLine}</div>}
          {doc.reference && <div className="text-[12.5px]">Ref: {doc.reference}</div>}
        </div>
        <div className="mt-3 mb-4 border-t-[1.5px] border-black pt-[2px]"><div className="border-t border-black" /></div>

        {doc.subject && <p className="mb-3 font-bold underline underline-offset-2">Subject: {doc.subject}</p>}
        {!!doc.addressee?.length && <div className="mb-3 text-[13px]">{doc.addressee.map((l, i) => <div key={i}>{l}</div>)}</div>}
        {doc.salutation && <p className="mb-3">{doc.salutation}</p>}

        {body}

        {doc.records && (
          <>
            <Head>Records relied upon</Head>
            <DocTable columns={doc.records.columns} rows={doc.records.rows} numeric={[]} boldRows={[]} />
          </>
        )}

        {!!doc.verification?.length && (
          <>
            <Head>Verification</Head>
            {doc.verification.map((v, i) => <p key={i} className="mb-2 text-justify">{v.replace("{{LAST}}", String(last))}</p>)}
          </>
        )}

        {doc.signature && (
          <>
            <div className="mt-6 text-[13px]">
              <div>Place: {doc.place}</div>
              <div>Date: {doc.date}</div>
            </div>
            <div className="mt-6 text-right text-[13px]">
              <div>Yours faithfully,</div>
              <div className="h-10" />
              <div className="font-bold">{doc.signature.name}</div>
              {doc.signature.lines.map((l, i) => <div key={i}>{l}</div>)}
            </div>
          </>
        )}
        {doc.note && <p className="mt-6 text-justify text-[10.5px] italic text-[#555]">{doc.note}</p>}
      </article>
    </div>
  );
}
