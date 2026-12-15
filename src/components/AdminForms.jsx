import { useId, useState } from "react";
import { ANSWER_TYPES, EQUALITY_OPERATORS, FLOW_MODES, OPERATORS, OUTCOMES } from "../lib/data";

export function TextField({ label, value, onChange, placeholder, mono }) {
  // id ties the label to its input, so clicking the label focuses it (and screen readers read it)
  const id = useId();
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className="textfield"
        style={mono ? { fontFamily: "var(--mono)" } : undefined}
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export function SelectField({ label, value, options, onChange }) {
  const id = useId();
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </div>
  );
}

// `status` is the little tick text ("product created" / "product loaded"), or null for none
export function AdminProductForm({ draft, onChange, onCreate, status, busy, disabled }) {
  return (
    <div className="form-grid">
      <TextField
        label="Product code"
        value={draft.code}
        onChange={(v) => onChange({ ...draft, code: v.toUpperCase() })}
        placeholder="e.g. BOAT_BASIC"
        mono
      />
      <TextField
        label="Name"
        value={draft.name}
        onChange={(v) => onChange({ ...draft, name: v })}
        placeholder="e.g. Basic Boat Insurance"
      />
      <TextField
        label="Description (optional)"
        value={draft.description}
        onChange={(v) => onChange({ ...draft, description: v })}
        placeholder="Shown in the product picker"
      />
      <SelectField
        label="Question flow"
        value={draft.flow_mode ?? "all_at_once"}
        options={FLOW_MODES}
        onChange={(v) => onChange({ ...draft, flow_mode: v })}
      />
      <div className="form-note">
        {draft.flow_mode === "sequential"
          ? "sequential: one question at a time — the next one only shows up if the previous answer matches its expected answer (set per question)"
          : "all_at_once: every question is shown together, evaluated after they're all answered"}
      </div>
      <div className="form-actions">
        <button className="btn" disabled={!draft.code || !draft.name || disabled} onClick={onCreate}>
          {busy ? "Creating…" : "Create product"}
        </button>
        {status && <span className="toast">✓ {status}</span>}
        <span className="form-note" style={{ marginLeft: "auto" }}>
          needs a product before questions or rules can attach to it
        </span>
      </div>
    </div>
  );
}

