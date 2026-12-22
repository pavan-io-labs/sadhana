"use client";

/**
 * Interactive N-of-1 lab notebook for starting crossover protocols, logging today's
 * assigned arm (with one-click prefill from today's logged metrics), inspecting the
 * observation ledger, managing lifecycle status, and reviewing permutation receipts.
 */

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import type { ApiResponse } from "@/lib/api";
import {
  assignedArmForDay,
  EXPERIMENT_PROTOCOLS,
  type ExperimentAnalysis,
} from "@/lib/experiments";
import { daysBetween, parseISODate } from "@/lib/time";

export type ExperimentItem = {
  id: number;
  protocolSlug: string;
  title: string;
  armA: string;
  armB: string;
  outcomeMetric: string;
  unit: string;
  suggestedValue: number | null;
  startedOn: string;
  durationDays: number;
  status: "active" | "completed" | "archived";
  logs: { id: number; date: string; arm: "A" | "B"; value: number | null; note: string }[];
  analysis: ExperimentAnalysis;
};

const VERDICT_LABEL: Record<ExperimentAnalysis["verdict"], { text: string; tone: "neutral" | "info" | "ok" }> = {
  insufficient: { text: "Need >= 4 pairs", tone: "neutral" },
  directional: { text: "Directional", tone: "info" },
  supported: { text: "Supported (p < 0.05)", tone: "ok" },
};

const STATUS_LABEL: Record<ExperimentItem["status"], { text: string; tone: "neutral" | "info" | "ok" }> = {
  active: { text: "Active", tone: "info" },
  completed: { text: "Completed", tone: "ok" },
  archived: { text: "Archived", tone: "neutral" },
};

const METRIC_LABEL: Record<string, string> = {
  sleepMinutes: "Sleep duration",
  pvtMedianRt: "PVT median RT",
  restingHr: "Resting HR",
  sleepQuality: "Sleep quality",
  energy: "Energy",
};

function formatMetricValue(value: number, unit: string): string {
  return unit.startsWith("/") ? `${value}${unit}` : `${value} ${unit}`;
}

