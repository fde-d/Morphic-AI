import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// E8 gate checker. This is not the elicitation runtime; it is a build-time
// guard over the manual FDE sessions required before `src/elicit/` starts.

const DEFAULT_DIR = "docs/planning/interview-sessions";
const REQUIRED_COUNT = 5;
const PLACEHOLDER = /\b(TODO|TBD)\b|<[^>\n]+>/i;

const REQUIRED_SECTIONS = [
  "## Context",
  "## Answers",
  "## App Sketch",
  "## Verbatim Reaction",
  "## Keep Building Signal",
] as const;

const REQUIRED_FIELDS = [
  "Person",
  "Tool",
  "Role / workflow",
  "Current workaround",
  "App title",
  "Default view",
  "Tabs/views",
  "Filters",
  "Grouping/sorting",
  "Actions",
  "Evidence/confidence treatment",
  "Empty state",
  "Would use next week",
  "First requested change",
] as const;

export interface SessionFile {
  name: string;
  text: string;
}

export interface SessionAssessment {
  name: string;
  complete: boolean;
  issues: string[];
}

export interface GateAssessment {
  complete: boolean;
  sessions: SessionAssessment[];
  issues: string[];
}

export function assessSession(file: SessionFile): SessionAssessment {
  const issues: string[] = [];
  const text = file.text;

  for (const section of REQUIRED_SECTIONS) {
    if (!text.includes(section)) issues.push(`missing section: ${section}`);
  }

  for (let i = 1; i <= 10; i += 1) {
    const value = numberedAnswer(text, i);
    if (!isFilled(value)) issues.push(`answer ${i} is missing or still placeholder`);
  }

  for (const field of REQUIRED_FIELDS) {
    const value = fieldValue(text, field);
    if (!isFilled(value)) issues.push(`${field} is missing or still placeholder`);
  }

  if (!hasVerbatimReaction(text)) {
    issues.push("verbatim reaction must include a non-placeholder blockquote");
  }

  return { name: file.name, complete: issues.length === 0, issues };
}

export function assessSessions(files: SessionFile[], requiredCount = REQUIRED_COUNT): GateAssessment {
  const sessions = files.map(assessSession);
  const completeSessions = sessions.filter((s) => s.complete).length;
  const issues: string[] = [];

  if (sessions.length < requiredCount) {
    issues.push(`found ${sessions.length} session file(s), need ${requiredCount}`);
  }
  if (completeSessions < requiredCount) {
    issues.push(`found ${completeSessions} complete session(s), need ${requiredCount}`);
  }

  return { complete: issues.length === 0, sessions, issues };
}

function numberedAnswer(text: string, n: number): string | null {
  const escaped = String(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`^${escaped}\\.\\s+[^:]+:\\s*(.+)$`, "im").exec(text);
  return m?.[1]?.trim() ?? null;
}

function fieldValue(text: string, label: string): string | null {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`^-\\s+${escaped}:\\s*(.+)$`, "im").exec(text);
  return m?.[1]?.trim() ?? null;
}

function hasVerbatimReaction(text: string): boolean {
  const quotes = text.match(/^>\s*(.+)$/gim) ?? [];
  return quotes.some((q) => isFilled(q.replace(/^>\s*/, "")));
}

function isFilled(value: string | null): boolean {
  return !!value && !PLACEHOLDER.test(value) && value.trim().length > 0;
}

async function readSessionFiles(dir: string): Promise<SessionFile[]> {
  if (!existsSync(dir)) return [];
  const names = (await readdir(dir))
    .filter((n) => n.toLowerCase().endsWith(".md"))
    .filter((n) => !/^readme\.md$/i.test(n))
    .filter((n) => !n.startsWith("_"))
    .sort();

  return Promise.all(
    names.map(async (name) => ({
      name,
      text: await readFile(join(dir, name), "utf8"),
    })),
  );
}

async function main(): Promise<void> {
  const dir = argValue("--dir") ?? DEFAULT_DIR;
  const result = assessSessions(await readSessionFiles(dir));

  console.log(`Interview gate: ${result.complete ? "PASS" : "FAIL"}`);
  console.log(`Directory: ${dir}`);
  console.log(`Complete sessions: ${result.sessions.filter((s) => s.complete).length}/${REQUIRED_COUNT}`);

  for (const issue of result.issues) console.log(`- ${issue}`);
  for (const session of result.sessions) {
    if (session.complete) continue;
    console.log(`\n${session.name}`);
    for (const issue of session.issues) console.log(`- ${issue}`);
  }

  process.exit(result.complete ? 0 : 1);
}

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(2);
  });
}
