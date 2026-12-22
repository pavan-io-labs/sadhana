/**
 * Mind Gym hub: seven measured cognitive modules with monochrome typographic codes.
 */

import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { latestResult } from "@/lib/games";

export const metadata = {
  title: "Mind Gym",
  description: "Seven measured cognitive modules tracking specific attention and memory domains.",
};

type GameCard = {
  id: string;
  code: string;
  name: string;
  measures: string;
  reports: string;
  primary: string;
  unit: string;
  lowerIsBetter: boolean;
  note?: string;
};

const GAMES: GameCard[] = [
  {
    id: "pvt",
    code: "01",
    name: "PVT",
    measures: "Vigilance and sleep debt",
    reports: "Median RT, lapses > 500 ms, slowest 10%",
    primary: "Median RT",
    unit: "ms",
    lowerIsBetter: true,
    note: "Run right after waking to turn your routine into a measurable experiment.",
  },
  {
    id: "stroop",
    code: "02",
    name: "Stroop",
    measures: "Inhibitory control",
    reports: "Interference cost, accuracy",
    primary: "Interference",
    unit: "ms",
    lowerIsBetter: true,
  },
  {
    id: "nback",
    code: "03",
    name: "Dual N-Back",
    measures: "Working memory",
    reports: "d-prime, level reached",
    primary: "d'",
    unit: "",
    lowerIsBetter: false,
    note: "Near-transfer is real; far-transfer to general intelligence is contested.",
  },
  {
    id: "gonogo",
    code: "04",
    name: "Go / No-Go",
    measures: "Response inhibition",
    reports: "Commission vs omission errors, RT",
    primary: "Commissions",
    unit: "",
    lowerIsBetter: true,
  },
  {
    id: "digit-span",
    code: "05",
    name: "Digit Span",
    measures: "Verbal working memory",
    reports: "Max span (forward and backward)",
    primary: "Max span",
    unit: "",
    lowerIsBetter: false,
  },
  {
    id: "corsi",
    code: "06",
    name: "Corsi Blocks",
    measures: "Visuospatial working memory",
    reports: "Max spatial span",
    primary: "Max span",
    unit: "",
    lowerIsBetter: false,
  },
  {
    id: "insight",
    code: "07",
    name: "Insight & Reframe",
    measures: "Insight and reappraisal",
    reports: "Solve time, reframe journal",
    primary: "Solve time",
    unit: "s",
    lowerIsBetter: true,
  },
];

export default async function MindGymPage() {
  const latestResults = await Promise.all(
    GAMES.map(async (game) => ({
      game,
      latest: await latestResult(game.id as Parameters<typeof latestResult>[0]),
    })),
  );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-text-1">Mind Gym</h1>
        <p className="mt-1 text-sm text-text-3">
          Seven measured modules. Each score tracks a specific cognitive domain.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {latestResults.map(({ game, latest }) => (
          <Link key={game.id} href={`/mindgym/${game.id}`} className="group">
            <Card
              className="h-full transition-colors group-hover:border-accent/40"
              padded={false}
            >
              <div className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="nums font-mono text-xs text-text-3">{game.code}</span>
                    <div>
                      <h2 className="font-semibold text-text-1 transition-colors group-hover:text-accent">
                        {game.name}
                      </h2>
                      <p className="text-xs text-text-3">{game.measures}</p>
                    </div>
                  </div>
                  {game.id === "pvt" && (
                    <Badge tone="accent" className="text-[10px]">
                      Keystone
                    </Badge>
                  )}
                </div>

                <p className="mt-3 text-xs leading-relaxed text-text-3">{game.reports}</p>

                {game.note && (
                  <p className="mt-2 text-[11px] leading-relaxed text-text-3/80">
                    {game.note}
                  </p>
                )}

                <div className="mt-3 flex items-baseline gap-2 border-t border-line pt-3">
                  <span className="text-xs text-text-3">{game.primary}:</span>
                  {latest ? (
                    <span className="nums text-lg font-semibold text-text-1">
                      {latest.primaryMetric !== null
                        ? `${latest.primaryMetric}${game.unit ? ` ${game.unit}` : ""}`
                        : "n/a"}
                    </span>
                  ) : (
                    <span className="text-xs text-text-3/60">No sessions yet</span>
                  )}
                  {latest && (
                    <span className="nums ml-auto text-[10px] text-text-3">{latest.date}</span>
                  )}
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>

      <Card padded>
        <p className="text-xs leading-relaxed text-text-3">
          Every module is keyboard-operable with live screen-reader announcements. Practice runs
          are stored separately and excluded from trend charts.
        </p>
      </Card>
    </div>
  );
}
