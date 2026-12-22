"use client";

/**
 * Quiet hairline banner rendered only when the browser goes offline.
 */

import { useEffect, useState } from "react";

export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      className="border-b border-warn/30 bg-warn/10 px-4 py-1.5 text-center text-xs text-warn"
    >
      Offline mode. Reading cached views; new logs require connection.
    </div>
  );
}
