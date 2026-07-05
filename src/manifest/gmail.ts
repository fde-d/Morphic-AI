import { validateManifest } from "./load.js";
import gmailManifestJson from "./examples/gmail.manifest.json" with { type: "json" };

// The Gmail manifest (connector #1), run through the same validateManifest trust
// boundary `npm run manifest:check` uses — never trusted as raw JSON, `$comment`
// doc keys stripped by the loader. This is the canonical loaded object the engine
// binds to for the shipping Gmail path (E4 action registry; E3/E5 keep their own
// local copies for their drift-guard context).
export const GMAIL_MANIFEST = validateManifest(gmailManifestJson);
