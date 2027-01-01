// The deterministic, client-side rubric engine behind the free College Essay
// Grader. Every number comes from measurements of the pasted text only — no
// network call, no storage, no model. The same draft and essay type always
// produce the same score, so a revision shows up as a real point change.

export type EssayTypeId =
  | "common-app"
  | "uc-piq"
  | "supplemental"
  | "transfer"
  | "hook"
  | "topic";

export type EssayType = {
  id: EssayTypeId;
  /** null = no fixed word limit (an opening hook or a topic note). */
  wordLimit: number | null;
  /** Below this the rubric refuses to score (full essays) or reads (fragments). */
  minWords: number;
};

export const ESSAY_TYPES: EssayType[] = [
  { id: "common-app", wordLimit: 650, minWords: 50 },
  { id: "uc-piq", wordLimit: 350, minWords: 50 },
  { id: "supplemental", wordLimit: 300, minWords: 50 },
  { id: "transfer", wordLimit: 650, minWords: 50 },
  { id: "hook", wordLimit: null, minWords: 5 },
  { id: "topic", wordLimit: null, minWords: 5 },
];

export function essayType(id: string): EssayType {
  return ESSAY_TYPES.find((t) => t.id === id) ?? ESSAY_TYPES[0];
}

export const DIMENSIONS = [
  { key: "hook", max: 15 },
  { key: "story", max: 25 },
  { key: "reflection", max: 25 },
  { key: "prompt", max: 20 },
  { key: "structure", max: 15 },
] as const;

export type DimensionKey = (typeof DIMENSIONS)[number]["key"];

export type RuleFlag = { match: string; opener: boolean };
export type Fix = { title: string; body: string };

export type Band = "90+" | "80-89" | "70-79" | "below-70";

export type ScoreReport = {
  type: EssayTypeId;
  words: number;
  sentences: number;
  paragraphs: number;
  total: number;
  band: Band;
  dimensions: { key: DimensionKey; max: number; points: number }[];
  wordLimit: { limit: number | null; words: number; overBy: number };
  flags: RuleFlag[];
  fixes: Fix[];
};

/** The worked example the grader ships with: a summary-heavy Common App
 * draft, shown scored on arrival. Marked as a sample in the UI. */
export const SAMPLE_TYPE: EssayTypeId = "common-app";
export const SAMPLE_ESSAY = `Ever since I was a child, I have always been passionate about science. In ninth grade I joined the robotics club because I wanted to build something that worked.

That first season we met twice a week in the back of the engineering room. We split into build, code and drive teams, and I was put on code. We had a lot of problems with the arm and the wiring, and we spent weeks fixing them. Our coach told us that patience was the most important tool in the box.

At the competition we placed sixth out of twenty-two teams. We did not win, but we learned a lot about teamwork, dedication and problem solving. I also learned that a good team listens to each other and that everyone has something to contribute.

This experience shows that I am a hardworking person who will bring the same dedication to your college. I plan to study engineering and to keep building things that help people. Thank you for reading my essay.`;

const CLICHES: string[] = [
  "ever since i was a child",
  "i have always been passionate about",
  "ever since i can remember",
  "from a young age",
  "since the dawn of time",
  "webster's dictionary",
  "according to the dictionary",
  "sparked my interest",
  "ignited my passion",
  "ignited my interest",
  "opened my eyes",
  "changed my life forever",
  "taught me the true meaning of",
  "found my calling",
  "pursue my dreams",
  "making a difference in the world",
  "the summer before my senior year",
];

// Topic-collision verdict: the overused opening arcs rule scans can name by
// their signature phrases. A flag quotes the triggering sentence and holds
// 20 of the 100 points until the opening reads as the writer's own.
const COLLISION_ARCS: RegExp[] = [
  /\b(the crowd roared|seconds left|buzzer|state championship|game-winning|game winning|winning goal|championship game|walk-off)\b/i,
  /\b(build|building|built|to build) (a |an |the )?houses? (in|abroad)\b|\b(mission trip|service trip|volunteer trip)\b/i,
  /\bgrand(mother|father|parent|pa|ma)\b[^.!?]{0,80}\b(hospital|passed away|diagnosed|deathbed|last (breath|days))\b/i,
];

const NUMBER_WORDS =
  /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|once|twice|midnight|dawn|morning|afternoon|evening|night|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|september)\b/i;

const SENTENCE_INITIAL =
  new Set(["a","an","the","and","but","or","so","if","in","on","at","to","for","of","with","by","from","as","that","this","these","those","it","its","he","she","they","we","our","my","his","her","their","there","then","than","when","while","after","before","during","every","each","any","all","no","yes","not","however","what","how","why","who","where","which","i","you"]);

