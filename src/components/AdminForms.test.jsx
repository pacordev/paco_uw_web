import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  AdminContinueForm,
  AdminProductForm,
  AdminQuestionForm,
  AdminRuleForm,
} from "./AdminForms";
import { emptyProductDraft, emptyQuestionDraft, emptyRuleDraft } from "../lib/adminDrafts";

// a few sample questions, one of each type the rule form cares about
const QUESTIONS = [
  { question_code: "Q_SMOKER", text: "Smoker?", answer_type: "boolean", enum_options: null, sequence: 1, is_mandatory: true },
  { question_code: "Q_AGE", text: "Age?", answer_type: "number", enum_options: null, sequence: 2, is_mandatory: true },
  { question_code: "Q_RISK", text: "Risk?", answer_type: "enum", enum_options: ["low", "high"], sequence: 3, is_mandatory: true },
  { question_code: "Q_NOTE", text: "Note?", answer_type: "text", enum_options: null, sequence: 4, is_mandatory: false },
];

// picks out the dropdowns of the first condition row: [question, operator, (value if a select)]
function firstConditionSelects() {
  return within(document.querySelector(".cond-row")).getAllByRole("combobox");
}

describe("AdminProductForm", () => {
  const baseProps = { draft: emptyProductDraft(), onChange: () => {}, onCreate: () => {}, status: null, busy: false, disabled: false };

  it("keeps the button disabled until code and name are filled", () => {
    const { rerender } = render(<AdminProductForm {...baseProps} />);
    expect(screen.getByRole("button", { name: "Create product" })).toBeDisabled();

    rerender(<AdminProductForm {...baseProps} draft={{ code: "BOAT", name: "", description: "" }} />);
    expect(screen.getByRole("button", { name: "Create product" })).toBeDisabled();

    rerender(<AdminProductForm {...baseProps} draft={{ code: "BOAT", name: "Boat", description: "" }} />);
    expect(screen.getByRole("button", { name: "Create product" })).toBeEnabled();
  });

  it("disables the button when told to, even with a full draft", () => {
    render(<AdminProductForm {...baseProps} draft={{ code: "BOAT", name: "Boat", description: "" }} disabled />);
    expect(screen.getByRole("button", { name: "Create product" })).toBeDisabled();
  });

  it("uppercases the product code as you type", async () => {
    const onChange = vi.fn();
    render(<AdminProductForm {...baseProps} onChange={onChange} />);
    await userEvent.type(screen.getByPlaceholderText("e.g. BOAT_BASIC"), "b");
    expect(onChange).toHaveBeenLastCalledWith({ code: "B", name: "", description: "", flow_mode: "all_at_once" });
  });

  it("calls onCreate when clicked", async () => {
    const onCreate = vi.fn();
    render(<AdminProductForm {...baseProps} draft={{ code: "BOAT", name: "Boat", description: "" }} onCreate={onCreate} />);
    await userEvent.click(screen.getByRole("button", { name: "Create product" }));
    expect(onCreate).toHaveBeenCalledOnce();
  });

  it("shows the status tick text it's given, and nothing when there's none", () => {
    const { rerender } = render(<AdminProductForm {...baseProps} status="product created" />);
    expect(screen.getByText("✓ product created")).toBeInTheDocument();

    rerender(<AdminProductForm {...baseProps} status="product loaded" />);
    expect(screen.getByText("✓ product loaded")).toBeInTheDocument();

    rerender(<AdminProductForm {...baseProps} status={null} />);
    expect(screen.queryByText(/✓/)).not.toBeInTheDocument();
  });

  it("defaults to all_at_once and reports a switch to sequential", async () => {
    const onChange = vi.fn();
    render(<AdminProductForm {...baseProps} onChange={onChange} />);
    expect(screen.getByLabelText("Question flow")).toHaveValue("all_at_once");

    await userEvent.selectOptions(screen.getByLabelText("Question flow"), "sequential");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ flow_mode: "sequential" }));
  });

  it("shows 'Creating…' while busy", () => {
    render(<AdminProductForm {...baseProps} busy />);
    expect(screen.getByRole("button", { name: "Creating…" })).toBeInTheDocument();
  });
});

