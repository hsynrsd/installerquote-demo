export type QuoteStatus =
  "draft" | "sent" | "accepted" | "rejected" | "expired";
export type EquipmentCategory =
  | "Solar panels"
  | "Inverters"
  | "Batteries"
  | "Mounting"
  | "Protection"
  | "EV chargers"
  | "Labor"
  | "Miscellaneous";

export interface Settings {
  onboardingComplete?: boolean;
  currency: string;
  defaultTaxRate: number;
  validityDays: number;
  regionalYield: number;
  targetOffset: number;
  defaultMargin: number;
  batteryEfficiency: number;
  depthOfDischarge: number;
  electricityRate: number;
  terms: string;
  warranty: string;
  disclaimer: string;
}

export interface Organization {
  name: string;
  logoUrl: string;
  address: string;
  email: string;
  phone: string;
  taxNumber: string;
  settings: Settings;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  createdAt: string;
}

export interface SizingInput {
  annualConsumption: number;
  monthlyBill: number;
  daytimePercent: number;
  roofType: string;
  roofArea: number;
  orientation: string;
  pitch: number;
  shading: string;
  gridConnection: string;
  backupHours: number;
  independencePercent: number;
  preferredSolarKw: number | null;
  notes: string;
}

export interface SizingResult {
  solarKw: number;
  batteryKwh: number;
  annualProduction: number;
  selfConsumptionPercent: number;
  gridImportReduction: number;
  firstYearSavings: number;
  paybackYears: number | null;
  orientationFactor: number;
  pitchFactor: number;
  shadingFactor: number;
}

export interface EquipmentItem {
  id: string;
  category: EquipmentCategory;
  supplier: string;
  model: string;
  description: string;
  unitCostCents: number;
  sellingPriceCents: number;
  taxRate: number;
  active: boolean;
  unit: string;
  capacity?: number;
}

export interface QuoteLine {
  id: string;
  equipmentId?: string;
  category: EquipmentCategory;
  description: string;
  quantity: number;
  unitCostCents: number;
  unitPriceCents: number;
  taxRate: number;
  unit: string;
}

export interface Quotation {
  id: string;
  number: string;
  customerId: string;
  status: QuoteStatus;
  createdAt: string;
  expiresAt: string;
  updatedAt: string;
  sizingInput: SizingInput;
  sizing: SizingResult;
  lines: QuoteLine[];
  discountType: "percentage" | "fixed";
  discountValue: number;
  internalNotes: string;
  customerNotes: string;
}

export interface ProductionEntry {
  id: string;
  quotationId: string;
  periodMonth: number;
  periodYear: number;
  kwhProduced: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceState {
  organization: Organization;
  customers: Customer[];
  equipment: EquipmentItem[];
  quotations: Quotation[];
  productionEntries: ProductionEntry[];
}
