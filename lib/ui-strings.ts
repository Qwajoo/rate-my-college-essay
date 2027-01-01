// Every visitor-facing word the site's own code writes — chrome labels, tool
// labels, states, errors, aria-labels, form status text — comes from this file
// by key. Pages pass uiStringsFor(language) to client tools as props; a client
// component never imports lib/site-config. The rubric's own fixed copy
// (dimension names, fix wording) lives with the engine in lib/grading.ts.

export type UiStrings = {
  lang: string;
  /** chrome */
  skipToContent: string;
  menuLabel: string;
  menuClose: string;
  primaryNavLabel: string;
  menuNavLabel: string;
  menuLinks: { href: string; label: string }[];
  /** tool */
  toolRegionLabel: string;
  resultRegionLabel: string;
  typeLabel: string;
  draftLabel: string;
  draftPlaceholder: string;
  typeOptions: { id: string; label: string }[];
  scoreButton: string;
  scoreButtonBusy: string;
  clearDraft: string;
  loadExample: string;
  loadRevised: string;
  undo: string;
  sampleNote: string;
  sampleCardLabel: string;
  emptyTitle: string;
  emptyBody: string;
  workingTitle: string;
  workingSteps: string[];
  shortEssayError: string;
  shortHookError: string;
  runtimeErrorTitle: string;
  runtimeErrorBody: string;
  retryLabel: string;
  totalSub: string;
  bandChipTemplate: string;
  dimensionsTitle: string;
  wordLimitTitle: string;
  wordWithinTemplate: string;
  wordOverTemplate: string;
  flagsTitle: string;
  fixesTitle: string;
  fixWord: string;
  downloadReport: string;
  feedbackInvite: string;
  deltaTemplate: string;
  gainTemplate: string;
  dropTemplate: string;
  revisedBadge: string;
  lowestHint: string;
  reportFooter: string;
  exportFileName: string;
  exportHeader: string;
  flagsEmpty: string;
  fixesEmpty: string;
  statusStripNote: string;
  wordCountTemplate: string;
  exampleV1Label: string;
  exampleV2Label: string;
  exampleStripLabel: string;
  sourceLinkLabel: string;
  flagsOpenerPrefix: string;
  flagsOpenerSuffix: string;
  /** contact form */
  formTitle: string;
  formIntro: string;
  emailLabel: string;
  messageLabel: string;
  messagePlaceholder: string;
  sendButton: string;
  sendingButton: string;
  statusOk: string;
  statusInvalid: string;
  statusError: string;
  statusRateLimited: string;
  formPrivacyNote: string;
  /** pricing */
  tableCheckedTemplate: string;
  billingStateNote: string;
  planContactLine: string;
};

