// The words the site's own code writes for a visitor — every label, state,
// error and aria-string a tool or chrome component renders — live here, by
// key. A client tool never writes a literal it could have gotten from here.

export type UiStrings = typeof strings;

export const strings = {
  // Tabs
  tabToday: "Today",
  tabAll: "All applications",
  tabAdd: "Add application",
  tabImport: "CSV import",
  tabDrafts: "Drafts",
  tabsLabel: "Tracker views",

  // Today view
  todayHeading: "Needs follow-up today",
  todayEmpty: "Nothing due today. Add a next-action date to an application and it shows up here.",
  todayCount: "due for follow-up",
  markDone: "Mark done",
  done: "Next action done",
  advance: "Advance stage",
  edit: "Edit",
  remove: "Delete",
  dueToday: "Due today",
  overdue: "Overdue",
  overdueBy: "Overdue by {n} day(s)",

  // All applications view
  allHeading: "All applications",
  allEmpty: "No applications yet. Add your first one, or import a CSV from your spreadsheet.",
  exportCsv: "Export CSV",
  csvSafeNote: "Opens cleanly in Excel, Google Sheets or Numbers.",
  clearAll: "Clear all data",
  clearConfirm: "Delete every application and draft from this device? This cannot be undone.",
  cleared: "All local data cleared.",
  confirmImport: "Import {n} row(s)",
  duplicateFlag: "Duplicate",
  stageColumn: "Stage",
  companyColumn: "Company",
  roleColumn: "Role",
  nextColumn: "Next action",

  // Add / edit form
  addHeading: "Add an application",
  editHeading: "Edit application",
  labelCompany: "Company",
  labelRole: "Role",
  labelStage: "Stage",
  labelApplied: "Date applied",
  labelContact: "Contact person",
  labelResume: "Resume version",
  labelJd: "Job description / notes",
  labelNext: "Next action",
  labelNextDate: "Next-action date",
  placeholderJd: "Paste the posting or your notes once — they stay on this device.",
  placeholderNext: "e.g. Send thank-you email",
  save: "Save application",
  cancel: "Cancel",
  saveEdit: "Save changes",
  makeDraft: "Save as copy-only draft",
  draftDone: "Saved as a copy-only draft in the Drafts tab.",
  saved: "Saved on this device.",
  updated: "Changes saved on this device.",
  errorCompany: "Give the application a company name.",
  errorRole: "Give the application a role.",

  // CSV import
  importHeading: "Import from a CSV",
  importChoose: "Choose CSV file",
  importDropHint: "Drop a CSV exported from Google Sheets, Excel or another tracker.",
  importExample: "Load example CSV",
  importParseError: "That file could not be read as CSV. Check it is a plain-text CSV and try again.",
  importEmpty: "That CSV has no rows to import.",
  mappingHeading: "Map your columns",
  mappingUnmapped: "Not imported:",
  importPreviewHeading: "Preview",
  importPreviewNote: "Nothing is saved until you confirm the import.",
  importNoFile: "Choose a CSV file first.",
  imported: "Imported {n} row(s).",
  importSkipped: "{n} duplicate row(s) flagged — check them in All applications.",

  // Drafts
  draftsHeading: "Copy-only drafts",
  draftsEmpty: "No drafts yet. Open an application and choose a follow-up or thank-you draft.",
  draftFollowUp: "Follow-up email",
  draftThankYou: "Thank-you email",
  makeFollowUp: "Follow-up email draft",
  makeThankYou: "Thank-you email draft",
  copy: "Copy",
  copied: "Copied",
  copyHint: "Copy-only — the tool never sends anything for you.",
  deleteDraft: "Delete draft",

  // Sample
  trySample: "Load sample set",
  sampleLoaded: "Sample set loaded (3 clearly marked entries). Delete them any time.",
  sampleNote: "Sample entries are clearly marked as samples — not your data.",

  // Pro comparison
  compareHeading: "Resume vs. job description",
  compareResume: "Paste your resume",
  compareJd: "Paste the job description",
  compareRun: "Compare keywords",
  compareMatched: "Matched keywords",
  compareMissing: "Missing keywords",
  compareEmpty: "Paste both a resume and a job description to compare them.",
  compareNeed: "Paste both texts to compare.",

  // Stage names
  stageSaved: "Saved",
  stageApplied: "Applied",
  stageScreen: "Screen",
  stageInterview: "Interview",
  stageOffer: "Offer",
  stageRejected: "Rejected",
  stageAccepted: "Accepted",

  removed: "Application deleted.",
  draftRemoved: "Draft deleted.",
  stageSet: "Moved to {stage}.",
  exported: "job-applications.csv downloaded.",
  importReady: "CSV loaded — check the column mapping below, then confirm the import.",
  open: "Open",
  compared: "Keywords compared — everything ran on this device.",
  openCount: "open applications",
  skipToContent: "Skip to content",
  map_company: "Company column",
  map_role: "Role column",
  map_stage: "Stage column",
  map_applied: "Date applied column",
  map_contact: "Contact column",
  map_resume: "Resume version column",
  map_jd: "Job description column",
  map_next: "Next action column",
  map_nextDate: "Next-action date column",

  // Contact form
  contactSending: "Sending…",
  contactSent: "Message stored. We reply within two working days.",
  contactError: "That message could not be sent. Try again.",

  // Chrome
  openTracker: "Open the tracker",
  skipToTool: "Skip to the tracker",
  statusLabel: "Tracker status",
  rowActions: "Row actions",
};

export type Strings = UiStrings;

export function uiStringsFor(_language?: string): UiStrings {
  return strings;
}
