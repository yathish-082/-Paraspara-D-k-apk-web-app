/**
 * Exam catalogue: papers, official patterns, topic filters and syllabus weights.
 *
 * IMPORTANT: pattern numbers (question count, duration, negative marking) are
 * indicative and must be re-checked against the latest official notification
 * before an exam goes live. Every row carries a `verify` note in the UI.
 */

export type PaperDef = {
  id: string;
  name: string;
  size: number; // official question count
  durationMin: number;
  negative: number; // marks deducted per wrong answer
  pools: string[]; // PYQ/practice pools that feed this paper
  sections?: string[];
  qualifier?: boolean;
};

export type ExamDef = {
  id: string;
  name: string;
  short: string;
  family: string;
  body: string;
  subjects: string[];
  papers: PaperDef[];
  state?: string;
};

const S = {
  POLITY: "Polity & Governance",
  HISTORY: "History",
  GEO: "Geography",
  ECONOMY: "Economy",
  ENV: "Environment & Ecology",
  SCI: "Science & Technology",
  IR: "International Relations",
  CA: "Current Affairs",
  CSAT_C: "Comprehension",
  CSAT_R: "Reasoning",
  CSAT_DI: "Data Interpretation",
  CSAT_N: "Basic Numeracy",
  STATE: "State Specific",
  QUANT: "Quantitative Aptitude",
  REASON: "Reasoning",
  ENG: "English",
  GA: "General Awareness",
  MATH: "Mathematics",
  GK: "General Knowledge",
  GI: "General Intelligence",
};

const UPSC_SUBJECTS = [S.POLITY, S.HISTORY, S.GEO, S.ECONOMY, S.ENV, S.SCI, S.IR, S.CA];
const CSAT_SUBJECTS = [S.CSAT_C, S.CSAT_R, S.CSAT_DI, S.CSAT_N];
const STATE_SUBJECTS = [S.POLITY, S.HISTORY, S.GEO, S.ECONOMY, S.ENV, S.SCI, S.STATE, S.CA];
const SSC_SUBJECTS = [S.QUANT, S.REASON, S.ENG, S.GA];
const RRB_SUBJECTS = [S.MATH, S.GI, S.GA];
const DEF_SUBJECTS = [S.MATH, S.ENG, S.GK];

const p = (id: string, name: string, size: number, durationMin: number, negative: number, pools: string[]): PaperDef => ({
  id, name, size, durationMin, negative, pools,
});

