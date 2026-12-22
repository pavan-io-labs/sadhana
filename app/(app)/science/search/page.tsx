/**
 * Science search: live literature search through the server proxy.
 */

"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

type LitResult = {
  source: string;
  doi: string | null;
  pmid?: string | null;
  title: string;
  authors: string;
  journal: string;
  year: number | null;
  abstract: string;
  url: string;
  evidenceType: string;
  isOpenAccess: boolean;
  citedByCount: number | null;
};

const EVIDENCE_TONES: Record<string, "ok" | "info" | "warn" | "neutral" | "accent"> = {
  "meta-analysis": "ok",
  "systematic-review": "ok",
  rct: "info",
  "clinical-trial": "info",
  review: "warn",
  other: "neutral",
};

function resultKey(r: LitResult, idx: number): string {
  return r.doi ?? r.pmid ?? `${r.title.slice(0, 40)}:${r.year ?? idx}`;
}

export default function ScienceSearchPage() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [results, setResults] = useState<LitResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [saveState, setSaveState] = useState<Record<string, "saving" | "saved" | "error">>({});

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ q: query.trim(), limit: "20" });
      if (filter) params.set("filter", filter);
      const resp = await fetch(`/api/literature/search?${params}`);
      const data = await resp.json();
      if (data.ok) {
        setResults(data.data.results);
      } else {
        setError(data.error ?? "Search failed");
      }
    } catch {
      setError("Network error: check your connection.");
    } finally {
      setLoading(false);
      setSearched(true);
    }
  }

  async function handleSave(result: LitResult, key: string) {
    setSaveState((prev) => ({ ...prev, [key]: "saving" }));
    try {
      const resp = await fetch("/api/literature/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result),
      });
      const json = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !json.ok) {
        setSaveState((prev) => ({ ...prev, [key]: "error" }));
        setError(json.error ?? "Could not save paper to library.");
        return;
      }
      setSaveState((prev) => ({ ...prev, [key]: "saved" }));
    } catch {
      setSaveState((prev) => ({ ...prev, [key]: "error" }));
      setError("Network error while saving paper.");
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            href="/science"
            className="mb-2 inline-flex items-center gap-1 text-xs text-text-3 hover:text-accent transition-colors"
          >
            ← Science
          </Link>
          <h1 className="text-xl font-semibold tracking-tight text-text-1">Literature Search</h1>
          <p className="mt-1 text-sm text-text-3">
            Europe PMC and Crossref. Meta-analyses and systematic reviews surface first.
          </p>
        </div>
        <Link href="/science/library" className="text-xs text-accent hover:underline">
          Open saved library
        </Link>
      </header>

      <form onSubmit={handleSearch} className="space-y-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. morning light exposure circadian"
            className="field flex-1"
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || query.trim().length < 2}
            className="btn btn-accent shrink-0"
          >
            {loading ? "Searching..." : "Search"}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {["", "meta-analysis", "systematic-review", "rct", "review"].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                filter === f
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-line text-text-3 hover:border-accent/30"
              }`}
            >
              {f === "" ? "All types" : f === "rct" ? "RCT" : f.replaceAll("-", " ")}
            </button>
          ))}
        </div>
      </form>

      {error && (
        <div role="alert" className="card border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          {error}
        </div>
      )}

      {searched && results.length === 0 && !loading && !error && (
        <div className="text-center py-8 text-sm text-text-3">
          No results found. Try different keywords.
        </div>
      )}

      {results.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs text-text-3">{results.length} results</p>
          {results.map((r, i) => {
            const key = resultKey(r, i);
            const state = saveState[key];
            return (
              <Card key={key} padded>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-medium text-text-1 leading-snug">{r.title}</h3>
                    <p className="mt-1 text-xs text-text-3">
                      {r.authors.slice(0, 80)}
                      {r.authors.length > 80 ? "..." : ""}
                      {r.journal ? ` · ${r.journal}` : ""}
                      {r.year ? ` (${r.year})` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={EVIDENCE_TONES[r.evidenceType] ?? "neutral"}>
                      {r.evidenceType.replaceAll("-", " ")}
                    </Badge>
                    {r.isOpenAccess && (
                      <Badge tone="ok" className="text-[10px]">
                        OA
                      </Badge>
                    )}
                  </div>
                </div>

                {r.abstract && (
                  <p className="mt-2 text-xs text-text-3 leading-relaxed line-clamp-3">
                    {r.abstract}
                  </p>
                )}

                <div className="mt-2 flex items-center gap-3 text-xs">
                  {r.citedByCount !== null && (
                    <span className="nums text-text-3">{r.citedByCount} citations</span>
                  )}
                  {r.url && (
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent hover:underline"
                    >
                      Read source
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={state === "saving" || state === "saved"}
                    onClick={() => void handleSave(r, key)}
                    className={`transition-colors ${
                      state === "saved"
                        ? "text-ok"
                        : state === "error"
                          ? "text-danger hover:underline"
                          : "text-text-3 hover:text-accent"
                    }`}
                  >
                    {state === "saving"
                      ? "Saving..."
                      : state === "saved"
                        ? "Saved to library"
                        : state === "error"
                          ? "Retry save"
                          : "Save to library"}
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
