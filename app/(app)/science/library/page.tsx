/**
 * Science library: saved papers with personal notes and removal.
 */

import Link from "next/link";
import { LibraryList } from "@/components/science/library-list";
import { Card } from "@/components/ui/card";
import { getSavedPapers } from "@/lib/literature";

export const metadata = {
  title: "Library",
  description: "Saved papers from the literature search.",
};

export default async function ScienceLibraryPage() {
  const papers = await getSavedPapers(100);

  return (
    <div className="space-y-6">
      <header>
        <Link
          href="/science"
          className="mb-2 inline-flex items-center gap-1 text-xs text-text-3 hover:text-accent transition-colors"
        >
          ← Science
        </Link>
        <h1 className="text-xl font-semibold tracking-tight text-text-1">Library</h1>
        <p className="mt-1 text-sm text-text-3">
          {papers.length} saved paper{papers.length !== 1 ? "s" : ""}
        </p>
      </header>

      {papers.length === 0 ? (
        <Card padded>
          <div className="py-6 text-center text-sm text-text-3">
            No papers saved yet.{" "}
            <Link href="/science/search" className="text-accent hover:underline">
              Search the literature
            </Link>{" "}
            and save papers here.
          </div>
        </Card>
      ) : (
        <LibraryList papers={papers} />
      )}
    </div>
  );
}
