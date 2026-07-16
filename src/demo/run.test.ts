import { describe, expect, it } from "vitest";
import { demoProcessSpecs, demoUrls } from "./run.js";

describe("demo launcher", () => {
  it("starts the demo API and Vite app with stable local URLs", () => {
    expect(demoUrls()).toEqual({
      app: "http://127.0.0.1:5173/",
      api: "http://127.0.0.1:8787",
    });

    expect(demoProcessSpecs("node")).toEqual([
      {
        name: "api",
        command: "node",
        args: ["node_modules/tsx/dist/cli.mjs", "src/server/demo-server.ts"],
      },
      {
        name: "app",
        command: "node",
        args: ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1"],
      },
    ]);
  });
});
