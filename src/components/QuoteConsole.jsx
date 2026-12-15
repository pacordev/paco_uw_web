import { useEffect, useRef, useState } from "react";
import Badge from "./Badge";
import { fmtTime } from "../lib/format";
import {
  createQuote,
  errorMessage,
  evaluateQuote,
  getProductQuestions,
  getProducts,
  submitAnswers,
} from "../lib/api";

function ProductPicker({ products, selected, onSelect }) {
  return (
    <div className="product-grid">
      {products.map((p) => (
        <button
          key={p.code}
          className={"product-card" + (p.code === selected ? " selected" : "")}
          onClick={() => onSelect(p.code)}
        >
          <span className="code">{p.code}</span>
          <span className="name">{p.name}</span>
          {p.description && <span className="desc">{p.description}</span>}
        </button>
      ))}
    </div>
  );
}

function Field({ q, value, onChange }) {
  if (q.answer_type === "boolean") {
    return (
      <div className="seg">
        <button className={value === "true" ? "on" : ""} onClick={() => onChange("true")}>Yes</button>
        <button className={value === "false" ? "on" : ""} onClick={() => onChange("false")}>No</button>
      </div>
    );
  }
  if (q.answer_type === "enum") {
    return (
      <div className="seg">
        {q.enum_options.map((opt) => (
          <button
            key={opt}
            className={value === opt ? "on" : ""}
            onClick={() => onChange(opt)}
          >
            {opt[0].toUpperCase() + opt.slice(1)}
          </button>
        ))}
      </div>
    );
  }
  if (q.answer_type === "number") {
    return (
      <input
        className="numfield"
        type="number"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  return (
    <input
      className="numfield"
      style={{ width: "100%" }}
      type="text"
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function QuestionForm({
  questions, answers, onChange, onSubmit, canSubmit, submitting, lastSaved, submitError,
  missingMandatory, sequential, flowStatus, flowOutcome, lockedCount,
}) {
  const flowOver = flowStatus === "stopped" || flowStatus === "complete";
  return (
    <>
      <div className="qlist">
        {questions.map((q, i) => (
          // sequential: questions already sent are locked, the server won't take changes
          // to them (otherwise a failed gate could just be retried until it passes)
          <div
            className="qrow"
            key={q.question_code}
            style={i < lockedCount ? { opacity: 0.6, pointerEvents: "none" } : undefined}
          >
            <span className="qcode">{q.question_code}{!q.is_mandatory && " · optional"}</span>
            <span className="qtext">{q.text}</span>
            <Field q={q} value={answers[q.question_code]} onChange={(v) => onChange(q.question_code, v)} />
          </div>
        ))}
      </div>
      {flowStatus === "stopped" && (
        <div className="error-banner" style={{ marginTop: 12 }}>
          This application can't go any further based on that last answer. Decision:{" "}
          <Badge outcome={flowOutcome} />
        </div>
      )}
      {flowStatus === "complete" && (
        <div className="form-note" style={{ marginTop: 12 }}>
          That was the last question — run an evaluation from the panel on the right.
        </div>
      )}
      <div className="form-actions">
        <button className="btn" disabled={!canSubmit || submitting || flowOver} onClick={onSubmit}>
          {submitting ? "Saving…" : sequential ? "Submit answer" : "Submit answers"}
        </button>
        {lastSaved && !submitting && (
          <span className="toast">✓ {sequential ? "answer" : "answers"} saved</span>
        )}
        <span className="form-note" style={{ marginLeft: "auto" }}>
          {sequential
            ? "one question at a time — answers can't be changed once sent"
            : "upsert on resubmit — answers can be corrected any time before evaluating"}
        </span>
      </div>
      {!sequential && missingMandatory.length > 0 && (
        <div className="form-note" style={{ marginTop: 12 }}>
          Still needed before you can evaluate: {missingMandatory.join(", ")}
        </div>
      )}
      {submitError && <div className="error-banner" style={{ marginTop: 12 }}>{submitError}</div>}
    </>
  );
}

function SessionPanel({ quoteId, answersSubmitted, missingCount, history, onEvaluate, evaluating, evaluateError }) {
  // can only evaluate once answers are saved AND every mandatory question has one
  const canEvaluate = answersSubmitted && missingCount === 0 && !evaluating;
  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Session</h2>
        <span className="sub">quote_evaluation</span>
      </div>

      <div className="field-block">
        <div className="k">quote_id</div>
        <div className="token-line">{quoteId ?? "—"}</div>
      </div>

      <div className="field-block">
        <div className="k">Run evaluation</div>
        <div className="eval-actions">
          <button className="btn" disabled={!canEvaluate} onClick={() => onEvaluate("full")}>
            {evaluating ? "Evaluating…" : "Model A — full"}
          </button>
          <p className="eval-desc">Looks at all of your answers first, then gives the most serious result out of everything it found.</p>
          <button className="btn model-b" disabled={!canEvaluate} onClick={() => onEvaluate("short_circuit")}>
            Model B — short-circuit
          </button>
          <p className="eval-desc">Goes through your answers one by one and stops the moment it finds a serious enough problem.</p>
        </div>
        <div className="engine-note">
          Nothing runs automatically — after you submit your answers (all the mandatory
          ones), pick one of the buttons above to get a decision.
        </div>
        {evaluateError && <div className="error-banner" style={{ marginTop: 10 }}>{evaluateError}</div>}
      </div>

      <div className="field-block">
        <div className="k">History ({history.length})</div>
        {history.length === 0 ? (
          <div className="empty-hist">
            No evaluations yet on this quote. Every run is kept — re-evaluating never
            overwrites a prior result.
          </div>
        ) : (
          <div className="hist-list">
            {history.map((h, i) => (
              <div className="hist-item" key={i}>
                <div className="row1">
                  <span className="strategy">{h.strategy}</span>
                  <span className="ts">{h.time}</span>
                </div>
                <Badge outcome={h.outcome} />
                {h.trigger && (
                  <div className="trigger-note">
                    Answer that decided it: <span className="trigger-q">{h.trigger}</span>
                    {h.stoppedEarly && " — caught this early, didn't need to check the rest"}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function QuoteConsole({ onQuoteChange }) {
  const [products, setProducts] = useState(null); // null = still loading
  const [productsError, setProductsError] = useState(null);
  const [productCode, setProductCode] = useState(null);
  const [step, setStep] = useState(0);

  const [questions, setQuestions] = useState([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [questionsError, setQuestionsError] = useState(null);

  const [quote, setQuote] = useState(null); // {quoteId, accessToken} - made on first submit
  // always holds the product currently picked, so a slow request that finishes after the
  // user switched products can tell it's out of date and drop its result
  const currentCode = useRef(null);

  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [lastSaved, setLastSaved] = useState(false);

  // sequential products only: where the flow is, and what a failed gate decided.
  // lockedCount = how many of the shown questions were already sent to the server
  const [flowStatus, setFlowStatus] = useState(null); // null | in_progress | complete | stopped
  const [flowOutcome, setFlowOutcome] = useState(null);
  const [lockedCount, setLockedCount] = useState(0);

  const [history, setHistory] = useState([]);
  const [evaluating, setEvaluating] = useState(false);
  const [evaluateError, setEvaluateError] = useState(null);

  useEffect(() => {
    onQuoteChange?.(quote?.quoteId ?? null);
  }, [quote, onQuoteChange]);

  useEffect(() => {
    let cancelled = false;
    getProducts()
      .then((data) => {
        if (cancelled) return;
        setProducts(data);
        if (data.length > 0) selectProduct(data[0].code);
      })
      .catch((err) => {
        if (!cancelled) setProductsError(errorMessage(err, "Couldn't load products."));
      });
    return () => {
      cancelled = true;
    };
    // run once on mount - selectProduct is stable for the app's lifetime
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function selectProduct(code) {
    currentCode.current = code;
    setProductCode(code);
    setStep(1);
    setAnswers({});
    setHistory([]);
    setSubmitError(null);
    setEvaluateError(null);
    setLastSaved(false);
    setQuote(null);
    setFlowStatus(null);
    setFlowOutcome(null);
    setLockedCount(0);

    setQuestionsLoading(true);
    setQuestionsError(null);
    // ignore the answer if the user already clicked a different product
    getProductQuestions(code)
      .then((data) => currentCode.current === code && setQuestions(data))
      .catch((err) => currentCode.current === code && setQuestionsError(errorMessage(err, "Couldn't load questions.")))
      .finally(() => currentCode.current === code && setQuestionsLoading(false));
  }

  function updateAnswer(code, value) {
    setAnswers((a) => ({ ...a, [code]: value }));
    setLastSaved(false);
  }

  // mandatory questions that don't have an answer yet
  const missingMandatory = questions
    .filter((q) => q.is_mandatory && (answers[q.question_code] ?? "") === "")
    .map((q) => q.question_code);

  const selectedProduct = products?.find((p) => p.code === productCode);
  const sequential = selectedProduct?.flow_mode === "sequential";
  // sequential: only the last shown question is open, everything before it was sent
  const currentQuestion = sequential ? questions[questions.length - 1] : null;
  const currentAnswered = currentQuestion
    ? (answers[currentQuestion.question_code] ?? "") !== ""
    : false;

  const answeredCount = Object.values(answers).filter((v) => v !== undefined && v !== "").length;

  async function handleSubmit() {
    if (sequential ? !currentAnswered : answeredCount === 0) return;
    const code = currentCode.current;
    // sequential sends just the open question, the server rejects anything else
    const payload = sequential
      ? [{ question_code: currentQuestion.question_code, answer_text: answers[currentQuestion.question_code] }]
      : Object.entries(answers)
          .filter(([, v]) => v !== undefined && v !== "")
          .map(([question_code, answer_text]) => ({ question_code, answer_text }));

    setSubmitting(true);
    setSubmitError(null);
    try {
      // the quote only gets created now, on the first save - not every time someone
      // clicks a product - so just browsing doesn't eat the quote rate limit
      let activeQuote = quote;
      if (!activeQuote) {
        const data = await createQuote(code);
        activeQuote = { quoteId: data.quote_id, accessToken: data.access_token };
        if (currentCode.current !== code) return; // user moved to another product, drop it
        setQuote(activeQuote);
      }
      const res = await submitAnswers(activeQuote.quoteId, activeQuote.accessToken, payload);
      if (currentCode.current !== code) return;
      setLastSaved(true);
      if (sequential) {
        setFlowStatus(res.status);
        setLockedCount(questions.length);
        if (res.status === "in_progress" && res.next_question) {
          // the server revealed the next question, show it under the ones already answered
          setQuestions((qs) => [...qs, res.next_question]);
        }
        if (res.status === "stopped") {
          setFlowOutcome(res.outcome);
          // the failed gate got recorded as an evaluation, so show it in the history too
          setHistory((h) => [
            {
              strategy: "gate",
              outcome: res.outcome,
              trigger: currentQuestion.text,
              stoppedEarly: true,
              time: fmtTime(new Date()),
            },
            ...h,
          ]);
        }
      }
    } catch (err) {
      if (currentCode.current === code) setSubmitError(errorMessage(err, "Couldn't save your answers."));
    } finally {
      setSubmitting(false);
    }
  }

  function runEvaluation(strategy) {
    if (!quote) return;
    setEvaluating(true);
    setEvaluateError(null);
    evaluateQuote(quote.quoteId, quote.accessToken, strategy)
      .then((data) => {
        // the API returns question codes, not text - questions is already loaded for
        // this product, so turn "Q_SMOKER + Q_BMI" into their real question text with
        // no extra fetch
        const triggerText = data.trigger
          ? data.trigger.question_codes
              .map((code) => questions.find((q) => q.question_code === code)?.text || code)
              .join(" + ")
          : null;
        setHistory((h) => [
          {
            strategy,
            outcome: data.outcome,
            trigger: triggerText,
            stoppedEarly: data.trigger?.stopped_early ?? false,
            time: fmtTime(new Date(data.evaluated_at)),
          },
          ...h,
        ]);
      })
      .catch((err) => setEvaluateError(errorMessage(err, "Couldn't evaluate this quote.")))
      .finally(() => setEvaluating(false));
  }

  return (
    <>
      <p className="intro-line">
        Pick a product below, answer its questions, then run either evaluation model from
        the panel on the right to get a decision — the history there also shows which
        answer drove each result. Need to manage the catalog instead? Switch to the{" "}
        <b>Admin</b> tab above: <b>Build new</b> creates a product and its questions/rules
        from scratch, and <b>Browse catalog</b> lets you look up what's already on file
        (browsing rules needs an admin key, entered once you're there).
      </p>

      {productsError ? (
        <div className="error-banner">Couldn't load products: {productsError}</div>
      ) : products === null ? (
        <div className="empty-hist">Loading products…</div>
      ) : (
        <div className="workbench">
          <div className="rail">
            <div className="rail-label">Steps</div>
            <button className={"step" + (step === 0 ? " active" : " done")} onClick={() => setStep(0)}>
              <span className="num">01</span>
              <span className="label">Select product</span>
            </button>
            <button
              className={"step" + (step === 1 ? " active" : "")}
              disabled={!productCode}
              onClick={() => productCode && setStep(1)}
            >
              <span className="num">02</span>
              <span className="label">Answer questions</span>
            </button>
            <div className="step-note">
              <span className="num">03</span>
              <span className="label">Evaluate →</span>
            </div>
            <div className="rail-foot">
              Evaluation runs from the session panel on the right — it's always available
              once answers are saved, not a separate page.
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <h2>{step === 0 ? "Products" : (selectedProduct?.name ?? productCode)}</h2>
              <span className="sub">{step === 0 ? "catalog" : productCode}</span>
            </div>
            {step === 0 ? (
              <ProductPicker products={products} selected={productCode} onSelect={selectProduct} />
            ) : questionsError ? (
              <div className="error-banner">Couldn't load questions: {questionsError}</div>
            ) : questionsLoading ? (
              <div className="empty-hist">Loading questions…</div>
            ) : (
              <QuestionForm
                questions={questions}
                answers={answers}
                onChange={updateAnswer}
                onSubmit={handleSubmit}
                canSubmit={sequential ? currentAnswered : answeredCount > 0}
                submitting={submitting}
                lastSaved={lastSaved}
                submitError={submitError}
                missingMandatory={missingMandatory}
                sequential={sequential}
                flowStatus={flowStatus}
                flowOutcome={flowOutcome}
                lockedCount={lockedCount}
              />
            )}
          </div>

          <SessionPanel
            quoteId={quote?.quoteId}
            answersSubmitted={lastSaved}
            // sequential quotes can only be evaluated once every question got answered
            missingCount={sequential ? (flowStatus === "complete" ? 0 : 1) : missingMandatory.length}
            history={history}
            onEvaluate={runEvaluation}
            evaluating={evaluating}
            evaluateError={evaluateError}
          />
        </div>
      )}

      <div className="foot">
        Every product, question, quote, answer, and evaluation on this page is real —
        nothing here is mock data.
      </div>
    </>
  );
}
