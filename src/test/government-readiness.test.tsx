import { renderToStaticMarkup } from "react-dom/server";
import GovernmentReadiness, { GOVERNMENT_READINESS } from "@/components/GovernmentReadiness";

describe("government readiness", () => {
  it("displays only the approved organization identifiers and work area", () => {
    expect(GOVERNMENT_READINESS).toEqual({
      legalName: "Reed Digital Group LLC",
      uei: "FKE5QWJJFD87",
      cage: "22AX0",
      registration: "Maryland eMMA Vendor",
      workArea: "Government & Municipal",
    });

    const markup = renderToStaticMarkup(<GovernmentReadiness />);

    expect(markup).toContain("Reed Digital Group LLC");
    expect(markup).toContain("UEI: FKE5QWJJFD87");
    expect(markup).toContain("CAGE: 22AX0");
    expect(markup).toContain("Maryland eMMA Vendor");
    expect(markup).toContain("Government &amp; Municipal");
  });
});