// The "expected answer" box follows the question's type, same idea as ConditionValue below.
// Blank means "no gate" - the question never stops the flow.
function ExpectedAnswerField({ question, value, onChange }) {
  const id = useId();
  let input;
  if (question.answer_type === "boolean" || question.answer_type === "enum") {
    const options = question.answer_type === "boolean" ? ["true", "false"] : question.enum_options;
    input = (
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">(no gate — always continues)</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
    );
  } else {
    input = (
      <input
        id={id}
        className="textfield"
        type={question.answer_type === "number" ? "number" : "text"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="blank = no gate"
      />
    );
  }
  return (
    <div className="form-field">
      <label htmlFor={id}>Expected answer</label>
      {input}
    </div>
  );
}

// `sequential` turns on the two gate fields (expected answer + what happens on a miss)
export function AdminQuestionForm({ draft, onChange, onAdd, nextSequence, busy, disabled, sequential = false }) {
  // a number gate has to be an actual number, same check the rule form does
  const gateOk = draft.answer_type !== "number" || (draft.expected_answer ?? "").trim() === "" || Number.isFinite(Number(draft.expected_answer));
  const hasGate = sequential && (draft.expected_answer ?? "").trim() !== "";
  return (
    <div className="form-grid">
      <div className="form-row">
        <TextField
          label="Question code"
          value={draft.code}
          onChange={(v) => onChange({ ...draft, code: v.toUpperCase() })}
          placeholder="e.g. Q_BOAT_LENGTH"
          mono
        />
        <SelectField
          label="Answer type"
          value={draft.answer_type}
          options={ANSWER_TYPES}
          onChange={(v) => onChange({ ...draft, answer_type: v, expected_answer: "" })}
        />
      </div>
      <TextField
        label="Question text"
        value={draft.text}
        onChange={(v) => onChange({ ...draft, text: v })}
        placeholder="e.g. Boat length (ft)?"
      />
      {draft.answer_type === "enum" && (
        <TextField
          label="Options (comma-separated)"
          value={draft.enum_options}
          onChange={(v) => onChange({ ...draft, enum_options: v })}
          placeholder="low, medium, high"
        />
      )}
      <div className="form-row">
        <TextField label="Sequence" value={draft.sequence} onChange={(v) => onChange({ ...draft, sequence: v })} />
        <div className="form-field">
          <label>Mandatory</label>
          <div className="check-row">
            <input
              type="checkbox"
              checked={draft.is_mandatory}
              onChange={(e) => onChange({ ...draft, is_mandatory: e.target.checked })}
            />
            required before evaluating
          </div>
        </div>
      </div>
      {sequential && (
        <>
          <div className="form-row">
            <ExpectedAnswerField
              question={draft}
              value={draft.expected_answer ?? ""}
              onChange={(v) => onChange({ ...draft, expected_answer: v })}
            />
            {hasGate && (
              <SelectField
                label="If answered differently"
                value={draft.on_fail_outcome ?? "decline"}
                options={OUTCOMES}
                onChange={(v) => onChange({ ...draft, on_fail_outcome: v })}
              />
            )}
          </div>
          <div className="form-note">
            gate: the next question only unlocks when this one is answered with the expected
            answer. Anything else ends the quote with the outcome picked here.
          </div>
          {!gateOk && <div className="form-note">expected answer needs to be a number for number questions</div>}
        </>
      )}
      <div className="form-actions">
        <button className="btn" disabled={!draft.code || !draft.text || !gateOk || disabled} onClick={onAdd}>
          {busy ? "Adding…" : "Add question"}
        </button>
        <span className="form-note">next sequence suggested: {nextSequence} (leave blank to use it)</span>
      </div>
      <div className="form-note">
        heads up: if this question code already exists on another product, its original
        text, type and options are reused — what you type here won't change them
      </div>
    </div>
  );
}

// Starting value for a condition so it's never blank/invalid for its question type
function defaultValue(q) {
  if (!q) return "";
  if (q.answer_type === "boolean") return "true";
  if (q.answer_type === "enum") return q.enum_options?.[0] ?? "";
  return "";
}

// The value box changes with the question's type, so you can't type "yes" for a number
// or an option that doesn't exist - the API doesn't check this, a bad rule just never matches
function ConditionValue({ question, value, onChange }) {
  if (question?.answer_type === "boolean") {
    return (
      <select className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="true">true (Yes)</option>
        <option value="false">false (No)</option>
      </select>
    );
  }
  if (question?.answer_type === "enum") {
    return (
      <select className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        {(question.enum_options ?? []).map((opt) => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
    );
  }
  return (
    <input
      className="textfield"
      type={question?.answer_type === "number" ? "number" : "text"}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="value"
    />
  );
}

// `editing` flips the form into edit mode: the button says "Save changes" and a Cancel shows up
export function AdminRuleForm({ draft, onChange, onAdd, onCancel, editing, questions, busy, disabled }) {
  const byCode = Object.fromEntries(questions.map((q) => [q.question_code, q]));

  function updateCondition(i, patch) {
    onChange({ ...draft, conditions: draft.conditions.map((c, idx) => (idx === i ? { ...c, ...patch } : c)) });
  }
  // picking a different question resets operator + value, since the old ones may not fit
  function changeQuestion(i, code) {
    updateCondition(i, { question_code: code, operator: "=", value: defaultValue(byCode[code]) });
  }
  function addCondition() {
    const first = questions[0];
    onChange({
      ...draft,
      conditions: [
        ...draft.conditions,
        { question_code: first?.question_code ?? "", operator: "=", value: defaultValue(first) },
      ],
    });
  }
  // every condition needs a value, and number questions need an actual number
  const conditionsOk = draft.conditions.every((c) => {
    if (c.value.trim() === "") return false;
    return byCode[c.question_code]?.answer_type !== "number" || Number.isFinite(Number(c.value));
  });
  function removeCondition(i) {
    onChange({ ...draft, conditions: draft.conditions.filter((_, idx) => idx !== i) });
  }

  return (
    <div className="form-grid">
      <TextField label="Rule name" value={draft.name} onChange={(v) => onChange({ ...draft, name: v })} placeholder="e.g. Boat too long" />
      <div className="form-row">
        <SelectField label="Outcome" value={draft.outcome} options={OUTCOMES} onChange={(v) => onChange({ ...draft, outcome: v })} />
        <TextField label="Priority" value={draft.priority} onChange={(v) => onChange({ ...draft, priority: v })} />
        <div className="form-field">
          <label>Stop evaluation</label>
          <div className="check-row">
            <input
              type="checkbox"
              checked={draft.stop_evaluation}
              onChange={(e) => onChange({ ...draft, stop_evaluation: e.target.checked })}
            />
            Model B can short-circuit on this
          </div>
        </div>
      </div>
      <div className="form-field">
        <label>Conditions (all must match)</label>
        {draft.conditions.length === 0 && (
          <p className="form-note" style={{ margin: "0 0 8px" }}>no conditions yet — a rule needs at least one</p>
        )}
        {draft.conditions.map((c, i) => {
          const q = byCode[c.question_code];
          // number questions get all the operators, everything else just = and <>
          const ops = q?.answer_type === "number" ? OPERATORS : EQUALITY_OPERATORS;
          return (
            <div className="cond-row" key={i}>
              <select className="select" value={c.question_code} onChange={(e) => changeQuestion(i, e.target.value)}>
                {questions.map((opt) => (
                  <option key={opt.question_code} value={opt.question_code}>{opt.question_code}</option>
                ))}
              </select>
              <select className="select" value={c.operator} onChange={(e) => updateCondition(i, { operator: e.target.value })}>
                {ops.map((op) => (
                  <option key={op} value={op}>{op}</option>
                ))}
              </select>
              <ConditionValue question={q} value={c.value} onChange={(v) => updateCondition(i, { value: v })} />
              <button className="remove-btn" onClick={() => removeCondition(i)} title="Remove condition">×</button>
            </div>
          );
        })}
        <button
          className="btn ghost"
          style={{ marginTop: 8 }}
          onClick={addCondition}
          disabled={questions.length === 0}
        >
          + Add condition
        </button>
        {!conditionsOk && (
          <p className="form-note" style={{ margin: "8px 0 0" }}>every condition needs a value (a number, for number questions)</p>
        )}
      </div>
      <div className="form-actions">
        <button className="btn" disabled={!draft.name || draft.conditions.length === 0 || !conditionsOk || disabled} onClick={onAdd}>
          {busy ? (editing ? "Saving…" : "Adding…") : editing ? "Save changes" : "Add rule"}
        </button>
        {editing && (
          <button className="btn ghost" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}

// Pick a product that's already in the catalog and keep building it (more questions/rules)
// instead of starting from scratch - handy after a reload or if a build got interrupted
export function AdminContinueForm({ products, loadError, onContinue, busy, disabled }) {
  const [code, setCode] = useState("");
  const picked = code || products?.[0]?.code || "";

  if (loadError) return <div className="error-banner">Couldn't load products: {loadError}</div>;
  if (products === null) return <div className="form-note">Loading existing products…</div>;
  if (products.length === 0) return <div className="form-note">No products in the catalog yet.</div>;

  return (
    <div className="form-grid">
      <SelectField
        label="Existing product"
        value={picked}
        options={products.map((p) => p.code)}
        onChange={setCode}
      />
      <div className="form-actions">
        <button className="btn ghost" disabled={!picked || disabled} onClick={() => onContinue(picked)}>
          {busy ? "Loading…" : "Continue this product"}
        </button>
        <span className="form-note">loads its questions and rules (rules need the admin key)</span>
      </div>
    </div>
  );
}
