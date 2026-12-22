"use client";

/**
 * Quiet lab-notebook annotation panel for curated evidence cards.
 * Persists to SQLite via /api/science/notes.
 */

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import type { ApiResponse } from "@/lib/api";

export type CardNoteItem = {
  id: number;
  body: string;
  createdAt: string;
};

export function CardNotes({
  cardId,
  initialNotes,
}: {
  cardId: string;
  initialNotes: readonly CardNoteItem[];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    setSaving(true);
    setError(null);
    try {
      const resp = await fetch("/api/science/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId, body: trimmed }),
      });
      const json = (await resp.json()) as ApiResponse<{ note: CardNoteItem }>;
      if (!json.ok) {
        setError(json.error);
        return;
      }
      setDraft("");
      router.refresh();
    } catch {
      setError("Could not save note.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    setError(null);
    try {
      const resp = await fetch(`/api/science/notes/${id}`, { method: "DELETE" });
      const json = (await resp.json()) as ApiResponse<unknown>;
      if (!json.ok) {
        setError(json.error);
        return;
      }
      router.refresh();
    } catch {
      setError("Could not delete note.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Card padded>
      <CardHeader
        title="Field notes"
        subtitle="Personal observations, caveats, or self-test results against this evidence card."
      />

      <form onSubmit={handleAdd} className="space-y-2">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={2}
          maxLength={4000}
          placeholder="Add an observation or citation caveat..."
          className="field w-full resize-y text-sm"
          disabled={saving}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-danger" role="alert">
            {error ?? ""}
          </span>
          <Button type="submit" size="sm" disabled={saving || draft.trim().length === 0}>
            {saving ? "Saving..." : "Save note"}
          </Button>
        </div>
      </form>

      {initialNotes.length > 0 ? (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {initialNotes.map((note) => (
            <li key={note.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-text-2">
                  {note.body}
                </p>
                <p className="nums mt-1 text-[11px] text-text-3">
                  {note.createdAt.slice(0, 10)}
                </p>
              </div>
              <button
                type="button"
                disabled={deletingId === note.id}
                onClick={() => void handleDelete(note.id)}
                className="shrink-0 text-xs text-text-3 hover:text-danger transition-colors"
              >
                {deletingId === note.id ? "Removing..." : "Remove"}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-xs text-text-3">No personal notes recorded for this card yet.</p>
      )}
    </Card>
  );
}
