import { describe, expect, it } from "vitest";
import { gateText } from "./format";

describe("gateText", () => {
  it("describes a gate with the outcome's label", () => {
    expect(gateText({ expected_answer: "false", on_fail_outcome: "refer_to_insurer" })).toBe(
      'gate: must be "false", otherwise Refer to insurer',
    );
  });

  it("is null when there's no gate or the field isn't there (applicant view)", () => {
    expect(gateText({ expected_answer: null, on_fail_outcome: "decline" })).toBeNull();
    expect(gateText({ question_code: "Q_ONE" })).toBeNull();
  });
});
