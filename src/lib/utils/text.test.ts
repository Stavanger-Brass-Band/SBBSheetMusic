import { describe, expect, it } from "vitest";
import { capitalize } from "./text";

describe("capitalize", () => {
  it("upper-cases the first letter only, Norwegian letters too", () => {
    expect(capitalize("kvintol")).toBe("Kvintol");
    expect(capitalize("åttendelstrioler")).toBe("Åttendelstrioler");
    expect(capitalize("")).toBe("");
  });
});
