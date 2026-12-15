import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addProductRule,
  ApiError,
  createQuote,
  deleteProductRule,
  errorMessage,
  evaluateQuote,
  getProductRules,
  getProducts,
  submitAnswers,
  updateProductRule,
} from "./api";

// Builds a fake fetch Response - just the bits api.js actually looks at
function fakeResponse({ status = 200, body = null, headers = {}, statusText = "" } = {}) {
  const h = new Headers(headers);
  if (body !== null && !h.has("content-type")) h.set("content-type", "application/json");
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    headers: h,
    json: async () => body,
  };
}

// swaps in a fake fetch that returns this response, and hands the mock back for checking
function mockFetch(response) {
  const fn = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe("request basics", () => {
  it("GETs the right URL with no body or content-type", async () => {
    const fetchMock = mockFetch(fakeResponse({ body: [{ code: "A" }] }));
    const data = await getProducts();

    expect(data).toEqual([{ code: "A" }]);
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8000/products");
    expect(opts.method).toBe("GET");
    expect(opts.body).toBeUndefined();
    expect(opts.headers["Content-Type"]).toBeUndefined();
  });

  it("sends JSON bodies with a content-type header", async () => {
    const fetchMock = mockFetch(fakeResponse({ body: { quote_id: 1, access_token: "t" } }));
    await createQuote("TERM_LIFE");

    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8000/quotes");
    expect(opts.method).toBe("POST");
    expect(opts.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(opts.body)).toEqual({ product_code: "TERM_LIFE" });
  });
});

describe("auth headers", () => {
  it("attaches X-Quote-Token for quote calls", async () => {
    const fetchMock = mockFetch(fakeResponse({ body: {} }));
    await submitAnswers(7, "tok-123", [{ question_code: "Q1", answer_text: "yes" }]);
    await evaluateQuote(7, "tok-123", "full");

    const [firstUrl, first] = fetchMock.mock.calls[0];
    const [secondUrl, second] = fetchMock.mock.calls[1];
    expect(firstUrl).toBe("http://localhost:8000/quotes/7/answers");
    expect(secondUrl).toBe("http://localhost:8000/quotes/7/evaluate");
    expect(first.headers["X-Quote-Token"]).toBe("tok-123");
    expect(second.headers["X-Quote-Token"]).toBe("tok-123");
    expect(JSON.parse(second.body)).toEqual({ strategy: "full" });
  });

  it("attaches X-Admin-Key for admin calls", async () => {
    const fetchMock = mockFetch(fakeResponse({ body: [] }));
    await getProductRules("TERM_LIFE", "secret");
    await addProductRule("secret", "TERM_LIFE", { name: "r" });

    expect(fetchMock.mock.calls[0][1].headers["X-Admin-Key"]).toBe("secret");
    expect(fetchMock.mock.calls[1][1].headers["X-Admin-Key"]).toBe("secret");
    expect(fetchMock.mock.calls[1][0]).toBe("http://localhost:8000/products/TERM_LIFE/rules");
  });

  it("doesn't send auth headers on public calls", async () => {
    const fetchMock = mockFetch(fakeResponse({ body: [] }));
    await getProducts();
    const { headers } = fetchMock.mock.calls[0][1];
    expect(headers["X-Admin-Key"]).toBeUndefined();
    expect(headers["X-Quote-Token"]).toBeUndefined();
  });
});

describe("rule edit + delete", () => {
  it("PUTs the new rule body to the rule's own URL with the admin key", async () => {
    const fetchMock = mockFetch(fakeResponse({ body: { id: 5, name: "Edited" } }));
    const out = await updateProductRule("secret", "TERM_LIFE", 5, { name: "Edited" });

    expect(out).toEqual({ id: 5, name: "Edited" });
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8000/products/TERM_LIFE/rules/5");
    expect(opts.method).toBe("PUT");
    expect(opts.headers["X-Admin-Key"]).toBe("secret");
    expect(JSON.parse(opts.body)).toEqual({ name: "Edited" });
  });

  it("DELETEs with the admin key and no body, and handles the empty 204", async () => {
    const fetchMock = mockFetch(fakeResponse({ status: 204, headers: { "content-type": "text/plain" } }));
    const out = await deleteProductRule("secret", "TERM_LIFE", 5);

    expect(out).toBeNull();
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8000/products/TERM_LIFE/rules/5");
    expect(opts.method).toBe("DELETE");
    expect(opts.body).toBeUndefined();
    expect(opts.headers["X-Admin-Key"]).toBe("secret");
  });

  it("surfaces a 404 from a missing rule", async () => {
    mockFetch(fakeResponse({ status: 404, body: { detail: "Unknown rule id 9 on product X" } }));
    const err = await deleteProductRule("k", "X", 9).catch((e) => e);
    expect(err.status).toBe(404);
    expect(err.detail).toBe("Unknown rule id 9 on product X");
  });
});

describe("errors", () => {
  it("turns a non-2xx response into an ApiError with the API's detail", async () => {
    mockFetch(fakeResponse({ status: 404, body: { detail: "Unknown quote_id: 9" } }));
    const err = await submitAnswers(9, "t", []).catch((e) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(404);
    expect(err.detail).toBe("Unknown quote_id: 9");
    expect(err.message).toBe("Unknown quote_id: 9");
  });

  it("falls back to statusText when the error isn't JSON", async () => {
    mockFetch(fakeResponse({ status: 502, statusText: "Bad Gateway", headers: { "content-type": "text/html" } }));
    const err = await getProducts().catch((e) => e);
    expect(err.status).toBe(502);
    expect(err.detail).toBe("Bad Gateway");
  });

  it("adds the retry time on a 429", async () => {
    mockFetch(
      fakeResponse({ status: 429, body: { detail: "Rate limit exceeded: 10 per 1 minute" }, headers: { "retry-after": "42" } }),
    );
    const err = await createQuote("X").catch((e) => e);
    expect(err.status).toBe(429);
    expect(err.detail).toBe("Rate limit exceeded: 10 per 1 minute (retry after 42s)");
  });

  it("leaves a 429 alone when there's no retry-after header", async () => {
    mockFetch(fakeResponse({ status: 429, body: { detail: "Rate limit exceeded" } }));
    const err = await createQuote("X").catch((e) => e);
    expect(err.detail).toBe("Rate limit exceeded");
  });

  it("reports an unreachable API as status 0", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const err = await getProducts().catch((e) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
    expect(err.detail).toMatch(/Couldn't reach the API at http:\/\/localhost:8000/);
  });

  it("returns null on a success with no JSON body", async () => {
    mockFetch(fakeResponse({ status: 204, headers: { "content-type": "text/plain" } }));
    expect(await getProducts()).toBeNull();
  });
});

describe("errorMessage", () => {
  it("uses the detail of an ApiError", () => {
    expect(errorMessage(new ApiError(400, "nope"), "fallback")).toBe("nope");
  });

  it("uses the fallback for anything else", () => {
    expect(errorMessage(new Error("boom"), "fallback")).toBe("fallback");
    expect(errorMessage(undefined, "fallback")).toBe("fallback");
  });
});
