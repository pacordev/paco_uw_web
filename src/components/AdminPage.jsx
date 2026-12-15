import { useEffect, useState } from "react";
import Badge from "./Badge";
import CatalogBrowser from "./CatalogBrowser";
import { AdminContinueForm, AdminProductForm, AdminQuestionForm, AdminRuleForm } from "./AdminForms";
import { emptyProductDraft, emptyQuestionDraft, emptyRuleDraft } from "../lib/adminDrafts";
import { fmtTime, gateText } from "../lib/format";
import {
  addProductQuestion,
  addProductRule,
  createProduct as apiCreateProduct,
  deleteProductRule,
  errorMessage,
  getProductQuestions,
  getProductRules,
  getProducts,
  updateProductRule,
} from "../lib/api";

// Admin — build the product catalog (new product, its questions, its rules) or browse
// what's already there. Every action here calls a real endpoint in underwritting_api/
// app/admin.py (POST /products, .../questions, .../rules, GET .../rules), all behind
// X-Admin-Key - there's exactly one admin key input above, shared by both modes.
export default function AdminPage() {
  const [adminKey, setAdminKey] = useState("");
  const [mode, setMode] = useState("build"); // "build" | "browse"
  const [step, setStep] = useState(0); // 0 product, 1 questions, 2 rules

  const [product, setProduct] = useState(null);
  const [productStatus, setProductStatus] = useState(null); // "product created" | "product loaded"
  const [productDraft, setProductDraft] = useState(emptyProductDraft());
  const [creatingProduct, setCreatingProduct] = useState(false);
  const [productError, setProductError] = useState(null);

  const [questions, setQuestions] = useState([]);
  const [questionDraft, setQuestionDraft] = useState(emptyQuestionDraft(1));
  const [addingQuestion, setAddingQuestion] = useState(false);
  const [questionError, setQuestionError] = useState(null);

  const [rules, setRules] = useState([]);
  const [ruleDraft, setRuleDraft] = useState(emptyRuleDraft());
  const [addingRule, setAddingRule] = useState(false);
  const [ruleError, setRuleError] = useState(null);
  const [editingRuleId, setEditingRuleId] = useState(null); // null = adding a new rule

  const [log, setLog] = useState([]);

  // products already in the catalog, for the "continue an existing product" picker
  const [existing, setExisting] = useState(null); // null = still loading
  const [existingError, setExistingError] = useState(null);
  const [continuing, setContinuing] = useState(false);

  function refreshExisting() {
    return getProducts()
      .then(setExisting)
      .catch((err) => setExistingError(errorMessage(err, "Couldn't load products.")));
  }

  // load the list once when the page opens
  useEffect(() => {
    refreshExisting();
  }, []);

  function pushLog(message) {
    setLog((l) => [{ message, time: fmtTime(new Date()) }, ...l]);
  }

  function createProduct() {
    setCreatingProduct(true);
    setProductError(null);
    apiCreateProduct(adminKey, productDraft)
      .then((created) => {
        setProduct(created);
        setProductStatus("product created");
        // brand new product, so nothing carried over from one we were continuing before
        setQuestions([]);
        setRules([]);
        setQuestionDraft(emptyQuestionDraft(1));
        setRuleDraft(emptyRuleDraft());
        setEditingRuleId(null);
        pushLog(`Created product ${created.code}`);
        refreshExisting();
        setStep(1);
      })
      .catch((err) => setProductError(errorMessage(err, "Couldn't create the product.")))
      .finally(() => setCreatingProduct(false));
  }

  // next free sequence = highest one used so far + 1 (not just a count, since people can
  // type their own numbers and skip around)
  const nextSequence = questions.reduce((max, q) => Math.max(max, q.sequence), 0) + 1;

  // load an existing product's questions + rules into the wizard and jump to the questions
  // step. Questions are public but rules need the admin key, so a wrong key fails here
  function continueProduct(code) {
    setContinuing(true);
    setProductError(null);
    // admin key so a sequential product hands over ALL its questions, not just the first
    Promise.all([getProductQuestions(code, adminKey), getProductRules(code, adminKey)])
      .then(([qs, rs]) => {
        setProduct(existing.find((p) => p.code === code));
        setProductStatus("product loaded");
        setQuestions(qs);
        setRules(rs);
        const next = qs.reduce((max, q) => Math.max(max, q.sequence), 0) + 1;
        setQuestionDraft(emptyQuestionDraft(next));
        setRuleDraft(emptyRuleDraft());
        setEditingRuleId(null);
        setQuestionError(null);
        setRuleError(null);
        pushLog(`Continuing ${code} (${qs.length} questions, ${rs.length} rules)`);
        setStep(1);
      })
      .catch((err) => setProductError(errorMessage(err, "Couldn't load that product.")))
      .finally(() => setContinuing(false));
  }

  function addQuestion() {
    // blank sequence = use the suggested one. Anything typed has to be a real whole number,
    // so a 0 or "abc" gets told off instead of silently turning into something else
    const seqText = questionDraft.sequence.trim();
    const sequence = seqText === "" ? nextSequence : Number(seqText);
    if (!Number.isInteger(sequence) || sequence < 1) {
      setQuestionError("Sequence must be a whole number, 1 or higher.");
      return;
    }
    // catch the obvious duplicates here so the user doesn't have to wait for the API's 409
    if (questions.some((q) => q.question_code === questionDraft.code)) {
      setQuestionError(`${questionDraft.code} is already on this product.`);
      return;
    }
    if (questions.some((q) => q.sequence === sequence)) {
      setQuestionError(`Sequence ${sequence} is already used on this product.`);
      return;
    }

    const body = {
      question_code: questionDraft.code,
      text: questionDraft.text,
      answer_type: questionDraft.answer_type,
      enum_options: questionDraft.answer_type === "enum"
        ? questionDraft.enum_options.split(",").map((s) => s.trim()).filter(Boolean)
        : null,
      sequence,
      is_mandatory: questionDraft.is_mandatory,
    };
    // gate settings only mean something on sequential products - blank = no gate
    if (product.flow_mode === "sequential") {
      const expected = questionDraft.expected_answer.trim();
      body.expected_answer = expected === "" ? null : expected;
      body.on_fail_outcome = questionDraft.on_fail_outcome;
    }
    setAddingQuestion(true);
    setQuestionError(null);
    addProductQuestion(adminKey, product.code, body)
      .then((created) => {
        setQuestions((qs) => [...qs, created]);
        pushLog(`Added question ${created.question_code}`);
        setQuestionDraft(emptyQuestionDraft(Math.max(nextSequence, created.sequence + 1)));
      })
      .catch((err) => setQuestionError(errorMessage(err, "Couldn't add the question.")))
      .finally(() => setAddingQuestion(false));
  }

  function addRule() {
    // same idea as the question sequence: blank = 1, otherwise it has to be a whole number
    const priorityText = ruleDraft.priority.trim();
    const priority = priorityText === "" ? 1 : Number(priorityText);
    if (!Number.isInteger(priority)) {
      setRuleError("Priority must be a whole number.");
      return;
    }
    const body = {
      name: ruleDraft.name,
      priority,
      outcome: ruleDraft.outcome,
      stop_evaluation: ruleDraft.stop_evaluation,
      conditions: ruleDraft.conditions,
    };
    setAddingRule(true);
    setRuleError(null);
    // same form for both: with an editingRuleId it's a save, otherwise a new rule
    const editingId = editingRuleId;
    const request = editingId
      ? updateProductRule(adminKey, product.code, editingId, body)
      : addProductRule(adminKey, product.code, body);
    request
      .then((saved) => {
        if (editingId) {
          setRules((rs) => rs.map((r) => (r.id === editingId ? saved : r)));
          pushLog(`Updated rule "${saved.name}"`);
        } else {
          setRules((rs) => [...rs, saved]);
          pushLog(`Added rule "${saved.name}"`);
        }
        setRuleDraft(emptyRuleDraft());
        setEditingRuleId(null);
      })
      .catch((err) => setRuleError(errorMessage(err, editingId ? "Couldn't save the rule." : "Couldn't add the rule.")))
      .finally(() => setAddingRule(false));
  }

  // load a rule from the list into the form to edit it
  function startEditRule(rule) {
    setEditingRuleId(rule.id);
    setRuleError(null);
    setRuleDraft({
      name: rule.name,
      priority: String(rule.priority),
      outcome: rule.outcome,
      stop_evaluation: rule.stop_evaluation,
      conditions: rule.conditions.map((c) => ({ ...c })),
    });
  }

  function cancelEditRule() {
    setEditingRuleId(null);
    setRuleError(null);
    setRuleDraft(emptyRuleDraft());
  }

  function deleteRule(rule) {
    // no undo, so ask first
    if (!window.confirm(`Delete the rule "${rule.name}"? This can't be undone.`)) return;
    setRuleError(null);
    deleteProductRule(adminKey, product.code, rule.id)
      .then(() => {
        setRules((rs) => rs.filter((r) => r.id !== rule.id));
        // if that was the one being edited, drop the edit too
        if (editingRuleId === rule.id) cancelEditRule();
        pushLog(`Deleted rule "${rule.name}"`);
      })
      .catch((err) => setRuleError(errorMessage(err, "Couldn't delete the rule.")));
  }

  const canAct = adminKey.trim().length > 0;

  return (
    <>
      <p className="intro-line">
        Build a product's catalog entry — create it, add its questions, then the rules
        that decide it — or switch to <b>Browse catalog</b> to see what's already on file.
        These are real, authenticated writes and reads, gated by an admin key — enter yours
        below to enable either mode.
      </p>

      <div className="form-field" style={{ maxWidth: 340, marginBottom: 14 }}>
        <label>Admin key</label>
        <input
          className="textfield"
          style={{ fontFamily: "var(--mono)" }}
          type="password"
          value={adminKey}
          placeholder="paste your admin key"
          onChange={(e) => setAdminKey(e.target.value)}
        />
      </div>

      <div className="seg" style={{ marginBottom: 14 }}>
        <button className={mode === "build" ? "on" : ""} onClick={() => setMode("build")}>
          Build new
        </button>
        <button className={mode === "browse" ? "on" : ""} onClick={() => setMode("browse")}>
          Browse catalog
        </button>
      </div>

      {mode === "browse" ? (
        <CatalogBrowser adminKey={adminKey} />
      ) : (
        <div className="workbench">
          <div className="rail">
            <div className="rail-label">Steps</div>
            <button className={"step" + (step === 0 ? " active" : product ? " done" : "")} onClick={() => setStep(0)}>
              <span className="num">01</span>
              <span className="label">Product</span>
            </button>
            <button
              className={"step" + (step === 1 ? " active" : questions.length ? " done" : "")}
              disabled={!product}
              onClick={() => product && setStep(1)}
            >
              <span className="num">02</span>
              <span className="label">Questions</span>
            </button>
            <button
              className={"step" + (step === 2 ? " active" : rules.length ? " done" : "")}
              disabled={!product}
              onClick={() => product && setStep(2)}
            >
              <span className="num">03</span>
              <span className="label">Rules</span>
            </button>
            <div className="rail-foot">
              Each step is a real write to the catalog, gated by the admin key entered
              above.
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <h2>{step === 0 ? "New product" : step === 1 ? "Add a question" : "Add a rule"}</h2>
              <span className="sub">
                {step === 0 ? "create" : step === 1 ? "attach a question" : "attach a rule"}
              </span>
            </div>
            {!canAct && (
              <div className="form-note" style={{ marginBottom: 12 }}>
                Enter an admin key above before creating or adding anything.
              </div>
            )}
            {step === 0 && (
              <>
                <AdminProductForm
                  draft={productDraft}
                  onChange={setProductDraft}
                  onCreate={createProduct}
                  status={productStatus}
                  busy={creatingProduct}
                  disabled={!canAct || creatingProduct}
                />
                <div className="k" style={{ margin: "20px 0 8px" }}>…or continue an existing product</div>
                <AdminContinueForm
                  products={existing}
                  loadError={existingError}
                  onContinue={continueProduct}
                  busy={continuing}
                  disabled={!canAct || continuing}
                />
                {productError && <div className="error-banner" style={{ marginTop: 12 }}>{productError}</div>}
              </>
            )}
            {step === 1 && (
              <>
                <AdminQuestionForm
                  draft={questionDraft}
                  onChange={setQuestionDraft}
                  onAdd={addQuestion}
                  nextSequence={nextSequence}
                  sequential={product?.flow_mode === "sequential"}
                  busy={addingQuestion}
                  disabled={!canAct || addingQuestion}
                />
                {questionError && <div className="error-banner" style={{ marginTop: 12 }}>{questionError}</div>}
                {questions.length > 0 && (
                  <div className="admin-list">
                    {questions.map((q) => (
                      <div className="admin-item" key={q.question_code}>
                        <div className="row1">
                          <span className="code">{q.question_code}</span>
                          <span className="meta">seq {q.sequence} · {q.answer_type}{q.is_mandatory ? "" : " · optional"}</span>
                        </div>
                        <span className="text">{q.text}</span>
                        {q.enum_options && <span className="meta">options: {q.enum_options.join(", ")}</span>}
                        {gateText(q) && <span className="meta">{gateText(q)}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
            {step === 2 && (
              <>
                <AdminRuleForm
                  draft={ruleDraft}
                  onChange={setRuleDraft}
                  onAdd={addRule}
                  onCancel={cancelEditRule}
                  editing={editingRuleId !== null}
                  questions={questions}
                  busy={addingRule}
                  disabled={!canAct || addingRule}
                />
                {ruleError && <div className="error-banner" style={{ marginTop: 12 }}>{ruleError}</div>}
                {rules.length > 0 && (
                  <div className="admin-list">
                    {rules.map((r) => (
                      <div className="admin-item" key={r.id}>
                        <div className="row1">
                          <span className="text">{r.name}</span>
                          <Badge outcome={r.outcome} />
                        </div>
                        <span className="conds">
                          {r.conditions.map((c) => `${c.question_code} ${c.operator} ${c.value}`).join("  AND  ")}
                        </span>
                        {r.stop_evaluation && <span className="meta">stop_evaluation: true</span>}
                        <div className="form-actions" style={{ marginTop: 6 }}>
                          <button className="btn ghost" disabled={!canAct || addingRule} onClick={() => startEditRule(r)}>
                            Edit
                          </button>
                          <button className="btn ghost" disabled={!canAct || addingRule} onClick={() => deleteRule(r)}>
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="panel">
            <div className="panel-head">
              <h2>Draft</h2>
              <span className="sub">this session</span>
            </div>
            <div className="draft-summary">
              <div className="line"><span>Product</span><b>{product ? product.code : "—"}</b></div>
              <div className="line"><span>Questions</span><b>{questions.length}</b></div>
              <div className="line"><span>Rules</span><b>{rules.length}</b></div>
            </div>
            <div className="field-block">
              <div className="k">Activity ({log.length})</div>
              {log.length === 0 ? (
                <div className="empty-hist">Nothing yet — start by creating a product.</div>
              ) : (
                <div className="hist-list">
                  {log.map((entry, i) => (
                    <div className="hist-item" key={i}>
                      <div className="row1">
                        <span className="strategy">{entry.message}</span>
                        <span className="ts">{entry.time}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="foot">
        Wired to the real API: <b>Build new</b> creates real rows in the catalog (every
        product/question/rule you add here is really there afterward — there's no undo).{" "}
        <b>Browse catalog</b> reads real questions and, once you've entered a key above,
        real rules too.
      </div>
    </>
  );
}
