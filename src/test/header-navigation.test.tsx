import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Header from "@/components/Header";

afterEach(cleanup);

describe("keyboard-accessible audience navigation", () => {
  it("opens Services with keyboard activation and closes with Escape", async () => {
    render(<MemoryRouter><Header /></MemoryRouter>);
    const button = screen.getByRole("button", { name: /^Services$/ });
    button.focus();
    // Native buttons dispatch click for Enter/Space; test the resulting action.
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(await screen.findByRole("link", { name: /Nonprofits/ })).toHaveAttribute("href", "/nonprofits");
    fireEvent.keyDown(button, { key: "Escape" });
    expect(button).toHaveAttribute("aria-expanded", "false");
  });
});