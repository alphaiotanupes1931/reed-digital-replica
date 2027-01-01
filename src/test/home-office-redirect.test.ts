import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const html = readFileSync("index.html", "utf8");
const script = html.match(/<script id="home-office-redirect">([\s\S]*?)<\/script>/)![1];

describe("early Home Office redirect", () => {
  it.each([
    "/home-office",
    "/home-office/",
    "/home-office/bills",
    "/home-office/login",
    "/home-office/unknown/nested/path",
    "/home-office/notes?day=2026-12-31#today",
    "/home-office/notes?name=Jane%20Doe&tag=a%26b#note%201",
  ])("replaces %s with the identical path, query and hash on the new site", (path) => {
    const url = new URL(path, "https://reeddigitalgroup.com");
    const replace = vi.fn();
    runInNewContext(script, { window: { location: { pathname: url.pathname, search: url.search, hash: url.hash, replace } } });
    expect(replace).toHaveBeenCalledExactlyOnceWith("https://homeoffice101.com" + url.pathname + url.search + url.hash);
  });

  it.each(["/", "/services", "/portal", "/i/token", "/home-office-other", "/home-office.html", "/other/home-office"])("does not redirect %s", (pathname) => {
    const replace = vi.fn();
    runInNewContext(script, { window: { location: { pathname, search: "?keep=yes", hash: "#keep", replace } } });
    expect(replace).not.toHaveBeenCalled();
  });
});