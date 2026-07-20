import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ExportFormat, SavedEntry, fetchEntry } from "../api/client";
import ErrorBanner from "../components/ErrorBanner";
import LoadingState from "../components/LoadingState";
import { exportEntry } from "../desktop/export";

function Section({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ marginTop: 14 }}>
      <span className="msg__label">{label}</span>
      {children}
    </div>
  );
}

export default function EntryDetail() {
  const { id } = useParams();
  const [entry, setEntry] = useState<SavedEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState<ExportFormat | "">("");
  const [exportMessage, setExportMessage] = useState("");

  useEffect(() => {
    if (id) {
      fetchEntry(id)
        .then(setEntry)
        .catch((reason: unknown) =>
          setError(reason instanceof Error ? reason.message : "Failed to load entry."),
        )
        .finally(() => setLoading(false));
    } else {
      setError("This saved entry does not have a valid identifier.");
      setLoading(false);
    }
  }, [id]);

  async function doExport(format: ExportFormat) {
    if (!id) return;
    setExporting(format);
    setError("");
    setExportMessage("");
    try {
      const result = await exportEntry(id, format);
      if (result === "saved") setExportMessage("Export saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Export failed.");
    } finally {
      setExporting("");
    }
  }

  if (!entry)
    return (
      <div className="app detail-page">
        <div className="topbar">
          <Link to="/saved" className="topbar__link">
            ← Back
          </Link>
        </div>
        {error ? <ErrorBanner message={error} /> : null}
        {loading ? <LoadingState message="Loading saved entry..." /> : null}
      </div>
    );

  const r = entry.response;

  return (
    <div className="app detail-page">
      <div className="topbar">
        <Link to="/saved" className="topbar__link">
          ← Back
        </Link>
        <span className="topbar__brand">
          {new Date(entry.saved_at).toLocaleDateString()}
        </span>
        <span />
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      <div className="export-actions">
        <button
          type="button"
          className="save-btn"
          disabled={Boolean(exporting)}
          onClick={() => doExport("json")}
        >
          {exporting === "json" ? "Exporting..." : "Export JSON"}
        </button>
        <button
          type="button"
          className="save-btn"
          disabled={Boolean(exporting)}
          onClick={() => doExport("markdown")}
        >
          {exporting === "markdown" ? "Exporting..." : "Export Markdown"}
        </button>
        {exportMessage ? <span>{exportMessage}</span> : null}
      </div>

      <div className="detail-msg">
        <div className="detail-msg__label">You wrote</div>
        <p>{entry.message}</p>
      </div>

      <div className="detail-msg">
        <div className="detail-msg__label">Coach said</div>
        <p style={{ fontWeight: 500, marginBottom: 12 }}>{r.summary}</p>

        <Section label="Constraints analysis">
          <p
            style={{
              color: "var(--text-muted)",
              fontSize: "0.9rem",
              margin: 0,
            }}
          >
            {r.constraints_analysis.important_constraints.join(" · ")}
          </p>
          <p
            style={{
              color: "var(--text-muted)",
              fontSize: "0.9rem",
              margin: "4px 0 0",
            }}
          >
            <strong>Can brute force pass?</strong>{" "}
            {r.constraints_analysis.can_brute_force_pass}
          </p>
        </Section>

        <Section label="Brute force">
          <p
            style={{
              color: "var(--text-muted)",
              fontSize: "0.9rem",
              margin: 0,
            }}
          >
            {r.brute_force_analysis.approach} (
            {r.brute_force_analysis.time_complexity})
          </p>
          <p
            style={{
              color: "var(--text-muted)",
              fontSize: "0.9rem",
              margin: "4px 0 0",
            }}
          >
            {r.brute_force_analysis.why_it_passes_or_fails}
          </p>
        </Section>

        <Section label="Idea diagnosis">
          {r.idea_diagnosis.map((d, i) => (
            <div key={i} className="diagnosis-card">
              <div className="diagnosis-card__header">
                <span className="diagnosis-card__idea">{d.user_idea}</span>
                <span className="diagnosis-card__tag">{d.classification}</span>
              </div>
              <div className="diagnosis-card__body">
                <div>
                  <span className="diagnosis-card__label">What was good</span>
                  <p>{d.what_was_good}</p>
                </div>
                <div>
                  <span className="diagnosis-card__label">
                    Why it fell short
                  </span>
                  <p>{d.why_it_fell_short}</p>
                </div>
                <div>
                  <span className="diagnosis-card__label">
                    Better next step
                  </span>
                  <p>{d.better_next_step}</p>
                </div>
              </div>
            </div>
          ))}
        </Section>

        <Section label="Metacognition">
          <div style={{ display: "grid", gap: 8 }}>
            <p
              style={{
                color: "var(--text-muted)",
                fontSize: "0.9rem",
                margin: 0,
              }}
            >
              <strong>Missed checkpoint:</strong>{" "}
              {r.metacognition.missed_checkpoint}
            </p>
            <p
              style={{
                color: "var(--text-muted)",
                fontSize: "0.9rem",
                margin: 0,
              }}
            >
              <strong>Better question:</strong>{" "}
              {r.metacognition.better_question}
            </p>
            <p
              style={{
                color: "var(--text-muted)",
                fontSize: "0.9rem",
                margin: 0,
              }}
            >
              <strong>Key observation:</strong>{" "}
              {r.metacognition.key_observation}
            </p>
            <p
              style={{
                color: "var(--text-muted)",
                fontSize: "0.9rem",
                margin: 0,
              }}
            >
              <strong>Why your first instinct:</strong>{" "}
              {r.metacognition.why_first_instinct}
            </p>
            <p
              style={{
                color: "var(--text-muted)",
                fontSize: "0.9rem",
                margin: 0,
              }}
            >
              <strong>Thinking correction:</strong>{" "}
              {r.metacognition.thinking_correction}
            </p>
          </div>
        </Section>

        <Section label="Hint ladder">
          {r.hints.map((h) => (
            <p
              key={h.level}
              style={{
                color: "var(--text-muted)",
                fontSize: "0.9rem",
                margin: "2px 0",
              }}
            >
              <strong>L{h.level}:</strong> {h.hint}
            </p>
          ))}
        </Section>

        {r.what_to_improve.length > 0 && (
          <Section label="What to improve">
            <ul
              style={{
                margin: 0,
                paddingLeft: 18,
                color: "var(--text-muted)",
                fontSize: "0.9rem",
              }}
            >
              {r.what_to_improve.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </div>
  );
}
