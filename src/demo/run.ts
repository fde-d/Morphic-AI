import { spawn, type ChildProcess } from "node:child_process";
import { pathToFileURL } from "node:url";

export interface DemoProcessSpec {
  name: string;
  command: string;
  args: string[];
}

export function demoProcessSpecs(nodePath = process.execPath): DemoProcessSpec[] {
  return [
    {
      name: "api",
      command: nodePath,
      args: ["node_modules/tsx/dist/cli.mjs", "src/server/demo-server.ts"],
    },
    {
      name: "app",
      command: nodePath,
      args: ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1"],
    },
  ];
}

export function demoUrls(): { app: string; api: string } {
  return {
    app: "http://127.0.0.1:5173/",
    api: "http://127.0.0.1:8787",
  };
}

function start(spec: DemoProcessSpec): ChildProcess {
  const child = spawn(spec.command, spec.args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: "inherit",
    windowsHide: true,
  });

  child.on("error", (err) => {
    console.error(`[${spec.name}] failed to start: ${err.message}`);
  });

  return child;
}

function stop(children: ChildProcess[]): void {
  for (const child of children) {
    if (!child.killed && child.exitCode === null) child.kill();
  }
}

function main(): void {
  const urls = demoUrls();
  console.log("Starting Morphic demo...");
  console.log(`App: ${urls.app}`);
  console.log(`API: ${urls.api}`);
  console.log("Press Ctrl+C to stop both processes.");

  const children = demoProcessSpecs().map(start);
  let shuttingDown = false;

  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    stop(children);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  process.on("exit", shutdown);

  for (const child of children) {
    child.on("exit", (code, signal) => {
      if (shuttingDown) return;
      shuttingDown = true;
      const reason = signal ? signal : `code ${code ?? 0}`;
      console.error(`Demo process exited (${reason}); stopping the rest.`);
      stop(children);
      process.exit(code ?? 1);
    });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
