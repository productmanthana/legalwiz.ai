/**
 * Everyday ways people ask for each paper in the document library, so a request typed in plain
 * words ("my son was arrested, need bail", "cheque bounced, send notice", "u/s 438 crpc") finds
 * the right document without the user opening the picker.
 *
 * Phrases are written in the normalised form produced by `normaliseRequest` (lower case, no
 * punctuation, "u/s" → "section"). Section references tied to an Act are also normalised into
 * tokens: "section 438 of CrPC", "438 Cr.P.C.", "CrPC 438" all become `sec438crpc`; "Order XXXIX
 * Rule 1" becomes `o39r1`. A bare "section 9" is weak on its own because it means different
 * things in different Acts.
 *
 * Hindi / Kannada words in Roman letters (jamanat, talaq, vasiyat, kharcha) are included because
 * many users type them that way.
 */
export const DRAFT_SYNONYMS: Record<string, string[]> = {
  // ───────── Civil ─────────
  plaint: ["original suit", "o s petition", "file a case in civil court", "civil case against", "sue him", "sue her", "sue them", "sue the", "filing a suit", "money suit plaint", "civil claim", "dava", "dawa", "o7r1", "suit plaint", "plaint draft", "plaint format", "civil plaint"],
  "written-statement": ["ws in the suit", "reply to the plaint", "reply to plaint", "defence statement", "counter to the suit", "o8r1", "o8", "written statement in suit", "reply in civil suit", "summons in civil suit reply", "jawab dava", "jawabdava", "defend the suit"],
  "temporary-injunction": ["stay order", "status quo", "stop construction", "stop him from", "stop them from", "restrain from", "restraining order", "interim stay", "o39r1", "o39r2", "o39", "ia for injunction", "injunction petition", "ad interim injunction", "stay the construction", "stay application in suit"],
  "attachment-before-judgment": ["o38r5", "attach his property", "attach the property before decree", "defendant selling property to defeat decree", "security before judgment", "furnish security"],
  amendment: ["o6r17", "amend the written statement", "amendment of pleadings", "amendment petition", "add a party", "change the plaint", "correct the plaint", "amend pleadings", "implead"],
  "condonation-delay": ["delay condonation", "condone delay", "late filing", "filed late", "delay of days", "sec5lim", "section 5 limitation", "limitation delay application", "excuse the delay", "time barred appeal delay"],
  "set-aside-exparte": ["ex parte order", "exparte decree", "exparte order", "set aside exparte", "o9r13", "o9r7", "decree passed in my absence", "case decided without me", "absent on hearing date decree", "restore the suit", "restoration of suit", "o9r9", "dismissed for default", "restoration application"],
  "execution-petition": ["execute the decree", "enforce the decree", "decree not complied", "o21", "ep petition", "execution of decree", "execution case", "recover decree amount"],
  "written-arguments": ["written argument", "argument note", "brief note of arguments", "notes of arguments", "final arguments", "argument notes", "submissions note", "short synopsis", "propositions of law", "list of dates and synopsis"],
  "evidence-affidavit": ["chief affidavit", "affidavit evidence", "examination in chief affidavit", "o18r4", "pw1 affidavit", "proof affidavit", "evidence by affidavit", "witness affidavit"],
  caveat: ["sec148acpc", "caveat application", "file caveat", "lodge a caveat", "caveat in high court", "caveat before appeal"],
  "specific-performance-suit": ["seller refusing to register", "refusing to execute sale deed", "enforce sale agreement", "agreement holder suit", "sec10sra", "specific relief act suit", "seller backing out", "execute the sale deed suit"],
  "permanent-injunction-suit": ["perpetual injunction", "bare injunction suit", "suit for permanent injunction", "interfering with my possession", "trespass suit", "neighbour encroaching", "encroachment suit", "sec38sra"],
  "partition-suit": ["partition case", "share in ancestral property", "share in family property", "divide the property", "joint family property share", "coparcenary share", "batwara", "bhaag", "property division suit", "daughters share"],
  "recovery-suit": ["recover money", "recovery of dues", "money recovery suit", "suit for recovery", "loan not repaid suit", "hand loan recovery", "o37", "summary suit o37", "o37 suit", "unpaid bills suit", "recover my money"],
  "declaration-suit": ["sec34sra", "declare sale deed void", "declaration of title", "declare as owner", "null and void declaration", "cancellation of sale deed", "cancel the sale deed", "sec31sra", "cancellation of instrument", "declare the will void"],
  "commercial-suit": ["commercial court suit", "commercial case", "commercial courts act", "pre institution mediation", "sec12acca", "business dispute suit", "trade dispute suit"],

  // ───────── Criminal ─────────
  bail: ["bail", "jamanat", "zamanat", "bail plea", "bail for my", "get bail", "release on bail", "regular bail application", "sec437crpc", "sec439crpc", "sec480bnss", "sec483bnss", "son arrested", "husband arrested", "client arrested", "was arrested", "got arrested", "in judicial custody", "in jail", "release from jail", "custody release", "bail in sessions court", "bail in high court", "bail before magistrate", "interim bail", "medical bail"],
  "anticipatory-bail": ["anticipatory", "ab application", "advance bail", "pre arrest", "fear of arrest", "apprehend arrest", "apprehension of arrest", "may be arrested", "might be arrested", "will be arrested", "police may arrest", "before police arrest", "protection from arrest", "sec438crpc", "sec482bnss", "agrim jamanat", "transit anticipatory bail", "no coercive action"],
  "default-bail": ["sec167crpc", "sec187bnss", "chargesheet not filed", "charge sheet not filed", "charge sheet not filed in 60 days", "charge sheet not filed in 90 days", "90 days custody", "compulsive bail", "indefeasible right to bail"],
  discharge: ["discharge petition", "discharge plea", "seek discharge", "drop the charges", "no case to frame charge", "sec227crpc", "sec239crpc", "sec250bnss", "sec262bnss", "discharge from case", "before framing of charge"],
  "criminal-appeal": ["appeal against conviction order", "convicted appeal", "appeal from conviction", "sec374crpc", "sec415bnss", "appeal against acquittal", "sec378crpc", "sec419bnss", "suspension of sentence", "sec389crpc", "sec430bnss", "sentence appeal", "appeal to sessions court"],
  "criminal-revision": ["revision against order", "sec397crpc", "sec401crpc", "sec438bnss", "sec442bnss", "revision before sessions", "criminal revision petition", "crl rp", "challenge magistrate order"],
  quashing: ["quash fir", "quash the case", "quash the chargesheet", "quash the complaint", "quash petition", "quashing petition", "false fir", "false case", "fake fir", "cancel the fir", "fir cancellation", "sec482crpc", "sec528bnss", "inherent powers petition", "crl p", "quash proceedings", "quash summons"],
  "private-complaint": ["sec200crpc", "sec223bnss", "complaint to magistrate", "complaint in court", "court complaint", "complaint case", "police not acting file complaint in court", "criminal complaint before court", "pcr", "private complaint case"],
  "police-complaint": ["fir", "lodge fir", "file fir", "register fir", "lodge a complaint", "police station complaint", "complaint to sho", "complaint to the commissioner", "complaint to sp", "police refuse fir", "police not registering", "sec154crpc", "sec173bnss", "sec156crpc", "sec175bnss", "zero fir", "e fir", "cyber complaint", "online fraud complaint", "cheating complaint", "theft complaint"],
  "protest-petition": ["protest against closure", "closure report objection", "objection to b report", "c report", "objection to final report", "police closed the case", "case closed by police", "untraced report", "refer report"],
  "nbw-recall": ["warrant recall", "warrant cancellation", "cancel nbw", "recall nbw", "non bailable warrant issued", "warrant issued against me", "arrest warrant", "bailable warrant", "proclamation", "proclaimed offender", "sec70crpc", "sec72bnss"],
  "property-return": ["release of vehicle", "vehicle release", "superdari", "supurdnama", "interim custody of vehicle", "release seized", "seized vehicle", "seized mobile", "seized gold", "seized cash", "return seized", "sec451crpc", "sec457crpc", "sec497bnss", "sec503bnss", "release of property"],
  "exemption-appearance": ["personal appearance exemption", "exempt from appearing", "cannot attend court", "unable to appear", "absence application", "leave application court", "sec205crpc", "sec317crpc", "sec228bnss", "sec355bnss", "dispense with appearance", "permanent exemption"],
  "victim-compensation": ["compensation for victim", "sec357crpc", "sec357acrpc", "sec395bnss", "sec396bnss", "victim compensation scheme", "dlsa compensation"],
  compounding: ["compromise application", "compromise petition", "compound the offence", "settle the criminal case", "raazinama", "razinama", "rajinama", "settled with complainant", "sec320crpc", "sec359bnss", "joint compromise memo"],
  "plea-bargaining": ["sec265acrpc", "sec289bnss", "plead guilty for lesser sentence", "chapter xxi a", "mutually satisfactory disposition"],

  // ───────── Writ & constitutional ─────────
  "writ-226": ["writ", "wp", "writ in high court", "high court writ", "fundamental right violation", "art 226", "art226", "prohibition writ", "illegal detention", "missing person habeas", "government not acting writ", "writ of mandamus", "writ of certiorari", "challenge government order", "challenge the go"],
  "writ-appeal": ["intra court appeal", "appeal against single judge", "single judge order appeal", "division bench appeal", "lpa"],
  slp: ["special leave", "supreme court petition", "appeal to supreme court", "challenge high court order in supreme court", "art 136", "sc slp", "slp civil", "slp criminal"],
  "review-petition": ["review of judgment", "review the order", "error apparent on the face", "o47r1", "sec114cpc", "review in high court", "review in supreme court"],
  pil: ["public interest", "pil petition", "public cause petition", "environment petition", "pollution petition", "pil in high court", "pil in supreme court"],
  contempt: ["contempt application", "civil contempt", "disobedience of court order", "order not followed", "not complying with court order", "court order violated", "contempt of courts act"],

  // ───────── Family & matrimonial ─────────
  "divorce-petition": ["divorce", "talaq", "talak", "khula", "separation from wife", "separation from husband", "cruelty divorce", "desertion divorce", "sec13hma", "contested divorce", "divorce case", "want divorce", "file for divorce", "end the marriage", "annulment", "nullity of marriage", "judicial separation", "sec10hma", "sec12hma", "dissolution of muslim marriage"],
  "mutual-consent-divorce": ["we both want divorce", "both us want divorce", "both agreed divorce", "mutually agreed divorce", "mutually separate", "mutual divorce", "mcd", "13 b", "sec13bhma", "both want divorce", "agreed divorce", "consent divorce", "first motion", "second motion", "mutual consent petition"],
  "restitution-conjugal": ["rcr", "sec9hma", "wife left home", "wife not returning", "husband not returning", "bring wife back", "bring back my wife", "return to matrimonial home", "come back to matrimonial home"],
  "maintenance-petition": ["maintenance", "kharcha", "kharcha pani", "guzara bhatta", "gujara bhatta", "jeevanamsha", "monthly maintenance", "wife maintenance", "child maintenance", "parents maintenance", "sec125crpc", "sec144bnss", "sec24hma", "sec25hma", "permanent alimony", "senior citizens maintenance", "maintenance for wife", "maintenance for child", "maintenance for parents", "interim maintenance application"],
  "custody-petition": ["custody", "custody of child", "custody of my son", "custody of my daughter", "guardian and wards act", "guardianship petition", "sec25gwa", "visitation", "meet my child", "access to child", "interim custody"],
  "dv-act": ["dv case", "dv complaint", "pwdva", "domestic violence act", "dowry harassment", "husband beating", "in laws harassment", "residence order", "monetary relief dv", "sec12dv", "sec498aipc", "sec85bns", "498a", "protection officer"],
  "succession-certificate": ["succession", "legal heir certificate", "claim deceased bank deposits", "deceased father's bank account", "deceased father s bank account", "shares of deceased", "fd of deceased", "sec372isa"],
  probate: ["probate petition", "letter of administration", "probate of will", "executor petition", "grant of probate"],
  will: ["my will", "a will", "last will", "will deed", "will document", "vasiyat", "wasiyat", "vasiyatnama", "wasiyatnama", "testament", "bequeath", "write will", "make a will", "make my will", "draft will", "will for my property", "uyil", "maranapatra"],

  // ───────── Consumer ─────────
  "consumer-complaint": ["consumer case", "consumer court", "consumer commission", "district commission", "defective product", "service deficiency", "unfair trade practice", "builder delay complaint", "insurance claim rejected", "refund not given", "online shopping complaint", "bank deficiency complaint", "sec35cpa", "consumer protection act complaint", "flat possession delay", "medical negligence complaint"],
  "consumer-appeal": ["appeal to state commission", "appeal to national commission", "sec41cpa", "sec51cpa", "ncdrc appeal", "scdrc appeal", "consumer order appeal"],

  // ───────── Commercial & arbitration ─────────
  "arbitration-s9": ["sec9arb", "interim measure before arbitration", "interim protection arbitration", "injunction before arbitration"],
  "arbitration-s11": ["sec11arb", "appoint arbitrator", "appoint an arbitrator", "arbitrator not appointed", "invoke arbitration", "arbitration clause", "notice invoking arbitration", "sec21arb", "arbitration notice"],
  "arbitration-s34": ["sec34arb", "challenge arbitral award", "set aside the award", "setting aside award", "objection to award", "award challenge", "sec37arb", "arbitration appeal", "enforce award", "sec36arb"],

  // ───────── Recovery & banking ─────────
  "cheque-bounce-complaint": ["cheque bounced", "cheque bounce case", "cheque dishonour", "cheque return", "cheque returned", "check bounce", "check bounced", "bounced cheque", "insufficient funds cheque", "funds insufficient", "sec138ni", "sec142ni", "ni act complaint", "138 complaint", "138 case", "stop payment cheque"],
  "section-138-reply": ["received cheque bounce notice", "got cheque bounce notice", "cheque bounce notice reply", "reply cheque bounce notice", "notice received cheque bounce", "reply to cheque bounce notice", "reply to legal notice cheque", "received cheque bounce notice", "got 138 notice", "cheque notice received", "reply 138 notice", "security cheque misused"],
  "drt-oa": ["debts recovery tribunal", "sec19rdb", "oa in drt", "bank filed against me", "bank loan recovery case", "recovery of debts act"],
  "sarfaesi-s17": ["sec13sarfaesi", "sec17sarfaesi", "sec13 2 notice", "sec13 4 notice", "bank auction", "auction notice", "bank taking possession", "symbolic possession", "securitisation application", "securitization application", "stop the auction", "challenge auction"],

  // ───────── Service & administrative ─────────
  "show-cause-reply": ["show cause", "scn", "reply to show cause notice", "explanation to notice", "explanation letter", "charge memo reply", "reply to charge sheet departmental", "reply to memo", "answer the notice", "respond to notice", "response to notice", "reply notice", "notice reply", "lokayukta notice reply"],
  "departmental-appeal": ["appeal to appellate authority", "punishment order appeal", "dismissal appeal", "suspension appeal", "appeal against suspension", "appeal against dismissal", "appeal against removal", "kcs cca", "ccs cca", "disciplinary appeal", "appeal against penalty"],
  "cat-application": ["cat", "kat", "karnataka administrative tribunal", "central administrative tribunal", "sec19atact", "service matter tribunal", "promotion denied", "seniority dispute", "transfer challenge", "pension denied", "salary not paid government"],
  "rti-application": ["rti request", "rti query", "information under rti", "sec6rti", "pio application", "public information officer", "get information from government office", "file rti", "rti letter"],
  "rti-first-appeal": ["rti not replied", "rti reply not received", "incomplete rti reply", "first appellate authority", "sec19rti", "rti second appeal", "second appeal rti", "information commission appeal"],
  "legal-notice": ["lawyer notice", "advocate notice", "notice to tenant", "notice to builder", "notice to employer", "notice for recovery", "notice for payment", "notice demanding", "send legal notice", "serve notice", "issue notice", "notice before suit", "sec80cpc", "notice to government", "termination notice", "notice for defamation", "eviction notice", "vacate notice", "quit notice", "notice to vacate", "cease and desist", "sec106tpa", "money demand notice"],
  representation: ["request letter to government", "letter to collector", "letter to commissioner", "petition to minister", "complaint letter to department", "appeal letter to government", "grievance letter", "request to the authority"],

  // ───────── Tax ─────────
  "income-tax-appeal": ["cit appeals", "cit a", "commissioner appeals", "appeal against assessment", "appeal against assessment order", "sec246aitact", "sec250itact", "form 35", "faceless appeal", "nfac appeal", "appeal against 143 3 order", "appeal against 147 order", "tax appeal"],
  "itat-appeal": ["appeal to itat", "sec253itact", "form 36", "second appeal income tax", "tribunal income tax appeal"],
  "stay-application": ["stay of tax demand", "stay of income tax demand", "sec220itact", "demand stay", "stop recovery of tax", "20 percent payment stay", "stay petition", "stay of demand pending appeal"],
  "gst-reply": ["gst notice", "gst notice reply", "reply to gst notice", "drc 01", "drc01", "asmt 10", "asmt10", "sec73gst", "sec74gst", "gst demand", "gst scn reply", "input tax credit notice", "itc mismatch notice", "gst registration cancellation reply", "reply to gst show cause notice"],
  rectification: ["sec154itact", "rectification application", "rectification of mistake", "correct the assessment order", "mistake in order", "arithmetical error", "sec161gst"],

  // ───────── Motor accident ─────────
  "mact-claim": ["accident death", "death in accident", "accident injury", "road accident", "vehicle accident", "bike accident", "car accident", "lorry accident", "bus accident", "accident claim compensation", "accident claim petition", "road accident claim", "accident compensation", "motor accident compensation", "sec166mv", "sec163amv", "death in accident claim", "injury in accident claim", "hit and run claim", "accident case compensation", "tribunal claim accident"],
  "mact-written-statement": ["insurance company written statement", "insurer written statement", "ws for insurance company", "defence of insurer", "mact objection", "reply to claim petition"],

  // ───────── Labour ─────────
  "labour-claim": ["labour case", "labour court", "terminated from job", "illegal termination", "dismissed from service company", "retrenchment", "reinstatement claim", "back wages", "unpaid salary claim", "salary not paid", "sec33cida", "sec2aida", "id act", "conciliation officer", "industrial dispute act"],
  "gratuity-application": ["gratuity", "gratuity not paid", "form n gratuity", "controlling authority gratuity", "payment of gratuity act"],

  // ───────── Land, rent & revenue ─────────
  "eviction-petition": ["evict tenant", "eviction of tenant", "tenant not vacating", "tenant not paying rent", "rent arrears", "vacate the premises", "get my house vacated", "landlord petition", "karnataka rent act", "rent controller", "eviction case", "khali karvana"],
  "mutation-application": ["khata", "khata change", "khata transfer application", "e khata", "rtc change", "pahani", "mutation entry", "name in revenue records", "change name in land records", "patta transfer", "jamabandi", "dakhil kharij", "namantaran", "transfer of khata"],
  "la-reference": ["land acquisition", "acquisition compensation", "more compensation for land", "enhance compensation", "sec18la", "sec64rfctlarr", "reference to civil court land", "acquired land compensation"],

  // ───────── Intellectual property ─────────
  "trademark-suit": ["trademark", "trade mark", "brand name copied", "logo copied", "deceptively similar mark", "passing off suit", "trademark violation", "infringement of mark"],
  "copyright-suit": ["copyright", "copied my content", "copied my book", "copied my song", "copied my software", "copyright violation", "piracy"],

  // ───────── Conveyancing & agreements ─────────
  "sale-deed": ["sale deed draft", "deed of sale", "property sale document", "registered sale deed", "kraya patra", "bainama", "bechnama", "sale of flat", "sale of plot", "sale of house", "absolute sale deed", "gift deed", "settlement deed", "release deed", "relinquishment deed", "hakk sod", "dana patra"],
  "agreement-to-sell": ["sale agreement", "advance agreement", "token agreement", "agreement of sale", "ats", "bayana", "bayana agreement", "earnest money agreement", "mou for sale of property"],
  "lease-deed": ["rental agreement", "rent deed", "house rent agreement", "shop rent agreement", "leave and licence", "leave and license agreement", "11 months agreement", "tenancy deed", "kirayanama", "kiraya nama", "lease for shop", "commercial lease"],
  "power-of-attorney": ["gpa", "spa", "mukhtarnama", "mukhtiyarnama", "attorney deed", "authorisation deed", "authorization letter", "authority letter", "nri power of attorney"],
  affidavit: ["self declaration", "declaration affidavit", "name change affidavit", "address affidavit", "date of birth affidavit", "income affidavit", "notary affidavit", "general affidavit", "shapath patra", "halafnama", "hallafnama", "sworn affidavit"],
  "indemnity-bond": ["indemnity bond", "bond of indemnity", "surety bond", "undertaking bond", "personal bond", "security bond"],
  "partnership-deed": ["partnership", "llp agreement", "business partnership document", "partners agreement", "deed of partnership", "retirement deed partner", "reconstitution deed"],
  "loan-agreement": ["loan document", "hand loan agreement", "loan agreement between friends", "pro note", "pronote", "money lending agreement", "debt agreement", "repayment agreement", "loan memorandum"],

  // ───────── Practice papers ─────────
  "case-paper": ["paper book", "paperbook", "case compilation", "index of documents", "case brief file", "compilation for hearing", "convenience compilation"],
  vakalatnama: ["vakalath", "vakalatnamah", "vakalat nama", "authority to advocate", "engage advocate document", "vakalatnama format"],
  "memo-of-appearance": ["appearance memo", "memo of appearance", "memo for appearance", "enter appearance"],
  "list-of-documents": ["document list", "annexure list", "list of annexures", "index of annexures", "documents list for filing", "o7r14", "o8r1a"],
};
