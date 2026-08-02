import { VendorManifest } from "../manifest/schema.js";
import { FixtureConnectorAdapter, type ConnectorAdapter } from "./connector.js";
import { MvpRecord, type MvpRecord as RecordValue } from "./types.js";

export function createFixtureConnectors(now: Date = new Date()): ConnectorAdapter[] {
  return [createOperationsConnector(now), createRequestsConnector(now)];
}

export function createOperationsConnector(now: Date = new Date()): ConnectorAdapter {
  const manifest = VendorManifest.parse({
    vendorId: "fixture-operations",
    displayName: "Operations sample",
    tier: 3,
    auth: { strategy: "none", scopes: [] },
    limits: { maxRequests: 1000, windowMs: 1000 },
    objectTypes: [
      {
        name: "work_item",
        lastModifiedProp: "updated_at",
        fields: [
          { name: "title", kind: "string", mapsTo: "title" },
          { name: "state", kind: "enum", values: ["open", "blocked", "review", "resolved", "deferred"], mapsTo: "status" },
          { name: "owner", kind: "string", mapsTo: "party" },
          { name: "priority", kind: "enum", values: ["critical", "high", "normal"] },
          { name: "due_at", kind: "date", mapsTo: "dueDate" },
          { name: "created_at", kind: "date", mapsTo: "createdAt" },
          { name: "updated_at", kind: "date", mapsTo: "updatedAt" },
        ],
      },
    ],
    associations: [],
    taxonomy: {
      labels: [
        { name: "blocked", description: "Work cannot progress without intervention." },
        { name: "due_soon", description: "Work has a near-term deadline and needs attention." },
        { name: "ready_for_review", description: "Work is waiting for an owner decision." },
        { name: "on_track", description: "Work is progressing without immediate intervention." },
      ],
      rules: [],
      promptTemplate: "Classify operational work using the supplied evidence and team intent.",
    },
    fieldCatalog: {
      filterable: ["label", "status", "dueDate", "confidence"],
      groupable: ["label", "status"],
      sortable: ["dueDate", "updatedAt", "confidence"],
      defaultView: "Needs attention",
    },
    actions: [
      { name: "resolve", safety: "safe-write", target: "work_item", params: [], executorRef: "fixture.operations.resolve" },
      { name: "defer", safety: "safe-write", target: "work_item", params: [], executorRef: "fixture.operations.defer" },
    ],
  });

  const records = [
    record({
      id: "fixture-operations:work_item:launch-checklist",
      vendorId: manifest.vendorId,
      objectType: "work_item",
      title: "Finish launch readiness checklist",
      owner: "Maya Chen",
      status: "blocked",
      createdAt: offset(now, -8),
      updatedAt: offset(now, -0.2),
      dueDate: offset(now, 1),
      payload: { priority: "critical", blocker: "Security review has no owner" },
      judgment: {
        label: "blocked",
        summary: "Launch is blocked by an unowned security review.",
        evidence: "The security review is incomplete and no owner is assigned.",
        confidence: 0.97,
        attention: true,
        recommendedAction: "resolve",
      },
    }),
    record({
      id: "fixture-operations:work_item:pricing-copy",
      vendorId: manifest.vendorId,
      objectType: "work_item",
      title: "Approve pricing page copy",
      owner: "Alex Morgan",
      status: "review",
      createdAt: offset(now, -4),
      updatedAt: offset(now, -0.5),
      dueDate: offset(now, 2),
      payload: { priority: "high", version: "v3" },
      judgment: {
        label: "ready_for_review",
        summary: "The final copy is waiting for a founder decision.",
        evidence: "Version 3 is marked final and has been waiting in review since yesterday.",
        confidence: 0.91,
        attention: true,
        recommendedAction: "resolve",
      },
    }),
    record({
      id: "fixture-operations:work_item:partner-data",
      vendorId: manifest.vendorId,
      objectType: "work_item",
      title: "Send partner onboarding dataset",
      owner: "Jordan Lee",
      status: "open",
      createdAt: offset(now, -3),
      updatedAt: offset(now, -1),
      dueDate: offset(now, 0.4),
      payload: { priority: "high", partner: "Northstar" },
      judgment: {
        label: "due_soon",
        summary: "A partner deliverable is due within one day.",
        evidence: "The committed delivery date is tomorrow and the dataset is not marked sent.",
        confidence: 0.94,
        attention: true,
        recommendedAction: "defer",
      },
    }),
    record({
      id: "fixture-operations:work_item:analytics-review",
      vendorId: manifest.vendorId,
      objectType: "work_item",
      title: "Review weekly activation metrics",
      owner: "Sam Rivera",
      status: "open",
      createdAt: offset(now, -2),
      updatedAt: offset(now, -0.1),
      dueDate: offset(now, 5),
      payload: { priority: "normal" },
      judgment: {
        label: "on_track",
        summary: "The review is scheduled and has no current blocker.",
        evidence: "The metric snapshot is ready and the review is five days away.",
        confidence: 0.86,
        attention: false,
        recommendedAction: null,
      },
    }),
    record({
      id: "fixture-operations:work_item:release-notes",
      vendorId: manifest.vendorId,
      objectType: "work_item",
      title: "Draft release notes",
      owner: "Priya Shah",
      status: "open",
      createdAt: offset(now, -1),
      updatedAt: offset(now, -0.3),
      dueDate: offset(now, 4),
      payload: { priority: "normal" },
      judgment: {
        label: "on_track",
        summary: "Drafting is in progress with adequate time remaining.",
        evidence: "The owner updated the draft today and the deadline is four days away.",
        confidence: 0.82,
        attention: false,
        recommendedAction: null,
      },
    }),
  ];

  return new FixtureConnectorAdapter(
    manifest,
    "A neutral work queue with deadlines, owners, blockers, and safe mock actions.",
    records,
    {
      "fixture.operations.resolve": {
        describe: (value) => `Mark “${value.item.title}” resolved and remove it from attention.`,
        apply: (value) => update(value, {
          status: "resolved",
          label: "on_track",
          attention: false,
          summary: "Resolved through the Morphic preview-and-confirm action flow.",
          recommendedAction: null,
        }),
      },
      "fixture.operations.defer": {
        describe: (value) => `Move “${value.item.title}” out by three days and clear today's alert.`,
        apply: (value) => {
          const next = update(value, {
            status: "deferred",
            label: "on_track",
            attention: false,
            summary: "Deferred three days with the change captured in the audit trail.",
            recommendedAction: null,
          });
          next.item.dueDate = shift(next.item.dueDate, 3);
          return next;
        },
      },
    },
  );
}