const INSIGHT =
  /\b(learned|realized|understood|realise|realize)\b|\bit taught (me|us)\b|\btaught (me|us) that\b|\bshowed me\b|\bmade me\b|\bchanged how\b|\bbecause of (this|that|it|her|him|them)\b|\bthat day\b|\bshows that\b|\bnow i\b|\bi came to\b|\bi carry\b|\bi still\b/gi;

const FORWARD =
  /\bi (plan|want|hope|intend|aim) to\b|\bwill bring\b|\bcontribute to\b|\bat your college\b|\bon your campus\b|\bin college\b|\bgoing forward\b/i;

const ADDRESS =
  /\b(your college|your school|your university|your campus|your program|your community|why (us|this college|this school|here))\b/i;

const GENERIC =
  /\b(passionate|hardworking|hard-working|dedication|teamwork|leadership skills|problem solving|problem-solving|help people|help others|well-rounded|making a difference|diverse|unique perspective|strong work ethic)\b/gi;

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function splitSentences(text: string): string[] {
  const flat = text.replace(/\s+/g, " ").trim();
  const parts = flat.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [];
  return parts.map((s) => s.trim()).filter(Boolean);
}

function splitParagraphs(text: string): string[] {
  return text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

function isConcrete(sentence: string): boolean {
  if (/\d/.test(sentence)) return true;
  if (NUMBER_WORDS.test(sentence)) return true;
  if (/[\u201C\u201D"]/u.test(sentence)) return true;
  const words = sentence.split(/\s+/);
  for (let i = 1; i < words.length; i++) {
    const w = words[i].replace(/[^A-Za-z'’-]/gu, "");
    if (/^[A-Z][a-z]/.test(w) && !SENTENCE_INITIAL.has(w.toLowerCase())) return true;
  }
  return false;
}

function longestSceneRun(sentences: string[]): number {
  let best = 0;
  let run = 0;
  for (const s of sentences) {
    if (isConcrete(s)) {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 0;
    }
  }
  return best;
}

function stdev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function bandOf(total: number): Band {
  if (total >= 90) return "90+";
  if (total >= 80) return "80-89";
  if (total >= 70) return "70-79";
  return "below-70";
}

export function scoreDraft(text: string, typeId: EssayTypeId): ScoreReport {
  const type = essayType(typeId);
  const words = countWords(text);
  const sentences = splitSentences(text);
  const paragraphs = splitParagraphs(text);
  const lower = text.toLowerCase();

  // --- rule scan: cliché list --------------------------------------------
  const flags: RuleFlag[] = [];
  let scanEnd = lower.length;
  if (sentences.length >= 2) {
    const head = sentences.slice(0, 2).join(" ").toLowerCase();
    scanEnd = lower.indexOf(head.slice(-40)) + 40;
  } else if (sentences.length === 1) {
    scanEnd = sentences[0].length;
  }
  let openerCliche = false;
  for (const cliche of CLICHES) {
    if (flags.length >= 4) break;
    const at = lower.indexOf(cliche);
    if (at === -1) continue;
    if (at < scanEnd) openerCliche = true;
    flags.push({ match: text.slice(at, at + cliche.length), opener: at < scanEnd });
  }

  // --- rule scan: topic-collision verdict ----------------------------------
  let collision = false;
  for (const arc of COLLISION_ARCS) {
    if (collision) break;
    const hit = sentences.find((sentence) => arc.test(sentence));
    if (hit) {
      flags.push({ match: hit, opener: true });
      collision = true;
    }
  }

  // --- dimension scores ---------------------------------------------------

  const openerWords = sentences.length ? countWords(sentences[0]) : 0;
  let hook = 15 - (openerCliche ? 7 : 0) - (openerWords > 28 ? 2 : 0);
  hook = clamp(hook, 0, 15);

  const concrete = sentences.filter(isConcrete).length;
  const density = sentences.length ? concrete / sentences.length : 0;
  const story = Math.round(25 * clamp(0.25 + 1.2 * density, 0, 1));

  const insightHits = (text.match(INSIGHT) ?? []).length;
  const per100 = words > 0 ? (insightHits / words) * 100 : 0;
  const reflection = Math.round(25 * clamp(0.4 + 0.19 * per100, 0, 1));

  const generics = new Set((text.match(GENERIC) ?? []).map((m) => m.toLowerCase()));
  const genericCount = generics.size;
  const forward = FORWARD.test(text);
  const address = ADDRESS.test(text);
  let prompt = 20;
  if (genericCount >= 8) prompt -= 4;
  else if (genericCount >= 4) prompt -= 2;
  if (!forward) prompt -= 2;
  if (!address) prompt -= 2;
  prompt = clamp(prompt, 0, 20);

  const lengths = sentences.map((s) => countWords(s));
  const maxSentence = lengths.length ? Math.max(...lengths) : 0;
  const avgPara = paragraphs.length ? words / paragraphs.length : 0;
  let structure = 15;
  if (paragraphs.length < 2) structure -= 3;
  if (maxSentence > 35) structure -= 2;
  if (paragraphs.length >= 2 && avgPara < 25) structure -= 1;
  if (lengths.length >= 6 && stdev(lengths) < 4) structure -= 2;
  structure = clamp(structure, 0, 15);

  const points = { hook, story, reflection, prompt, structure } as Record<DimensionKey, number>;
  const total = Math.max(0, DIMENSIONS.reduce((sum, d) => sum + points[d.key], 0) - (collision ? 20 : 0));

  const limit = type.wordLimit;
  const overBy = limit && words > limit ? words - limit : 0;

  // --- fixes: the two (or one) highest-priority moves ---------------------
  const fixes: Fix[] = [];
  if (collision) {
    fixes.push({
      title: "Rewrite the opening inside one specific moment instead of the crowded setup.",
      body: "The topic-collision verdict matched an overused opening arc; a fresh angle on the same subject is worth the 20 points the flag holds back.",
    });
  }
  if (overBy > 0 && limit) {
    fixes.push({
      title: `Bring the draft under the ${limit}-word limit.`,
      body: `It is ${overBy} words over; readers and word counters stop at the limit, so the extra lines are never read.`,
    });
  }
  if (openerCliche) {
    fixes.push({
      title: "Open on one specific moment instead of the stock opener.",
      body: "Replacing the stock opener with one specific moment is worth 7 of the 15 hook points.",
    });
  }
  const sceneRun = longestSceneRun(sentences);
  if (sentences.length >= 6 && sceneRun < 3) {
    fixes.push({
      title: "Cut one summary paragraph for a scene.",
      body: sceneRun <= 1
        ? `No scene runs longer than a sentence, which is where ${25 - story} of the 25 story points went.`
        : `No scene runs longer than two sentences, which is where ${25 - story} of the 25 story points went.`,
    });
  }
  if (reflection < 15) {
    fixes.push({
      title: "State what the draft taught you in one plain sentence.",
      body: `Reflection is the lowest bar right now; naming the insight is worth up to ${25 - reflection} of the 25 reflection points.`,
    });
  }
  if (structure < 12) {
    fixes.push({
      title: "Break one long paragraph and vary sentence length.",
      body: `Structure is the lowest bar right now; a clearer rhythm is worth up to ${15 - structure} of the 15 structure points.`,
    });
  }
  if (fixes.length < 2 && genericCount >= 4) {
    fixes.push({
      title: "Swap the general qualities for this story's specifics.",
      body: "Prompt fit drops when the draft leans on generic qualities instead of its own details.",
    });
  }

  return {
    type: typeId,
    words,
    sentences: sentences.length,
    paragraphs: paragraphs.length,
    total,
    band: bandOf(total),
    dimensions: DIMENSIONS.map((d) => ({ key: d.key, max: d.max, points: points[d.key] })),
    wordLimit: { limit, words, overBy },
    flags,
    fixes: fixes.slice(0, 2),
  };
}

// --- the shipped worked-example pair ---------------------------------------
// The draft on the score sheet when / loads is SAMPLE_ESSAY above; this is
// its revised form, used by "Load the revised example". Same 170-word size
// class, same type: it opens on the 6:47 a.m. scene, trades the summary
// paragraph for the wiring scene, and scores 94 against the draft's 71 on
// the identical rubric (hook 8→15, story 14→25, reflection 18→21, prompt
// fit holds at 18, structure 13→15 — verified by .cache/cal.mjs before
// every ship, matching the worked-example copy on / exactly).
export const REVISED_SAMPLE_TYPE: EssayTypeId = "common-app";
export const REVISED_SAMPLE_ESSAY = `At 6:47 a.m. on competition morning, I found the robot's shoulder joint cracked and the wire harness pulled loose. I carried the frame to the practice table, stripped the insulation, and re-soldered eleven joints before the first match.

Between rounds, Elena read voltages aloud while I traced the harness bundle by bundle. The real fault surfaced at 11:20: a ground wire pinched under the battery mount, right where the arm's weight pressed every lift. I rerouted it through the spare channel. Because of that one trace, the arm lifted clean for the rest of the day.

We placed fourth, one slot above the year before. Eleven minutes of quiet problem solving had meant more than any speech about dedication or teamwork. I still start every build by tracing the ground path first, because of it nothing has cracked since.

That season showed me that engineering is mostly diagnosis, not inspiration. I plan to study mechanical engineering in college, and at your college I want to keep doing the hardworking, unglamorous part of the teamwork that holds a robot together.`;

// The rubric's five bar names, exactly as the score sheet and the download
// print them. The acceptance samples key on these strings.
export const DIMENSION_LABELS: Record<DimensionKey, string> = {
  hook: "Opening hook",
  story: "Story and specificity",
  reflection: "Reflection and insight",
  prompt: "Prompt fit",
  structure: "Structure and clarity",
};