describe("AdminQuestionForm", () => {
  const baseProps = { draft: emptyQuestionDraft(3), onChange: () => {}, onAdd: () => {}, nextSequence: 3, busy: false, disabled: false };

  it("needs a code and text before you can add", () => {
    const { rerender } = render(<AdminQuestionForm {...baseProps} />);
    expect(screen.getByRole("button", { name: "Add question" })).toBeDisabled();

    rerender(<AdminQuestionForm {...baseProps} draft={{ ...baseProps.draft, code: "Q_X", text: "X?" }} />);
    expect(screen.getByRole("button", { name: "Add question" })).toBeEnabled();
  });

  it("only shows the options box for enum questions", () => {
    const { rerender } = render(<AdminQuestionForm {...baseProps} />);
    expect(screen.queryByText("Options (comma-separated)")).not.toBeInTheDocument();

    rerender(<AdminQuestionForm {...baseProps} draft={{ ...baseProps.draft, answer_type: "enum" }} />);
    expect(screen.getByText("Options (comma-separated)")).toBeInTheDocument();
  });

  it("uppercases the question code and reports answer type changes", async () => {
    const onChange = vi.fn();
    render(<AdminQuestionForm {...baseProps} onChange={onChange} />);

    await userEvent.type(screen.getByPlaceholderText("e.g. Q_BOAT_LENGTH"), "q");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ code: "Q" }));

    await userEvent.selectOptions(screen.getByLabelText("Answer type"), "number");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ answer_type: "number" }));
  });

  it("shows the suggested next sequence and the shared-question heads up", () => {
    render(<AdminQuestionForm {...baseProps} nextSequence={7} />);
    expect(screen.getByText(/next sequence suggested: 7/)).toBeInTheDocument();
    expect(screen.getByText(/already exists on another product/)).toBeInTheDocument();
  });

  describe("gate fields (sequential products)", () => {
    it("are hidden unless the product is sequential", () => {
      render(<AdminQuestionForm {...baseProps} />);
      expect(screen.queryByLabelText("Expected answer")).not.toBeInTheDocument();
    });

    it("shows a true/false dropdown for boolean questions and reports the pick", async () => {
      const onChange = vi.fn();
      render(<AdminQuestionForm {...baseProps} sequential onChange={onChange} />);
      await userEvent.selectOptions(screen.getByLabelText("Expected answer"), "false");
      expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ expected_answer: "false" }));
    });

    it("only asks what happens on a miss once there's an expected answer", () => {
      const { rerender } = render(<AdminQuestionForm {...baseProps} sequential />);
      expect(screen.queryByLabelText("If answered differently")).not.toBeInTheDocument();

      rerender(<AdminQuestionForm {...baseProps} sequential draft={{ ...baseProps.draft, expected_answer: "false" }} />);
      expect(screen.getByLabelText("If answered differently")).toHaveValue("decline");
    });

    it("clears the expected answer when the answer type changes", async () => {
      const onChange = vi.fn();
      render(<AdminQuestionForm {...baseProps} sequential draft={{ ...baseProps.draft, expected_answer: "false" }} onChange={onChange} />);
      await userEvent.selectOptions(screen.getByLabelText("Answer type"), "number");
      expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ answer_type: "number", expected_answer: "" }));
    });

    it("blocks adding a number question whose expected answer isn't a number", () => {
      const draft = { ...baseProps.draft, code: "Q_X", text: "X?", answer_type: "number", expected_answer: "abc" };
      render(<AdminQuestionForm {...baseProps} sequential draft={draft} />);
      expect(screen.getByRole("button", { name: "Add question" })).toBeDisabled();
    });
  });

  it("calls onAdd when clicked", async () => {
    const onAdd = vi.fn();
    render(<AdminQuestionForm {...baseProps} draft={{ ...baseProps.draft, code: "Q_X", text: "X?" }} onAdd={onAdd} />);
    await userEvent.click(screen.getByRole("button", { name: "Add question" }));
    expect(onAdd).toHaveBeenCalledOnce();
  });
});