export const EXAMS: ExamDef[] = [
  {
    id: "upsc-cse",
    name: "UPSC Civil Services (Prelims)",
    short: "UPSC CSE",
    family: "UPSC",
    body: "Union Public Service Commission",
    subjects: [...UPSC_SUBJECTS, ...CSAT_SUBJECTS],
    papers: [
      p("gs1", "GS Paper 1", 100, 120, 1 / 3, ["upsc-gs1"]),
      p("csat", "CSAT Paper 2", 80, 120, 1 / 3, ["upsc-csat"]),
    ],
  },
  {
    id: "appsc-g1",
    name: "APPSC Group 1 (Prelims)",
    short: "APPSC G1",
    family: "State PSC",
    body: "Andhra Pradesh Public Service Commission",
    state: "Andhra Pradesh",
    subjects: STATE_SUBJECTS,
    papers: [p("gs", "General Studies", 120, 120, 1 / 3, ["state-psc-gk", "appsc-ap"])],
  },
  {
    id: "appsc-g2",
    name: "APPSC Group 2 (Prelims)",
    short: "APPSC G2",
    family: "State PSC",
    body: "Andhra Pradesh Public Service Commission",
    state: "Andhra Pradesh",
    subjects: STATE_SUBJECTS,
    papers: [p("gs", "General Studies & Mental Ability", 150, 150, 1 / 3, ["state-psc-gk", "appsc-ap", "upsc-csat"])],
  },
  {
    id: "appsc-g3",
    name: "APPSC Group 3",
    short: "APPSC G3",
    family: "State PSC",
    body: "Andhra Pradesh Public Service Commission",
    state: "Andhra Pradesh",
    subjects: STATE_SUBJECTS,
    papers: [p("gs", "General Studies", 150, 150, 1 / 3, ["state-psc-gk", "appsc-ap"])],
  },
  {
    id: "tgpsc-g2",
    name: "TGPSC Group 2",
    short: "TGPSC G2",
    family: "State PSC",
    body: "Telangana Public Service Commission",
    state: "Telangana",
    subjects: STATE_SUBJECTS,
    papers: [p("gs", "General Studies & Mental Ability", 150, 150, 1 / 3, ["state-psc-gk", "upsc-csat"])],
  },
  {
    id: "tnpsc-g4",
    name: "TNPSC Group 4",
    short: "TNPSC G4",
    family: "State PSC",
    body: "Tamil Nadu Public Service Commission",
    state: "Tamil Nadu",
    subjects: STATE_SUBJECTS,
    papers: [p("gs", "General Studies", 100, 120, 0, ["state-psc-gk"])],
  },
  {
    id: "kpsc-kas",
    name: "KPSC KAS (Prelims)",
    short: "KPSC KAS",
    family: "State PSC",
    body: "Karnataka Public Service Commission",
    state: "Karnataka",
    subjects: STATE_SUBJECTS,
    papers: [p("gs", "General Studies", 100, 120, 1 / 3, ["state-psc-gk"])],
  },
  {
    id: "bpsc-cc",
    name: "BPSC Combined Competitive (Prelims)",
    short: "BPSC CC",
    family: "State PSC",
    body: "Bihar Public Service Commission",
    state: "Bihar",
    subjects: STATE_SUBJECTS,
    papers: [p("gs", "General Studies", 150, 120, 1 / 3, ["state-psc-gk"])],
  },
  {
    id: "uppsc-pcs",
    name: "UPPSC PCS (Prelims)",
    short: "UPPSC PCS",
    family: "State PSC",
    body: "Uttar Pradesh Public Service Commission",
    state: "Uttar Pradesh",
    subjects: STATE_SUBJECTS,
    papers: [p("gs1", "General Studies I", 150, 120, 1 / 3, ["state-psc-gk"])],
  },
  {
    id: "mpsc-cc",
    name: "MPSC Combine (Prelims)",
    short: "MPSC CC",
    family: "State PSC",
    body: "Maharashtra Public Service Commission",
    state: "Maharashtra",
    subjects: STATE_SUBJECTS,
    papers: [p("gs", "General Studies", 100, 120, 1 / 3, ["state-psc-gk"])],
  },
  {
    id: "rpsc-ras",
    name: "RPSC RAS (Prelims)",
    short: "RPSC RAS",
    family: "State PSC",
    body: "Rajasthan Public Service Commission",
    state: "Rajasthan",
    subjects: STATE_SUBJECTS,
    papers: [p("gs", "General Studies", 150, 150, 1 / 3, ["state-psc-gk"])],
  },
  {
    id: "wbpsc-wbcs",
    name: "WBPSC WBCS (Prelims)",
    short: "WBPSC",
    family: "State PSC",
    body: "West Bengal Public Service Commission",
    state: "West Bengal",
    subjects: STATE_SUBJECTS,
    papers: [p("gs", "General Studies", 200, 150, 1 / 3, ["state-psc-gk"])],
  },
  {
    id: "opsc-ocs",
    name: "OPSC OCS (Prelims)",
    short: "OPSC OCS",
    family: "State PSC",
    body: "Odisha Public Service Commission",
    state: "Odisha",
    subjects: STATE_SUBJECTS,
    papers: [p("gs", "General Studies", 100, 120, 1 / 3, ["state-psc-gk"])],
  },
  {
    id: "upsc-cds",
    name: "UPSC CDS",
    short: "CDS",
    family: "Defence",
    body: "Union Public Service Commission",
    subjects: DEF_SUBJECTS,
    papers: [
      p("english", "English", 120, 120, 1 / 3, ["defence-english"]),
      p("gk", "General Knowledge", 120, 120, 1 / 3, ["defence-gk"]),
      p("maths", "Elementary Mathematics", 100, 120, 1 / 3, ["defence-maths"]),
    ],
  },
  {
    id: "upsc-capf",
    name: "UPSC CAPF (Assistant Commandants)",
    short: "CAPF AC",
    family: "Defence",
    body: "Union Public Service Commission",
    subjects: [...DEF_SUBJECTS, S.POLITY, S.HISTORY],
    papers: [p("p1", "Paper 1 — General Ability & Intelligence", 125, 120, 1 / 3, ["defence-gk", "upsc-gs1", "upsc-csat"])],
  },
  {
    id: "upsc-nda",
    name: "UPSC NDA/NA",
    short: "NDA",
    family: "Defence",
    body: "Union Public Service Commission",
    subjects: DEF_SUBJECTS,
    papers: [
      p("maths", "Mathematics", 120, 150, 1 / 3, ["defence-maths"]),
      p("gat", "General Ability Test", 150, 150, 1 / 3, ["defence-gk", "defence-english"]),
    ],
  },
  {
    id: "ssc-cgl",
    name: "SSC CGL Tier 1",
    short: "SSC CGL",
    family: "SSC",
    body: "Staff Selection Commission",
    subjects: SSC_SUBJECTS,
    papers: [p("t1", "Tier 1", 100, 60, 0.5, ["ssc-quant", "ssc-reasoning", "ssc-english", "ssc-gk"])],
  },
  {
    id: "ssc-chsl",
    name: "SSC CHSL Tier 1",
    short: "SSC CHSL",
    family: "SSC",
    body: "Staff Selection Commission",
    subjects: SSC_SUBJECTS,
    papers: [p("t1", "Tier 1", 100, 60, 0.5, ["ssc-quant", "ssc-reasoning", "ssc-english", "ssc-gk"])],
  },
  {
    id: "ssc-mts",
    name: "SSC MTS",
    short: "SSC MTS",
    family: "SSC",
    body: "Staff Selection Commission",
    subjects: [S.QUANT, S.REASON, S.ENG, S.GA],
    papers: [p("p1", "Paper 1", 100, 90, 0, ["ssc-quant", "ssc-reasoning", "ssc-english", "ssc-gk"])],
  },
  {
    id: "rrb-ntpc",
    name: "RRB NTPC CBT 1",
    short: "RRB NTPC",
    family: "Railway",
    body: "Railway Recruitment Board",
    subjects: RRB_SUBJECTS,
    papers: [p("cbt1", "CBT 1", 100, 90, 1 / 3, ["rrb-math", "rrb-reasoning", "rrb-gk"])],
  },
  {
    id: "rrb-group-d",
    name: "RRB Group D CBT",
    short: "RRB Group D",
    family: "Railway",
    body: "Railway Recruitment Board",
    subjects: RRB_SUBJECTS,
    papers: [p("cbt", "CBT", 100, 90, 1 / 3, ["rrb-math", "rrb-reasoning", "rrb-gk"])],
  },
];

