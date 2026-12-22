"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  STAGES,
  type App,
  type Draft,
  type DraftKind,
  type FieldMapping,
  type Stage,
  type Store,
  type DueState,
  buildPreview,
  buildDraft,
  clearStore,
  dueState,
  guessMapping,
  isOpen,
  keywordCompare,
  loadStore,
  newId,
  normalizeDate,
  parseCSV,
  saveStore,
  toCSV,
  todayISO,
  todayList,
  type ImportPreview,
} from "@/lib/tracker";
import type { UiStrings } from "@/lib/ui-strings";

type Tab = "today" | "all" | "add" | "import" | "drafts";

const SAMPLE_APPS: App[] = [
  {
    id: "sample-1",
    company: "Northwind Labs (sample)",
    role: "Frontend Engineer",
    stage: "Interview",
    applied: "2026-11-18",
    contact: "Priya Raman",
    resume: "Frontend-v3",
    jd: "Owns the component library; React, TypeScript, accessibility.",
    next: "Send thank-you email after panel interview",
    nextDate: "2026-12-09",
  },
  {
    id: "sample-2",
    company: "Contoso Retail (sample)",
    role: "Data Analyst",
    stage: "Applied",
    applied: "2026-12-01",
    contact: "Marcus Lee",
    resume: "Analyst-v1",
    jd: "SQL, dashboards, weekly reporting cadence.",
    next: "Check application status",
    nextDate: "2026-12-12",
  },
  {
    id: "sample-3",
    company: "Fabrikam Cloud (sample)",
    role: "Support Engineer",
    stage: "Saved",
    applied: "",
    contact: "",
    resume: "Support-v2",
    jd: "Escalation queue, on-call rotation.",
    next: "Finish application form",
    nextDate: "2026-12-10",
  },
];

const EXAMPLE_CSV = [
  "Company,Role,Stage,Applied,Contact,Resume,Notes,Next step,Next date",
  "Hedvig Systems,Backend Engineer,Applied,2026-11-20,Ana Ortiz,Backend-v2,\"Go, Kubernetes\",Phone screen scheduled,2026-12-14",
  "Ridgeline Media,Product Designer,Saved,2026-11-28,,Design-v1,Portfolio review needed,Write cover letter,2026-12-11",
  "Comet Freight,Ops Manager,Rejected,2026-10-30,Jon Wild,Ops-v1,Position closed,,",
].join("\n");

