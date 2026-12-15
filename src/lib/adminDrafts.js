// Empty-draft factories for the Admin "Build new" forms - split out of AdminForms.jsx so
// that file only exports components (keeps Fast Refresh happy).

export function emptyProductDraft() {
  return { code: "", name: "", description: "", flow_mode: "all_at_once" };
}

export function emptyQuestionDraft(nextSequence) {
  return { code: "", text: "", answer_type: "boolean", enum_options: "", sequence: String(nextSequence), is_mandatory: true, expected_answer: "", on_fail_outcome: "decline" };
}

export function emptyRuleDraft() {
  return { name: "", priority: "1", outcome: "decline", stop_evaluation: false, conditions: [] };
}
