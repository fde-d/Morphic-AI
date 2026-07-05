// Port over the HubSpot CRM v3 write surface (fde-engine.md E4), mirroring the
// read-side HubSpotApi (port.ts): the real client is a logic-free HTTP adapter,
// the executors depend only on this interface, so they unit-test against a fake
// with no credentials and no live mutations (the MockWriter pattern from the
// Gmail write path). Safe-writes only — no destructive actions exist in v1.

export interface CreateTaskInput {
  subject: string;
  body?: string;
  // ISO time the task is due (hs_timestamp). Executor defaults it to `now`.
  dueDate?: string;
  // Optional contact to associate the new task with.
  associatedContactId?: string;
}

export interface AddNoteInput {
  // The deal the note is attached to.
  dealId: string;
  body: string;
  // ISO time stamped on the note (hs_timestamp). Executor defaults it to `now`.
  at?: string;
}

export interface UpdateDealStageInput {
  dealId: string;
  stage: string;
}

export interface HubSpotWriter {
  createTask(input: CreateTaskInput): Promise<{ id: string }>;
  addNote(input: AddNoteInput): Promise<{ id: string }>;
  updateDealStage(input: UpdateDealStageInput): Promise<{ id: string }>;
}

// Records calls instead of hitting HubSpot. Used by tests and by the
// offline/no-write-scope path so actions degrade to no-ops safely.
export class MockHubSpotWriter implements HubSpotWriter {
  readonly calls: Array<{ op: "createTask" | "addNote" | "updateDealStage"; input: unknown }> = [];
  private seq = 0;

  // eslint-disable-next-line @typescript-eslint/require-await
  async createTask(input: CreateTaskInput): Promise<{ id: string }> {
    this.calls.push({ op: "createTask", input });
    return { id: `task-${++this.seq}` };
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async addNote(input: AddNoteInput): Promise<{ id: string }> {
    this.calls.push({ op: "addNote", input });
    return { id: `note-${++this.seq}` };
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  async updateDealStage(input: UpdateDealStageInput): Promise<{ id: string }> {
    this.calls.push({ op: "updateDealStage", input });
    return { id: input.dealId };
  }
}