export function ExperimentsView({
  todayISO,
  experiments,
}: {
  todayISO: string;
  experiments: readonly ExperimentItem[];
}) {
  const router = useRouter();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [valDrafts, setValDrafts] = useState<Record<number, string>>({});
  const [armDrafts, setArmDrafts] = useState<Record<number, "A" | "B">>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
  const [openLedgers, setOpenLedgers] = useState<Record<number, boolean>>({});
  const [statusMsg, setStatusMsg] = useState("");

  const startProtocol = async (slug: string) => {
    setBusyKey(slug);
    setStatusMsg("");
    try {
      const resp = await fetch("/api/experiments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ protocolSlug: slug, startedOn: todayISO }),
      });
      const json = (await resp.json()) as ApiResponse<unknown>;
      if (!json.ok) {
        setStatusMsg(json.error);
        return;
      }
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const logToday = async (exp: ExperimentItem, assigned: "A" | "B") => {
    const raw = (valDrafts[exp.id] ?? "").trim();
    const num = raw ? Number(raw) : null;
    if (raw && !Number.isFinite(num)) {
      setStatusMsg("Enter a valid numeric outcome.");
      return;
    }
    setBusyKey(`log-${exp.id}`);
    setStatusMsg("");
    try {
      const resp = await fetch("/api/experiments/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          experimentId: exp.id,
          date: todayISO,
          arm: armDrafts[exp.id] ?? assigned,
          value: num,
          note: noteDrafts[exp.id] ?? "",
        }),
      });
      const json = (await resp.json()) as ApiResponse<unknown>;
      if (!json.ok) {
        setStatusMsg(json.error);
        return;
      }
      setValDrafts((p) => ({ ...p, [exp.id]: "" }));
      setNoteDrafts((p) => ({ ...p, [exp.id]: "" }));
      setStatusMsg(`Recorded observation for ${todayISO}.`);
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const setStatus = async (id: number, status: ExperimentItem["status"]) => {
    setBusyKey(`status-${id}`);
    setStatusMsg("");
    try {
      const resp = await fetch(`/api/experiments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = (await resp.json()) as ApiResponse<unknown>;
      if (!json.ok) {
        setStatusMsg(json.error);
        return;
      }
      setStatusMsg(`Trial marked ${status}.`);
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const removeExperiment = async (id: number) => {
    if (!window.confirm("Delete this trial and all of its logged observations?")) return;
    setBusyKey(`delete-${id}`);
    setStatusMsg("");
    try {
      const resp = await fetch(`/api/experiments/${id}`, { method: "DELETE" });
      const json = (await resp.json()) as ApiResponse<unknown>;
      if (!json.ok) {
        setStatusMsg(json.error);
        return;
      }
      setStatusMsg("Deleted trial.");
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {statusMsg ? (
        <p role="status" className="text-xs text-text-2">
          {statusMsg}
        </p>
      ) : null}

      {experiments.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-text-3">
            Running and completed
          </h2>
          {experiments.map((exp) => {
            const offset = Math.max(
              0,
              daysBetween(parseISODate(exp.startedOn), parseISODate(todayISO)),
            );
            const assigned = assignedArmForDay(offset);
            const selectedArm = armDrafts[exp.id] ?? assigned;
            const verdict = VERDICT_LABEL[exp.analysis.verdict];
            const statusMeta = STATUS_LABEL[exp.status];
            const todayLog = exp.logs.find((l) => l.date === todayISO);
            const ledgerOpen = Boolean(openLedgers[exp.id]);

            return (
              <Card key={exp.id} padded>
                <CardHeader
                  title={exp.title}
                  subtitle={`Started ${exp.startedOn} · Day ${offset + 1}/${exp.durationDays} · Outcome: ${METRIC_LABEL[exp.outcomeMetric] ?? exp.outcomeMetric} (${exp.unit})`}
                  aside={
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={statusMeta.tone}>{statusMeta.text}</Badge>
                      <Badge tone={verdict.tone}>{verdict.text}</Badge>
                    </div>
                  }
                />

                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-line bg-surface-2/40 px-3 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-text-3">Arm A mean</p>
                    <p className="nums mt-0.5 text-sm font-semibold text-text-1">
                      {exp.analysis.meanA ?? "n/a"}
                    </p>
                    <p className="text-[10px] text-text-3">n = {exp.analysis.countA}</p>
                  </div>
                  <div className="rounded-lg border border-line bg-surface-2/40 px-3 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-text-3">Arm B mean</p>
                    <p className="nums mt-0.5 text-sm font-semibold text-text-1">
                      {exp.analysis.meanB ?? "n/a"}
                    </p>
                    <p className="text-[10px] text-text-3">n = {exp.analysis.countB}</p>
                  </div>
                  <div className="rounded-lg border border-line bg-surface-2/40 px-3 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-text-3">Effect (dz)</p>
                    <p className="nums mt-0.5 text-sm font-semibold text-text-1">
                      {exp.analysis.effectSizeDz ?? "n/a"}
                    </p>
                    <p className="text-[10px] text-text-3">diff {exp.analysis.meanDiff ?? "n/a"}</p>
                  </div>
                  <div className="rounded-lg border border-line bg-surface-2/40 px-3 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-text-3">Permutation p</p>
                    <p className="nums mt-0.5 text-sm font-semibold text-accent">
                      {exp.analysis.pValue ?? "n/a"}
                    </p>
                    <p className="text-[10px] text-text-3">{exp.analysis.pairs} paired</p>
                  </div>
                </div>

                {exp.status === "active" && (
                  <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-4">
                    <div className="text-xs text-text-3">
                      <span className="block mb-1">
                        Today ({assigned === "A" ? `Arm A: ${exp.armA}` : `Arm B: ${exp.armB}`})
                      </span>
                      <div className="flex gap-1.5">
                        {(["A", "B"] as const).map((arm) => (
                          <button
                            key={arm}
                            type="button"
                            onClick={() => setArmDrafts((p) => ({ ...p, [exp.id]: arm }))}
                            className={`rounded-md border px-2.5 py-1 text-xs ${
                              selectedArm === arm
                                ? "border-accent bg-accent/15 text-accent"
                                : "border-line text-text-3"
                            }`}
                          >
                            Arm {arm}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="number"
                      step="0.1"
                      placeholder={
                        todayLog?.value !== null && todayLog?.value !== undefined
                          ? String(todayLog.value)
                          : exp.suggestedValue !== null
                            ? String(exp.suggestedValue)
                            : "Outcome"
                      }
                      value={valDrafts[exp.id] ?? ""}
                      onChange={(e) => setValDrafts((p) => ({ ...p, [exp.id]: e.target.value }))}
                      className="field nums w-28 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Optional note"
                      value={noteDrafts[exp.id] ?? ""}
                      onChange={(e) => setNoteDrafts((p) => ({ ...p, [exp.id]: e.target.value }))}
                      className="field flex-1 min-w-[140px] text-xs"
                    />
                    <Button
                      size="sm"
                      disabled={busyKey === `log-${exp.id}`}
                      onClick={() => void logToday(exp, assigned)}
                    >
                      {todayLog ? "Update today" : "Log today"}
                    </Button>
                    {exp.suggestedValue !== null && (
                      <button
                        type="button"
                        onClick={() =>
                          setValDrafts((p) => ({ ...p, [exp.id]: String(exp.suggestedValue) }))
                        }
                        className="nums w-full text-left text-[11px] text-accent hover:underline sm:w-auto sm:ml-auto"
                      >
                        Use today: {formatMetricValue(exp.suggestedValue, exp.unit)}
                      </button>
                    )}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setOpenLedgers((p) => ({ ...p, [exp.id]: !ledgerOpen }))}
                    className="text-text-2 hover:text-text-1 transition-colors"
                  >
                    {ledgerOpen ? "Hide observations" : `Observations (${exp.logs.length})`}
                  </button>
                  <div className="ml-auto flex items-center gap-3">
                    {exp.status === "active" ? (
                      <>
                        <button
                          type="button"
                          disabled={busyKey === `status-${exp.id}`}
                          onClick={() => void setStatus(exp.id, "completed")}
                          className="text-text-3 hover:text-ok transition-colors"
                        >
                          Complete
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `status-${exp.id}`}
                          onClick={() => void setStatus(exp.id, "archived")}
                          className="text-text-3 hover:text-text-1 transition-colors"
                        >
                          Archive
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busyKey === `status-${exp.id}`}
                        onClick={() => void setStatus(exp.id, "active")}
                        className="text-text-3 hover:text-accent transition-colors"
                      >
                        Reopen
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyKey === `delete-${exp.id}`}
                      onClick={() => void removeExperiment(exp.id)}
                      className="text-text-3 hover:text-danger transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {ledgerOpen && (
                  <div className="mt-3 overflow-x-auto rounded-lg border border-line">
                    {exp.logs.length === 0 ? (
                      <p className="px-3 py-2 text-xs text-text-3">No observations logged yet.</p>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-line bg-surface-2/40 text-[10px] uppercase tracking-wider text-text-3">
                          <tr>
                            <th className="px-3 py-1.5">Date</th>
                            <th className="px-3 py-1.5">Arm</th>
                            <th className="px-3 py-1.5">Value</th>
                            <th className="px-3 py-1.5">Note</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {exp.logs.map((row) => (
                            <tr key={row.id}>
                              <td className="nums px-3 py-1.5 text-text-2">{row.date}</td>
                              <td className="px-3 py-1.5 text-text-1">Arm {row.arm}</td>
                              <td className="nums px-3 py-1.5 text-text-1">
                                {row.value !== null ? formatMetricValue(row.value, exp.unit) : "n/a"}
                              </td>
                              <td className="px-3 py-1.5 text-text-3">{row.note || ""}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-text-3">
          Pre-registered protocols
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {EXPERIMENT_PROTOCOLS.map((proto) => (
            <Card key={proto.slug} padded>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-text-1">{proto.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-text-3">{proto.hypothesis}</p>
                </div>
                <Badge tone="neutral">{proto.defaultDays}d</Badge>
              </div>
              <div className="mt-3 space-y-1 text-[11px] text-text-2">
                <p>Arm A: {proto.armA}</p>
                <p>Arm B: {proto.armB}</p>
                <p className="text-text-3">
                  Outcome: {METRIC_LABEL[proto.outcomeMetric] ?? proto.outcomeMetric} ({proto.unit})
                </p>
              </div>
              <div className="mt-4">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busyKey === proto.slug}
                  onClick={() => void startProtocol(proto.slug)}
                >
                  {busyKey === proto.slug ? "Starting..." : "Start protocol"}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
