import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { readChart, Rich } from "../components/Rich";

const html = (t: string) => renderToStaticMarkup(<Rich text={t} />);

describe("Rich answers", () => {
  it("lays out headings, bullets, bold and tables", () => {
    const h = html("## Your book\n- **NVDA** is 17%\n- Trim it\n\n| Stock | Share |\n|---|--:|\n| NVDA | 17.2% |");
    expect(h).toContain("<h4>Your book</h4>"); expect(h).toContain("<li><strong>NVDA</strong> is 17%</li>"); expect(h).toContain('<td class="r">17.2%</td>');
  });
  it("never runs HTML from an answer", () => expect(html("<img src=x onerror=alert(1)> [click](javascript:alert(1))")).not.toMatch(/<img|href/));
  it("draws a chart block and hides its JSON", () => {
    const h = html('Look:\n```chart\n{"type":"bar","title":"Top","unit":"%","items":[{"label":"NVDA","value":17.2}]}\n```\nDone.');
    expect(h).toContain("17.2%"); expect(h).toContain("Done."); expect(h).not.toContain("&quot;type&quot;");
  });
  it("shows broken charts as text and does not hang on an open block", () => {
    expect(readChart('{"type":"pie","items":[]}')).toBeNull(); expect(readChart('{"type":"bar","items":[{"label":"a","value":"9"}]}')).toBeNull(); expect(readChart("null")).toBeNull();
    expect(html("```chart\n{oops")).toContain("<pre>");
  });
});
