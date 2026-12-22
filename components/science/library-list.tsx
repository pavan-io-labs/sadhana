"use client";

/**
 * Interactive saved-paper list with inline note editing and removal.
 */

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ApiResponse } from "@/lib/api";

export type SavedPaperItem = {
  id: number;
  title: string;
  authors: string;
  journal: string;
  year: number | null;
  abstract: string;
  url: string;
  evidenceType: string;
  citedByCount: number | null;
  note: string;
};

export function LibraryList({ papers }: { papers: readonly SavedPaperItem[] }) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draftNote, setDraftNote] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startEdit = (paper: SavedPaperItem) => {
    setEditingId(paper.id);
    setDraftNote(paper.note);
    setError(null);
  };

  const saveNote = async (id: number) => {
    setBusyId(id);
    setError(null);
    try {
      const resp = await fetch(`/api/literature/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: draftNote }),
      });
      const json = (await resp.json()) as ApiResponse<unknown>;
      if (!json.ok) {
        setError(json.error);
        return;
      }
      setEditingId(null);
      router.refresh();
    } catch {
      setError("Could not update paper note.");
    } finally {
      setBusyId(null);
    }
  };

  const removePaper = async (id: number) => {
    setBusyId(id);
    setError(null);
    try {
      const resp = await fetch(`/api/literature/${id}`, { method: "DELETE" });
      const json = (await resp.json()) as ApiResponse<unknown>;
      if (!json.ok) {
        setError(json.error);
        return;
      }
      router.refresh();
    } catch {
      setError("Could not remove paper.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      {papers.map((paper) => {
        const isEditing = editingId === paper.id;
        const isBusy = busyId === paper.id;
        return (
          <Card key={paper.id} padded>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-medium text-text-1 leading-snug">{paper.title}</h3>
                <p className="mt-1 text-xs text-text-3">
                  {paper.authors.slice(0, 80)}
                  {paper.authors.length > 80 ? "..." : ""}
                  {paper.journal ? ` · ${paper.journal}` : ""}
                  {paper.year ? ` (${paper.year})` : ""}
                </p>
              </div>
              <Badge
                tone={
                  paper.evidenceType.includes("meta") || paper.evidenceType.includes("systematic")
                    ? "ok"
                    : "neutral"
                }
              >
                {paper.evidenceType.replaceAll("-", " ")}
              </Badge>
            </div>

            {paper.abstract && (
              <p className="mt-2 text-xs text-text-3 leading-relaxed line-clamp-2">
                {paper.abstract}
              </p>
            )}

            {isEditing ? (
              <div className="mt-3 space-y-2 border-t border-line pt-3">
                <textarea
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  rows={2}
                  maxLength={4000}
                  placeholder="Write a brief takeaway or critique..."
                  className="field w-full text-xs"
                  disabled={isBusy}
                />
                <div className="flex items-center gap-2">
                  <Button size="sm" disabled={isBusy} onClick={() => void saveNote(paper.id)}>
                    {isBusy ? "Saving..." : "Save note"}
                  </Button>
                  <button
                    type="button"
                    className="text-xs text-text-3 hover:text-text-1"
                    onClick={() => setEditingId(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              paper.note && (
                <p className="mt-2 border-l-2 border-accent/40 pl-2.5 text-xs text-text-2">
                  {paper.note}
                </p>
              )
            )}

            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
              {paper.citedByCount !== null && (
                <span className="nums text-text-3">{paper.citedByCount} citations</span>
              )}
              {paper.url && (
                <a
                  href={paper.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-accent hover:underline"
                >
                  Read source
                </a>
              )}
              <button
                type="button"
                className="text-text-3 hover:text-text-1 transition-colors"
                onClick={() => startEdit(paper)}
              >
                {paper.note ? "Edit note" : "Add note"}
              </button>
              <button
                type="button"
                disabled={isBusy}
                className="ml-auto text-text-3 hover:text-danger transition-colors"
                onClick={() => void removePaper(paper.id)}
              >
                {isBusy ? "Removing..." : "Remove"}
              </button>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
