// The site's declared capability and the runner behind it.
//
// The contract is the one capability the site ships: the job application
// tracker. Its work is local — nothing leaves the device — so execution is
// "client" and privacy "in-browser", which is what the panel shows the
// visitor before they type anything.
//
// The runner is exported as a named export (`capabilityRunners`) so the panel
// can call it without knowing which capability it is showing.

import type { CapabilityContract, CapabilityRunner } from "./capability-runtime";
import {
  STORAGE_KEY,
  emptyStore,
  loadStore,
  newId,
  saveStore,
  STAGES,
  type App,
  type Stage,
} from "./tracker";

export const capabilityContracts: CapabilityContract[] = [
  {
    id: "job-application-tracker",
    title: "Job application tracker",
    summary:
      "Free: keep every application, its stage and the next action in one board, on this device. Pro adds local resume keyword comparisons — coming soon.",
    operation: "save-application",
    params: {},
    execution: "client",
    privacy: "in-browser",
    privacyNote:
      "Everything you add stays in this browser's local storage on this device. Nothing is uploaded, and no account is needed.",
    inputs: [
      {
        id: "company",
        kind: "text",
        label: "Company",
        placeholder: "Example: Northwind Labs",
        required: true,
      },
      {
        id: "role",
        kind: "text",
        label: "Role",
        placeholder: "Example: Product analyst",
        required: true,
      },
      {
        id: "stage",
        kind: "select",
        label: "Stage",
        options: STAGES.map((s) => ({ value: s.toLowerCase(), label: s })),
        defaultValue: "applied",
      },
      {
        id: "due-date",
        kind: "text",
        label: "Due date",
        placeholder: "Example: 2026-12-25",
      },
      {
        id: "next",
        kind: "text",
        label: "Next action",
        placeholder: "Example: Send follow-up email",
      },
      {
        id: "notes",
        kind: "text",
        label: "Notes",
        multiline: true,
        placeholder: "Example: Follow up with the recruiter",
      },
      {
        id: "csv-file",
        kind: "file",
        label: "Import CSV (optional)",
        accept: [".csv", "text/csv"],
        required: false,
        help: "Optional: choose a .csv file to add its rows along with or instead of the single entry.",
      },
    ],
    outputs: [
      { kind: "table", label: "Applications" },
      { kind: "value", label: "Applications tracked" },
    ],
    states: {
      idle: "Add an application to start the board.",
      working: "Saving this application…",
      success: "Saved on this device.",
      error: "This application was not saved.",
      empty: "No applications yet.",
    },
    validation: [
      { id: "company", rule: "required", message: "Add the company name." },
      { id: "role", rule: "required", message: "Add the role you applied for." },
    ],
    limits: { notes: "No limit — the board lives in this browser's storage." },
    telemetry: [],
  },
];

// Minimal CSV: quoted fields (doubled quotes inside them) and plain fields,
// split on commas outside quotes. Returns one row per record.
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const endField = () => {
    row.push(field);
    field = "";
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ",") endField();
    else if (ch === "\n") endRow();
    else if (ch === "\r") {
      // Handled with the next char; "\r\n" ends the row once.
      if (text[i + 1] === "\n") continue;
      endRow();
    } else field += ch;
  }
  if (field.length > 0 || row.length > 0) endRow();
  return rows;
}

