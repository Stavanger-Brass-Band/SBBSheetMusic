import { describe, expect, it } from "vitest";
import { loginUrl, safeRedirectTarget } from "./loginRedirect";

describe("loginUrl", () => {
  it("remembers the page with its query and hash", () => {
    const from = new URL("https://x.test/project/12/set/5?part=3#top");
    expect(loginUrl(from)).toBe(
      "/login?redirect=%2Fproject%2F12%2Fset%2F5%3Fpart%3D3%23top",
    );
  });

  it("leaves Hjem out, since signing in goes there anyway", () => {
    expect(loginUrl(new URL("https://x.test/"))).toBe("/login");
    expect(loginUrl(null)).toBe("/login");
  });

  it("marks an expired session alongside the page", () => {
    expect(loginUrl(new URL("https://x.test/roster"), { expired: true })).toBe(
      "/login?expired=1&redirect=%2Froster",
    );
    expect(loginUrl(null, { expired: true })).toBe("/login?expired=1");
  });

  it("never points the login screen back at itself", () => {
    expect(loginUrl(new URL("https://x.test/login?expired=1"))).toBe("/login");
  });
});

describe("safeRedirectTarget", () => {
  it("keeps a path on this site", () => {
    expect(safeRedirectTarget("/practice?tool=sequence&bpm=90")).toBe(
      "/practice?tool=sequence&bpm=90",
    );
    expect(safeRedirectTarget("/set/7#parts")).toBe("/set/7#parts");
  });

  it("falls back to Hjem when there is nothing usable", () => {
    expect(safeRedirectTarget(null)).toBe("/");
    expect(safeRedirectTarget("")).toBe("/");
    expect(safeRedirectTarget("project/12")).toBe("/");
    expect(safeRedirectTarget("/login")).toBe("/");
  });

  it.each([
    "https://evil.example/",
    "//evil.example/path",
    "/\\evil.example",
    "/\t/evil.example",
    "javascript:alert(1)",
  ])("refuses to leave the site for %s", (value) => {
    expect(safeRedirectTarget(value)).toBe("/");
  });
});
