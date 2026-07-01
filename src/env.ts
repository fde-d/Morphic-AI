// Load a local .env into process.env for CLI scripts (eval, gmail:auth,
// gmail:poll). Uses Node's built-in loader (no dotenv dependency). A missing
// .env is fine — real env vars may already be set in the shell / CI.
export function loadDotEnv(path = ".env"): void {
  const loader = (process as unknown as { loadEnvFile?: (p: string) => void }).loadEnvFile;
  if (typeof loader !== "function") return;
  try {
    loader.call(process, path);
  } catch {
    // No .env file, or unreadable — ignore and fall back to existing env.
  }
}
