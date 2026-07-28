import Decimal from "decimal.js";
import type { ProductionEntry } from "./types";

export const MIN_COMPARISON_MONTHS = 3;

export interface ProductionSummary {
  year: number;
  monthlyKwh: number[];
  loggedMonths: number;
  ytdKwh: number;
  ytdMoneySavedCents: number;
  allTimeKwh: number;
  allTimeMoneySavedCents: number;
  estimatedForLoggedMonthsKwh: number | null;
  actualVsEstimatedPercent: number | null;
}

const safeDecimal = (value: Decimal.Value) => {
  try {
    const parsed = new Decimal(value);
    return parsed.isFinite() && parsed.greaterThanOrEqualTo(0)
      ? parsed
      : new Decimal(0);
  } catch {
    return new Decimal(0);
  }
};

const cents = (value: Decimal) =>
  value.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

export function moneySavedCents(
  kwhProduced: Decimal.Value,
  electricityRate: Decimal.Value,
) {
  return cents(
    safeDecimal(kwhProduced).times(safeDecimal(electricityRate)).times(100),
  );
}

export function calculateProductionSummary(
  entries: ProductionEntry[],
  electricityRate: Decimal.Value,
  year: number,
  estimatedAnnualProduction?: number | null,
): ProductionSummary {
  const uniqueEntries = new Map<string, ProductionEntry>();
  for (const entry of entries) {
    if (
      Number.isInteger(entry.periodMonth) &&
      entry.periodMonth >= 1 &&
      entry.periodMonth <= 12 &&
      Number.isInteger(entry.periodYear) &&
      entry.periodYear >= 2000 &&
      entry.periodYear <= 2200
    ) {
      uniqueEntries.set(`${entry.periodYear}-${entry.periodMonth}`, entry);
    }
  }

  const monthly = Array.from({ length: 12 }, () => new Decimal(0));
  let allTimeKwh = new Decimal(0);

  for (const entry of uniqueEntries.values()) {
    const produced = safeDecimal(entry.kwhProduced);
    allTimeKwh = allTimeKwh.plus(produced);
    if (entry.periodYear === year) {
      monthly[entry.periodMonth - 1] = produced;
    }
  }

  const ytdKwh = monthly.reduce(
    (total, value) => total.plus(value),
    new Decimal(0),
  );
  const loggedMonths = Array.from(uniqueEntries.values()).filter(
    (entry) => entry.periodYear === year,
  ).length;
  const validEstimate =
    Number.isFinite(estimatedAnnualProduction) &&
    Number(estimatedAnnualProduction) > 0
      ? new Decimal(Number(estimatedAnnualProduction))
      : null;
  const estimatedForLoggedMonths =
    validEstimate && loggedMonths >= MIN_COMPARISON_MONTHS
      ? validEstimate.times(loggedMonths).div(12)
      : null;
  const variance =
    estimatedForLoggedMonths?.isPositive() && ytdKwh.isFinite()
      ? ytdKwh
          .minus(estimatedForLoggedMonths)
          .div(estimatedForLoggedMonths)
          .times(100)
      : null;

  return {
    year,
    monthlyKwh: monthly.map((value) =>
      value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
    ),
    loggedMonths,
    ytdKwh: ytdKwh.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
    ytdMoneySavedCents: moneySavedCents(ytdKwh, electricityRate),
    allTimeKwh: allTimeKwh.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
    allTimeMoneySavedCents: moneySavedCents(allTimeKwh, electricityRate),
    estimatedForLoggedMonthsKwh: estimatedForLoggedMonths
      ? estimatedForLoggedMonths
          .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
          .toNumber()
      : null,
    actualVsEstimatedPercent: variance
      ? variance.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toNumber()
      : null,
  };
}
