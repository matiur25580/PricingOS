import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { App } from "./App";
describe("PricingOS commercial workspace", () => {
  it("describes the delivered catalog and upcoming governance capabilities accurately", () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain("Make every price");
    expect(html).toContain("Price architecture");
    expect(html).toContain("MILESTONE 3 AVAILABLE");
    expect(html).toContain("Quote governance");
    expect(html).toContain("PLANNED");
    expect(html).toContain("Products and effective-dated price books");
  });
  it("provides a keyboard skip link and semantic account tabs", () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain('href="#main-content"');
    expect(html).toContain('id="main-content"');
    expect(html).toContain('aria-label="Account access"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('aria-selected="true"');
  });
});