export const examById = (id: string) => EXAMS.find((e) => e.id === id);
export const examName = (id: string) => examById(id)?.name ?? id;
export const paperDef = (examId: string, paperId?: string | null) => {
  const exam = examById(examId);
  if (!exam) return undefined;
  return exam.papers.find((x) => x.id === paperId) ?? exam.papers[0];
};

export const EXAM_FAMILIES = ["UPSC", "State PSC", "Defence", "SSC", "Railway"];

/* --------------------------- syllabus topics --------------------------- */

type TopicWeight = [string, number];

export const SUBJECT_TOPICS: Record<string, TopicWeight[]> = {
  [S.POLITY]: [
    ["Constitution — making, features, preamble", 5],
    ["Fundamental Rights & Duties", 5],
    ["Directive Principles of State Policy", 3],
    ["Union Executive & Parliament", 5],
    ["Judiciary & judicial review", 4],
    ["Federalism & Centre–State relations", 4],
    ["Constitutional & statutory bodies", 4],
    ["Panchayati Raj & local governance", 3],
    ["Amendments & basic structure", 3],
    ["Elections, parties & electoral reforms", 3],
  ],
  [S.HISTORY]: [
    ["Ancient India — Indus to Guptas", 4],
    ["Medieval India — Delhi Sultanate to Mughals", 4],
    ["Modern India — advent of Europeans", 3],
    ["Freedom struggle 1857–1947", 5],
    ["Social & religious reform movements", 3],
    ["Art, architecture & culture", 4],
    ["Post-independence consolidation", 2],
    ["World history — revolutions & world wars", 2],
  ],
  [S.GEO]: [
    ["Physical geography & geomorphology", 4],
    ["Climatology & Indian monsoon", 4],
    ["Oceanography & water resources", 3],
    ["Indian physiography & drainage", 4],
    ["Soils, agriculture & cropping patterns", 4],
    ["Population & settlement geography", 3],
    ["World regional geography", 3],
    ["Mapping, latitudes & longitudes", 3],
  ],
  [S.ECONOMY]: [
    ["National income & GDP concepts", 4],
    ["Inflation, monetary policy & RBI", 5],
    ["Fiscal policy, budget & taxation", 4],
    ["Banking, NPAs & financial markets", 4],
    ["External sector — trade, BoP, forex", 3],
    ["Agriculture & food security", 3],
    ["Poverty, employment & inclusion", 3],
    ["Government schemes & budgeting", 4],
  ],
  [S.ENV]: [
    ["Ecosystems & biodiversity", 4],
    ["Climate change & conventions", 5],
    ["Pollution & waste management", 4],
    ["Protected areas & conservation laws", 4],
    ["Renewable energy & sustainability", 3],
    ["Environmental institutions & reports", 3],
  ],
  [S.SCI]: [
    ["Physics — mechanics, optics, modern physics", 3],
    ["Chemistry — periodic table, reactions", 3],
    ["Biology — human body & health", 4],
    ["Space & defence technology", 4],
    ["IT, AI & digital governance", 3],
    ["Biotechnology & health missions", 3],
  ],
  [S.IR]: [
    ["India & neighbours", 4],
    ["UN & global institutions", 3],
    ["Groupings — BRICS, G20, QUAD, SCO", 4],
    ["India's foreign policy doctrines", 3],
    ["Global conflicts & peacekeeping", 2],
  ],
  [S.CA]: [
    ["Schemes & policy announcements", 4],
    ["Reports, indices & rankings", 4],
    ["Awards, persons & appointments", 3],
    ["Sports & culture current events", 2],
    ["Economic & budget updates", 3],
  ],
  [S.STATE]: [
    ["State history & culture", 4],
    ["State geography & resources", 4],
    ["State economy & industries", 3],
    ["State schemes & governance", 4],
    ["State polity & movements", 3],
  ],
  [S.CSAT_C]: [
    ["Reading comprehension — main idea", 5],
    ["Inference & assumption questions", 4],
    ["Tone, vocabulary in context", 3],
  ],
  [S.CSAT_R]: [
    ["Series & analogies", 4],
    ["Blood relations & direction sense", 3],
    ["Syllogisms & logical deduction", 4],
    ["Seating arrangement & puzzles", 4],
    ["Statement–assumption & course of action", 3],
  ],
  [S.CSAT_DI]: [
    ["Tables & bar charts", 4],
    ["Pie charts & mixed graphs", 3],
    ["Data sufficiency", 3],
  ],
  [S.CSAT_N]: [
    ["Number system & LCM/HCF", 4],
    ["Percentages, ratio & proportion", 5],
    ["Time–speed–distance & work", 4],
    ["Profit, loss & interest", 3],
    ["Permutation, probability & averages", 3],
  ],
  [S.QUANT]: [
    ["Number system & simplification", 4],
    ["Percentage & ratio", 5],
    ["Profit, loss & discount", 4],
    ["Time, speed, distance & work", 5],
    ["Averages, mixtures & alligation", 3],
    ["Algebra & identities", 4],
    ["Geometry & mensuration", 5],
    ["Trigonometry & height-distance", 4],
    ["Data interpretation", 3],
  ],
  [S.REASON]: [
    ["Analogy & classification", 4],
    ["Series — number & alphabet", 4],
    ["Coding–decoding", 4],
    ["Syllogism & Venn diagrams", 3],
    ["Non-verbal — mirror, paper folding", 3],
    ["Seating & ranking puzzles", 4],
    ["Statement–conclusion & matrices", 3],
  ],
  [S.ENG]: [
    ["Error spotting & grammar", 5],
    ["Vocabulary — synonyms & antonyms", 4],
    ["Idioms & one-word substitutions", 3],
    ["Cloze test & sentence improvement", 4],
    ["Reading comprehension", 4],
    ["Sentence rearrangement (parajumbles)", 3],
  ],
  [S.GA]: [
    ["History & culture", 4],
    ["Geography & environment", 4],
    ["Indian polity & constitution", 4],
    ["Economics & budget", 3],
    ["Current affairs & static GK", 5],
    ["Science & technology", 3],
  ],
  [S.MATH]: [
    ["Number system & simplification", 5],
    ["Percentage, ratio & average", 4],
    ["Time–work & speed–distance", 4],
    ["Mensuration & geometry", 4],
    ["Algebra & trigonometry", 4],
    ["Profit, loss & interest", 3],
  ],
  [S.GI]: [
    ["Analogy, classification & series", 4],
    ["Coding–decoding & blood relations", 4],
    ["Direction sense & seating", 4],
    ["Syllogism & statement–argument", 3],
    ["Mathematical operations & Venn diagrams", 3],
  ],
  [S.GK]: [
    ["Polity & constitution", 4],
    ["History & culture", 4],
    ["Geography & environment", 4],
    ["Science & technology", 3],
    ["Defence & current affairs", 5],
  ],
};

