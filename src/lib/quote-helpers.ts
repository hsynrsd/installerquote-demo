import { calculateSizing } from "./sizing";
import type {
  EquipmentItem,
  Organization,
  Quotation,
  QuoteLine,
  SizingInput,
} from "./types";

export const today = () => new Date().toISOString().slice(0, 10);

export function addDays(date: string, days: number) {
  const result = new Date(`${date}T12:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export function quotationNumber(existingNumbers: string[]) {
  const sequence =
    existingNumbers.reduce((highest, value) => {
      const parsed = Number(value.split("-").at(-1));
      return Number.isFinite(parsed) ? Math.max(highest, parsed) : highest;
    }, 0) + 1;
  return `HQ-${new Date().getFullYear()}-${String(sequence).padStart(4, "0")}`;
}

export function lineFromEquipment(
  item: EquipmentItem,
  quantity = 1,
): QuoteLine {
  return {
    id: crypto.randomUUID(),
    equipmentId: item.id,
    category: item.category,
    description: `${item.model} — ${item.description}`,
    quantity,
    unitCostCents: item.unitCostCents,
    unitPriceCents: item.sellingPriceCents,
    taxRate: item.taxRate,
    unit: item.unit,
  };
}

export function recommendedLines(
  equipment: EquipmentItem[],
  input: SizingInput,
  organization: Organization,
): QuoteLine[] {
  const sizing = calculateSizing(input, organization.settings);
  const panel = equipment.find(
    (entry) => entry.category === "Solar panels" && entry.active,
  );
  const inverter = equipment.find(
    (entry) => entry.category === "Inverters" && entry.active,
  );
  const battery = equipment.find(
    (entry) => entry.category === "Batteries" && entry.active,
  );
  const mounting = equipment.find(
    (entry) => entry.category === "Mounting" && entry.active,
  );
  const protection = equipment.find(
    (entry) => entry.category === "Protection" && entry.active,
  );
  const labor = equipment.find(
    (entry) => entry.category === "Labor" && entry.active,
  );
  const monitoring = equipment.find(
    (entry) => entry.category === "Miscellaneous" && entry.active,
  );
  const panelCount = Math.max(
    1,
    Math.ceil(sizing.solarKw / (panel?.capacity || 0.45)),
  );
  const result: QuoteLine[] = [];
  if (panel) result.push(lineFromEquipment(panel, panelCount));
  if (inverter) result.push(lineFromEquipment(inverter, 1));
  if (battery && sizing.batteryKwh > 0)
    result.push(
      lineFromEquipment(
        battery,
        Math.max(1, Math.ceil(sizing.batteryKwh / (battery.capacity || 10))),
      ),
    );
  if (mounting) result.push(lineFromEquipment(mounting, panelCount));
  if (protection) result.push(lineFromEquipment(protection, 1));
  if (labor)
    result.push(
      lineFromEquipment(labor, Math.max(2, Math.ceil(panelCount / 8))),
    );
  if (monitoring) result.push(lineFromEquipment(monitoring, 1));
  return result;
}

export function newQuotation(
  existingNumbers: string[],
  customerId: string,
  input: SizingInput,
  organization: Organization,
  equipment: EquipmentItem[],
): Quotation {
  const createdAt = today();
  const lines = recommendedLines(equipment, input, organization);
  const preliminary = calculateSizing(input, organization.settings);
  return {
    id: crypto.randomUUID(),
    number: quotationNumber(existingNumbers),
    customerId,
    status: "draft",
    createdAt,
    updatedAt: createdAt,
    expiresAt: addDays(createdAt, organization.settings.validityDays),
    sizingInput: structuredClone(input),
    sizing: preliminary,
    lines,
    discountType: "percentage",
    discountValue: 0,
    internalNotes: "",
    customerNotes:
      "Includes professional installation, commissioning, grid application support and monitoring setup.",
  };
}
