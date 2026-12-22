#!/usr/bin/env node
/**
 * Sadhana local MCP server (Model Context Protocol over stdio, JSON-RPC 2.0).
 *
 * Zero extra runtime dependencies and zero LLM calls (preserves ADR-002).
 * Connects directly to the same SQLite/libSQL database used by the web app:
 *   SADHANA_DB_URL (optional, defaults to file:<cwd>/.data/sadhana.db)
 *   SADHANA_DB_AUTH_TOKEN (optional, for remote libSQL/Turso)
 */

import { mkdirSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { createClient } from "@libsql/client";

const PROTOCOL_VERSION = "2024-11-05";
const SERVER_INFO = { name: "sadhana-mcp", version: "0.1.0" };

function resolveDbUrl() {
  const configured = process.env.SADHANA_DB_URL?.trim();
  if (configured) {
    if (configured.startsWith("file:") && !configured.startsWith("file::memory:")) {
      const filePath = configured.slice("file:".length);
      if (filePath) mkdirSync(path.dirname(filePath), { recursive: true });
    }
    return configured;
  }
  const dbPath = path.join(process.cwd(), ".data", "sadhana.db");
  mkdirSync(path.dirname(dbPath), { recursive: true });
  return `file:${dbPath}`;
}

const client = createClient({
  url: resolveDbUrl(),
  authToken: process.env.SADHANA_DB_AUTH_TOKEN?.trim() || undefined,
});

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertIsoDate(value, field = "date") {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value)) {
    throw new Error(`${field} must be YYYY-MM-DD`);
  }
  return value;
}

function asOptionalInt(value, field, min, max) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new Error(`${field} must be an integer`);
  }
  if (value < min || value > max) {
    throw new Error(`${field} must be between ${min} and ${max}`);
  }
  return value;
}

function asOptionalBoolInt(value, field) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "boolean") {
    throw new Error(`${field} must be a boolean`);
  }
  return value ? 1 : 0;
}

function asOptionalString(value, field, maxLen = 4000) {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") throw new Error(`${field} must be a string`);
  if (value.length > maxLen) throw new Error(`${field} exceeds ${maxLen} chars`);
  return value;
}