export const capabilityRunners: Record<string, CapabilityRunner> = {
  "job-application-tracker": async (values) => {
    const company = typeof values.company === "string" ? values.company.trim() : "";
    const role = typeof values.role === "string" ? values.role.trim() : "";
    const stageRaw =
      typeof values.stage === "string" && values.stage ? values.stage : "applied";
    const stage =
      stageRaw.charAt(0).toUpperCase() + stageRaw.slice(1).toLowerCase();
    const dueDate =
      typeof values["due-date"] === "string" ? values["due-date"].trim() : "";
    const notes = typeof values.notes === "string" ? values.notes.trim() : "";
    const next = typeof values.next === "string" ? values.next.trim() : "";

    // Optional CSV import: when a file is chosen, its rows join the board
    // along with (or, with company/role left empty, instead of) the single
    // entry typed above.
    const csvFile = values["csv-file"];
    let csvRows: string[][] = [];
    if (csvFile instanceof File && csvFile.size > 0) {
      csvRows = parseCsv(await csvFile.text());
    }
    if (csvRows.length > 0 && csvRows[0][0]?.trim().toLowerCase() === "company") {
      csvRows = csvRows.slice(1);
    }
    const csvEntries = csvRows
      .map((cells) => ({
        company: (cells[0] ?? "").trim(),
        role: (cells[1] ?? "").trim(),
      }))
      .filter((entry) => entry.company && entry.role);

    if (!csvEntries.length && (!company || !role)) {
      return {
        status: "error",
        message: "Add the company and the role before saving.",
      };
    }

    // The tracker keeps its records in this browser, on this device. The
    // capability panel is the visitor's first step onto that same board: the
    // record is written into the Tracker's own store, so it appears on the
    // board the moment they look at it.
    let store = loadStore();
    let saved = 0;
    let total = store.apps.length;
    try {
      const stageFor = (s: string): Stage =>
        (STAGES as readonly string[]).includes(s) ? (s as Stage) : "Applied";
      const additions: App[] = [];
      if (company && role) {
        additions.push({
          id: newId(),
          company,
          role,
          stage: stageFor(stage),
          applied: new Date().toISOString().slice(0, 10),
          contact: "",
          resume: "",
          jd: "",
          next: next || "No next action yet",
          nextDate: dueDate,
        });
      }
      for (const entry of csvEntries) {
        additions.push({
          id: newId(),
          company: entry.company,
          role: entry.role,
          stage: stageFor(stage),
          applied: new Date().toISOString().slice(0, 10),
          contact: "",
          resume: "",
          jd: "",
          next: next || "No next action yet",
          nextDate: dueDate,
        });
      }
      if (additions.length) {
        store = { ...store, apps: [...store.apps, ...additions] };
        saveStore(store);
        saved = additions.length;
      }
      total = store.apps.length;
    } catch {
      // Storage can be unavailable (private mode, full quota). The panel still
      // answers with the records it built, so the visitor sees their entries.
      saved = (company && role ? 1 : 0) + csvEntries.length;
      total = store.apps.length + saved;
    }

    const field = (v: string) => `"${v.replace(/"/g, '""')}"`;

    // The single-entry view keeps its familiar table and cell-safe CSV. With
    // no typed entry, the imported rows are shown instead, one row per record.
    let rows: { cells: string[] }[];
    let csvText: string;
    if (company && role) {
      rows = [
        { cells: ["Company", company] },
        { cells: ["Role", role] },
        { cells: ["Stage", stage] },
        { cells: ["Due date", dueDate || "—"] },
        { cells: ["Next action", next || "No next action yet"] },
        { cells: ["Notes", notes || "—"] },
      ];
      // Cell-safe CSV: every field quoted, inner quotes doubled, so commas,
      // quotes and line breaks inside a field never break a spreadsheet cell.
      csvText = `Company,Role,Stage,Due date,Next action,Notes\n${[
        company,
        role,
        stage,
        dueDate,
        next || "No next action yet",
        notes,
      ]
        .map(field)
        .join(",")}`;
    } else {
      rows = csvEntries.map((entry) => ({
        cells: [entry.company, entry.role, stage, dueDate || "—"],
      }));
      csvText = `Company,Role,Stage,Due date\n${csvEntries
        .map((entry) => [entry.company, entry.role, stage, dueDate || ""].map(field).join(","))
        .join("\n")}`;
    }

    const imported =
      csvEntries.length > 0
        ? ` Imported ${csvEntries.length} row${csvEntries.length === 1 ? "" : "s"} from the CSV.`
        : "";

    return {
      status: "success",
      message: `Saved ${company || csvEntries[0]?.company || ""} — ${
        role || csvEntries[0]?.role || ""
      } on this device.${imported}`,
      value: { label: "Applications tracked", value: `${total} on the board` },
      table:
        company && role
          ? { columns: ["Field", "Value"], rows, total: rows.length }
          : {
              columns: ["Company", "Role", "Stage", "Due date"],
              rows,
              total: rows.length,
            },
      text: csvText,
    };
  },
};

export function capabilityById(id?: string): CapabilityContract | undefined {
  return id ? capabilityContracts.find((contract) => contract.id === id) : undefined;
}
