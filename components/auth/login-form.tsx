"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ApiResponse } from "@/lib/api";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const rawNext = params.get("next") ?? "/";
  const nextPath = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const resp = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode }),
      });
      const payload = (await resp.json()) as ApiResponse<unknown>;
      if (!payload.ok) {
        setError(payload.error);
        return;
      }
      router.replace(nextPath);
      router.refresh();
    } catch {
      setError("Could not reach server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card padded className="w-full max-w-sm">
      <div className="mb-4">
        <h1 className="text-lg font-semibold text-text-1">Unlock Sadhana</h1>
        <p className="mt-1 text-xs text-text-3">
          Enter your configured instance passcode to access your local routine data.
        </p>
      </div>
      <form onSubmit={(e) => void submit(e)} className="space-y-3">
        <input
          type="password"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          placeholder="Passcode"
          autoFocus
          required
          className="field w-full"
        />
        {error ? <p className="text-xs text-danger">{error}</p> : null}
        <Button type="submit" disabled={busy || !passcode} className="w-full">
          {busy ? "Signing in…" : "Unlock"}
        </Button>
      </form>
    </Card>
  );
}
