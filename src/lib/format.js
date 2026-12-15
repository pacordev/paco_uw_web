import { OUTCOME_LABEL } from "./data";

export function fmtTime(d) {
  return d.toTimeString().slice(0, 8);
}

// One-liner for a question's gate, or null when it has none. Only admin responses carry
// expected_answer, so applicant-side questions always come out as null.
export function gateText(q) {
  if (q.expected_answer == null) return null;
  return `gate: must be "${q.expected_answer}", otherwise ${OUTCOME_LABEL[q.on_fail_outcome] ?? q.on_fail_outcome}`;
}
