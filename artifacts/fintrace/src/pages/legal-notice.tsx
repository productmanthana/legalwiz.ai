import { useEffect, type ReactNode } from "react";
import { PublicPage } from "@/components/public-layout";
import { useSeo } from "@/lib/seo";
import { GRIEVANCE_OFFICER, LEGAL_UPDATED } from "@/lib/legal-contact";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 border-t pt-8 mt-8 first:border-0 first:pt-0 first:mt-0">
      <h2 className="text-2xl font-medium">{title}</h2>
      <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-foreground/85 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1.5">{children}</div>
    </section>
  );
}

const toc = [
  ["disclaimer", "Disclaimer"],
  ["terms", "Terms of use"],
  ["community", "Podcast & comment rules"],
  ["privacy", "Privacy notice"],
  ["grievance", "Grievance Officer"],
] as const;

export default function LegalNoticePage() {
  useSeo({ title: "Disclaimer, terms & privacy", description: "janatakanoon.ai is a legal information and case-management platform. Read the disclaimer, terms of use, comment rules, privacy notice and Grievance Officer details." });
  const g = GRIEVANCE_OFFICER;
  // Links like /terms#privacy from other pages: scroll to that part once it is drawn.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView(), 50);
  }, []);
  return (
    <PublicPage>
      <div className="max-w-6xl mx-auto px-6 pt-12 pb-20 grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-10">
        <nav className="hidden lg:block sticky top-20 self-start text-sm space-y-1.5" aria-label="On this page">
          {toc.map(([id, l]) => <a key={id} href={`#${id}`} className="block text-muted-foreground hover:text-foreground">{l}</a>)}
        </nav>
        <article className="max-w-3xl" data-testid="page-legal-notice">
          <div className="text-[11px] font-semibold tracking-[0.18em] text-sidebar-primary uppercase">Legal</div>
          <h1 className="text-4xl font-medium mt-2">Disclaimer, terms &amp; privacy</h1>
          <p className="text-sm text-muted-foreground mt-2">Last updated {LEGAL_UPDATED}.</p>

          <div className="mt-8">
            <Section id="disclaimer" title="Disclaimer">
              <p><strong>For information only.</strong> janatakanoon.ai is a technology platform for legal research, record-keeping and case organisation. Everything on it — judgment summaries, AI answers, drafts, podcasts and articles — is general information and education. It is <strong>not legal advice</strong> and is not a substitute for advice from an advocate who has examined your facts.</p>
              <p><strong>No solicitation or advertisement.</strong> The Bar Council of India Rules (Part VI, Chapter II, Rule 36) do not permit advocates to solicit work or advertise. Nothing on this website is intended to solicit work or advertise any advocate or firm. Visitors come here of their own accord, and any information obtained is used at the visitor's own choice and risk.</p>
              <p><strong>No advocate–client relationship.</strong> Using this website, the AI assistant, sending a message or commenting does not create an advocate–client relationship with janatakanoon.ai, its founders, podcast guests or any advocate.</p>
              <p><strong>AI can be wrong.</strong> AI answers and summaries can contain mistakes. Every judgment named by the AI is checked against the source where possible and marked when it could not be confirmed. Always read the official judgment or order from the court's own website before relying on it in any proceeding.</p>
              <p><strong>Judgments and court records.</strong> Judgments and orders are reproduced for information under Section 52(1)(q) of the Copyright Act, 1957. Copies, headnotes and summaries here are not certified copies. Case data shown from public court sources may be incomplete or delayed.</p>
              <p><strong>No comment on pending matters.</strong> Discussion of judgments and the law on this platform is academic and in good faith. Nothing here is meant to comment on the merits of any pending case, to prejudice any proceeding, or to lower the authority of any court or judge.</p>
              <p><strong>Figures and reports.</strong> Financial schedules and reports produced here are working papers prepared from the records you upload. The app never decides guilt, innocence or legal validity; those decisions belong to the competent authority and court.</p>
            </Section>

            <Section id="terms" title="Terms of use">
              <p>By using janatakanoon.ai you agree to these terms. If you do not agree, please do not use the website.</p>
              <ol>
                <li><strong>Age.</strong> You must be 18 years or older to create an account or comment. We do not knowingly collect personal data of children.</li>
                <li><strong>Your account.</strong> Keep your password secret. You are responsible for activity on your account. Tell us at once if you think someone else has used it.</li>
                <li><strong>Your content.</strong> You must have the right to upload the documents and data you add (for example, your own or your client's records). You remain responsible for them and for any consent needed from the people named in them.</li>
                <li><strong>Prohibited content.</strong> You must not upload, post or share anything that: belongs to someone else without permission; is obscene, defamatory, harassing or invades another person's privacy; is harmful to children; infringes a patent, trademark or copyright; deceives or misleads about its origin or knowingly spreads false information; impersonates another person; threatens the unity, integrity, defence, security or sovereignty of India, friendly relations with other countries or public order; contains viruses or malicious code; or breaks any law in force (Information Technology Rules, 2021, rule 3(1)(b)).</li>
                <li><strong>Protected identities.</strong> Do not disclose the name or any detail that could identify a victim of rape or a sexual offence (Bharatiya Nyaya Sanhita, 2023, Section 72), a child victim under the POCSO Act, 2012 (Section 23), or a child in conflict with law or in need of care (Juvenile Justice Act, 2015, Section 74).</li>
                <li><strong>Courts and judges.</strong> Fair criticism of a judgment is allowed. Do not post anything that scandalises or lowers the authority of a court, attributes motives to judges, or may interfere with a pending case (Contempt of Courts Act, 1971).</li>
                <li><strong>Removal.</strong> We may remove content or suspend accounts that break these terms or the law, and we act on valid court orders and government directions within the time the law requires.</li>
                <li><strong>No warranty.</strong> The service is provided "as is". We work to keep it accurate and available but do not guarantee that it is error-free or uninterrupted. To the extent the law allows, we are not liable for any loss arising from reliance on information on this website.</li>
                <li><strong>Governing law.</strong> These terms are governed by the laws of India, and courts at Bengaluru, Karnataka have jurisdiction.</li>
              </ol>
            </Section>

            <Section id="community" title="Podcast & comment rules">
              <p>Podcast episodes are conversations for legal awareness and education. <strong>Views expressed are those of the speakers and guests</strong>, not of janatakanoon.ai, and are not legal advice. Episodes do not promote any advocate's practice.</p>
              <p>Anyone may comment with just a name. Comments appear at once and are moderated afterwards. Please:</p>
              <ul>
                <li>be respectful — no abuse, threats or personal attacks on anyone, including judges, advocates, parties or officers;</li>
                <li>never name or hint at the identity of victims of sexual offences or of children involved in cases;</li>
                <li>not discuss a pending case in a way that could prejudice it, and not post anyone's phone number, address or documents;</li>
                <li>not advertise, solicit clients or post spam links.</li>
              </ul>
              <p>We remove comments that break these rules. To report a comment or episode, write to the Grievance Officer below with the link.</p>
            </Section>

            <Section id="privacy" title="Privacy notice">
              <p>This notice explains, under the Digital Personal Data Protection Act, 2023, what personal data we collect and why.</p>
              <ul>
                <li><strong>Account data:</strong> name, email, mobile number, firm, role, city and bar enrolment number (if given) — to create and run your account.</li>
                <li><strong>Case data you upload:</strong> documents, statements and records — only to provide the service to you and the people you share a case with. We do not sell it or use it for advertising.</li>
                <li><strong>AI processing:</strong> when you use AI features, the relevant text or page image is sent to our AI providers (OpenAI and Google Gemini) only to produce that answer. These providers may process it on servers outside India.</li>
                <li><strong>Signed declaration:</strong> the name you type, your email, the date and time, your IP address and browser — kept with the signed copy as a record of your electronic signature.</li>
                <li><strong>Security data:</strong> device type, a shortened IP address and sign-in attempts — to protect your account and show you your signed-in devices.</li>
                <li><strong>Podcast visitors:</strong> the name you give with a comment, and an anonymous browser cookie with a scrambled (hashed) IP address — to count likes once and to stop spam.</li>
              </ul>
              <p><strong>Your rights:</strong> you may ask to see a summary of your data, correct it, or have your account and data erased, and you may withdraw consent at any time (withdrawal does not affect what was done before it). You may also nominate a person to act for you in case of death or incapacity. Write to the Grievance Officer to use these rights. If you are not satisfied with our reply, you may complain to the Data Protection Board of India.</p>
              <p>Data is kept while your account is active and deleted when you ask, except where the law requires us to keep it (for example, audit records). See <a href="/security" className="underline">Security</a> for how it is protected.</p>
            </Section>

            <Section id="grievance" title="Grievance Officer">
              <p>Under the Information Technology Rules, 2021 (rule 3(2)) and the Digital Personal Data Protection Act, 2023, complaints about content on this website, your personal data or these terms can be sent to:</p>
              <div className="rounded-xl border bg-card p-5" data-testid="card-grievance-officer">
                <div className="font-medium">{g.name}</div>
                <div className="text-sm text-muted-foreground">Grievance Officer, janatakanoon.ai · Bengaluru, Karnataka</div>
                {g.email && <a href={`mailto:${g.email}`} className="text-sm text-primary underline mt-1 inline-block" data-testid="link-grievance-email">{g.email}</a>}
              </div>
              <ul>
                <li>We acknowledge a complaint within <strong>24 hours</strong> and resolve it within <strong>7 days</strong>.</li>
                <li>Requests to remove content that breaks rule 3(1)(b) are acted on within <strong>36 hours</strong>; intimate images or impersonation within <strong>2 hours</strong>.</li>
                <li>If you are not satisfied, you may appeal to the Grievance Appellate Committee within 30 days.</li>
              </ul>
            </Section>
          </div>
        </article>
      </div>
    </PublicPage>
  );
}
