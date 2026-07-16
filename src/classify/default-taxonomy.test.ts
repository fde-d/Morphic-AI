import { describe, expect, it } from "vitest";
import { DEFAULT_TAXONOMY, assertLabelsMatchEnum } from "./default-taxonomy.js";
import { classNames } from "./taxonomy.js";
import { ActionClass } from "../spine/types.js";

describe("assertLabelsMatchEnum", () => {
  it("Gmail default taxonomy matches the ActionClass enum (module loaded)", () => {
    expect([...classNames(DEFAULT_TAXONOMY)].sort()).toEqual([...ActionClass.options].sort());
  });

  it("is order-insensitive", () => {
    expect(() =>
      assertLabelsMatchEnum(["ignore", "fyi", "needs_action", "needs_reply"], ActionClass.options),
    ).not.toThrow();
  });

  it("throws when the Gmail label set gains a non-Gmail label", () => {
    expect(() =>
      assertLabelsMatchEnum(
        ["needs_reply", "needs_action", "fyi", "ignore", "overdue_task"],
        ActionClass.options,
      ),
    ).toThrow(/drifted/);
  });

  it("throws when a spine class is missing from the labels", () => {
    expect(() =>
      assertLabelsMatchEnum(["needs_reply", "needs_action", "fyi"], ActionClass.options),
    ).toThrow(/drifted/);
  });
});
