"use client";

import { calculateQuoteTotals } from "./finance";
import { localeTag, type Locale, translateUiText } from "./i18n";
import type { Customer, Organization, Quotation } from "./types";

const money = (cents: number, currency: string, locale: Locale) =>
  new Intl.NumberFormat(localeTag(locale), {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(cents / 100);

function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 8192) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
  }
  return window.btoa(binary);
}

export async function buildQuotationPdf(
  organization: Organization,
  customer: Customer,
  quote: Quotation,
  locale: Locale = "en",
) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const t = (value: string) => translateUiText(locale, value);
  const totals = calculateQuoteTotals(
    quote.lines,
    quote.discountType,
    quote.discountValue,
  );
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  let fontFamily = "helvetica";
  if (locale === "bg") {
    const [regularResponse, boldResponse] = await Promise.all([
      fetch("./fonts/NotoSans-Regular.ttf"),
      fetch("./fonts/NotoSans-Bold.ttf"),
    ]);
    if (!regularResponse.ok || !boldResponse.ok) {
      throw new Error("The Bulgarian PDF font could not be loaded.");
    }
    const [regular, bold] = await Promise.all([
      regularResponse.arrayBuffer(),
      boldResponse.arrayBuffer(),
    ]);
    doc.addFileToVFS("NotoSans-Regular.ttf", arrayBufferToBase64(regular));
    doc.addFileToVFS("NotoSans-Bold.ttf", arrayBufferToBase64(bold));
    doc.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
    doc.addFont("NotoSans-Bold.ttf", "NotoSans", "bold");
    fontFamily = "NotoSans";
  }
  const navy: [number, number, number] = [20, 45, 53];
  const green: [number, number, number] = [25, 122, 91];
  const amber: [number, number, number] = [239, 169, 48];

  const footer = (pageNumber: number) => {
    doc.setDrawColor(220, 226, 226);
    doc.line(16, 282, 194, 282);
    doc.setFontSize(8);
    doc.setTextColor(100, 112, 116);
    doc.text(
      [organization.name, organization.email, organization.phone]
        .filter(Boolean)
        .join(" · "),
      16,
      287,
    );
    doc.text(`${t("Page")} ${pageNumber}`, 194, 287, { align: "right" });
  };

  doc.setFillColor(...navy);
  doc.rect(0, 0, 210, 44, "F");
  doc.setFillColor(...amber);
  doc.rect(16, 13, 10, 10, "F");
  doc.setFillColor(...green);
  doc.rect(21, 8, 10, 10, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont(fontFamily, "bold");
  doc.setFontSize(18);
  doc.text(organization.name, 36, 16);
  doc.setFont(fontFamily, "normal");
  doc.setFontSize(9);
  doc.text(t("SOLAR & STORAGE PROPOSAL"), 36, 24);
  doc.setFontSize(24);
  doc.setFont(fontFamily, "bold");
  doc.text(t("Quotation"), 194, 20, { align: "right" });
  doc.setFontSize(9);
  doc.setFont(fontFamily, "normal");
  doc.text(quote.number, 194, 29, { align: "right" });
  doc.text(`${t("Valid until")} ${quote.expiresAt}`, 194, 35, {
    align: "right",
  });

  doc.setTextColor(...navy);
  doc.setFontSize(10);
  doc.setFont(fontFamily, "bold");
  doc.text(t("PREPARED FOR"), 16, 58);
  doc.setFont(fontFamily, "normal");
  doc.setFontSize(11);
  doc.text(customer.name, 16, 66);
  doc.setFontSize(9);
  doc.setTextColor(82, 96, 101);
  const customerLines = doc.splitTextToSize(
    `${customer.address}\n${customer.email} · ${customer.phone}`,
    78,
  );
  doc.text(customerLines, 16, 72);

  doc.setTextColor(...navy);
  doc.setFont(fontFamily, "bold");
  doc.setFontSize(10);
  doc.text(t("SYSTEM AT A GLANCE"), 110, 58);
  doc.setFillColor(244, 248, 247);
  doc.roundedRect(110, 63, 84, 26, 2, 2, "F");
  doc.setFontSize(16);
  doc.setTextColor(...green);
  doc.text(`${quote.sizing.solarKw.toFixed(1)} kWp`, 117, 75);
  doc.text(`${quote.sizing.batteryKwh.toFixed(1)} kWh`, 156, 75);
  doc.setFontSize(8);
  doc.setTextColor(82, 96, 101);
  doc.text(t("SOLAR ARRAY"), 117, 82);
  doc.text(t("BATTERY"), 156, 82);

  doc.setFont(fontFamily, "bold");
  doc.setFontSize(13);
  doc.setTextColor(...navy);
  doc.text(t("Estimated performance"), 16, 104);
  const metrics = [
    [
      t("Annual production"),
      `${quote.sizing.annualProduction.toLocaleString(localeTag(locale))} kWh`,
    ],
    [
      t("Self-consumption"),
      `${quote.sizing.selfConsumptionPercent.toFixed(0)}%`,
    ],
    [
      t("Grid import reduction"),
      `${quote.sizing.gridImportReduction.toFixed(0)}%`,
    ],
    [
      t("First-year saving"),
      `${money(
        quote.sizing.firstYearSavings * 100,
        organization.settings.currency,
        locale,
      )}`,
    ],
  ];
  autoTable(doc, {
    startY: 109,
    body: metrics,
    theme: "plain",
    styles: {
      font: fontFamily,
      fontSize: 9,
      cellPadding: 2.5,
      textColor: navy,
    },
    columnStyles: {
      0: { textColor: [92, 104, 108] },
      1: { fontStyle: "bold", halign: "right" },
    },
    margin: { left: 16, right: 16 },
  });

  const performanceEnd = (
    doc as unknown as { lastAutoTable: { finalY: number } }
  ).lastAutoTable.finalY;
  doc.setFont(fontFamily, "bold");
  doc.setFontSize(13);
  doc.text(t("Investment summary"), 16, performanceEnd + 12);
  autoTable(doc, {
    startY: performanceEnd + 17,
    head: [[t("Description"), t("Qty"), t("Unit price"), t("Total")]],
    body: quote.lines.map((line) => [
      line.description.replace(/[–—]/g, "-"),
      `${line.quantity} ${line.unit}`,
      money(line.unitPriceCents, organization.settings.currency, locale),
      money(
        line.unitPriceCents * line.quantity,
        organization.settings.currency,
        locale,
      ),
    ]),
    theme: "striped",
    headStyles: {
      font: fontFamily,
      fillColor: navy,
      textColor: [255, 255, 255],
      fontSize: 8.5,
    },
    bodyStyles: {
      font: fontFamily,
      fontSize: 8.4,
      cellPadding: 2.6,
      textColor: [40, 55, 60],
    },
    alternateRowStyles: { fillColor: [245, 248, 247] },
    columnStyles: {
      0: { cellWidth: 92 },
      1: { cellWidth: 22, halign: "center" },
      2: { cellWidth: 31, halign: "right" },
      3: { cellWidth: 31, halign: "right", fontStyle: "bold" },
    },
    margin: { left: 16, right: 16, bottom: 20 },
    showHead: "everyPage",
    didDrawPage: (data) => footer(data.pageNumber),
  });

  let finalY =
    (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
      .finalY + 6;
  if (finalY > 235) {
    doc.addPage();
    finalY = 22;
  }
  const totalRows = [
    [
      t("Subtotal"),
      money(
        totals.customerSubtotalCents,
        organization.settings.currency,
        locale,
      ),
    ],
    ...(totals.discountCents
      ? [
          [
            t("Discount"),
            `-${money(
              totals.discountCents,
              organization.settings.currency,
              locale,
            )}`,
          ],
        ]
      : []),
    [t("Tax"), money(totals.taxCents, organization.settings.currency, locale)],
    [
      t("TOTAL"),
      money(totals.finalTotalCents, organization.settings.currency, locale),
    ],
  ];
  autoTable(doc, {
    startY: finalY,
    body: totalRows,
    theme: "plain",
    styles: { font: fontFamily, fontSize: 9.5, cellPadding: 2.2 },
    columnStyles: {
      0: { halign: "right", textColor: [82, 96, 101] },
      1: { halign: "right", fontStyle: "bold", textColor: navy },
    },
    margin: { left: 105, right: 16 },
  });

  const totalsEnd =
    (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
      .finalY + 10;
  if (totalsEnd > 244) doc.addPage();
  const notesY = totalsEnd > 244 ? 22 : totalsEnd;
  doc.setFont(fontFamily, "bold");
  doc.setFontSize(11);
  doc.setTextColor(...navy);
  doc.text(t("Terms, warranty & important notes"), 16, notesY);
  doc.setFont(fontFamily, "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(65, 78, 82);
  const notes = [
    quote.customerNotes,
    t(organization.settings.terms),
    t(organization.settings.warranty),
    t(organization.settings.disclaimer),
  ]
    .filter(Boolean)
    .join("\n\n");
  doc.text(doc.splitTextToSize(notes, 178), 16, notesY + 7, {
    lineHeightFactor: 1.35,
  });

  const signatureY = 250;
  if (notesY + 40 > signatureY) doc.addPage();
  const actualSignatureY = notesY + 40 > signatureY ? 220 : signatureY;
  doc.setDrawColor(150, 160, 163);
  doc.line(16, actualSignatureY, 83, actualSignatureY);
  doc.line(111, actualSignatureY, 178, actualSignatureY);
  doc.setFontSize(8);
  doc.text(
    t("For the installer - Name / signature / date"),
    16,
    actualSignatureY + 5,
  );
  doc.text(
    t("Customer acceptance - Name / signature / date"),
    111,
    actualSignatureY + 5,
  );
  footer(doc.getNumberOfPages());
  return doc;
}

export async function downloadQuotationPdf(
  organization: Organization,
  customer: Customer,
  quote: Quotation,
  locale: Locale = "en",
) {
  const doc = await buildQuotationPdf(organization, customer, quote, locale);
  doc.save(
    `${quote.number}-${customer.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.pdf`,
  );
}
