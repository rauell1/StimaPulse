import {it,expect} from "vitest";
import {PDFDocument} from "pdf-lib";
import {renderPaymentReceipt} from "./receipt";
it("renders a branded PDF acknowledgement with Unicode organization names and immutable confirmation date",async()=>{
 const bytes=await renderPaymentReceipt({id:"37cba382-ae89-4600-854e-53bd13901c10",organizationName:"Énergie Nairobi 安全 "+"Long company name ".repeat(10),paymentReference:"MPESA TESTREFERENCE",amountMinor:"500025",currency:"KES",confirmedAt:"2026-10-11T00:00:00Z",expiresAt:"2027-01-01T21:00:00Z"});
 const pdf=await PDFDocument.load(bytes);expect(pdf.getAuthor()).toBe("StimaPulse");expect(pdf.getTitle()).toBe("StimaPulse payment confirmation");expect(pdf.getPageCount()).toBe(1);expect(pdf.getCreationDate()?.toISOString()).toBe("2026-10-11T00:00:00.000Z");expect(bytes.length).toBeGreaterThan(5000);
});
