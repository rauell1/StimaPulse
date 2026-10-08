import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { auditEvents, organizations } from "@/db/schema";
import { resolveActor } from "@/lib/authz/membership";
import { can } from "@/lib/authz/policy";
import { apiError } from "@/lib/api/responses";
import { getWorkspaceContext } from "@/features/workspace/queries";
import { getRunRecord } from "@/features/workspace/run-queries";
import { energyInsights } from "@/domain/energy-insights";
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Header, Footer } from "docx";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  const { data: session } = await auth.getSession();
  if (!session?.user) return apiError(401, "unauthenticated", "Sign in first.");

  const context = await getWorkspaceContext();
  const organizationId = context?.organization?.id;
  if (!organizationId) return apiError(404, "not_found", "Not found.");

  const actor = await resolveActor(session.user.id, organizationId);
  if (!actor || !can(actor, "report.generate", { organizationId })) {
    return apiError(403, "forbidden", "You don't have permission to export runs.");
  }

  const { runId } = await params;
  const run = await getRunRecord(organizationId, runId);
  if (!run || run.status !== "succeeded" || !run.outputs) return apiError(404, "not_found", "Not found or incomplete.");

  // Fetch organization branding details
  const orgResult = await db().select().from(organizations).where(eq(organizations.id, organizationId)).limit(1);
  const orgBrand = orgResult[0] || { name: run.organizationName };

  await db().insert(auditEvents).values({
    organizationId,
    authUserId: session.user.id,
    action: "report.generate",
    subjectType: "calculation_run",
    subjectId: run.id,
    metadata: { format: "docx" },
  });

  const { inputs, outputs } = run;
  const { dispatch, financial } = outputs;
  const renewable = dispatch.renewableFrac === null ? null : dispatch.renewableFrac * 100;

  try {
    const doc = new Document({
      sections: [{
        properties: {
          page: { margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 } },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `${orgBrand.name} | Prepared for ${run.siteName}`,
                    color: "666666",
                    size: 20,
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    children: ["Page "],
                    color: "666666",
                    size: 20,
                  }),
                ],
              }),
            ],
          }),
        },
        children: [
          new Paragraph({
            text: `${orgBrand.name} Proposal`,
            heading: HeadingLevel.TITLE,
            alignment: AlignmentType.CENTER,
          }),
          new Paragraph({
            text: `Solar and storage proposal for ${run.siteName}`,
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
          }),
          new Paragraph({
            text: `Prepared using the ${run.scenarioName} project option.`,
            alignment: AlignmentType.CENTER,
            spacing: { after: 400 },
          }),
          new Paragraph({
            text: `Date: ${new Date().toLocaleDateString()}`,
            alignment: AlignmentType.CENTER,
            spacing: { after: 400 },
          }),
          new Paragraph({ text: "Our recommendation", heading: HeadingLevel.HEADING_2 }),
          new Paragraph({
            text: `Proceed to detailed site survey and equipment validation for a ${inputs.pv.dcKwp.toFixed(1)} kWp solar array, ${inputs.inverter.acKw.toFixed(1)} kW inverter and ${inputs.battery.usableKwh.toFixed(1)} kWh usable battery. The design supplies ${Math.max(0, dispatch.loadKwhDay + dispatch.evKwhDay - dispatch.unservedKwhDay).toFixed(1)} kWh on the assessed day while importing ${dispatch.gridImportKwhDay.toFixed(1)} kWh from the grid.`,
            alignment: AlignmentType.JUSTIFIED,
          }),
          new Paragraph({ text: "System Specifications", heading: HeadingLevel.HEADING_2 }),
          new Paragraph({
            text: `PV Array: ${inputs.pv.dcKwp.toFixed(1)} kWp`,
            alignment: AlignmentType.LEFT,
          }),
          new Paragraph({
            text: `Inverter: ${inputs.inverter.acKw.toFixed(1)} kW`,
            alignment: AlignmentType.LEFT,
          }),
          new Paragraph({
            text: `Battery: ${inputs.battery.usableKwh.toFixed(1)} kWh`,
            alignment: AlignmentType.LEFT,
            spacing: { after: 200 },
          }),
          new Paragraph({ text: "Financial Estimates", heading: HeadingLevel.HEADING_2 }),
          new Paragraph({
            text: `First-year savings: ${financial.savingsYear1Minor / 100} ${financial.currency}`,
            alignment: AlignmentType.LEFT,
          }),
          new Paragraph({
            text: `Net present value: ${financial.npvMinor / 100} ${financial.currency}`,
            alignment: AlignmentType.LEFT,
          }),
          new Paragraph({
            text: `Simple payback: ${financial.simplePaybackYears ? financial.simplePaybackYears.toFixed(1) + " years" : "Not reached"}`,
            alignment: AlignmentType.LEFT,
          }),
          new Paragraph({
            text: `Internal rate of return: ${financial.irrFrac ? (financial.irrFrac * 100).toFixed(1) + "%" : "Not available"}`,
            alignment: AlignmentType.LEFT,
            spacing: { after: 400 },
          }),
          ...(inputs.engineeringSizing ? [
            new Paragraph({ text: "Indicative Quotation", heading: HeadingLevel.HEADING_2 }),
            new Paragraph({
              text: `Turnkey Cost Estimate: ${inputs.engineeringSizing.cost.total} ${inputs.engineeringSizing.cost.currency}`,
              alignment: AlignmentType.LEFT,
              spacing: { after: 400 },
            }),
          ] : []),
          new Paragraph({ text: "Important assumptions", heading: HeadingLevel.HEADING_2 }),
          new Paragraph({
            text: `This proposal uses ${inputs.solarResource.peakSunHours} peak sun hours from ${inputs.solarResource.source} (${inputs.solarResource.datasetVersion}), a representative hourly demand profile and the entered tariff. Results are deterministic for run ${run.id}. They are estimates, not a guarantee of future weather, consumption, tariffs or equipment availability.`,
            alignment: AlignmentType.JUSTIFIED,
          }),
        ],
      }],
    });

    const buffer = await Packer.toBuffer(doc);
    const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
    
    // Safe filename
    const safeOrgName = (orgBrand.name || "Proposal").replace(/[^a-z0-9]/gi, "-");
    const safeSiteName = (run.siteName || "Site").replace(/[^a-z0-9]/gi, "-");
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = `${safeOrgName}_${safeSiteName}_Proposal_${dateStr}.docx`;

    return new Response(arrayBuffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": arrayBuffer.byteLength.toString(),
      },
    });
  } catch (error) {
    console.error("[docx export error]", error);
    return new NextResponse(String(error), { status: 500 });
  }
}
