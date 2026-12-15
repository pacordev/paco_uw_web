import { useEffect, useState } from "react";
import Badge from "./Badge";
import { gateText } from "../lib/format";
import { ApiError, errorMessage, getProductQuestions, getProductRules, getProducts } from "../lib/api";

export default function CatalogBrowser({ adminKey }) {
  const [products, setProducts] = useState(null); // null = still loading
  const [productsError, setProductsError] = useState(null);
  const [code, setCode] = useState(null);

  const [questions, setQuestions] = useState([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [questionsError, setQuestionsError] = useState(null);
  // true when the list came back with a valid admin key - sequential products only show
  // their whole list that way, otherwise just the first question
  const [questionsFull, setQuestionsFull] = useState(false);

  // The key only gets used when "Load rules" is clicked, not while typing it - otherwise
  // every keystroke would fire a request (401s until the key is complete) and burn the
  // admin rate limit. `n` bumps on every click so clicking again retries with the same key.
  const [rulesRequest, setRulesRequest] = useState({ key: "", n: 0 });

  const [rules, setRules] = useState([]);
  const [rulesLoading, setRulesLoading] = useState(false);
  const [rulesError, setRulesError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getProducts()
      .then((data) => {
        if (cancelled) return;
        setProducts(data);
        if (data.length > 0) setCode(data[0].code);
      })
      .catch((err) => {
        if (!cancelled) setProductsError(errorMessage(err, "Couldn't load products."));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    setQuestionsLoading(true);
    setQuestionsError(null);
    const key = rulesRequest.key;
    // with a key, ask for the full list. A wrong key is a 401, so fall back to the public
    // list instead of showing an error here - the Rules panel already reports the bad key
    const load = key
      ? getProductQuestions(code, key)
          .then((data) => [data, true])
          .catch((err) => {
            if (err instanceof ApiError && err.status === 401) {
              return getProductQuestions(code).then((data) => [data, false]);
            }
            throw err;
          })
      : getProductQuestions(code).then((data) => [data, false]);
    load
      .then(([data, full]) => {
        if (cancelled) return;
        setQuestions(data);
        setQuestionsFull(full);
      })
      .catch((err) => !cancelled && setQuestionsError(errorMessage(err, "Couldn't load questions.")))
      .finally(() => !cancelled && setQuestionsLoading(false));
    return () => {
      cancelled = true;
    };
    // only re-run when the key changes, not on every "Reload rules" click
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, rulesRequest.key]);

  useEffect(() => {
    // nothing to do until the button's been clicked with a key
    if (!code || !rulesRequest.key) return;
    let cancelled = false;
    setRulesLoading(true);
    setRulesError(null);
    getProductRules(code, rulesRequest.key)
      .then((data) => !cancelled && setRules(data))
      .catch((err) => {
        if (cancelled) return;
        setRules([]);
        setRulesError(errorMessage(err, "Couldn't load rules."));
      })
      .finally(() => !cancelled && setRulesLoading(false));
    return () => {
      cancelled = true;
    };
  }, [code, rulesRequest]);

  if (productsError) {
    return <div className="error-banner">Couldn't load products: {productsError}</div>;
  }
  if (products === null) {
    return <div className="empty-hist">Loading products…</div>;
  }

  const product = products.find((p) => p.code === code);

  return (
    <div className="workbench">
      <div className="rail">
        <div className="rail-label">Products</div>
        {products.map((p) => (
          <button
            key={p.code}
            className={"catalog-item" + (p.code === code ? " active" : "")}
            onClick={() => setCode(p.code)}
          >
            <span className="code">{p.code}</span>
            <span className="name">{p.name}</span>
          </button>
        ))}
        <div className="rail-foot">
          Questions are public. Rules are admin-only — enter an admin key above, then
          hit "Load rules".
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>{product?.name ?? code}</h2>
          <span className="sub">{questions.length} questions</span>
        </div>
        {questionsError ? (
          <div className="error-banner">{questionsError}</div>
        ) : questionsLoading ? (
          <div className="empty-hist">Loading questions…</div>
        ) : (
          <div className="qlist">
            {product?.flow_mode === "sequential" && !questionsFull && (
              <div className="form-note" style={{ marginBottom: 12 }}>
                This product asks its questions one at a time, so only the first one is
                public. Enter an admin key above and hit "Load rules" to see them all.
              </div>
            )}
            {questions.map((q, i) => (
              <div className="qrow" key={q.question_code}>
                <span className="qcode">{q.question_code}</span>
                <span className="qtext">{q.text}</span>
                <span className="qmeta">
                  seq {q.sequence ?? i + 1} · {q.answer_type}
                  {q.enum_options ? ` (${q.enum_options.join(", ")})` : ""}
                  {q.is_mandatory ? " · mandatory" : " · optional"}
                  {gateText(q) && ` · ${gateText(q)}`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Rules</h2>
          <span className="sub">{rules.length} total</span>
        </div>
        <div className="form-actions" style={{ marginBottom: 12 }}>
          <button
            className="btn"
            disabled={!adminKey.trim() || rulesLoading}
            onClick={() => setRulesRequest((r) => ({ key: adminKey, n: r.n + 1 }))}
          >
            {rulesLoading ? "Loading…" : rulesRequest.key ? "Reload rules" : "Load rules"}
          </button>
        </div>
        {!rulesRequest.key ? (
          <div className="empty-hist">Enter an admin key above, then hit "Load rules".</div>
        ) : rulesError ? (
          <div className="error-banner">{rulesError}</div>
        ) : rulesLoading ? (
          <div className="empty-hist">Loading rules…</div>
        ) : rules.length === 0 ? (
          <div className="empty-hist">No rules on record for this product.</div>
        ) : (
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
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
