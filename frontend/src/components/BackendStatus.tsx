import { useEffect, useState } from "react";
import { fetchHealth } from "../services/api";

type ConnectionState = "checking" | "connected" | "disconnected";

export function BackendStatus() {
  const [state, setState] = useState<ConnectionState>("checking");
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        const health = await fetchHealth();
        if (!cancelled) {
          setState("connected");
          setVersion(health.version);
        }
      } catch {
        if (!cancelled) {
          setState("disconnected");
        }
      }
    }

    check();
    const interval = setInterval(check, 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const dotClass =
    state === "connected"
      ? "bg-emerald-500"
      : state === "checking"
        ? "bg-amber-400"
        : "bg-red-500";

  const label =
    state === "connected"
      ? `Backend connected${version ? ` (v${version})` : ""}`
      : state === "checking"
        ? "Checking backend…"
        : "Backend disconnected";

  return (
    <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
      <span className={`h-2.5 w-2.5 rounded-full ${dotClass}`} aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
