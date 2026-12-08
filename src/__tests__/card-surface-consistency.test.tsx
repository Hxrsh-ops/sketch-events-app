import { describe, it, expect } from "vitest";
import React from "react";
import ReactDOMServer from "react-dom/server";
import { KpiCard, DashboardKpiRow } from "@/components/dashboard/kpi-cards";
import { Card } from "@/components/ui/card";

describe("Card Surface Consistency & Precise Theme Requirements", () => {
  it("renders KpiCard with featured sunburst border and flat warm-ivory Petal Pop Memphis surfaces", () => {
    const featuredHtml = ReactDOMServer.renderToStaticMarkup(
      <KpiCard
        title="Total Registrations"
        value="1,842"
        isFeatured={true}
        capacity={2200}
        progressPercent={84}
      />
    );

    const standardHtml = ReactDOMServer.renderToStaticMarkup(
      <KpiCard
        title="Active Events"
        value="4"
        isFeatured={false}
      />
    );

    // Featured card uses flat Petal Pop x Memphis warm ivory with sunburst border
    expect(featuredHtml).toContain("bg-[#FFFDF7]");
    expect(featuredHtml).toContain("border-[#E5C200]");
    expect(featuredHtml).toContain("shadow-none");
    expect(featuredHtml).not.toContain("border-[#DDD6C5]");

    // Standard cards use flat warm-ivory surfaces with crisp 1px #DDD6C5 borders
    expect(standardHtml).toContain("bg-[#FFFDF7]");
    expect(standardHtml).toContain("border-[#DDD6C5]");
    expect(standardHtml).toContain("text-[#172033]");
    expect(standardHtml).toContain("shadow-none");
    expect(standardHtml).not.toContain("border-[#E5C200]");
  });

  it("renders DashboardKpiRow with Registrations featured and sibling KPI cards using flat warm-ivory tokens", () => {
    const rowHtml = ReactDOMServer.renderToStaticMarkup(
      <DashboardKpiRow isPreview={true} />
    );

    // Registrations is featured with sunburst border
    expect(rowHtml).toContain("Registrations");
    expect(rowHtml).toContain("Total Registrations capacity");
    expect(rowHtml).toContain("border-[#E5C200]");

    // Sibling cards exist and use standard card tokens
    expect(rowHtml).toContain("Participants");
    expect(rowHtml).toContain("Upcoming Events");
    expect(rowHtml).toContain("Check-in Conversion rate");
    expect(rowHtml).toContain("Active Events schedule");
    expect(rowHtml).toContain("Certificates Issued ledger");

    // Standard cards have flat warm-ivory #FFFDF7 surfaces and 1px #DDD6C5 borders
    expect(rowHtml).toContain("bg-[#FFFDF7]");
    expect(rowHtml).toContain("border-[#DDD6C5]");
    expect(rowHtml).toContain("shadow-none");
  });

  it("renders ui/Card with unified light surface and dark gradient tokens", () => {
    const cardHtml = ReactDOMServer.renderToStaticMarkup(
      <Card interactive>
        <div>Content</div>
      </Card>
    );

    expect(cardHtml).toContain("bg-white");
    expect(cardHtml).toContain("dark:from-[#282D34]");
    expect(cardHtml).toContain("border-[#E5E7EA]");
    expect(cardHtml).toContain("dark:border-[#363C46]");
    expect(cardHtml).toContain("dark:hover:border-[#48515E]");
  });
});
