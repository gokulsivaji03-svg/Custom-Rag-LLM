import { FormEvent, useEffect, useRef, useState } from "react";
import { CoachingResponse, getCoaching, saveEntry } from "../api/client";
import ErrorBanner from "../components/ErrorBanner";

type Msg =
  | { role: "user" | "assistant"; content: string }
  | { role: "assistant"; structured: CoachingResponse };

export default function Chat() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [loading, setLoading] = useState(false);
  const [lastResponse, setLastResponse] = useState<CoachingResponse | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;
    setMessages((m) => [...m, { role: "user", content: text }]);
    setInput("");
    setLoading(true);
    setLastResponse(null);
    setSaved(false);
    setSaveError("");
    try {
      const res = await getCoaching(text);
      setMessages((m) => [...m, { role: "assistant", structured: res }]);
      setLastResponse(res);
    } catch (err) {
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: err instanceof Error ? err.message : "Something went wrong.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function doSave() {
    if (!lastResponse) return;
    const userMsg = messages
      .filter((m) => "content" in m && m.role === "user")
      .pop();
    if (!userMsg || !("content" in userMsg)) return;
    setSaving(true);
    try {
      await saveEntry({ message: userMsg.content, response: lastResponse });
      setSaved(true);
      setSaveError("");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(e as unknown as FormEvent);
    }
  }

  return (
    <>
      <div className="messages">
        {messages.length === 0 && !loading ? (
          <div className="empty-state">Ready when you are.</div>
        ) : null}
        {messages.map((m, i) => (
          <div key={i} className={`msg msg--${m.role}`}>
            {"structured" in m ? (
              <StructuredMsg res={m.structured} />
            ) : (
              <p>{m.content}</p>
            )}
          </div>
        ))}
        {loading ? (
          <div className="msg msg--assistant">
            <div className="typing">
              <span />
              <span />
              <span />
            </div>
          </div>
        ) : lastResponse ? (
          <div className="msg msg--assistant" style={{ marginTop: 12 }}>
            <button
              onClick={doSave}
              disabled={saving || saved}
              className="save-btn"
            >
              {saved ? "✓ Saved" : saving ? "Saving..." : "Save"}
            </button>
            {saveError ? <ErrorBanner message={saveError} /> : null}
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      <form className="input-area" onSubmit={send}>
        <div className="input-row">
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Share your thinking on a problem..."
            onInput={(e) => {
              const t = e.currentTarget;
              t.style.height = "auto";
              t.style.height = Math.min(t.scrollHeight, 160) + "px";
            }}
          />
          <button type="submit" disabled={!input.trim() || loading}>
            Send
          </button>
        </div>
      </form>
    </>
  );
}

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

function StructuredMsg({ res }: { res: CoachingResponse }) {
  return (
    <div>
      <p style={{ fontWeight: 500, marginBottom: 12 }}>{res.summary}</p>

      {/* Constraints */}
      <Section label="Constraints analysis">
        <p
          style={{ color: "var(--text-muted)", fontSize: "0.9rem", margin: 0 }}
        >
          {res.constraints_analysis.important_constraints.join(" · ")}
        </p>
        <p
          style={{
            color: "var(--text-muted)",
            fontSize: "0.9rem",
            margin: "4px 0 0",
          }}
        >
          <strong>Can brute force pass?</strong>{" "}
          {res.constraints_analysis.can_brute_force_pass}
        </p>
      </Section>

      {/* Brute force */}
      <Section label="Brute force">
        <p
          style={{ color: "var(--text-muted)", fontSize: "0.9rem", margin: 0 }}
        >
          {res.brute_force_analysis.approach} (
          {res.brute_force_analysis.time_complexity})
        </p>
        <p
          style={{
            color: "var(--text-muted)",
            fontSize: "0.9rem",
            margin: "4px 0 0",
          }}
        >
          {res.brute_force_analysis.why_it_passes_or_fails}
        </p>
      </Section>

      {/* Idea diagnosis */}
      <Section label="Idea diagnosis">
        {res.idea_diagnosis.map((d, i) => (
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
                <span className="diagnosis-card__label">Why it fell short</span>
                <p>{d.why_it_fell_short}</p>
              </div>
              <div>
                <span className="diagnosis-card__label">Better next step</span>
                <p>{d.better_next_step}</p>
              </div>
            </div>
          </div>
        ))}
      </Section>

      {/* Metacognition */}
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
            {res.metacognition.missed_checkpoint}
          </p>
          <p
            style={{
              color: "var(--text-muted)",
              fontSize: "0.9rem",
              margin: 0,
            }}
          >
            <strong>Better question:</strong>{" "}
            {res.metacognition.better_question}
          </p>
          <p
            style={{
              color: "var(--text-muted)",
              fontSize: "0.9rem",
              margin: 0,
            }}
          >
            <strong>Key observation:</strong>{" "}
            {res.metacognition.key_observation}
          </p>
          <p
            style={{
              color: "var(--text-muted)",
              fontSize: "0.9rem",
              margin: 0,
            }}
          >
            <strong>Why your first instinct:</strong>{" "}
            {res.metacognition.why_first_instinct}
          </p>
          <p
            style={{
              color: "var(--text-muted)",
              fontSize: "0.9rem",
              margin: 0,
            }}
          >
            <strong>Thinking correction:</strong>{" "}
            {res.metacognition.thinking_correction}
          </p>
        </div>
      </Section>

      {/* Hints */}
      <Section label="Hint ladder">
        {res.hints.map((h) => (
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

      {/* Improvements */}
      {res.what_to_improve.length > 0 && (
        <Section label="What to improve">
          <ul
            style={{
              margin: 0,
              paddingLeft: 18,
              color: "var(--text-muted)",
              fontSize: "0.9rem",
            }}
          >
            {res.what_to_improve.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
