import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { App } from "./App";
describe("PricingOS landing experience", () => {
  it("renders the product direction and clearly labels planned capabilities", () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain("Make every price");
    expect(html).toContain("Price architecture");
    expect(html).toContain("Quote governance");
    expect(html).toContain("PLANNED");
  });
});
