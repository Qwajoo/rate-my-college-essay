"use client";
// The college essay grader — the site's one tool, drawn as the approved comp's
// white score sheet on the ultramarine stage. Everything runs on-device: the
// draft never leaves the browser. The worked example arrives pre-scored (marked
// as a sample), so the sheet shows a real result before any interaction.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  DIMENSION_LABELS,
  ESSAY_TYPES,
  REVISED_SAMPLE_ESSAY,
  REVISED_SAMPLE_TYPE,
  SAMPLE_ESSAY,
  SAMPLE_TYPE,
  essayType,
  scoreDraft,
  type EssayTypeId,
  type ScoreReport,
} from "@/lib/grading";
import type { UiStrings } from "@/lib/ui-strings";
import { capabilityRunners } from "@/lib/capabilities";

/** {var} substitution for the string templates. Exported — the home page
 *  reuses it for the pricing table's checked-date line. */
import { fill } from "./fill";

type Phase = "empty" | "reset" | "working" | "success" | "runtime_error";
type Snapshot = { draft: string; typeId: EssayTypeId; report: ScoreReport | null };

const WORK_MS = 760;
const STEP_MS = 240;

function countWords(value: string): number {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

/** "70-79" → "70–79", "below-70" → "below 70", "90+" unchanged. */
function bandLabel(band: ScoreReport["band"]): string {
  if (/^\d/.test(band)) return band.replace("-", "\u2013");
  return band === "below-70" ? "below 70" : band;
}

function lowestKeyOf(report: ScoreReport): ScoreReport["dimensions"][number]["key"] {
  return report.dimensions.reduce(
    (best, dim) => (dim.points / dim.max < best.points / best.max ? dim : best),
  ).key;
}

function ScoreCard({
  report,
  prev,
  revised,
  typeId,
  typeLabel,
  s,
}: {
  report: ScoreReport;
  prev: ScoreReport | null;
  revised: boolean;
  typeId: EssayTypeId;
  typeLabel: string;
  s: UiStrings;
}) {
  const isSample = typeId === SAMPLE_TYPE || typeId === REVISED_SAMPLE_TYPE;
  const lowest = lowestKeyOf(report);
  const delta = prev ? report.total - prev.total : null;
  const limit = report.wordLimit;
  const limitLine = limit.limit
    ? fill(limit.overBy > 0 ? s.wordOverTemplate : s.wordWithinTemplate, {
        words: limit.words,
        limit: limit.limit,
        over: limit.overBy,
      })
    : fill(s.wordCountTemplate, { words: limit.words });

  const download = () => {
    try {
      const lines = [
        s.exportHeader,
        "",
        `${s.typeLabel}: ${typeLabel}`,
        `${s.wordLimitTitle}: ${limitLine}`,
        "",
        `${report.total} / 100 — ${fill(s.bandChipTemplate, { band: bandLabel(report.band) })}`,
        ...report.dimensions.map(
          (dim) => `${DIMENSION_LABELS[dim.key]}: ${dim.points}/${dim.max}`,
        ),
        "",
        s.flagsTitle,
        ...(report.flags.length
          ? report.flags.map(
              (flag) =>
                `- \u201C${flag.match}\u201D${
                  flag.opener ? ` ${s.flagsOpenerPrefix} ${s.flagsOpenerSuffix}` : ""
                }`,
            )
          : [`- ${s.flagsEmpty}`]),
        "",
        s.fixesTitle,
        ...(report.fixes.length
          ? report.fixes.map((fix) => `- ${s.fixWord}: ${fix.title} — ${fix.body}`)
          : [`- ${s.fixesEmpty}`]),
        "",
        s.reportFooter,
      ];
      const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = s.exportFileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      // The report stays on screen; a failed download never blanks the result.
    }
  };

  return (
    <div className="st st-revised" data-result>
      <div className="ss-grid">
        <div className="ss-stack">
          {isSample ? (
            <p className="sample-note" data-shipsite-sample>
              {revised ? <strong className="revised-badge">{s.revisedBadge}. </strong> : null}
              {s.sampleNote}
            </p>
          ) : null}
          <div className="score-top">
            <p>
              <span className="ss-total">{report.total}</span>{" "}
              <span className="score-den">{s.totalSub}</span>
            </p>
            <p className="score-band">
              <span className="chip-pen">{fill(s.bandChipTemplate, { band: bandLabel(report.band) })}</span>
              {delta !== null ? (
                <>
                  <br />
                  <span className="delta">
                    {fill(s.deltaTemplate, { from: prev?.total ?? report.total, to: report.total })} ·{" "}
                    {delta >= 0
                      ? fill(s.gainTemplate, { delta })
                      : fill(s.dropTemplate, { delta: Math.abs(delta) })}
                  </span>
                </>
              ) : null}
            </p>
          </div>
          <ul className="bars" aria-label={s.dimensionsTitle}>
            {report.dimensions.map((dim) => {
              const isLowest = dim.key === lowest;
              const pct = Math.round((dim.points / dim.max) * 100);
              return (
                <li className="bar-row" key={dim.key}>
                  <span className="bar-name">{DIMENSION_LABELS[dim.key]}</span>
                  <span
                    className="bar-track"
                    role="img"
                    aria-label={`${DIMENSION_LABELS[dim.key]}: ${dim.points} of ${dim.max}${
                      isLowest ? ` — ${s.lowestHint}` : ""
                    }`}
                  >
                    <span
                      className="bar-fill"
                      data-low={isLowest || undefined}
                      style={{ "--fill": `${pct}%` } as CSSProperties}
                    />
                  </span>
                  <span className="bar-points">
                    {dim.points}/{dim.max}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="ss-stack">
          <p className="wordlimit">
            <strong>{s.wordLimitTitle}</strong> {limitLine}
          </p>
          <div className="rule-scan">
            <p className="rs-title">{s.flagsTitle}</p>
            {report.flags.length ? (
              report.flags.map((flag, i) => (
                <p key={i}>
                  <span className="flag-match">{"\u201C"}{flag.match}{"\u201D"}</span>
                  {flag.opener ? ` ${s.flagsOpenerPrefix} ${s.flagsOpenerSuffix}` : ""}
                </p>
              ))
            ) : (
              <p>{s.flagsEmpty}</p>
            )}
          </div>
        </div>
        <div className="fixes-block">
          <p className="rs-title">{s.fixesTitle}</p>
          <ol className="fixes">
            {report.fixes.length ? (
              report.fixes.map((fix, i) => (
                <li key={i}>
                  <strong>
                    {s.fixWord} — {fix.title}.
                  </strong>{" "}
                  {fix.body}
                </li>
              ))
            ) : (
              <li>{s.fixesEmpty}</li>
            )}
          </ol>
        </div>
      </div>
      <div className="sheet-foot">
        <button type="button" className="ss-ghost" onClick={download}>
          {s.downloadReport}
        </button>
        <p className="report-footer">{s.reportFooter}</p>
        <p className="report-footer" data-feedback-invite>
          <a href="mailto:hello@ratemycollegeessay.com?subject=Feedback%20on%20the%20essay%20grader">
            {s.feedbackInvite}
          </a>
        </p>
      </div>
    </div>
  );
}

export default function EssayGrader({
  strings,
  initialDraft,
  initialType,
  initialReport,
}: {
  strings: UiStrings;
  initialDraft?: string;
  initialType?: EssayTypeId;
  initialReport?: ScoreReport | null;
}) {
  const s = strings;
  const hasSample = typeof initialDraft === "string" && initialDraft.length > 0;
  const [draft, setDraft] = useState(initialDraft ?? "");
  const [typeId, setTypeId] = useState<EssayTypeId>(initialType ?? "common-app");
  const [report, setReport] = useState<ScoreReport | null>(initialReport ?? null);
  const [prevReport, setPrevReport] = useState<ScoreReport | null>(null);
  const [phase, setPhase] = useState<Phase>(initialReport ? "success" : "empty");
  const [stepIdx, setStepIdx] = useState(0);
  const [animKey, setAnimKey] = useState(0);
  const [undoDepth, setUndoDepth] = useState(0);
  const areaRef = useRef<HTMLTextAreaElement | null>(null);
  const stack = useRef<Snapshot[]>([]);
  const timers = useRef<number[]>([]);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const words = countWords(draft);
  const active = essayType(typeId);
  const minWords = active.minWords;
  const ready = draft.trim().length > 0 && words >= minWords;
  const working = phase === "working";
  const revised = typeId === REVISED_SAMPLE_TYPE && draft === REVISED_SAMPLE_ESSAY;
  const typeLabel =
    s.typeOptions.find((option) => option.id === typeId)?.label ?? String(typeId);

  const pushSnapshot = () => {
    stack.current.push({ draft, typeId, report });
    setUndoDepth(stack.current.length);
  };

  const runScore = () => {
    if (working) return;
    if (!draft.trim() || words < minWords) {
      areaRef.current?.focus();
      return;
    }
    clearTimers();
    pushSnapshot();
    const before = report;
    setPhase("working");
    setStepIdx(0);
    [1, 2].forEach((n) =>
      timers.current.push(window.setTimeout(() => setStepIdx(n), n * STEP_MS)),
    );
    timers.current.push(
      window.setTimeout(() => {
        void (async () => {
          try {
            const run = await capabilityRunners["essay-grader"](
              { "essay-type": typeId, essay: draft },
              { params: {} },
            );
            if (run.status !== "success") {
              throw new Error(run.message ?? "The draft could not be scored.");
            }
            const next = scoreDraft(draft, typeId);
            setPrevReport(before);
            setReport(next);
            setAnimKey((k) => k + 1);
            setPhase("success");
          } catch {
            setPhase("runtime_error");
          }
        })();
      }, WORK_MS),
    );
  };

  const undo = () => {
    if (working || stack.current.length === 0) return;
    const snap = stack.current.pop();
    setUndoDepth(stack.current.length);
    if (!snap) return;
    setDraft(snap.draft);
    setTypeId(snap.typeId);
    setReport(snap.report);
    setPrevReport(null);
    setAnimKey((k) => k + 1);
    setPhase(snap.report ? "success" : "reset");
  };

  const loadExample = (which: "sample" | "revised") => {
    if (working) return;
    pushSnapshot();
    const text = which === "sample" ? SAMPLE_ESSAY : REVISED_SAMPLE_ESSAY;
    const type = which === "sample" ? SAMPLE_TYPE : REVISED_SAMPLE_TYPE;
    setDraft(text);
    setTypeId(type);
    try {
      void capabilityRunners["essay-grader"](
        { "essay-type": type, essay: text },
        { params: {} },
      );
      setReport(scoreDraft(text, type));
      setPrevReport(null);
      setAnimKey((k) => k + 1);
      setPhase("success");
    } catch {
      setPhase("runtime_error");
    }
  };

  const clearDraft = () => {
    if (working) return;
    pushSnapshot();
    setDraft("");
    setReport(null);
    setPrevReport(null);
    setPhase("reset");
  };

  const dataState =
    phase === "empty" || phase === "reset" ? "reset" : phase;

  return (
    <section
      id="tool"
      className="ss-tool"
      data-capability="essay-grader"
      data-operation="essay-grader"
      data-split
      data-state={dataState}
      aria-label={s.toolRegionLabel}
    >
      <div className="ss-tool-body" key={animKey}>
        <div className="ss-tool-part">
          <div className="ss-fields">
            <div className="ss-field">
              <label className="ss-field-label" htmlFor="essay-type">
                {s.typeLabel}
              </label>
              <select
                id="essay-type"
                data-tool-input="essay-type"
                className="control ss-field-control"
                value={typeId}
                onChange={(event) => setTypeId(event.target.value as EssayTypeId)}
              >
                {ESSAY_TYPES.map((type) => {
                  const option = s.typeOptions.find((o) => o.id === type.id);
                  return (
                    <option key={type.id} value={type.id}>
                      {option ? option.label : type.id}
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="ss-field">
              <div className="ss-field-label-row">
                <label className="ss-field-label" htmlFor="essay">
                  {s.draftLabel}
                </label>
                <span className="word-count" id="essay-wordcount" aria-live="polite">
                  {fill(s.wordCountTemplate, { words })}
                </span>
              </div>
              <textarea
                id="essay"
                data-tool-input="essay"
                ref={areaRef}
                className="control ss-field-control"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                rows={9}
                placeholder={s.draftPlaceholder}
                spellCheck={false}
                aria-describedby="essay-wordcount"
              />
            </div>
            <div className="ss-cluster">
              <button
                type="button"
                className="ss-primary"
                onClick={runScore}
                disabled={working}
                aria-disabled={working || !ready ? "true" : undefined}
              >
                {working ? s.scoreButtonBusy : s.scoreButton}
              </button>
              <details className="ss-tool-more">
                <summary>More options</summary>
                <div className="ss-aux">
                  <button
                    type="button"
                    className="ss-ghost"
                    onClick={() => loadExample("sample")}
                    disabled={working}
                  >
                    {s.loadExample}
                  </button>
                  <button
                    type="button"
                    className="ss-ghost"
                    onClick={() => loadExample("revised")}
                    disabled={working}
                  >
                    {s.loadRevised}
                  </button>
                  <button
                    type="button"
                    className="ss-ghost"
                    onClick={undo}
                    aria-disabled={undoDepth === 0 ? "true" : undefined}
                  >
                    {s.undo}
                  </button>
                  <button
                    type="button"
                    className="ss-ghost"
                    onClick={clearDraft}
                    disabled={working}
                  >
                    {s.clearDraft}
                  </button>
                </div>
              </details>
            </div>
          </div>
        </div>
        <div role="group" className="ss-tool-part result" data-tool-output aria-live="polite" aria-label={s.resultRegionLabel}>
          {phase === "success" && report ? (
            <ScoreCard
              report={report}
              prev={prevReport}
              revised={revised}
              typeId={typeId}
              typeLabel={typeLabel}
              s={s}
            />
          ) : null}
          {phase === "working" ? (
            <div className="st st-working" data-result>
              <p className="working-head">{s.workingTitle}</p>
              <ol className="chips">
                {s.workingSteps.map((step, i) => (
                  <li key={i} className={i < stepIdx ? "done" : i === stepIdx ? "now" : ""}>
                    {step}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
          {dataState === "reset" ? (
            <div className="st st-empty" data-result>
              <p className="hint">
                <strong>{s.emptyTitle}</strong> {s.emptyBody}
              </p>
            </div>
          ) : null}
          {phase === "runtime_error" ? (
            <div className="st st-error" data-result role="alert">
              <p className="alert-error">
                <strong>{s.runtimeErrorTitle}</strong> {s.runtimeErrorBody}
              </p>
              <button type="button" className="ss-primary" onClick={runScore}>
                {s.retryLabel}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