/** State-specific packs (APPSC first, expandable per commission). */
export const STATE_PACKS: Record<string, TopicWeight[]> = {
  "Andhra Pradesh": [
    ["Satavahanas, Ikshvakus & early Andhra history", 4],
    ["Kakatiyas and Reddy kingdoms", 3],
    ["Andhra social reform & library movement", 3],
    ["Andhra Pradesh Reorganisation Act, 2014", 4],
    ["Godavari–Krishna river systems & delta", 4],
    ["AP economy — aquaculture, ports, industry", 4],
    ["AP schemes — Navaratnalu, Rythu Bharosa", 4],
    ["Tribal culture, festivals & cuisine of AP", 2],
  ],
  Telangana: [
    ["Kakatiya dynasty & Ramappa temple", 4],
    ["Telangana armed struggle & 1969 movement", 4],
    ["Telangana state formation, 2014", 3],
    ["Krishna & Godavari basin projects", 4],
    ["IT corridor, pharma city, industries", 3],
    ["Telangana schemes & welfare", 4],
  ],
};

export function syllabusFor(examId: string) {
  const exam = examById(examId);
  if (!exam) return [];
  const rows: { subject: string; topic: string; weight: number }[] = [];
  let order = 0;
  for (const subject of exam.subjects) {
    if (subject === S.STATE) {
      const pack = exam.state ? STATE_PACKS[exam.state] : undefined;
      const topics = pack ?? SUBJECT_TOPICS[S.STATE];
      topics.forEach(([topic, weight]) => rows.push({ subject, topic, weight }));
    } else {
      (SUBJECT_TOPICS[subject] ?? []).forEach(([topic, weight]) => rows.push({ subject, topic, weight }));
    }
    order += 1;
  }
  return rows.map((r, i) => ({ ...r, orderIdx: i }));
}

/* ------------------------------ cut-offs ------------------------------ */

/** Indicative only until verified. `verify=0` rows are badged in the UI. */
export const CUTOFFS = [
  { examId: "upsc-cse", year: 2024, category: "General", cutoff: 87, vacancies: 1056, verify: 0 },
  { examId: "upsc-cse", year: 2023, category: "General", cutoff: 75.41, vacancies: 1105, verify: 0 },
  { examId: "upsc-cse", year: 2024, category: "OBC", cutoff: 84, vacancies: 1056, verify: 0 },
  { examId: "ssc-cgl", year: 2023, category: "General", cutoff: 152.3, vacancies: 7500, verify: 0 },
  { examId: "rrb-ntpc", year: 2022, category: "General", cutoff: 74.6, vacancies: 8113, verify: 0 },
  { examId: "appsc-g2", year: 2023, category: "General", cutoff: 78.6, vacancies: 897, verify: 0 },
];

export const examCutoffs = (examId: string) => CUTOFFS.filter((c) => c.examId === examId);