describe("AdminRuleForm", () => {
  const baseProps = { draft: emptyRuleDraft(), onChange: () => {}, onAdd: () => {}, questions: QUESTIONS, busy: false, disabled: false };
  const withCondition = (cond, extra = {}) => ({
    ...emptyRuleDraft(),
    name: "My rule",
    conditions: [cond],
    ...extra,
  });

  it("adds a first condition defaulted to the first question's type", async () => {
    const onChange = vi.fn();
    render(<AdminRuleForm {...baseProps} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "+ Add condition" }));

    // first question is a boolean, so the starting value is "true", not blank
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ conditions: [{ question_code: "Q_SMOKER", operator: "=", value: "true" }] }),
    );
  });

  it("can't add a condition when there are no questions", () => {
    render(<AdminRuleForm {...baseProps} questions={[]} />);
    expect(screen.getByRole("button", { name: "+ Add condition" })).toBeDisabled();
  });

  it("shows a true/false dropdown and only = / <> for boolean questions", () => {
    render(<AdminRuleForm {...baseProps} draft={withCondition({ question_code: "Q_SMOKER", operator: "=", value: "true" })} />);
    const [, operator, value] = firstConditionSelects();

    expect(within(operator).getAllByRole("option").map((o) => o.value)).toEqual(["=", "<>"]);
    expect(within(value).getAllByRole("option").map((o) => o.value)).toEqual(["true", "false"]);
  });

  it("shows the enum's own options and only = / <> for enum questions", () => {
    render(<AdminRuleForm {...baseProps} draft={withCondition({ question_code: "Q_RISK", operator: "=", value: "low" })} />);
    const [, operator, value] = firstConditionSelects();

    expect(within(operator).getAllByRole("option").map((o) => o.value)).toEqual(["=", "<>"]);
    expect(within(value).getAllByRole("option").map((o) => o.value)).toEqual(["low", "high"]);
  });

  it("gives number questions all the operators and a number input", () => {
    render(<AdminRuleForm {...baseProps} draft={withCondition({ question_code: "Q_AGE", operator: ">", value: "30" })} />);
    const [, operator] = firstConditionSelects();

    expect(within(operator).getAllByRole("option").map((o) => o.value)).toEqual(["=", "<>", ">", ">=", "<", "<="]);
    expect(screen.getByPlaceholderText("value")).toHaveAttribute("type", "number");
  });

  it("gives text questions a plain text input", () => {
    render(<AdminRuleForm {...baseProps} draft={withCondition({ question_code: "Q_NOTE", operator: "=", value: "hi" })} />);
    expect(screen.getByPlaceholderText("value")).toHaveAttribute("type", "text");
  });

  it("resets operator and value when the question changes", async () => {
    const onChange = vi.fn();
    render(
      <AdminRuleForm
        {...baseProps}
        onChange={onChange}
        draft={withCondition({ question_code: "Q_AGE", operator: ">", value: "30" })}
      />,
    );
    const [question] = firstConditionSelects();
    await userEvent.selectOptions(question, "Q_RISK");

    // switched to the enum question: operator back to "=", value is its first option
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ conditions: [{ question_code: "Q_RISK", operator: "=", value: "low" }] }),
    );
  });

  it("removes a condition with the × button", async () => {
    const onChange = vi.fn();
    render(
      <AdminRuleForm
        {...baseProps}
        onChange={onChange}
        draft={withCondition({ question_code: "Q_SMOKER", operator: "=", value: "true" })}
      />,
    );
    await userEvent.click(screen.getByTitle("Remove condition"));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ conditions: [] }));
  });

  describe("edit mode", () => {
    const draft = () => withCondition({ question_code: "Q_AGE", operator: ">", value: "30" });

    it("says 'Add rule' and has no Cancel when adding", () => {
      render(<AdminRuleForm {...baseProps} draft={draft()} />);
      expect(screen.getByRole("button", { name: "Add rule" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
    });

    it("says 'Save changes' with a Cancel when editing", async () => {
      const onAdd = vi.fn();
      const onCancel = vi.fn();
      render(<AdminRuleForm {...baseProps} draft={draft()} editing onAdd={onAdd} onCancel={onCancel} />);

      await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
      expect(onAdd).toHaveBeenCalledOnce();
      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(onCancel).toHaveBeenCalledOnce();
    });

    it("pre-fills the draft's values and still validates them", () => {
      render(<AdminRuleForm {...baseProps} editing draft={withCondition({ question_code: "Q_AGE", operator: ">", value: "abc" })} />);
      expect(screen.getByDisplayValue("My rule")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    });

    it("shows 'Saving…' while busy and locks Cancel", () => {
      render(<AdminRuleForm {...baseProps} draft={draft()} editing busy />);
      expect(screen.getByRole("button", { name: "Saving…" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    });
  });

  describe("add rule button", () => {
    const addButton = () => screen.getByRole("button", { name: "Add rule" });

    it("is disabled with no conditions", () => {
      render(<AdminRuleForm {...baseProps} draft={{ ...emptyRuleDraft(), name: "My rule" }} />);
      expect(addButton()).toBeDisabled();
    });

    it("is disabled with no rule name", () => {
      render(
        <AdminRuleForm
          {...baseProps}
          draft={{ ...emptyRuleDraft(), conditions: [{ question_code: "Q_SMOKER", operator: "=", value: "true" }] }}
        />,
      );
      expect(addButton()).toBeDisabled();
    });

    it("is disabled when a condition value is blank", () => {
      render(<AdminRuleForm {...baseProps} draft={withCondition({ question_code: "Q_NOTE", operator: "=", value: "  " })} />);
      expect(addButton()).toBeDisabled();
      expect(screen.getByText(/every condition needs a value/)).toBeInTheDocument();
    });

    it("is disabled when a number question's value isn't a number", () => {
      render(<AdminRuleForm {...baseProps} draft={withCondition({ question_code: "Q_AGE", operator: ">", value: "abc" })} />);
      expect(addButton()).toBeDisabled();
    });

    it("is enabled with a name and valid conditions, and calls onAdd", async () => {
      const onAdd = vi.fn();
      render(
        <AdminRuleForm {...baseProps} onAdd={onAdd} draft={withCondition({ question_code: "Q_AGE", operator: ">", value: "30" })} />,
      );
      expect(addButton()).toBeEnabled();
      expect(screen.queryByText(/every condition needs a value/)).not.toBeInTheDocument();

      await userEvent.click(addButton());
      expect(onAdd).toHaveBeenCalledOnce();
    });

    it("is disabled when the form is told to be (e.g. no admin key)", () => {
      render(
        <AdminRuleForm {...baseProps} disabled draft={withCondition({ question_code: "Q_AGE", operator: ">", value: "30" })} />,
      );
      expect(addButton()).toBeDisabled();
    });
  });
});

describe("AdminContinueForm", () => {
  const PRODUCTS = [
    { code: "BOAT", name: "Boat" },
    { code: "TERM_LIFE", name: "Term life" },
  ];
  const baseProps = { products: PRODUCTS, loadError: null, onContinue: () => {}, busy: false, disabled: false };

  it("shows a loading note while products are still coming", () => {
    render(<AdminContinueForm {...baseProps} products={null} />);
    expect(screen.getByText(/Loading existing products/)).toBeInTheDocument();
  });

  it("shows the error if products failed to load", () => {
    render(<AdminContinueForm {...baseProps} products={null} loadError="API is down" />);
    expect(screen.getByText(/API is down/)).toBeInTheDocument();
  });

  it("says so when the catalog is empty", () => {
    render(<AdminContinueForm {...baseProps} products={[]} />);
    expect(screen.getByText(/No products in the catalog yet/)).toBeInTheDocument();
  });

  it("continues with the first product if you don't pick one", async () => {
    const onContinue = vi.fn();
    render(<AdminContinueForm {...baseProps} onContinue={onContinue} />);
    await userEvent.click(screen.getByRole("button", { name: "Continue this product" }));
    expect(onContinue).toHaveBeenCalledWith("BOAT");
  });

  it("continues with whichever product you picked", async () => {
    const onContinue = vi.fn();
    render(<AdminContinueForm {...baseProps} onContinue={onContinue} />);
    await userEvent.selectOptions(screen.getByLabelText("Existing product"), "TERM_LIFE");
    await userEvent.click(screen.getByRole("button", { name: "Continue this product" }));
    expect(onContinue).toHaveBeenCalledWith("TERM_LIFE");
  });

  it("disables the button when told to, and shows 'Loading…' while busy", () => {
    const { rerender } = render(<AdminContinueForm {...baseProps} disabled />);
    expect(screen.getByRole("button", { name: "Continue this product" })).toBeDisabled();

    rerender(<AdminContinueForm {...baseProps} busy disabled />);
    expect(screen.getByRole("button", { name: "Loading…" })).toBeDisabled();
  });
});