export function createRequestsConnector(now: Date = new Date()): ConnectorAdapter {
  const manifest = VendorManifest.parse({
    vendorId: "fixture-requests",
    displayName: "Requests sample",
    tier: 3,
    auth: { strategy: "none", scopes: [] },
    limits: { maxRequests: 1000, windowMs: 1000 },
    objectTypes: [
      {
        name: "request",
        lastModifiedProp: "updated_at",
        fields: [
          { name: "summary", kind: "string", mapsTo: "title" },
          { name: "state", kind: "enum", values: ["new", "open", "assigned", "acknowledged", "closed"], mapsTo: "status" },
          { name: "requester", kind: "string", mapsTo: "party" },
          { name: "severity", kind: "enum", values: ["urgent", "high", "normal"] },
          { name: "created_at", kind: "date", mapsTo: "createdAt" },
          { name: "updated_at", kind: "date", mapsTo: "updatedAt" },
        ],
      },
    ],
    associations: [],
    taxonomy: {
      labels: [
        { name: "escalate", description: "The request has material risk and needs immediate ownership." },
        { name: "needs_response", description: "The requester is waiting for a human response." },
        { name: "monitor", description: "The request is active but does not need immediate intervention." },
      ],
      rules: [],
      promptTemplate: "Classify incoming requests using evidence, urgency, and the user's operating goal.",
    },
    fieldCatalog: {
      filterable: ["label", "status", "confidence"],
      groupable: ["label", "status"],
      sortable: ["updatedAt", "confidence"],
      defaultView: "Needs attention",
    },
    actions: [
      { name: "acknowledge", safety: "safe-write", target: "request", params: [], executorRef: "fixture.requests.acknowledge" },
      { name: "assign", safety: "safe-write", target: "request", params: [], executorRef: "fixture.requests.assign" },
    ],
  });

  const records = [
    record({
      id: "fixture-requests:request:payment-failure",
      vendorId: manifest.vendorId,
      objectType: "request",
      title: "Payment failure affecting renewals",
      owner: "Taylor Brooks",
      status: "new",
      createdAt: offset(now, -1),
      updatedAt: offset(now, -0.05),
      payload: { severity: "urgent", account: "Acme Labs" },
      judgment: {
        label: "escalate",
        summary: "A revenue-impacting failure has no owner.",
        evidence: "Three renewal payments failed in the last hour and the request is still unassigned.",
        confidence: 0.98,
        attention: true,
        recommendedAction: "assign",
      },
    }),
    record({
      id: "fixture-requests:request:export-question",
      vendorId: manifest.vendorId,
      objectType: "request",
      title: "Customer asks how to export reports",
      owner: "Nora Kim",
      status: "open",
      createdAt: offset(now, -2),
      updatedAt: offset(now, -0.7),
      payload: { severity: "normal", account: "Brightside" },
      judgment: {
        label: "needs_response",
        summary: "The customer has been waiting for a straightforward response.",
        evidence: "The request has no reply after the customer clarified the desired report format.",
        confidence: 0.9,
        attention: true,
        recommendedAction: "acknowledge",
      },
    }),
    record({
      id: "fixture-requests:request:integration-delay",
      vendorId: manifest.vendorId,
      objectType: "request",
      title: "Integration setup is one day behind",
      owner: "Devon Patel",
      status: "assigned",
      createdAt: offset(now, -5),
      updatedAt: offset(now, -0.4),
      payload: { severity: "high", account: "Orbit Systems", assignee: "Devon Patel" },
      judgment: {
        label: "monitor",
        summary: "The delay is owned and has an active recovery plan.",
        evidence: "An assignee posted a recovery update four hours ago with the next checkpoint.",
        confidence: 0.84,
        attention: false,
        recommendedAction: null,
      },
    }),
    record({
      id: "fixture-requests:request:feature-feedback",
      vendorId: manifest.vendorId,
      objectType: "request",
      title: "Feature feedback for saved filters",
      owner: "Elena Garcia",
      status: "acknowledged",
      createdAt: offset(now, -7),
      updatedAt: offset(now, -1.2),
      payload: { severity: "normal", account: "Cedar Works" },
      judgment: {
        label: "monitor",
        summary: "Feedback is acknowledged and routed to the product backlog.",
        evidence: "The requester received confirmation and no follow-up commitment is overdue.",
        confidence: 0.88,
        attention: false,
        recommendedAction: null,
      },
    }),
  ];

  return new FixtureConnectorAdapter(
    manifest,
    "A second contract fixture with different fields, taxonomy, and actions.",
    records,
    {
      "fixture.requests.acknowledge": {
        describe: (value) => `Acknowledge “${value.item.title}” and clear the response alert.`,
        apply: (value) => update(value, {
          status: "acknowledged",
          label: "monitor",
          attention: false,
          summary: "Acknowledged through the registered mock action.",
          recommendedAction: null,
        }),
      },
      "fixture.requests.assign": {
        describe: (value) => `Assign “${value.item.title}” to the response owner and clear escalation.`,
        apply: (value) => {
          const next = update(value, {
            status: "assigned",
            label: "monitor",
            attention: false,
            summary: "Assigned to the response owner through a confirmed action.",
            recommendedAction: null,
          });
          next.item.payload = { ...next.item.payload, assignee: "Response owner" };
          return next;
        },
      },
    },
  );
}