const en: UiStrings = {
  lang: "en",
  skipToContent: "Skip to main content",
  menuLabel: "Menu",
  menuClose: "Close menu",
  primaryNavLabel: "Primary",
  menuNavLabel: "All pages",
  menuLinks: [
    { href: "/", label: "Essay grader" },
    { href: "/pricing/", label: "Pricing" },
    { href: "/contact/", label: "Contact" },
    { href: "/privacy/", label: "Privacy policy" },
    { href: "/terms/", label: "Terms of use" },
    { href: "/cookies/", label: "Cookie policy" },
    { href: "/refund/", label: "Refund policy" },
  ],
  toolRegionLabel: "College essay grader",
  resultRegionLabel: "Rubric score sheet",
  typeLabel: "Essay type",
  draftLabel: "Your draft",
  draftPlaceholder: "Paste your draft here — the whole thing, first line to last.",
  typeOptions: [
    { id: "common-app", label: "Common App personal statement — 650-word limit" },
    { id: "uc-piq", label: "UC PIQ — 350-word limit" },
    { id: "supplemental", label: "Supplemental / Why Us — 300-word limit" },
    { id: "transfer", label: "Transfer essay — 650-word limit" },
    { id: "hook", label: "Opening hook only — no word limit" },
    { id: "topic", label: "Topic note before writing — no word limit" },
  ],
  scoreButton: "Score my draft",
  scoreButtonBusy: "Scoring…",
  clearDraft: "Clear draft",
  loadExample: "Load the worked example",
  loadRevised: "Load the revised example",
  undo: "Undo",
  sampleNote:
    "Worked example — a real draft and its real score sheet. Edit it or clear it freely; Undo brings your own text back.",
  sampleCardLabel: "Worked example score sheet",
  emptyTitle: "Your score sheet appears here",
  emptyBody: "Pick a type, paste a draft, and press Score. Nothing leaves your browser.",
  workingTitle: "Reading your draft",
  workingSteps: [
    "Checking the word limit…",
    "Scanning openers and clichés…",
    "Scoring the five rubric bars…",
  ],
  shortEssayError: "Add at least 50 words so the rubric has something to read.",
  shortHookError: "Add at least 5 words so the rubric has something to read.",
  runtimeErrorTitle: "That score did not go through",
  runtimeErrorBody:
    "Your draft is still in the box. Press Score again — the grader runs on your device, so a retry is instant.",
  retryLabel: "Score again",
  totalSub: "out of 100",
  bandChipTemplate: "Band {band}",
  dimensionsTitle: "Five admissions rubric bars",
  wordLimitTitle: "Word limit",
  wordWithinTemplate: "{words} of {limit} words — within the limit.",
  wordOverTemplate: "{words} of {limit} words — over by {over}. Trim {over} to fit.",
  flagsTitle: "Rule scan",
  fixesTitle: "The two fixes that move the score",
  fixWord: "Fix",
  downloadReport: "Download report",
  feedbackInvite: "How did this read? Email hello@ratemycollegeessay.com and tell us.",
  deltaTemplate: "Previous score {from} → {to}",
  gainTemplate: "+{delta} on the same rubric",
  dropTemplate: "{delta} lower than the previous score",
  revisedBadge: "Revised example",
  lowestHint: "lowest bar",
  reportFooter: "Coaching and feedback only — a rubric estimate, not an admissions prediction.",
  exportFileName: "college-essay-score-sheet.txt",
  exportHeader: "Rate My College Essay — rubric score sheet",
  flagsEmpty: "Nothing flagged in the rule scan.",
  fixesEmpty: "No fixes left — this draft is at the top of its rubric band.",
  statusStripNote:
    "Free, no sign-up. The score is computed in your browser — the draft never leaves your device.",
  wordCountTemplate: "{words} words in the box",
  exampleV1Label: "The draft as pasted",
  exampleV2Label: "The revised draft",
  exampleStripLabel: "The same rubric applied twice: the pasted draft scored 71, the revised draft scored 94.",
  sourceLinkLabel: "Source",
  flagsOpenerPrefix: "— flagged in the opening lines:",
  flagsOpenerSuffix: "the rule scan reads the first two sentences first.",
  formTitle: "Message the owner",
  formIntro:
    "One question per message. The form goes to the site's owner inbox; you get a reply from hello@ratemycollegeessay.com.",
  emailLabel: "Your email",
  messageLabel: "Your message",
  messagePlaceholder:
    "What happened, what you expected instead, and any input involved (a link is fine).",
  sendButton: "Send message",
  sendingButton: "Sending…",
  statusOk:
    "Message received. Replies come from hello@ratemycollegeessay.com, usually within three business days.",
  statusInvalid: "Add a valid email and a message, then send again.",
  statusError: "That did not send — your text is still here. Try again in a moment.",
  statusRateLimited:
    "Too many messages in a short window — wait a little and send again.",
  formPrivacyNote:
    "Messages are stored only to answer you. Ask for deletion any time: hello@ratemycollegeessay.com.",
  tableCheckedTemplate: "Prices and allowances checked {date}.",
  billingStateNote:
    "Card checkout is not switched on in this release — nothing is charged, and the prices and allowances above are the standing list. Ask anything through the contact page.",
  planContactLine: "Questions about this plan? Write to hello@ratemycollegeessay.com or use the contact page.",
};

const strings: Record<string, UiStrings> = { en };

export function uiStringsFor(language: string): UiStrings {
  return strings[language] ?? strings.en;
}