const TOOLS = [
  {
    name: "get_settings",
    description: "Read Sadhana settings (location, timezone, wake offset, sleep target, cutoffs, muted rules).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_day_log",
    description: "Read check-in, caffeine entries, and hydration total for a single YYYY-MM-DD date.",
    inputSchema: {
      type: "object",
      properties: {
        date: { type: "string", description: "Local calendar date in YYYY-MM-DD format." },
      },
      required: ["date"],
      additionalProperties: false,
    },
  },
  {
    name: "list_recent_logs",
    description: "List the most recent daily check-in rows from day_logs.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "integer", minimum: 1, maximum: 60, description: "Number of rows (default 14)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "log_check_in",
    description: "Create or update a daily check-in row in day_logs. Only provided fields are updated.",
    inputSchema: {
      type: "object",
      properties: {
        date: { type: "string", description: "YYYY-MM-DD" },
        wakeMinute: { type: "integer", minimum: -360, maximum: 1800 },
        sleepMinute: { type: "integer", minimum: -360, maximum: 2160 },
        sleepQuality: { type: "integer", minimum: 1, maximum: 5 },
        restingHr: { type: "integer", minimum: 25, maximum: 220 },
        mood: { type: "integer", minimum: 1, maximum: 5 },
        energy: { type: "integer", minimum: 1, maximum: 5 },
        hardTaskBeforeNoon: { type: "boolean" },
        morningLight: { type: "boolean" },
        notes: { type: "string" },
        tomorrowIntention: { type: "string" },
      },
      required: ["date"],
      additionalProperties: false,
    },
  },
  {
    name: "log_caffeine",
    description: "Append a caffeine intake entry for a YYYY-MM-DD date.",
    inputSchema: {
      type: "object",
      properties: {
        date: { type: "string", description: "YYYY-MM-DD" },
        atMinute: { type: "integer", minimum: 0, maximum: 1439, description: "Minutes from local midnight." },
        milligrams: { type: "integer", minimum: 1, maximum: 1000 },
        source: { type: "string", description: "Drink source, e.g. coffee, tea, espresso." },
      },
      required: ["date", "atMinute", "milligrams"],
      additionalProperties: false,
    },
  },
  {
    name: "log_hydration",
    description: "Add to or set total water intake (milliliters) for a YYYY-MM-DD date.",
    inputSchema: {
      type: "object",
      properties: {
        date: { type: "string", description: "YYYY-MM-DD" },
        milliliters: { type: "integer", minimum: 0, maximum: 15000 },
        mode: { type: "string", enum: ["add", "set"], description: "Whether to add to today's total or replace it (default add)." },
      },
      required: ["date", "milliliters"],
      additionalProperties: false,
    },
  },
  {
    name: "list_experiments",
    description: "List N-of-1 crossover experiments and their logged observations.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
];

async function handleToolCall(name, rawArgs) {
  const args = rawArgs && typeof rawArgs === "object" ? rawArgs : {};
  const nowIso = new Date().toISOString();

  switch (name) {
    case "get_settings": {
      const res = await client.execute("SELECT * FROM settings WHERE id = 1 LIMIT 1");
      if (res.rows.length === 0) return { settings: null, note: "Settings row not yet initialized." };
      return { settings: res.rows[0] };
    }

    case "get_day_log": {
      const date = assertIsoDate(args.date);
      const [dayRes, cafRes, hydRes] = await Promise.all([
        client.execute({ sql: "SELECT * FROM day_logs WHERE date = ? LIMIT 1", args: [date] }),
        client.execute({ sql: "SELECT * FROM caffeine_logs WHERE date = ? ORDER BY at_minute ASC", args: [date] }),
        client.execute({ sql: "SELECT * FROM hydration_logs WHERE date = ? LIMIT 1", args: [date] }),
      ]);
      return {
        date,
        dayLog: dayRes.rows[0] ?? null,
        caffeine: cafRes.rows,
        hydrationMl: hydRes.rows[0]?.milliliters ?? 0,
      };
    }

    case "list_recent_logs": {
      const limit = asOptionalInt(args.limit, "limit", 1, 60) ?? 14;
      const res = await client.execute({
        sql: "SELECT * FROM day_logs ORDER BY date DESC LIMIT ?",
        args: [limit],
      });
      return { count: res.rows.length, logs: res.rows };
    }

    case "log_check_in": {
      const date = assertIsoDate(args.date);
      const fieldMap = {
        wake_minute: asOptionalInt(args.wakeMinute, "wakeMinute", -360, 1800),
        sleep_minute: asOptionalInt(args.sleepMinute, "sleepMinute", -360, 2160),
        sleep_quality: asOptionalInt(args.sleepQuality, "sleepQuality", 1, 5),
        resting_hr: asOptionalInt(args.restingHr, "restingHr", 25, 220),
        mood: asOptionalInt(args.mood, "mood", 1, 5),
        energy: asOptionalInt(args.energy, "energy", 1, 5),
        hard_task_before_noon: asOptionalBoolInt(args.hardTaskBeforeNoon, "hardTaskBeforeNoon"),
        morning_light: asOptionalBoolInt(args.morningLight, "morningLight"),
        notes: asOptionalString(args.notes, "notes"),
        tomorrow_intention: asOptionalString(args.tomorrowIntention, "tomorrowIntention", 500),
      };

      const entries = Object.entries(fieldMap).filter(([, v]) => v !== undefined);
      if (entries.length === 0) {
        await client.execute({
          sql: "INSERT INTO day_logs (date, created_at, updated_at) VALUES (?, ?, ?) ON CONFLICT(date) DO NOTHING",
          args: [date, nowIso, nowIso],
        });
      } else {
        const cols = ["date", ...entries.map(([k]) => k), "created_at", "updated_at"];
        const vals = [date, ...entries.map(([, v]) => v), nowIso, nowIso];
        const placeholders = cols.map(() => "?").join(", ");
        const updates = [...entries.map(([k]) => `${k} = excluded.${k}`), "updated_at = excluded.updated_at"].join(", ");
        await client.execute({
          sql: `INSERT INTO day_logs (${cols.join(", ")}) VALUES (${placeholders}) ON CONFLICT(date) DO UPDATE SET ${updates}`,
          args: vals,
        });
      }

      const updated = await client.execute({
        sql: "SELECT * FROM day_logs WHERE date = ? LIMIT 1",
        args: [date],
      });
      return { saved: true, dayLog: updated.rows[0] ?? null };
    }

    case "log_caffeine": {
      const date = assertIsoDate(args.date);
      const atMinute = asOptionalInt(args.atMinute, "atMinute", 0, 1439);
      const milligrams = asOptionalInt(args.milligrams, "milligrams", 1, 1000);
      if (atMinute === undefined || milligrams === undefined) {
        throw new Error("atMinute and milligrams are required integers");
      }
      const source = asOptionalString(args.source, "source", 64) ?? "coffee";
      const res = await client.execute({
        sql: "INSERT INTO caffeine_logs (date, at_minute, milligrams, source, created_at) VALUES (?, ?, ?, ?, ?)",
        args: [date, atMinute, milligrams, source, nowIso],
      });
      return { saved: true, id: Number(res.lastInsertRowid), date, atMinute, milligrams, source };
    }

    case "log_hydration": {
      const date = assertIsoDate(args.date);
      const milliliters = asOptionalInt(args.milliliters, "milliliters", 0, 15000);
      if (milliliters === undefined) throw new Error("milliliters is required");
      const mode = args.mode === "set" ? "set" : "add";

      const updateExpr =
        mode === "add"
          ? "MIN(15000, hydration_logs.milliliters + excluded.milliliters)"
          : "excluded.milliliters";
      await client.execute({
        sql: `INSERT INTO hydration_logs (date, milliliters, updated_at) VALUES (?, ?, ?) ON CONFLICT(date) DO UPDATE SET milliliters = ${updateExpr}, updated_at = excluded.updated_at`,
        args: [date, milliliters, nowIso],
      });
      const updated = await client.execute({
        sql: "SELECT milliliters FROM hydration_logs WHERE date = ? LIMIT 1",
        args: [date],
      });
      const nextTotal = Number(updated.rows[0]?.milliliters ?? milliliters);
      return { saved: true, date, milliliters: nextTotal, mode };
    }

    case "list_experiments": {
      const expRes = await client.execute("SELECT * FROM experiments ORDER BY id DESC");
      const logRes = await client.execute("SELECT * FROM experiment_logs ORDER BY date DESC");
      const byExp = new Map();
      for (const row of logRes.rows) {
        const id = Number(row.experiment_id);
        const list = byExp.get(id) ?? [];
        list.push(row);
        byExp.set(id, list);
      }
      return {
        experiments: expRes.rows.map((exp) => ({
          ...exp,
          logs: byExp.get(Number(exp.id)) ?? [],
        })),
      };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function sendError(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

async function handleMessage(msg) {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return;

  const { id, method, params } = msg;
  const isNotification = id === undefined;

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return;
  }

  try {
    switch (method) {
      case "initialize":
        send({
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: SERVER_INFO,
          },
        });
        return;

      case "ping":
        send({ jsonrpc: "2.0", id, result: {} });
        return;

      case "tools/list":
        send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
        return;

      case "tools/call": {
        const toolName = params?.name;
        const toolArgs = params?.arguments;
        try {
          const data = await handleToolCall(toolName, toolArgs);
          send({
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
              isError: false,
            },
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          const hint = message.includes("no such table")
            ? " (Database schema not initialized yet; run `npm run db:migrate` or open the web app once.)"
            : "";
          send({
            jsonrpc: "2.0",
            id,
            result: {
              content: [{ type: "text", text: `${message}${hint}` }],
              isError: true,
            },
          });
        }
        return;
      }

      default:
        if (!isNotification) sendError(id, -32601, `Method not found: ${method}`);
    }
  } catch (err) {
    if (!isNotification) {
      sendError(id, -32603, err instanceof Error ? err.message : String(err));
    }
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
let queue = Promise.resolve();
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    sendError(null, -32700, "Parse error");
    return;
  }
  queue = queue.then(() => handleMessage(parsed));
});
rl.on("close", () => {
  void queue.finally(() => {
    client.close();
  });
});