interface RecordInput {
  id: string;
  vendorId: string;
  objectType: string;
  title: string;
  owner: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  dueDate?: string;
  payload: Record<string, unknown>;
  judgment: RecordValue["judgment"];
}

function record(input: RecordInput): MvpRecord {
  return MvpRecord.parse({
    item: {
      id: input.id,
      vendorId: input.vendorId,
      objectType: input.objectType,
      title: input.title,
      parties: [{ name: input.owner }],
      createdAt: input.createdAt,
      updatedAt: input.updatedAt,
      ...(input.dueDate ? { dueDate: input.dueDate } : {}),
      status: input.status,
      sourceRef: `fixture://${input.id}`,
      payload: input.payload,
    },
    judgment: input.judgment,
  });
}

function update(
  value: MvpRecord,
  changes: {
    status: string;
    label: string;
    attention: boolean;
    summary: string;
    recommendedAction: string | null;
  },
): MvpRecord {
  return MvpRecord.parse({
    ...value,
    item: { ...value.item, status: changes.status, updatedAt: new Date().toISOString() },
    judgment: {
      ...value.judgment,
      label: changes.label,
      attention: changes.attention,
      summary: changes.summary,
      recommendedAction: changes.recommendedAction,
    },
  });
}

function offset(now: Date, days: number): string {
  return new Date(now.getTime() + days * 86_400_000).toISOString();
}

function shift(value: string | undefined, days: number): string | undefined {
  if (!value) return undefined;
  return new Date(Date.parse(value) + days * 86_400_000).toISOString();
}
