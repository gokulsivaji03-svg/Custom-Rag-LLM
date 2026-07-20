import { FormEvent, useEffect, useState } from "react";
import { fetchSettings, saveDeepSeekApiKey } from "../api/client";
import ErrorBanner from "../components/ErrorBanner";
import LoadingState from "../components/LoadingState";

export default function Settings() {
  const [apiKey, setApiKey] = useState("");
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetchSettings()
      .then((settings) => setConfigured(settings.deepseek_api_key_configured))
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "Failed to load settings."),
      )
      .finally(() => setLoading(false));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = apiKey.trim();
    if (!value) return;

    setSaving(true);
    setError("");
    setMessage("");
    try {
      await saveDeepSeekApiKey(value);
      setConfigured(true);
      setApiKey("");
      setShowKey(false);
      setMessage("API key saved. It is ready to use.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Failed to save the API key.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingState message="Loading settings..." />;

  return (
    <main className="settings-page">
      <div className="settings-card">
        <div className="settings-card__heading">
          <div>
            <h1>Settings</h1>
            <p>Connect Reflection Coach to DeepSeek.</p>
          </div>
          <span className={configured ? "settings-status settings-status--ready" : "settings-status"}>
            {configured ? "Configured" : "Not configured"}
          </span>
        </div>

        {error ? <ErrorBanner message={error} /> : null}

        <form onSubmit={submit} className="settings-form">
          <label htmlFor="deepseek-api-key">DeepSeek API key</label>
          <p className="settings-form__help">
            The key is stored only on this Mac and is never shown again after saving.
          </p>
          <div className="settings-key-row">
            <input
              id="deepseek-api-key"
              type={showKey ? "text" : "password"}
              value={apiKey}
              onChange={(event) => {
                setApiKey(event.target.value);
                setMessage("");
              }}
              placeholder={configured ? "Paste a new key to replace the saved key" : "Paste your DeepSeek API key"}
              autoComplete="off"
              spellCheck={false}
            />
            <button
              type="button"
              className="settings-show-key"
              onClick={() => setShowKey((visible) => !visible)}
              disabled={!apiKey}
            >
              {showKey ? "Hide" : "Show"}
            </button>
          </div>
          <div className="settings-form__footer">
            <span className="settings-success" role="status">{message}</span>
            <button type="submit" className="settings-save" disabled={!apiKey.trim() || saving}>
              {saving ? "Saving..." : configured ? "Replace key" : "Save key"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
