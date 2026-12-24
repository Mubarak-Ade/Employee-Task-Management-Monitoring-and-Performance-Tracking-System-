import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PerformanceEvaluation } from "@/lib/api/types";
import { EvaluationFormDialog } from "./EvaluationFormDialog";

const EXISTING_EVALUATION: PerformanceEvaluation = {
  id: "eval-1",
  employeeId: "staff-1",
  evaluatorId: "sup-1",
  evaluator: {
    id: "sup-1",
    firstName: "Grace",
    lastName: "Hopper",
    email: "grace@example.com",
    role: "supervisor",
  },
  periodStart: "2026-11-01",
  periodEnd: "2026-11-30",
  workQuality: 4,
  reliability: 3,
  communication: 5,
  initiative: 2,
  comments: "Strong delivery this period.",
  ownerIntervention: false,
  createdAt: "2026-12-01T08:00:00.000Z",
  updatedAt: "2026-12-01T08:00:00.000Z",
};

describe("EvaluationFormDialog", () => {
  it("validates period order, missing ratings and comment length", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <EvaluationFormDialog
        open
        onOpenChange={vi.fn()}
        employeeName="Ada Lovelace"
        defaultPeriodStart="2026-12-15"
        defaultPeriodEnd="2026-12-01"
        onSubmit={onSubmit}
      />,
    );

    fireEvent.change(screen.getByLabelText("Comments"), {
      target: { value: "a".repeat(4001) },
    });
    await user.click(
      screen.getByRole("button", { name: "Create Evaluation" }),
    );

    expect(
      await screen.findByText("Period end must be on or after period start."),
    ).toBeVisible();
    expect(
      screen.getByText("Select a work quality rating."),
    ).toBeVisible();
    expect(
      screen.getByText("Select a reliability rating."),
    ).toBeVisible();
    expect(
      screen.getByText("Select a communication rating."),
    ).toBeVisible();
    expect(
      screen.getByText("Select an initiative rating."),
    ).toBeVisible();
    expect(
      screen.getByText("Comments must be 4000 characters or fewer."),
    ).toBeVisible();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits trimmed comments and numeric ratings in create mode", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    render(
      <EvaluationFormDialog
        open
        onOpenChange={onOpenChange}
        employeeName="Ada Lovelace"
        defaultPeriodStart="2026-12-01"
        defaultPeriodEnd="2026-12-15"
        onSubmit={onSubmit}
      />,
    );

    await user.selectOptions(screen.getByLabelText(/^Work quality/), "4");
    await user.selectOptions(screen.getByLabelText(/^Reliability/), "5");
    await user.selectOptions(screen.getByLabelText(/^Communication/), "3");
    await user.selectOptions(screen.getByLabelText(/^Initiative/), "2");
    await user.type(
      screen.getByLabelText("Comments"),
      "  Consistent delivery.  ",
    );
    await user.click(
      screen.getByRole("button", { name: "Create Evaluation" }),
    );

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        periodStart: "2026-12-01",
        periodEnd: "2026-12-15",
        workQuality: 4,
        reliability: 5,
        communication: 3,
        initiative: 2,
        comments: "Consistent delivery.",
      });
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("shows thrown server errors and keeps the dialog open", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onSubmit = vi
      .fn()
      .mockRejectedValue(
        new Error("You already recorded an evaluation for this period."),
      );
    render(
      <EvaluationFormDialog
        open
        onOpenChange={onOpenChange}
        employeeName="Ada Lovelace"
        defaultPeriodStart="2026-12-01"
        defaultPeriodEnd="2026-12-15"
        onSubmit={onSubmit}
      />,
    );

    await user.selectOptions(screen.getByLabelText(/^Work quality/), "3");
    await user.selectOptions(screen.getByLabelText(/^Reliability/), "3");
    await user.selectOptions(screen.getByLabelText(/^Communication/), "3");
    await user.selectOptions(screen.getByLabelText(/^Initiative/), "3");
    await user.click(
      screen.getByRole("button", { name: "Create Evaluation" }),
    );

    expect(
      await screen.findByText(
        "You already recorded an evaluation for this period.",
      ),
    ).toBeVisible();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Create Evaluation" }),
      ).toBeEnabled();
    });
  });

  it("prefills edit mode and sends null for cleared comments", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    render(
      <EvaluationFormDialog
        open
        onOpenChange={onOpenChange}
        employeeName="Ada Lovelace"
        evaluation={EXISTING_EVALUATION}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByLabelText(/^Period start/)).toHaveValue("2026-11-01");
    expect(screen.getByLabelText(/^Period end/)).toHaveValue("2026-11-30");
    expect(screen.getByLabelText(/^Work quality/)).toHaveValue("4");
    expect(screen.getByLabelText(/^Reliability/)).toHaveValue("3");
    expect(screen.getByLabelText(/^Communication/)).toHaveValue("5");
    expect(screen.getByLabelText(/^Initiative/)).toHaveValue("2");
    expect(screen.getByLabelText("Comments")).toHaveValue(
      "Strong delivery this period.",
    );

    await user.selectOptions(screen.getByLabelText(/^Work quality/), "5");
    await user.clear(screen.getByLabelText("Comments"));
    await user.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        periodStart: "2026-11-01",
        periodEnd: "2026-11-30",
        workQuality: 5,
        reliability: 3,
        communication: 5,
        initiative: 2,
        comments: null,
      });
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
