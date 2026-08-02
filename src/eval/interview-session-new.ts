import { existsSync } from "node:fs";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const DEFAULT_DIR = "docs/planning/interview-sessions";
const FILENAME_SAFE = /[^a-z0-9]+/g;

export interface NewSessionInput {
  dir?: string;
  date: string;
  tool: string;
  role: string;
  person?: string;
}

export interface NewSessionResult {
  path: string;
  text: string;
}

export async function createSession(input: NewSessionInput): Promise<NewSessionResult> {
  validate(input);
  const dir = input.dir ?? DEFAULT_DIR;
  await mkdir(dir, { recursive: true });

  const index = await nextIndex(dir);
  const filename = `${String(index).padStart(2, "0")}-${slug(input.tool)}-${slug(input.role)}.md`;
  const path = join(dir, filename);

  if (existsSync(path)) {
    throw new Error(`${path} already exists`);
  }

  const text = renderSession({
    date: input.date,
    tool: input.tool,
    role: input.role,
    person: input.person ?? "TODO",
  });
  await writeFile(path, text, "utf8");
  return { path, text };
}

function renderSession(input: Required<Omit<NewSessionInput, "dir">>): string {
  return `# FDE Interview Session - ${input.date} - ${input.tool} - ${input.role}

## Context
- Person: ${input.person}
- Tool: ${input.tool}
- Role / workflow: ${input.role}
- Current workaround: TODO

## Answers
1. Tool/workflow: TODO
2. Records to see first: TODO
3. Urgent/risky/stuck signals: TODO
4. Ignore/later signals: TODO
5. Fields scanned: TODO
6. Repeated actions: TODO
7. Preferred view: TODO
8. Trust breakers: TODO
9. Correction/refinement: TODO
10. Usage/substitution: TODO

## App Sketch
- App title: TODO
- Default view: TODO
- Tabs/views: TODO
- Filters: TODO
- Grouping/sorting: TODO
- Actions: TODO
- Evidence/confidence treatment: TODO
- Empty state: TODO

## Verbatim Reaction
> TODO

## Keep Building Signal
- Would use next week: TODO
- First requested change: TODO
- Pricing/value clue: TODO
- Follow-up needed: TODO
`;
}

async function nextIndex(dir: string): Promise<number> {
  if (!existsSync(dir)) return 1;
  const names = await readdir(dir);
  const used = names
    .map((name) => /^(\d+)-/.exec(name)?.[1])
    .filter((n): n is string => !!n)
    .map((n) => Number.parseInt(n, 10))
    .filter(Number.isFinite);
  return used.length === 0 ? 1 : Math.max(...used) + 1;
}

function slug(value: string): string {
  const out = value.toLowerCase().replace(FILENAME_SAFE, "-").replace(/^-|-$/g, "");
  return out || "session";
}

function validate(input: NewSessionInput): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    throw new Error("--date must be YYYY-MM-DD");
  }
  if (!input.tool.trim()) throw new Error("--tool is required");
  if (!input.role.trim()) throw new Error("--role is required");
}

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const result = await createSession({
    dir: argValue("--dir"),
    date: argValue("--date") ?? new Date().toISOString().slice(0, 10),
    tool: argValue("--tool") ?? "",
    role: argValue("--role") ?? "",
    person: argValue("--person"),
  });
  console.log(`Created ${result.path}`);
  console.log("Fill every TODO with real interview evidence, then run npm run interview:check.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(2);
  });
}
