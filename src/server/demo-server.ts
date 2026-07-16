import { loadDotEnv } from "../env.js";
import { startServer } from "./server.js";

const DEMO_SPINE_PATH = "data/demo-spine.json";

loadDotEnv();

process.env.MORPHIC_SPINE_PATH = DEMO_SPINE_PATH;
process.env.ACTIONS = "mock";
process.env.CLASSIFIER = "mock";
process.env.MORPHIC_DEMO_MODE = "1";

console.log("Connector-neutral demo uses fixture adapters and leaves data/spine.json untouched.");
startServer();
