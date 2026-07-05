import { describe, expect, it } from "vitest";
import { DEFAULT_TAXONOMY, assertLabelsMatchEnum } from "./default-taxonomy.js";
import { classNames } from "./taxonomy.js";
import { ActionClass } from "../spine/types.js";

// ============================================================================
// E3 drift guard: the tool enum is manifest-derived, but Classification
// .actionClass is still the fixed 4-value ActionClass enum (widening deferred to
// the HubSpot-taxonomy epic). assertLabelsMatchEnum keeps them equal so a
// manifest edit that adds a label the spine can't store fails LOUDLY at startup,
// not deep inside classify().
// ============================================================================

describe("assertLabelsMatchEnum", () => {
  it("Gmail default taxonomy matches the ActionClass enum (module loaded)", () => {
    // If DEFAULT_TAXONOMY had drifted, importing the module above would already
    // have thrown. Assert the invariant explicitly too.
    expect([...classNames(DEFAULT_TAXONOMY)].sort()).toEqual([...ActionClass.options].sort());
  });

  it("is order-insensitive", () => {
    expect(() =>
      assertLabelsMatchEnum(["ignore", "fyi", "needs_action", "needs_reply"], ActionClass.options),
    ).not.toThrow();
  });

  it("throws when the label set gains an unknown label", () => {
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