function fmt(value: string, s: UiStrings): string {
  if (!value) return "";
  const d = new Date(value + "T00:00:00");
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function dueBadge(state: DueState, a: App, today: string, s: UiStrings): { label: string; cls: string } | null {
  if (state === "overdue") {
    const days = Math.round((new Date(a.nextDate + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime()) / 86400000);
    return { label: s.overdueBy.replace("{n}", String(Math.abs(days))), cls: "jt-badge jt-badge-overdue" };
  }
  if (state === "today") return { label: s.dueToday, cls: "jt-badge jt-badge-today" };
  return null;
}

export default function Tracker({ strings }: { strings: UiStrings }) {
  const s = strings;
  const today = todayISO();
  const [store, setStore] = useState<Store>({ apps: [], drafts: [] });
  const [tab, setTab] = useState<Tab>("today");
  const [status, setStatus] = useState<{ text: string; kind: "ok" | "error" }>({ text: "", kind: "ok" });
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<App>({
    id: "", company: "", role: "", stage: "Saved", applied: "", contact: "",
    resume: "", jd: "", next: "", nextDate: "",
  });
  // import
  const [importRows, setImportRows] = useState<string[][] | null>(null);
  const [mapping, setMapping] = useState<FieldMapping>({});
  const [over, setOver] = useState(false);
  // drafts editor
  const [draftOpen, setDraftOpen] = useState<string | null>(null);
  const [draftBody, setDraftBody] = useState("");
  // compare
  const [cmpResume, setCmpResume] = useState("");
  const [cmpJd, setCmpJd] = useState("");
  const [cmpResult, setCmpResult] = useState<{ matched: string[]; missing: string[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => setStore(loadStore()), []);

  function commit(next: Store, msg: { text: string; kind?: "ok" | "error" }) {
    saveStore(next);
    setStore(next);
    setStatus({ text: msg.text, kind: msg.kind ?? "ok" });
  }

  // ---- add / edit ----
  function startAdd() {
    setEditing(null);
    setForm({ id: "", company: "", role: "", stage: "Saved", applied: "", contact: "", resume: "", jd: "", next: "", nextDate: "" });
    setTab("add");
  }
  function startEdit(a: App) {
    setEditing(a.id);
    setForm({ ...a });
    setTab("add");
  }
  function saveApp(e: React.FormEvent) {
    e.preventDefault();
    if (!form.company.trim()) return setStatus({ text: s.errorCompany, kind: "error" });
    if (!form.role.trim()) return setStatus({ text: s.errorRole, kind: "error" });
    const clean: App = { ...form, company: form.company.trim(), role: form.role.trim(), applied: normalizeDate(form.applied), nextDate: normalizeDate(form.nextDate) };
    if (editing) {
      commit({ ...store, apps: store.apps.map((a) => (a.id === editing ? clean : a)) }, { text: s.updated });
    } else {
      commit({ ...store, apps: [...store.apps, { ...clean, id: newId() }] }, { text: s.saved });
    }
    setTab("all");
  }
  function makeDraftOnly(kind: DraftKind) {
    if (!form.company.trim() || !form.role.trim()) return setStatus({ text: s.errorCompany, kind: "error" });
    const draft = buildDraft(kind, form);
    commit({ ...store, drafts: [...store.drafts, draft] }, { text: s.draftDone });
  }
  function removeApp(id: string) {
    commit({ ...store, apps: store.apps.filter((a) => a.id !== id) }, { text: s.removed });
  }
  function setStage(id: string, stage: Stage) {
    commit({ ...store, apps: store.apps.map((a) => (a.id === id ? { ...a, stage } : a)) }, { text: s.stageSet.replace("{stage}", stage) });
  }
  function markDone(id: string) {
    commit({ ...store, apps: store.apps.map((a) => (a.id === id ? { ...a, next: "", nextDate: "" } : a)) }, { text: s.done });
  }
  function advance(id: string) {
    const a = store.apps.find((x) => x.id === id);
    if (!a) return;
    const i = STAGES.indexOf(a.stage);
    const next = STAGES[Math.min(i + 1, STAGES.indexOf("Accepted"))];
    setStage(id, next);
  }

  // ---- sample / clear / export ----
  function loadSample() {
    const keep = store.apps.filter((a) => !a.company.includes("(sample)"));
    commit({ apps: [...keep, ...SAMPLE_APPS.map((a) => ({ ...a, id: newId() }))], drafts: store.drafts }, { text: s.sampleLoaded });
  }
  function clearAll() {
    if (!window.confirm(s.clearConfirm)) return;
    clearStore();
    setStore({ apps: [], drafts: [] });
    setStatus({ text: s.cleared, kind: "ok" });
  }
  function exportCsv() {
    const csv = toCSV(store.apps);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "job-applications.csv";
    a.click();
    URL.revokeObjectURL(url);
    setStatus({ text: s.exported, kind: "ok" });
  }

  // ---- import ----
  function handleFile(file: File) {
    file.text().then((text) => {
      try {
        const rows = parseCSV(text);
        if (rows.length < 2) return setStatus({ text: s.importEmpty, kind: "error" });
        setImportRows(rows);
        setMapping(guessMapping(rows[0]));
        setStatus({ text: s.importReady, kind: "ok" });
      } catch {
        setStatus({ text: s.importParseError, kind: "error" });
      }
    }, () => setStatus({ text: s.importParseError, kind: "error" }));
  }
  function loadExample() {
    const rows = parseCSV(EXAMPLE_CSV);
    setImportRows(rows);
    setMapping(guessMapping(rows[0]));
    setStatus({ text: s.importReady, kind: "ok" });
  }
  function confirmImport() {
    if (!importRows) return;
    const preview = buildPreview(importRows, mapping, store.apps);
    const kept = preview.rows.filter((r) => !r.duplicate).map((r) => r.app);
    const dupes = preview.rows.length - kept.length;
    const parts = [s.imported.replace("{n}", String(kept.length))];
    if (dupes > 0) parts.push(s.importSkipped.replace("{n}", String(dupes)));
    commit({ ...store, apps: [...store.apps, ...kept] }, { text: parts.join(" ") });
    setImportRows(null);
    setMapping({});
    setTab("all");
  }

  // ---- drafts ----
  function openDraft(d: Draft) {
    setDraftOpen(d.id);
    setDraftBody(d.body);
  }
  function copyDraft() {
    navigator.clipboard?.writeText(draftBody).then(
      () => setStatus({ text: s.copied, kind: "ok" }),
      () => setStatus({ text: s.copyHint, kind: "error" }),
    );
  }
  function removeDraft(id: string) {
    commit({ ...store, drafts: store.drafts.filter((d) => d.id !== id) }, { text: s.draftRemoved });
  }

  // ---- compare ----
  function runCompare() {
    if (!cmpResume.trim() || !cmpJd.trim()) return setStatus({ text: s.compareNeed, kind: "error" });
    setCmpResult(keywordCompare(cmpResume, cmpJd));
    setStatus({ text: s.compared, kind: "ok" });
  }

  const due = useMemo(() => todayList(store.apps, today), [store.apps, today]);
  const preview: ImportPreview | null = useMemo(
    () => (importRows ? buildPreview(importRows, mapping, store.apps) : null),
    [importRows, mapping, store.apps],
  );
  const mappingFields: (keyof App)[] = ["company", "role", "stage", "applied", "contact", "resume", "jd", "next", "nextDate"];
  const mapLabel = (f: keyof App) => (s as Record<string, string>)[`map_${f}`] ?? f;
  const openCount = store.apps.filter((a) => isOpen(a.stage)).length;
  const needs = (text: string) => text.length > 0;
  const statusId = "jt-status";

  return (
    <section id="tool" className="jt-tool" aria-label={s.statusLabel} data-shipsite-tool="application-tracker" data-capability="job-application-tracker" data-operation="track" data-state={store.apps.length === 0 ? "empty" : "result"}>
      <div className="jt-tool-tabs" role="tablist" aria-label={s.tabsLabel}>
        {(
          [
            ["today", s.tabToday],
            ["all", s.tabAll],
            ["add", s.tabAdd],
            ["import", s.tabImport],
            ["drafts", s.tabDrafts],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            className="jt-tab"
            aria-selected={tab === key}
            aria-controls={`jt-panel-${key}`}
            id={`jt-tab-${key}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="jt-tool-body">
        <p className="jt-status" id={statusId} role="status" aria-live="polite" data-kind={status.kind}>
          {status.text || "\u00A0"}
        </p>

        {tab === "today" ? (
          <div role="tabpanel" id="jt-panel-today" aria-labelledby="jt-tab-today">
            <div className="jt-toolbar">
              <h2 className="jt-tool-h2">{s.todayHeading}</h2>
              <div className="jt-toolbar-actions">
                <button type="button" className="jt-btn jt-btn-secondary jt-btn-sm" onClick={loadSample}>{s.trySample}</button>
                <button type="button" className="jt-btn jt-btn-primary jt-btn-sm" onClick={startAdd}>{s.tabAdd}</button>
              </div>
            </div>
            <p className="jt-readout">
              <strong>{due.length}</strong> {s.todayCount} · <strong>{openCount}</strong> {s.openCount}
            </p>
            {due.length === 0 ? (
              <p className="jt-empty">{s.todayEmpty}</p>
            ) : (
              <ul className="jt-cards">
                {due.map((a) => {
                  const badge = dueBadge(dueState(a, today), a, today, s);
                  return (
                    <li key={a.id} className="jt-card">
                      <div className="jt-card-top">
                        <div>
                          <h3>{a.role}</h3>
                          <p className="jt-card-company">{a.company}</p>
                        </div>
                        {badge ? <span className={badge.cls}>{badge.label}</span> : null}
                      </div>
                      {a.next ? <p className="jt-card-next">{a.next}{a.nextDate ? ` — ${fmt(a.nextDate, s)}` : ""}</p> : null}
                      <div className="jt-card-actions">
                        <button type="button" className="jt-btn jt-btn-primary jt-btn-sm" onClick={() => advance(a.id)}>{s.advance}</button>
                        <button type="button" className="jt-btn jt-btn-secondary jt-btn-sm" onClick={() => markDone(a.id)}>{s.markDone}</button>
                        <button type="button" className="jt-btn jt-btn-quiet" onClick={() => startEdit(a)}>{s.edit}</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}

        {tab === "all" ? (
          <div role="tabpanel" id="jt-panel-all" aria-labelledby="jt-tab-all">
            <div className="jt-toolbar">
              <h2 className="jt-tool-h2">{s.allHeading}</h2>
              <div className="jt-toolbar-actions">
                <button type="button" className="jt-btn jt-btn-secondary jt-btn-sm" onClick={exportCsv}>{s.exportCsv}</button>
                <button type="button" className="jt-btn jt-btn-danger jt-btn-sm" onClick={clearAll}>{s.clearAll}</button>
              </div>
            </div>
            {store.apps.length === 0 ? (
              <p className="jt-empty">{s.allEmpty}</p>
            ) : (
              <div className="jt-table-wrap">
                <table className="jt-table">
                  <thead>
                    <tr>
                      <th scope="col">{s.companyColumn}</th>
                      <th scope="col">{s.roleColumn}</th>
                      <th scope="col">{s.stageColumn}</th>
                      <th scope="col">{s.nextColumn}</th>
                      <th scope="col"><span className="sr-only">{s.rowActions}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {store.apps.map((a) => (
                      <tr key={a.id}>
                        <td data-th={s.companyColumn}>{a.company}</td>
                        <td data-th={s.roleColumn}>{a.role}</td>
                        <td data-th={s.stageColumn}>
                          <div className="jt-stage-row" role="group" aria-label={`${s.stageColumn}: ${a.company}`}>
                            {STAGES.map((st) => (
                              <button
                                key={st}
                                type="button"
                                className="jt-stage-btn"
                                data-active={a.stage === st}
                                aria-pressed={a.stage === st}
                                onClick={() => setStage(a.id, st)}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td data-th={s.nextColumn}>{a.next || "—"}</td>
                        <td className="jt-row-actions">
                          <button type="button" className="jt-btn jt-btn-quiet" onClick={() => startEdit(a)}>{s.edit}</button>
                          <button type="button" className="jt-btn jt-btn-quiet jt-btn-danger-text" onClick={() => removeApp(a.id)}>{s.remove}</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="jt-note">{s.csvSafeNote}</p>
          </div>
        ) : null}

        {tab === "add" ? (
          <div role="tabpanel" id="jt-panel-add" aria-labelledby="jt-tab-add">
            <h2 className="jt-tool-h2">{editing ? s.editHeading : s.addHeading}</h2>
            <form className="jt-form" onSubmit={saveApp}>
              <div className="jt-field">
                <label htmlFor="f-company">{s.labelCompany}</label>
                <input id="f-company" data-tool-input="company" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} required />
              </div>
              <div className="jt-field">
                <label htmlFor="f-role">{s.labelRole}</label>
                <input id="f-role" data-tool-input="role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} required />
              </div>
              <div className="jt-field">
                <label htmlFor="f-stage">{s.labelStage}</label>
                <select id="f-stage" data-tool-input="stage" value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value as Stage })}>
                  {STAGES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
              </div>
              <div className="jt-field">
                <label htmlFor="f-applied">{s.labelApplied}</label>
                <input id="f-applied" data-tool-input="applied-date" type="date" value={form.applied} onChange={(e) => setForm({ ...form, applied: e.target.value })} />
              </div>
              <div className="jt-field">
                <label htmlFor="f-contact">{s.labelContact}</label>
                <input id="f-contact" data-tool-input="contact" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
              </div>
              <div className="jt-field">
                <label htmlFor="f-resume">{s.labelResume}</label>
                <input id="f-resume" data-tool-input="resume-version" value={form.resume} onChange={(e) => setForm({ ...form, resume: e.target.value })} />
              </div>
              <div className="jt-field jt-field-wide">
                <label htmlFor="f-jd">{s.labelJd}</label>
                <textarea id="f-jd" data-tool-input="jd-url" value={form.jd} placeholder={s.placeholderJd} onChange={(e) => setForm({ ...form, jd: e.target.value })} />
              </div>
              <div className="jt-field">
                <label htmlFor="f-next">{s.labelNext}</label>
                <input id="f-next" data-tool-input="next-action" value={form.next} placeholder={s.placeholderNext} onChange={(e) => setForm({ ...form, next: e.target.value })} />
              </div>
              <div className="jt-field">
                <label htmlFor="f-nextdate">{s.labelNextDate}</label>
                <input id="f-nextdate" data-tool-input="due-date" type="date" value={form.nextDate} onChange={(e) => setForm({ ...form, nextDate: e.target.value })} />
              </div>
              <div className="jt-form-actions">
                <button type="submit" className="jt-btn jt-btn-primary">{editing ? s.saveEdit : s.save}</button>
                {editing ? (
                  <button type="button" className="jt-btn jt-btn-secondary" onClick={() => setTab("all")}>{s.cancel}</button>
                ) : (
                  <button type="button" className="jt-btn jt-btn-secondary" onClick={() => makeDraftOnly("followup")}>{s.makeFollowUp}</button>
                )}
                {!editing ? (
                  <button type="button" className="jt-btn jt-btn-quiet" onClick={() => makeDraftOnly("thankyou")}>{s.makeThankYou}</button>
                ) : null}
              </div>
            </form>
            <p className="jt-note">{s.copyHint}</p>
          </div>
        ) : null}

        {tab === "import" ? (
          <div role="tabpanel" id="jt-panel-import" aria-labelledby="jt-tab-import">
            <h2 className="jt-tool-h2">{s.importHeading}</h2>
            <div
              className="jt-drop"
              data-over={over}
              onDragOver={(e) => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) handleFile(f); }}
            >
              <p>{s.importDropHint}</p>
              <div className="jt-drop-actions">
                <button type="button" className="jt-btn jt-btn-secondary" onClick={() => fileRef.current?.click()}>{s.importChoose}</button>
                <button type="button" className="jt-btn jt-btn-quiet" onClick={loadExample}>{s.importExample}</button>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }}
              />
            </div>
            {!importRows ? null : (
              <>
                {preview && preview.unmapped.length > 0 ? (
                  <p className="jt-note">{s.mappingUnmapped} {preview.unmapped.join(", ")}</p>
                ) : null}
                <div className="jt-mapping">
                  {mappingFields.map((f) => (
                    <div className="jt-field" key={f}>
                      <label htmlFor={`m-${f}`}>{s[("map_" + f) as keyof UiStrings] as string ?? f}</label>
                      <select
                        id={`m-${f}`}
                        value={mapping[f] ?? ""}
                        onChange={(e) => {
                          const v = e.target.value === "" ? undefined : Number(e.target.value);
                          setMapping({ ...mapping, [f]: v });
                        }}
                      >
                        <option value="">—</option>
                        {importRows[0].map((h, i) => <option key={i} value={i}>{h}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
                <h3 className="jt-tool-h3">{s.importPreviewHeading}</h3>
                <p className="jt-note">{s.importPreviewNote}</p>
                <div className="jt-table-wrap jt-preview">
                  <table className="jt-table">
                    <thead>
                      <tr>
                        <th scope="col">{s.companyColumn}</th>
                        <th scope="col">{s.roleColumn}</th>
                        <th scope="col">{s.stageColumn}</th>
                        <th scope="col">{s.nextColumn}</th>
                        <th scope="col"><span className="sr-only">{s.duplicateFlag}</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview?.rows.slice(0, 12).map((r, i) => (
                        <tr key={i}>
                          <td>{r.app.company}</td>
                          <td>{r.app.role}</td>
                          <td>{r.app.stage}</td>
                          <td>{r.app.next || "—"}</td>
                          <td>{r.duplicate ? <span className="jt-dup">{s.duplicateFlag}</span> : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="jt-form-actions">
                  <button type="button" className="jt-btn jt-btn-primary" onClick={confirmImport}>
                    {s.confirmImport.replace("{n}", String(preview?.rows.length ?? 0))}
                  </button>
                  <button type="button" className="jt-btn jt-btn-quiet" onClick={() => { setImportRows(null); setMapping({}); }}>{s.cancel}</button>
                </div>
              </>
            )}
          </div>
        ) : null}

        {tab === "drafts" ? (
          <div role="tabpanel" id="jt-panel-drafts" aria-labelledby="jt-tab-drafts">
            <h2 className="jt-tool-h2">{s.draftsHeading}</h2>
            {store.drafts.length === 0 ? (
              <p className="jt-empty">{s.draftsEmpty}</p>
            ) : (
              <div className="jt-drafts-grid">
                <ul className="jt-draft-list">
                  {store.drafts.map((d) => (
                    <li key={d.id} className="jt-draft-item">
                      <span className="jt-draft-title">{d.title}</span>
                      <div className="jt-card-actions">
                        <button type="button" className="jt-btn jt-btn-secondary jt-btn-sm" onClick={() => openDraft(d)}>{s.open}</button>
                        <button type="button" className="jt-btn jt-btn-quiet jt-btn-danger-text" onClick={() => removeDraft(d.id)}>{s.deleteDraft}</button>
                      </div>
                    </li>
                  ))}
                </ul>
                <div>
                  {draftOpen ? (
                    <>
                      <label className="jt-visually-hidden" htmlFor="draft-body">{s.draftsHeading}</label>
                      <textarea
                        id="draft-body"
                        className="jt-draft-body"
                        value={draftBody}
                        onChange={(e) => setDraftBody(e.target.value)}
                      />
                      <div className="jt-card-actions" style={{ marginTop: 10 }}>
                        <button type="button" className="jt-btn jt-btn-primary jt-btn-sm" onClick={copyDraft}>{s.copy}</button>
                      </div>
                    </>
                  ) : (
                    <p className="jt-empty">{s.draftsEmpty}</p>
                  )}
                </div>
              </div>
            )}
            <p className="jt-note">{s.copyHint}</p>
          </div>
        ) : null}
      </div>

      {/* Local resume vs. job description comparison — runs on this device */}
      <div className="jt-compare">
        <h3>{s.compareHeading}</h3>
        <div className="jt-form">
          <div className="jt-field">
            <label htmlFor="cmp-resume">{s.compareResume}</label>
            <textarea id="cmp-resume" value={cmpResume} onChange={(e) => setCmpResume(e.target.value)} />
          </div>
          <div className="jt-field">
            <label htmlFor="cmp-jd">{s.compareJd}</label>
            <textarea id="cmp-jd" value={cmpJd} onChange={(e) => setCmpJd(e.target.value)} />
          </div>
          <div className="jt-form-actions">
            <button type="button" className="jt-btn jt-btn-primary" onClick={runCompare}>{s.compareRun}</button>
          </div>
        </div>
        {cmpResult ? (
          <div className="jt-compare-result">
            <p><strong>{s.compareMatched}:</strong></p>
            <div className="jt-chips">
              {needs(cmpResult.matched.join("")) ? cmpResult.matched.map((w) => <span key={w} className="jt-chip jt-chip-hit">{w}</span>) : <span className="jt-chip">—</span>}
            </div>
            <p><strong>{s.compareMissing}:</strong></p>
            <div className="jt-chips">
              {needs(cmpResult.missing.join("")) ? cmpResult.missing.map((w) => <span key={w} className="jt-chip jt-chip-miss">{w}</span>) : <span className="jt-chip">—</span>}
            </div>
          </div>
        ) : (
          <p className="jt-note">{s.compareEmpty}</p>
        )}
      </div>
    </section>
  );
}
