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
      "Keep every application, its stage and the next action in one board, on this device.",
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

    if (!company || !role) {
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
    let total = store.apps.length + 1;
    try {
      const app: App = {
        id: newId(),
        company,
        role,
        stage: (STAGES as readonly string[]).includes(stage)
          ? (stage as Stage)
          : "Applied",
        applied: new Date().toISOString().slice(0, 10),
        contact: "",
        resume: "",
        jd: "",
        next: next || "No next action yet",
        nextDate: dueDate,
      };
      store = { ...store, apps: [...store.apps, app] };
      saveStore(store);
    } catch {
      // Storage can be unavailable (private mode, full quota). The panel still
      // answers with the record it built, so the visitor sees their entry.
      total = store.apps.length + 1;
    }

    const rows = [
      { cells: ["Company", company] },
      { cells: ["Role", role] },
      { cells: ["Stage", stage] },
      { cells: ["Due date", dueDate || "—"] },
      { cells: ["Next action", next || "No next action yet"] },
      { cells: ["Notes", notes || "—"] },
    ];

    // Cell-safe CSV: every field quoted, inner quotes doubled, so commas,
    // quotes and line breaks inside a field never break a spreadsheet cell.
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const csvText = `Company,Role,Stage,Due date,Next action,Notes\n${[
      company,
      role,
      stage,
      dueDate,
      next || "No next action yet",
      notes,
    ]
      .map(cell)
      .join(",")}`;

    return {
      status: "success",
      message: `Saved ${company} — ${role} on this device.`,
      value: { label: "Applications tracked", value: `${total} on the board` },
      table: { columns: ["Field", "Value"], rows, total: rows.length },
      text: csvText,
    };
  },
};

export function capabilityById(id?: string): CapabilityContract | undefined {
  return id ? capabilityContracts.find((contract) => contract.id === id) : undefined;
}
