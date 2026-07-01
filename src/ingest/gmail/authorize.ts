import { createServer } from "node:http";
import { loadDotEnv } from "../../env.js";
import { buildOAuthClient, consentUrl, exchangeCode } from "./auth.js";

// One-time OAuth consent (installed-app / loopback flow). Google removed the
// old copy-paste "oob" flow, so we spin up a local server on the redirect port,
// open the consent URL, and capture the code from the callback automatically.
// Run: `npm run gmail:auth` (needs GOOGLE_CLIENT_ID/SECRET and a
// GOOGLE_REDIRECT_URI of the form http://localhost:PORT).
async function main() {
  loadDotEnv();
  const client = buildOAuthClient();

  const redirect = process.env.GOOGLE_REDIRECT_URI ?? "";
  const port = loopbackPort(redirect);

  const url = consentUrl(client);
  console.log("\nOpen this URL in your browser and grant read-only Gmail access:\n");
  console.log("   " + url + "\n");
  console.log(`Waiting for the Google callback on ${redirect} …`);

  const code = await waitForCode(port);
  const refreshToken = await exchangeCode(client, code);

  console.log("\n✓ Success. Add this line to your .env:\n");
  console.log(`   GOOGLE_REFRESH_TOKEN=${refreshToken}\n`);
  console.log("Then run `npm run gmail:poll` to fetch your inbox.\n");
}

function loopbackPort(redirect: string): number {
  let parsed: URL;
  try {
    parsed = new URL(redirect);
  } catch {
    throw new Error(`GOOGLE_REDIRECT_URI must be a URL like http://localhost:3000 (got "${redirect}").`);
  }
  if (parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
    throw new Error(`gmail:auth needs a loopback GOOGLE_REDIRECT_URI (http://localhost:PORT), got "${redirect}".`);
  }
  return Number(parsed.port || "80");
}

// Start a throwaway server, resolve with the ?code= from the first callback.
function waitForCode(port: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      const query = new URL(req.url ?? "/", `http://localhost:${port}`).searchParams;
      const code = query.get("code");
      const error = query.get("error");
      res.writeHead(200, { "content-type": "text/html" });
      res.end(
        `<html><body style="font-family:sans-serif;padding:2rem">${
          code ? "Authorized. You can close this tab and return to the terminal." : `Authorization failed: ${error ?? "no code"}`
        }</body></html>`,
      );
      server.close();
      if (code) resolve(code);
      else reject(new Error(`No authorization code in callback (${error ?? "unknown error"}).`));
    });
    server.on("error", reject);
    server.listen(port);
  });
}

main().catch((err) => {
  console.error("\n✗ Authorization failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
