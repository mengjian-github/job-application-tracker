// Job Application Tracker — the tracker's own data engine.
// Pure logic, no DOM: pages import it, tests exercise it. Everything a
// visitor stores lives in this file's types and helpers; storage itself is
// the browser's localStorage (nothing is uploaded anywhere).

export const STAGES = [
  "Saved",
  "Applied",
  "Screen",
  "Interview",
  "Offer",
  "Rejected",
  "Accepted",
] as const;
export type Stage = (typeof STAGES)[number];

export const OPEN_STAGES: Stage[] = ["Saved", "Applied", "Screen", "Interview", "Offer", "Accepted"];
export const CLOSED_STAGES: Stage[] = ["Rejected"];

export function isOpen(stage: Stage): boolean {
  return OPEN_STAGES.includes(stage);
}

export type App = {
  id: string;
  company: string;
  role: string;
  stage: Stage;
  applied: string; // ISO date (yyyy-mm-dd) or ""
  contact: string;
  resume: string; // resume version label
  jd: string; // job description / notes
  next: string; // next action note
  nextDate: string; // due date for the next action, ISO or ""
};

export type Draft = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
};

export const STORAGE_KEY = "jat-v1";

export type Store = { apps: App[]; drafts: Draft[] };

export function emptyStore(): Store {
  return { apps: [], drafts: [] };
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "id-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** Local yyyy-mm-dd for "today" (not UTC, so a due date the visitor typed compares evenly). */
export function todayISO(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function daysBetween(fromISO: string, toISO: string): number {
  const a = new Date(fromISO + "T00:00:00");
  const b = new Date(toISO + "T00:00:00");
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/** Overdue or due today, open only — closed jobs never count as overdue. */
export function isDueToday(a: App, today = todayISO()): boolean {
  if (!a.nextDate) return false;
  if (!isOpen(a.stage)) return false;
  return daysBetween(a.nextDate, today) >= 0;
}

export type DueState = "today" | "overdue" | "future" | "none";

export function dueState(a: App, today = todayISO()): DueState {
  if (!a.nextDate || !isOpen(a.stage)) return "none";
  const d = daysBetween(today, a.nextDate);
  if (d > 0) return "future";
  if (d === 0) return "today";
  return "overdue";
}

/** The Today view: applications due today or overdue, open only, soonest first. */
export function todayList(apps: App[], today = todayISO()): App[] {
  return apps
    .filter((a) => isDueToday(a, today))
    .sort((a, b) => (a.nextDate < b.nextDate ? -1 : a.nextDate > b.nextDate ? 1 : 0));
}

export function loadStore(): Store {
  if (typeof window === "undefined") return emptyStore();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Partial<Store>;
    const apps = Array.isArray(parsed.apps) ? parsed.apps.filter(isApp) : [];
    const drafts = Array.isArray(parsed.drafts) ? parsed.drafts.filter(isDraft) : [];
    return { apps, drafts };
  } catch {
    return emptyStore();
  }
}

function isApp(v: unknown): v is App {
  if (typeof v !== "object" || v === null) return false;
  const a = v as Record<string, unknown>;
  return typeof a.id === "string" && typeof a.company === "string";
}

function isDraft(v: unknown): v is Draft {
  if (typeof v !== "object" || v === null) return false;
  const d = v as Record<string, unknown>;
  return typeof d.id === "string" && typeof d.body === "string";
}

export function saveStore(store: Store): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  // Every view of this board listens for the change, so a record written by
  // any of them (the capability panel included) shows up everywhere at once.
  window.dispatchEvent(new Event("jat-updated"));
}

export function clearStore(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

// ---------------------------------------------------------------------------
// CSV import / export
// ---------------------------------------------------------------------------

export const FIELDS: (keyof App)[] = [
  "company",
  "role",
  "stage",
  "applied",
  "contact",
  "resume",
  "jd",
  "next",
  "nextDate",
];

/** Escapes a cell for RFC-4180 CSV and neutralises spreadsheet-dangerous prefixes. */
function csvCell(value: string): string {
  let v = value ?? "";
  if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; // formula-injection guard for Excel/Sheets
  if (/[",\n\r]/.test(v)) v = '"' + v.replace(/"/g, '""') + '"';
  return v;
}

export function toCSV(apps: App[]): string {
  const head = FIELDS.map(csvCell).join(",");
  const rows = apps.map((a) => FIELDS.map((f) => csvCell(String((a as Record<string, unknown>)[f] ?? ""))).join(","));
  return [head, ...rows].join("\r\n") + "\r\n";
}

/** Minimal RFC-4180 CSV parser (quotes, escaped quotes, \r\n and \n, commas in cells). */
export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let i = 0;
  const s = text.replace(/^\uFEFF/, "");
  while (i < s.length) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      cell += c;
      i++;
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      i++;
      continue;
    }
    if (c === ",") {
      row.push(cell);
      cell = "";
      i++;
      continue;
    }
    if (c === "\r") {
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
      i++;
      if (s[i] === "\n") i++;
      continue;
    }
    if (c === "\n") {
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
      i++;
      continue;
    }
    cell += c;
    i++;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  // Drop a fully empty trailing row.
  if (rows.length && rows[rows.length - 1].every((c) => c.trim() === "")) rows.pop();
  return rows;
}

const STAGE_ALIASES: Record<string, Stage> = {
  saved: "Saved",
  wishlist: "Saved",
  bookmarked: "Saved",
  applied: "Applied",
  application: "Applied",
  submitted: "Applied",
  screen: "Screen",
  screening: "Screen",
  "phone screen": "Screen",
  assessment: "Screen",
  interview: "Interview",
  interviewing: "Interview",
  onsite: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  declined: "Rejected",
  accepted: "Accepted",
  hired: "Accepted",
  closed: "Rejected",
};

export function normalizeStage(v: string): Stage {
  const s = (v ?? "").trim().toLowerCase();
  if ((STAGES as readonly string[]).includes(s)) return s as Stage;
  if (STAGE_ALIASES[s]) return STAGE_ALIASES[s];
  return "Saved";
}

const DATE_FIELDS: (keyof App)[] = ["applied", "nextDate"];

/** Accepts yyyy-mm-dd, yyyy/mm/dd, m/d/yyyy and d.m.yyyy into ISO; passes ISO through. */
export function normalizeDate(v: string): string {
  const s = (v ?? "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  let m = s.match(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/); // d.m.yyyy (EU sheets)
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); // m/d/yyyy (US sheets)
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  return s; // keep what the visitor wrote; the preview shows it
}

export type FieldMapping = Partial<Record<keyof App, number>>; // field -> column index

export type ImportRow = { row: string[]; app: App; duplicate: boolean };

export type ImportPreview = {
  headers: string[];
  rows: ImportRow[];
  unmapped: string[]; // headers with no mapping
};

const headerGuess: [RegExp, keyof App][] = [
  [/compan|employ|organi/i, "company"],
  [/role|position|job title|^title|vacanc/i, "role"],
  [/stage|status|state/i, "stage"],
  [/applied|application date|date applied/i, "applied"],
  [/contact|recruiter|email|phone/i, "contact"],
  [/resume|cv/i, "resume"],
  [/jd|job desc|description|notes|note/i, "jd"],
  [/next action|next step|follow.?up( action)?|next/i, "next"],
  [/due|next date|follow.?up date|deadline/i, "nextDate"],
];

export function guessMapping(headers: string[]): FieldMapping {
  const mapping: FieldMapping = {};
  const used = new Set<number>();
  for (const [re, field] of headerGuess) {
    const idx = headers.findIndex((h, i) => re.test(h ?? "") && !used.has(i));
    if (idx >= 0) {
      mapping[field] = idx;
      used.add(idx);
    }
  }
  return mapping;
}

/** Builds the preview rows (mapped values, duplicates flagged by company+role) without saving anything. */
export function buildPreview(rows: string[][], mapping: FieldMapping, existing: App[]): ImportPreview {
  const [headers, ...data] = rows;
  const seen = new Set(existing.map((a) => `${a.company.trim().toLowerCase()}|${a.role.trim().toLowerCase()}`));
  const out: ImportRow[] = data.map((row) => {
    const pick = (f: keyof App) => {
      const idx = mapping[f];
      return idx !== undefined && idx < row.length ? (row[idx] ?? "").trim() : "";
    };
    const app: App = {
      id: newId(),
      company: pick("company"),
      role: pick("role"),
      stage: normalizeStage(pick("stage")),
      applied: normalizeDate(pick("applied")),
      contact: pick("contact"),
      resume: pick("resume"),
      jd: pick("jd"),
      next: pick("next"),
      nextDate: normalizeDate(pick("nextDate")),
    };
    const key = `${app.company.trim().toLowerCase()}|${app.role.trim().toLowerCase()}`;
    const duplicate = key !== "|" && seen.has(key);
    if (!duplicate) seen.add(key);
    return { row, app, duplicate };
  });
  const unmapped = headers.filter((_, i) => !Object.values(mapping).includes(i));
  return { headers: headers ?? [], rows: out, unmapped };
}

// ---------------------------------------------------------------------------
// Copy-only email drafts (the tool never sends anything)
// ---------------------------------------------------------------------------

function longDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

export type DraftKind = "followup" | "thankyou";

/** An editable first draft from the application's own details; copy only. */
export function buildDraft(kind: DraftKind, a: App): Draft {
  const company = a.company || "the company";
  const role = a.role || "the role";
  const contact = a.contact || "";
  const greeting = contact ? `Hi ${contact},` : "Hi,";
  let subject: string;
  let lines: string[];
  if (kind === "followup") {
    subject = `Following up: ${role} at ${company}`;
    lines = [
      greeting,
      "",
      `I applied for the ${role} role at ${company}${a.applied ? ` on ${longDate(a.applied)}` : ""} and wanted to check where things stand.`,
      "",
      `I'm still very interested in the role. ${a.resume ? `I sent the ${a.resume} resume` : "My resume"} is on file — happy to send anything else you need.`,
      "",
      "Thank you for your time,",
      "[Your name]",
    ];
  } else {
    subject = `Thank you — ${role} interview at ${company}`;
    lines = [
      greeting,
      "",
      `Thank you for taking the time to speak with me about the ${role} role at ${company}${a.nextDate ? ` on ${longDate(a.nextDate)}` : ""}.`,
      "",
      `Our conversation made me even more interested in the role${a.jd ? ` — especially ${firstClause(a.jd)}` : ""}.`,
      "",
      "Best regards,",
      "[Your name]",
    ];
  }
  return { id: newId(), title: subject, body: lines.join("\n"), createdAt: new Date().toISOString() };
}

function firstClause(jd: string): string {
  const s = jd.replace(/\s+/g, " ").trim();
  if (s.length <= 90) return s;
  return s.slice(0, 87).replace(/[,\s]+\S*$/, "") + "…";
}

// ---------------------------------------------------------------------------
// Local resume keyword comparison (Pro; runs entirely on the device)
// ---------------------------------------------------------------------------

const STOP = new Set(
  ("a about above after again against all am an and any are as at be because been before being below between both but by can did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its itself just me more most my no nor not of off on once only or other our out over own same she should so some such than that the their them then there these they this those through to too under until up very was we were what when where which while who whom why will with you your").split(
    " "
  )
);

/** The words a job description asks for and the resume actually uses (local only, nothing uploaded). */
export function keywordCompare(resume: string, jd: string): { matched: string[]; missing: string[] } {
  const tokens = (t: string) =>
    t
      .toLowerCase()
      .replace(/[^a-z0-9+#./\- ]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP.has(w));
  const resumeWords = new Set(tokens(resume));
  const jdCounts = new Map<string, number>();
  for (const w of tokens(jd)) jdCounts.set(w, (jdCounts.get(w) ?? 0) + 1);
  const ranked = [...jdCounts.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w);
  const matched: string[] = [];
  const missing: string[] = [];
  for (const w of ranked) (resumeWords.has(w) ? matched : missing).push(w);
  return { matched: matched.slice(0, 30), missing: missing.slice(0, 20) };
}
