import { describe, expect, it } from "vitest";
import { MockGenerator } from "./mock-generator.js";
import { ViewSpec } from "./types.js";

const gen = new MockGenerator();

describe("MockGenerator", () => {
  it("maps 'calendar' to a due-date calendar view", async () => {
    const spec = await gen.generate("show my deadlines as a calendar");
    expect(spec).not.toBeNull();
    expect(spec!.layout).toBe("calendar");
    expect(spec!.groupBy).toBe("dueDate");
    // "deadlines" means dated emails of any action type — a form due Friday is
    // a deadline to the user, so the filter is has-a-due-date, not actionType.
    expect(spec!.filter.hasDueDate).toBe(true);
    expect(spec!.filter.actionTypes).toBeUndefined();
    expect(spec!.sort).toEqual({ field: "dueDate", direction: "asc" });
  });

  it("maps overdue to a past-due filter", async () => {
    const spec = await gen.generate("what's overdue");
    expect(spec!.filter.hasDueDate).toBe(true);
    expect(spec!.filter.overdue).toBe(true);
    expect(spec!.sort).toEqual({ field: "dueDate", direction: "asc" });
  });

  it("sorts by due date when only a deadline keyword matches (no layout keyword)", async () => {
    const spec = await gen.generate("what's due");
    expect(spec!.filter.hasDueDate).toBe(true);
    expect(spec!.filter.overdue).toBeUndefined();
    expect(spec!.sort).toEqual({ field: "dueDate", direction: "asc" });
  });

  it("lets an explicit sort keyword override the deadline branch's due-date sort", async () => {
    const spec = await gen.generate("deadlines, newest first");
    expect(spec!.filter.hasDueDate).toBe(true);
    expect(spec!.sort).toEqual({ field: "receivedAt", direction: "desc" });
  });

  it("maps 'board' to a class-grouped board", async () => {
    const spec = await gen.generate("give me a kanban board");
    expect(spec!.layout).toBe("board");
    expect(spec!.groupBy).toBe("actionClass");
  });

  it("filters to forms", async () => {
    const spec = await gen.generate("just the forms I need to fill out");
    expect(spec!.filter.actionTypes).toEqual(["form"]);
  });

  it("widens scope for 'everything'", async () => {
    const spec = await gen.generate("show me everything in a table");
    expect(spec!.layout).toBe("table");
    expect(spec!.filter.classes).toBeUndefined();
  });

  it("applies a due-window for 'this week'", async () => {
    const spec = await gen.generate("what's due this week");
    expect(spec!.filter.dueWithinDays).toBe(7);
  });

  it("sorts newest first", async () => {
    const spec = await gen.generate("newest first please");
    expect(spec!.sort).toEqual({ field: "receivedAt", direction: "desc" });
  });

  it("returns null when nothing matches", async () => {
    expect(await gen.generate("what is the meaning of life")).toBeNull();
  });

  it("does not treat words ending in due as deadline requests", async () => {
    expect(await gen.generate("show me fondue recipes")).toBeNull();
  });

  it("always returns a schema-valid spec", async () => {
    const spec = await gen.generate("group by sender as a board, important only");
    expect(() => ViewSpec.parse(spec)).not.toThrow();
    expect(spec!.title.length).toBeGreaterThan(0);
  });
});
