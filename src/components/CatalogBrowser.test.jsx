import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CatalogBrowser from "./CatalogBrowser";
import { ApiError, getProductQuestions, getProductRules, getProducts } from "../lib/api";

// fake the network layer, but keep the real ApiError so the 401 check works like in the app
vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal()),
  getProducts: vi.fn(),
  getProductQuestions: vi.fn(),
  getProductRules: vi.fn(),
}));

const Q1 = { question_code: "Q_ONE", text: "First?", answer_type: "boolean", enum_options: null, sequence: 1, is_mandatory: true };
const Q2 = { question_code: "Q_TWO", text: "Second?", answer_type: "number", enum_options: null, sequence: 2, is_mandatory: true };
const NOTE = /only the first one is\s+public/;

beforeEach(() => {
  vi.resetAllMocks();
  getProducts.mockResolvedValue([{ code: "SEQ", name: "Seq product", description: null, flow_mode: "sequential" }]);
  getProductRules.mockResolvedValue([]);
});

describe("CatalogBrowser on a sequential product", () => {
  it("shows just the first question and a note when there's no admin key", async () => {
    getProductQuestions.mockResolvedValue([Q1]);
    render(<CatalogBrowser adminKey="" />);

    expect(await screen.findByText("First?")).toBeInTheDocument();
    expect(screen.queryByText("Second?")).not.toBeInTheDocument();
    expect(screen.getByText(NOTE)).toBeInTheDocument();
  });

  it("loads the full list once a key is used via Load rules", async () => {
    getProductQuestions.mockImplementation((_code, key) => Promise.resolve(key ? [Q1, Q2] : [Q1]));
    render(<CatalogBrowser adminKey="secret" />);
    await screen.findByText("First?");

    await userEvent.click(screen.getByRole("button", { name: "Load rules" }));

    expect(await screen.findByText("Second?")).toBeInTheDocument();
    expect(getProductQuestions).toHaveBeenLastCalledWith("SEQ", "secret");
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });

  it("shows each question's gate once the admin list is loaded", async () => {
    const gated = { ...Q1, expected_answer: "true", on_fail_outcome: "decline" };
    getProductQuestions.mockImplementation((_code, key) => Promise.resolve(key ? [gated, Q2] : [Q1]));
    render(<CatalogBrowser adminKey="secret" />);
    await screen.findByText("First?");
    expect(screen.queryByText(/gate:/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Load rules" }));

    expect(await screen.findByText(/gate: must be "true", otherwise Decline/)).toBeInTheDocument();
  });

  it("falls back to the public list when the key is wrong", async () => {
    getProductQuestions.mockImplementation((_code, key) =>
      key ? Promise.reject(new ApiError(401, "Invalid admin key")) : Promise.resolve([Q1]),
    );
    getProductRules.mockRejectedValue(new ApiError(401, "Invalid admin key"));
    render(<CatalogBrowser adminKey="wrong" />);
    await screen.findByText("First?");

    await userEvent.click(screen.getByRole("button", { name: "Load rules" }));

    // the rules panel reports the bad key, the questions panel just keeps working
    expect(await screen.findByText("Invalid admin key")).toBeInTheDocument();
    expect(screen.getByText("First?")).toBeInTheDocument();
    expect(screen.getByText(NOTE)).toBeInTheDocument();
  });
});
