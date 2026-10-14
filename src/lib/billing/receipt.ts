import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
export async function paymentReceiptForUser(userId: string, organizationId: string, receiptId: string) {
  const result = await db().execute(sql`SELECT p.*,o.name FROM manual_plan_payments p JOIN organizations o ON o.id=p.organization_id
    WHERE p.id=${receiptId}::uuid AND p.organization_id=${organizationId}::uuid AND o.deleted_at IS NULL
      AND EXISTS (SELECT 1 FROM organization_members m JOIN neon_auth."user" u ON u.id::text=m.auth_user_id
        WHERE m.organization_id=o.id AND m.auth_user_id=${userId} AND m.role IN ('owner','admin')
          AND coalesce(to_jsonb(u)->>'emailVerified',to_jsonb(u)->>'email_verified')='true'
          AND NOT EXISTS (SELECT 1 FROM erasure_requests e WHERE e.auth_user_id=m.auth_user_id))`);
  return result.rows[0];
}
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";
import { EMAIL_LOGO_PNG_BASE64 } from "@/lib/email/logo.generated";
import { currencyExponent } from "@/features/workspace/money-input";
import { formatMoneyMinor } from "@/lib/format";
export type Receipt = { id: string; organizationName: string; paymentReference: string; amountMinor: string; currency: string; confirmedAt: string; expiresAt: string };
/** Payment acknowledgement; tax invoicing requires the issuer's legal details. */
export async function renderPaymentReceipt(receipt: Receipt) {
  const pdf = await PDFDocument.create({ updateMetadata: false }); pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(await readFile(path.join(process.cwd(), "src/lib/reports/fonts/NotoSans-Regular.ttf")), { subset: true });
  const at = new Date(receipt.confirmedAt); pdf.setTitle("StimaPulse payment confirmation"); pdf.setAuthor("StimaPulse"); pdf.setCreator("StimaPulse"); pdf.setProducer("StimaPulse"); pdf.setCreationDate(at); pdf.setModificationDate(at);
  const page = pdf.addPage([595,842]); const color = rgb(.08,.16,.13); let y=750;
  const logo = await pdf.embedPng(Buffer.from(EMAIL_LOGO_PNG_BASE64,"base64")); page.drawImage(logo,{x:48,y:772,width:32,height:32});
  page.drawText("StimaPulse",{x:92,y:782,font,size:20,color});
  const text = (value: string,size=11) => {
    let line="";
    for(const ch of value.replace(/[\u0000-\u001f\u007f]/g," ")) {
      if(font.widthOfTextAtSize(line+ch,size)>499) { page.drawText(line,{x:48,y,font,size,color}); y-=size+8; line=""; } line+=ch;
    }
    if(line) { page.drawText(line,{x:48,y,font,size,color}); y-=size+12; }
  };
  const date = (value: string) => new Intl.DateTimeFormat("en-GB", {dateStyle:"medium",timeZone:"Africa/Nairobi"}).format(new Date(value));
  text("Payment confirmation",22); text(`Receipt: ${receipt.id}`); text(`Organization: ${receipt.organizationName}`); text(`Payment reference: ${receipt.paymentReference}`);
  text(`Amount received: ${formatMoneyMinor(Number(receipt.amountMinor),receipt.currency,currencyExponent(receipt.currency))}`,16);
  text(`Payment confirmed: ${date(receipt.confirmedAt)}`); text("Plan: Pro"); text(`Valid through: ${date(new Date(new Date(receipt.expiresAt).getTime()-1).toISOString())} (Nairobi time)`);
  y-=24; text("Payment was collected externally and confirmed by a StimaPulse administrator."); text("Payment confirmation, not a tax invoice."); text("For billing questions, contact billing@stimapulse.com."); text("Renewals are arranged manually. No automatic payment is taken.");
  return pdf.save();
}
