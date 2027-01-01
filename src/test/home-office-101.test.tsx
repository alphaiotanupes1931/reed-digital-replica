import { readFileSync } from "node:fs";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import HomeOffice101, { HOME_OFFICE_101_DESCRIPTION } from "@/pages/HomeOffice101";

vi.mock("@/components/Header", () => ({ default: () => <header>Site navigation</header> }));
vi.mock("@/components/Footer", () => ({ default: () => <footer>Site footer</footer> }));
afterEach(cleanup);

it("has no early Home Office redirect in the HTML", () => {
  expect(readFileSync("index.html", "utf8")).not.toContain("home-office-redirect");
});

it("keeps product links external, without sign-in or app navigation", () => {
  render(<MemoryRouter><HomeOffice101 /></MemoryRouter>);
  const links = screen.getAllByRole("link");
  expect(links).toHaveLength(4);
  for (const link of links) expect(link).toHaveAttribute("href", "https://homeoffice101.com");
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("restores the previous page description when leaving", () => {
  const meta = document.createElement("meta");
  meta.name = "description";
  meta.content = "Original site description";
  document.head.appendChild(meta);
  const { unmount } = render(<MemoryRouter><HomeOffice101 /></MemoryRouter>);
  expect(meta.content).toBe(HOME_OFFICE_101_DESCRIPTION);
  unmount();
  expect(meta.content).toBe("Original site description");
  meta.remove();
});