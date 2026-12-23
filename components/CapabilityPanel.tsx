"use client";

// A capability panel renders one capability contract: its inputs, its run
// button, its state and its result. The panel knows nothing about which
// capability it is showing — that comes from `contract` — which keeps a
// site's subject matter out of the runtime.

import { useCallback, useState } from "react";
import type {
  CapabilityContract,
  CapabilityRunner,
  CapabilityResult,
  CapabilityValue,
} from "@/lib/capability-runtime";
import { formatBytes } from "@/lib/capability-runtime";

type Props = {
  contract: CapabilityContract;
  runner: CapabilityRunner;
  /** Where the panel sits on the page: its heading level and anchor. */
  headingId?: string;
  className?: string;
};

type PanelState = "idle" | "working" | "success" | "error";

export default function CapabilityPanel({
  contract,
  runner,
  headingId,
  className,
}: Props) {
  const [values, setValues] = useState<Record<string, CapabilityValue>>(() => {
    const seed: Record<string, CapabilityValue> = {};
    for (const input of contract.inputs) {
      if (input.defaultValue !== undefined) seed[input.id] = input.defaultValue;
      else if (input.kind === "file") seed[input.id] = input.multiple ? [] : null;
      else seed[input.id] = "";
    }
    return seed;
  });
  const [state, setState] = useState<PanelState>("idle");
  const [result, setResult] = useState<CapabilityResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The stage the visitor has chosen in the stage select, kept in step with
  // the select itself so the result region reflects it as soon as it changes
  // (click, keyboard or select change) — without needing a run.
  const stageInput = contract.inputs.find((i) => i.kind === "select" && i.id === "stage");
  const [selectedStage, setSelectedStage] = useState<string | null>(() => {
    const seed = values["stage"];
    return seed === undefined || seed === null || seed === ""
      ? null
      : String(seed);
  });
  const selectedStageLabel =
    selectedStage === null
      ? null
      : (stageInput?.options ?? []).find((o) => o.value === selectedStage)?.label ??
        selectedStage;

  const setValue = useCallback((id: string, value: CapabilityValue) => {
    setValues((prev) => ({ ...prev, [id]: value }));
    setState((prev) => (prev === "working" ? prev : "idle"));
  }, []);

  const run = useCallback(async () => {
    setState("working");
    setError(null);
    setResult(null);
    try {
      const out = await runner(values, { params: contract.params });
      setResult(out);
      setState(out.status === "error" ? "error" : "success");
      if (out.status === "error" && out.message) setError(out.message);
    } catch (err) {
      setState("error");
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }, [contract.params, runner, values]);

  const busy = state === "working";

  return (
    <div
        className={className ? `capability ${className}` : "capability"}
        data-capability={contract.id}
        data-operation={contract.operation}
        data-tool-id={contract.id}
        data-state={state}
        data-result={state === "success" ? "result" : ""}
        aria-busy={busy}
      >
      <div className="capability-head">
        <h2 id={headingId}>{contract.title}</h2>
        <p className="capability-summary">{contract.summary}</p>
      </div>

      <div className="capability-body">
        <div className="capability-inputs">
          {contract.inputs.map((input) => {
            const id = `cap-${contract.id}-${input.id}`;
            const value = values[input.id];
            const common = {
              id,
              "data-input": input.id,
              "data-tool-input": input.id,
              ...(input.kind === "select" && input.id === "stage"
                ? { "data-stage-switch": "" }
                : {}),
              required: input.required,
              placeholder: input.placeholder,
              "aria-describedby": input.help ? `${id}-help` : undefined,
              onChange: (
                  e: React.ChangeEvent<
                    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
                  >,
                ) => {
                  if (input.id === "stage") setSelectedStage(e.target.value);
                  setValue(input.id, e.target.value);
                },
            };

            return (
              <div className="capability-field" key={input.id}>
                <label htmlFor={id}>
                  {input.label}
                  {input.required ? <span aria-hidden="true"> *</span> : null}
                </label>
                {input.help ? (
                  <p className="capability-help" id={`${id}-help`}>
                    {input.help}
                  </p>
                ) : null}
                {input.kind === "select" ? (
                  <select {...common} value={String(value ?? "")}>
                    {(input.options ?? []).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : input.kind === "file" ? (
                  <input
                    {...common}
                    type="file"
                    accept={input.accept?.join(",")}
                    multiple={input.multiple}
                    value={undefined}
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []);
                      setValue(input.id, input.multiple ? files : (files[0] ?? null));
                    }}
                  />
                ) : input.multiline ? (
                  <textarea {...common} value={String(value ?? "")} rows={5} />
                ) : (
                  <input
                    {...common}
                    type={input.kind === "number" ? "number" : "text"}
                    value={String(value ?? "")}
                    min={input.min}
                    max={input.max}
                    step={input.step}
                  />
                )}
              </div>
            );
          })}
        </div>

        <div className="capability-actions">
          <button
            type="button"
            className="capability-run"
            data-run=""
            data-jtbd-action=""
            onClick={run}
            disabled={busy}
          >
            {busy ? contract.states.working : `Run ${contract.title}`}
          </button>
          <p className="capability-state" data-state-label="">
            {state === "idle"
              ? contract.states.idle
              : state === "working"
                ? contract.states.working
                : state === "error"
                  ? contract.states.error
                  : contract.states.success}
          </p>
        </div>

        <div className="capability-result" data-result="" data-tool-output="" data-jtbd-output="">
          {error ? (
            <p className="capability-error" role="alert">
              {error}
            </p>
          ) : null}

          {result?.message ? (
            <p className="capability-message">{result.message}</p>
          ) : null}

          {result?.diagnostics?.length ? (
            <dl className="capability-diagnostics">
              {result.diagnostics.map((d) => (
                <div key={d.label}>
                  <dt>{d.label}</dt>
                  <dd>{d.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}

          {result?.value ? (
            <p className="capability-value">
              <span className="capability-value-label">{result.value.label}</span>
              <strong className="capability-value-number">{result.value.value}</strong>
              {result.value.status ? (
                <span className="capability-value-status">{result.value.status}</span>
              ) : null}
            </p>
          ) : null}

          {result?.text ? (
            <pre className="capability-text">{result.text}</pre>
          ) : null}

          {result?.table ? (
            <div className="ss-scroll capability-table-wrap">
              <table className="capability-table">
                <caption className="sr-only">{result.table.columns.join(", ")}</caption>
                <thead>
                  <tr>
                    {result.table.columns.map((c) => (
                      <th key={c} scope="col">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.table.rows.map((row, i) => (
                    <tr key={i}>
                      {row.cells.map((cell, j) => (
                        <td key={j}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {result?.file ? (
            <p className="capability-file">
              <a href={result.file.url} download={result.file.name}>
                {result.file.name}
              </a>{" "}
              <span className="capability-file-size">
                {formatBytes(result.file.bytes)}
              </span>
            </p>
          ) : null}

          {selectedStageLabel && (state !== "success" || !result) ? (
            <p className="capability-selected-stage" data-selected-stage={selectedStage}>
              {selectedStageLabel}
            </p>
          ) : null}

          {!result && !error ? (
            <p className="capability-empty">{contract.states.empty}</p>
          ) : null}

          {state === "success" && contract.privacyNote ? (
            <p className="capability-privacy">{contract.privacyNote}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
