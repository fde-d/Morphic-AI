import { QuestionTree } from "./types.js";

// Stub content for E8 plumbing. The founder interview assignment replaces this
// file's content with the real v1 tree; the compile/session contracts stay put.
export const HUBSPOT_STUB_TREE = QuestionTree.parse({
  vendorId: "hubspot",
  treeVersion: "hubspot-stub-v1",
  title: "HubSpot FDE interview",
  steps: [
    {
      id: "workflow",
      title: "Workflow",
      prompt: "Which HubSpot workflow should this app help with first?",
      kind: "choice",
      choices: [
        { value: "pipeline", label: "Pipeline follow-up" },
        { value: "support", label: "Support handoffs" },
        { value: "ops", label: "Ops cleanup" },
      ],
      followUpPrompt: "What makes this workflow painful today?",
    },
    {
      id: "hero",
      title: "Hero view",
      prompt: "What should the first view make impossible to miss?",
      kind: "choice",
      choices: [
        { value: "deadlines", label: "Deadlines and close dates" },
        { value: "replies", label: "People waiting on me" },
        { value: "confidence", label: "Low-confidence calls to review" },
      ],
    },
    {
      id: "actions",
      title: "Safe actions",
      prompt: "Which safe CRM action belongs on the first version?",
      kind: "multi-choice",
      choices: [
        { value: "add-note", label: "Add note" },
        { value: "update-deal-stage", label: "Update deal stage" },
        { value: "create-task", label: "Create task" },
      ],
      helper: "You can change this later from the spec sheet.",
    },
  ],
});
