import { useEffect, useState } from "react";
import { Route, Routes, Link, useLocation } from "react-router-dom";
import ErrorBanner from "./components/ErrorBanner";
import LoadingState from "./components/LoadingState";
import { setupDesktopLifecycle, startBackend } from "./desktop/backend";
import { isTauri } from "./desktop/runtime";
import Chat from "./pages/Chat";
import SavedEntries from "./pages/SavedEntries";
import EntryDetail from "./pages/EntryDetail";
import Settings from "./pages/Settings";

function AppRoutes() {
  const loc = useLocation();
  const isSaved = loc.pathname.startsWith("/saved");

  return (
    <>
      {isSaved ? (
        <Routes>
          <Route path="/saved" element={<SavedEntries />} />
          <Route path="/saved/:id" element={<EntryDetail />} />
        </Routes>
      ) : (
        <div className="app">
          <div className="topbar">
            <span className="topbar__brand">Reflection Coach</span>
            <nav className="topbar__nav" aria-label="Main navigation">
              <Link to="/saved" className="topbar__link">
                Saved
              </Link>
              <Link to="/settings" className="topbar__link topbar__settings">
                <span aria-hidden="true">⚙</span> Settings
              </Link>
            </nav>
          </div>
          <Routes>
            <Route path="/" element={<Chat />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </div>
      )}
    </>
  );
}

function DesktopBootstrap({ children }: { children: React.ReactNode }) {
  const desktop = isTauri();
  const [status, setStatus] = useState<"starting" | "ready" | "error">(
    desktop ? "starting" : "ready",
  );
  const [error, setError] = useState("");

  function connect() {
    setStatus("starting");
    setError("");
    void setupDesktopLifecycle();
    void startBackend()
      .then(() => setStatus("ready"))
      .catch((reason: unknown) => {
        setError(
          reason instanceof Error
            ? reason.message
            : "The local coaching service could not be started.",
        );
        setStatus("error");
      });
  }

  useEffect(() => {
    if (desktop) connect();
  }, [desktop]);

  if (status === "starting") {
    return <LoadingState message="Starting the local coaching service..." />;
  }
  if (status === "error") {
    return (
      <div className="startup-error">
        <ErrorBanner message={error} onRetry={connect} />
      </div>
    );
  }
  return <>{children}</>;
}

export default function App() {
  const desktop = isTauri();

  return (
    <DesktopBootstrap>
      <div className={desktop ? "desktop-app" : undefined}>
        {desktop ? <div className="desktop-titlebar" data-tauri-drag-region /> : null}
        <AppRoutes />
      </div>
    </DesktopBootstrap>
  );
}
