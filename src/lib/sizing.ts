import type { Settings, SizingInput, SizingResult } from "./types";

/**
 * Transparent preliminary sizing constants.
 * Installers can override regional yield and storage assumptions in Settings.
 * Orientation, pitch, and shading factors remain centralized here so changes
 * are auditable and covered by tests.
 */
export const SIZING_FACTORS = {
  orientation: {
    South: 1,
    "South-east": 0.96,
    "South-west": 0.96,
    East: 0.87,
    West: 0.87,
    North: 0.62,
    "Flat / mixed": 0.91,
  } as Record<string, number>,
  shading: {
    None: 1,
    Low: 0.95,
    Moderate: 0.85,
    High: 0.7,
  } as Record<string, number>,
  maxSolarKw: 100,
  maxBatteryKwh: 200,
  minimumSolarKw: 0.8,
  roundSolarTo: 0.5,
  roundBatteryTo: 1,
  annualDegradation: 0.005,
} as const;

const finite = (value: number, fallback = 0) =>
  Number.isFinite(value) ? value : fallback;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, finite(value, min)));

const roundUp = (value: number, increment: number) =>
  Math.ceil(value / increment) * increment;

export function pitchFactor(pitch: number): number {
  const safePitch = clamp(pitch, 0, 90);
  const distanceFromOptimal = Math.abs(safePitch - 30);
  return clamp(1 - distanceFromOptimal * 0.003, 0.82, 1);
}

export function calculateSizing(
  input: SizingInput,
  settings: Settings,
  installedPriceCents = 0,
): SizingResult {
  const annualConsumption = clamp(input.annualConsumption, 0, 1_000_000);
  const regionalYield = clamp(settings.regionalYield, 300, 2_500);
  const targetOffset = clamp(
    input.independencePercent || settings.targetOffset,
    10,
    100,
  );
  const orientationFactor =
    SIZING_FACTORS.orientation[input.orientation] ?? 0.9;
  const shadingFactor = SIZING_FACTORS.shading[input.shading] ?? 0.9;
  const roofPitchFactor = pitchFactor(input.pitch);
  const adjustedYield =
    regionalYield * orientationFactor * shadingFactor * roofPitchFactor;
  const roofLimitKw = clamp(input.roofArea, 0, 1_000) / 5;

  const computedSolar =
    adjustedYield > 0
      ? (annualConsumption * (targetOffset / 100)) / adjustedYield
      : 0;
  const preferred = input.preferredSolarKw
    ? clamp(input.preferredSolarKw, SIZING_FACTORS.minimumSolarKw, 100)
    : computedSolar;
  const solarKw = clamp(
    roundUp(
      Math.min(preferred, roofLimitKw || SIZING_FACTORS.minimumSolarKw),
      SIZING_FACTORS.roundSolarTo,
    ),
    SIZING_FACTORS.minimumSolarKw,
    SIZING_FACTORS.maxSolarKw,
  );

  const dailyConsumption = annualConsumption / 365;
  const eveningShare = 1 - clamp(input.daytimePercent, 0, 100) / 100;
  const backupShare = clamp(input.backupHours, 0, 72) / 24;
  const usableNeed =
    dailyConsumption *
    Math.max(eveningShare, backupShare) *
    (targetOffset / 100);
  const storageDenominator =
    clamp(settings.depthOfDischarge, 50, 100) *
    clamp(settings.batteryEfficiency, 50, 100);
  const batteryKwh =
    usableNeed > 0
      ? clamp(
          roundUp(
            usableNeed / (storageDenominator / 10_000),
            SIZING_FACTORS.roundBatteryTo,
          ),
          0,
          SIZING_FACTORS.maxBatteryKwh,
        )
      : 0;

  const annualProduction = Math.max(0, solarKw * adjustedYield);
  const storageBoost = Math.min(25, batteryKwh * 1.25);
  const selfConsumptionPercent = clamp(
    input.daytimePercent + storageBoost,
    10,
    95,
  );
  const selfConsumedEnergy = Math.min(
    annualConsumption,
    annualProduction * (selfConsumptionPercent / 100),
  );
  const gridImportReduction =
    annualConsumption > 0 ? (selfConsumedEnergy / annualConsumption) * 100 : 0;
  const firstYearSavings =
    selfConsumedEnergy * clamp(settings.electricityRate, 0, 5);
  const installedPrice = Math.max(0, finite(installedPriceCents)) / 100;
  const paybackYears =
    firstYearSavings > 0 && installedPrice > 0
      ? installedPrice / firstYearSavings
      : null;

  return {
    solarKw: Number(solarKw.toFixed(1)),
    batteryKwh: Number(batteryKwh.toFixed(1)),
    annualProduction: Math.round(annualProduction),
    selfConsumptionPercent: Number(selfConsumptionPercent.toFixed(1)),
    gridImportReduction: Number(gridImportReduction.toFixed(1)),
    firstYearSavings: Math.round(firstYearSavings),
    paybackYears:
      paybackYears && Number.isFinite(paybackYears)
        ? Number(paybackYears.toFixed(1))
        : null,
    orientationFactor,
    pitchFactor: roofPitchFactor,
    shadingFactor,
  };
}

export function sizingExplanation(
  input: SizingInput,
  settings: Settings,
  result: SizingResult,
): string[] {
  return [
    `${result.solarKw.toFixed(1)} kWp × ${settings.regionalYield.toLocaleString()} kWh/kWp regional yield`,
    `Production adjusted by ${(result.orientationFactor * 100).toFixed(0)}% orientation, ${(result.pitchFactor * 100).toFixed(0)}% pitch and ${(result.shadingFactor * 100).toFixed(0)}% shading factors`,
    `${input.daytimePercent}% daytime use plus battery shifting estimates ${result.selfConsumptionPercent.toFixed(0)}% self-consumption`,
    `Savings use an electricity rate of ${settings.electricityRate.toFixed(2)} ${settings.currency}/kWh`,
  ];
}
