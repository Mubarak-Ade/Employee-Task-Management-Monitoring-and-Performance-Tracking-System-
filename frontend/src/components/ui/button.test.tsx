import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "./button";

describe("Button", () => {
  it("forwards onClick for standard buttons", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(<Button onClick={onClick}>Apply</Button>);
    await user.click(screen.getByRole("button", { name: "Apply" }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("blocks activation while loading or disabled", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(
      <>
        <Button loading onClick={onClick}>
          Loading action
        </Button>
        <Button disabled onClick={onClick}>
          Disabled action
        </Button>
      </>,
    );

    await user.click(screen.getByRole("button", { name: "Loading action" }));
    await user.click(screen.getByRole("button", { name: "Disabled action" }));

    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Loading action" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Disabled action" })).toBeDisabled();
  });
});
