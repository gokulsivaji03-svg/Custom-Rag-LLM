import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { EntrySummary, deleteEntry, fetchEntries } from "../api/client";
import ErrorBanner from "../components/ErrorBanner";
import LoadingState from "../components/LoadingState";

export default function SavedEntries() {
  const [entries, setEntries] = useState<EntrySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState("");
  const [error, setError] = useState("");
  const nav = useNavigate();

  useEffect(() => {
    fetchEntries()
      .then(setEntries)
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "Failed to load entries."),
      )
      .finally(() => setLoading(false));
  }, []);

  async function del(id: string) {
    if (!confirm("Delete?")) return;
    setDeleting(id);
    setError("");
    try {
      await deleteEntry(id);
      setEntries((e) => e.filter((x) => x.id !== id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Failed to delete entry.");
    } finally {
      setDeleting("");
    }
  }

  return (
    <div className="app saved-page">
      <div className="topbar">
        <Link to="/" className="topbar__link">
          ← Back
        </Link>
        <span className="topbar__brand">Saved</span>
        <span />
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      {loading ? (
        <LoadingState message="Loading saved entries..." />
      ) : entries.length === 0 ? (
        <div className="empty-saved">Nothing saved yet.</div>
      ) : (
        <div className="saved-list">
          {entries.map((e) => (
            <div
              key={e.id}
              className="saved-item"
              onClick={() => nav(`/saved/${e.id}`)}
            >
              <div className="saved-item__text">
                <div className="saved-item__title">{e.title}</div>
                <div className="saved-item__preview">{e.summary}</div>
              </div>
              <span className="saved-item__date">
                {new Date(e.saved_at).toLocaleDateString()}
              </span>
              <button
                className="saved-item__del"
                onClick={(ev) => {
                  ev.stopPropagation();
                  del(e.id);
                }}
                disabled={deleting === e.id}
              >
                {deleting === e.id ? "..." : "×"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
