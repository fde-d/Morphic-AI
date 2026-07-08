import { describe, expect, it } from "vitest";
import { HUBSPOT_WRITE_ACTIONS } from "../connectors/hubspot/executors.js";
import { enumParamChips, enumValueLabel } from "./action-param-format.js";

describe("enum action param chips", () => {
  it("turns HubSpot deal stages into readable chip labels", () => {
    const action = HUBSPOT_WRITE_ACTIONS.find((a) => a.name === "update-deal-stage");
    const stage = action?.params.find((p) => p.name === "stage");

    expect(stage).toBeDefined();
    expect(enumParamChips(stage!)).toEqual([
      { value: "appointmentscheduled", label: "Appointment scheduled" },
      { value: "qualifiedtobuy", label: "Qualified to buy" },
      { value: "presentationscheduled", label: "Presentation scheduled" },
      { value: "decisionmakerboughtin", label: "Decision maker bought in" },
      { value: "contractsent", label: "Contract sent" },
      { value: "closedwon", label: "Closed won" },
      { value: "closedlost", label: "Closed lost" },
    ]);
  });

  it("falls back to humanizing unknown enum value shapes", () => {
    expect(enumValueLabel("new_pipeline-stage")).toBe("New Pipeline Stage");
  });
});
