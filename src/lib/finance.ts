import Decimal from "decimal.js";
import type { QuoteLine } from "./types";

export interface QuoteTotals {
  costSubtotalCents: number;
  customerSubtotalCents: number;
  discountCents: number;
  taxableSubtotalCents: number;
  taxCents: number;
  finalTotalCents: number;
  grossProfitCents: number;
  grossMarginPercent: number;
}

const cents = (value: Decimal.Value) =>
  new Decimal(value).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

export function calculateQuoteTotals(
  lines: QuoteLine[],
  discountType: "percentage" | "fixed",
  discountValue: number,
): QuoteTotals {
  const safeLines = lines.filter(
    (line) =>
      Number.isFinite(line.quantity) &&
      line.quantity >= 0 &&
      Number.isFinite(line.unitPriceCents) &&
      line.unitPriceCents >= 0 &&
      Number.isFinite(line.unitCostCents) &&
      line.unitCostCents >= 0,
  );

  const costSubtotal = safeLines.reduce(
    (sum, line) =>
      sum.plus(new Decimal(line.unitCostCents).times(line.quantity)),
    new Decimal(0),
  );
  const customerSubtotal = safeLines.reduce(
    (sum, line) =>
      sum.plus(new Decimal(line.unitPriceCents).times(line.quantity)),
    new Decimal(0),
  );
  const requestedDiscount =
    discountType === "percentage"
      ? customerSubtotal.times(
          Decimal.min(100, Decimal.max(0, discountValue)).div(100),
        )
      : new Decimal(
          Math.max(0, Number.isFinite(discountValue) ? discountValue : 0),
        ).times(100);
  const discount = Decimal.min(customerSubtotal, requestedDiscount);
  const taxableSubtotal = customerSubtotal.minus(discount);

  const tax = safeLines.reduce((sum, line) => {
    if (customerSubtotal.isZero()) return sum;
    const lineSubtotal = new Decimal(line.unitPriceCents).times(line.quantity);
    const proportionalDiscount = discount.times(
      lineSubtotal.div(customerSubtotal),
    );
    const taxableLine = Decimal.max(
      0,
      lineSubtotal.minus(proportionalDiscount),
    );
    const rate = Decimal.min(
      100,
      Decimal.max(0, Number.isFinite(line.taxRate) ? line.taxRate : 0),
    );
    return sum.plus(taxableLine.times(rate.div(100)));
  }, new Decimal(0));

  const finalTotal = taxableSubtotal.plus(tax);
  const grossProfit = taxableSubtotal.minus(costSubtotal);
  const margin = taxableSubtotal.isZero()
    ? new Decimal(0)
    : grossProfit.div(taxableSubtotal).times(100);

  return {
    costSubtotalCents: cents(costSubtotal),
    customerSubtotalCents: cents(customerSubtotal),
    discountCents: cents(discount),
    taxableSubtotalCents: cents(taxableSubtotal),
    taxCents: cents(tax),
    finalTotalCents: cents(finalTotal),
    grossProfitCents: cents(grossProfit),
    grossMarginPercent: margin.toDecimalPlaces(1).toNumber(),
  };
}

export function marginPriceCents(costCents: number, marginPercent: number) {
  const safeMargin = Decimal.min(95, Decimal.max(0, marginPercent));
  if (!Number.isFinite(costCents) || costCents <= 0) return 0;
  return cents(
    new Decimal(costCents).div(new Decimal(1).minus(safeMargin.div(100))),
  );
}
