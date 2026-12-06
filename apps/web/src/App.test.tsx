import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { App } from "./App";
describe("PricingOS identity experience", () => {
  it("renders account creation and explains the next product milestone", () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain("Create your workspace");
    expect(html).toContain("Organization-scoped roles");
    expect(html).toContain("Coming in milestone 3");
  });
});
