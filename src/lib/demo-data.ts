import { calculateSizing } from "./sizing";
import type {
  Customer,
  EquipmentItem,
  Organization,
  Quotation,
  QuoteLine,
  SizingInput,
  WorkspaceState,
} from "./types";

const organization: Organization = {
  name: "Demo Solar Co.",
  logoUrl: "",
  address: "42 Vitosha Boulevard, Sofia 1000, Bulgaria",
  email: "hello@demosolar.example",
  phone: "+359 2 555 0142",
  taxNumber: "BG207845621",
  settings: {
    onboardingComplete: true,
    currency: "EUR",
    defaultTaxRate: 20,
    validityDays: 30,
    regionalYield: 1300,
    targetOffset: 75,
    defaultMargin: 28,
    batteryEfficiency: 92,
    depthOfDischarge: 90,
    electricityRate: 0.28,
    terms:
      "30% deposit on acceptance, 60% before installation and 10% after commissioning. Quotation valid until the expiry date shown.",
    warranty:
      "Equipment warranties are provided by the respective manufacturers. Installation workmanship is warranted for 5 years.",
    disclaimer:
      "This quotation uses preliminary performance estimates and is not certified engineering advice. Final design, yield and equipment selection require a professional site survey, structural checks and grid approval.",
  },
};

const customers: Customer[] = [
  {
    id: "cust-marina",
    name: "Marina Petrova",
    email: "marina.petrova@example.com",
    phone: "+359 888 420 116",
    address: "18 Rose Garden Lane, Bankya 1320, Bulgaria",
    notes: "Detached family home. Interested in EV charging next year.",
    createdAt: "2026-07-08",
  },
  {
    id: "cust-luka",
    name: "Luka & Ana Dimitrov",
    email: "luka.dimitrov@example.com",
    phone: "+359 887 314 899",
    address: "7 Iskar View, Novi Iskar 1280, Bulgaria",
    notes: "New-build property with three-phase supply.",
    createdAt: "2026-07-17",
  },
  {
    id: "cust-elena",
    name: "Elena Markova",
    email: "elena.markova@example.com",
    phone: "+359 889 615 204",
    address: "91 Black Sea Street, Varna 9000, Bulgaria",
    notes: "Flat concrete roof; remote survey photos received.",
    createdAt: "2026-07-21",
  },
];

const equipment: EquipmentItem[] = [
  {
    id: "eq-panel-aiko",
    category: "Solar panels",
    supplier: "SolarHub EU",
    model: "AIKO Neostar 2S 455W",
    description: "455 W all-black mono glass module",
    unitCostCents: 10400,
    sellingPriceCents: 15100,
    taxRate: 20,
    active: true,
    unit: "panel",
    capacity: 0.455,
  },
  {
    id: "eq-inverter-fronius",
    category: "Inverters",
    supplier: "EnergoTrade",
    model: "Fronius Symo GEN24 8.0 Plus",
    description: "8 kW three-phase hybrid inverter",
    unitCostCents: 221000,
    sellingPriceCents: 296000,
    taxRate: 20,
    active: true,
    unit: "unit",
    capacity: 8,
  },
  {
    id: "eq-battery-byd",
    category: "Batteries",
    supplier: "EnergoTrade",
    model: "BYD Battery-Box HVS 10.2",
    description: "10.24 kWh high-voltage LFP battery",
    unitCostCents: 418000,
    sellingPriceCents: 552000,
    taxRate: 20,
    active: true,
    unit: "unit",
    capacity: 10.2,
  },
  {
    id: "eq-mounting",
    category: "Mounting",
    supplier: "K2 Systems",
    model: "SingleRail pitched roof kit",
    description: "Rails, clamps, hooks and fasteners",
    unitCostCents: 4200,
    sellingPriceCents: 6800,
    taxRate: 20,
    active: true,
    unit: "panel",
  },
  {
    id: "eq-protection",
    category: "Protection",
    supplier: "ElektroSafe",
    model: "PV AC/DC protection pack",
    description: "Isolators, surge protection and distribution hardware",
    unitCostCents: 38400,
    sellingPriceCents: 56000,
    taxRate: 20,
    active: true,
    unit: "set",
  },
  {
    id: "eq-labor",
    category: "Labor",
    supplier: "Internal",
    model: "Installation & commissioning",
    description: "Two-person installation team, testing and handover",
    unitCostCents: 68000,
    sellingPriceCents: 125000,
    taxRate: 20,
    active: true,
    unit: "day",
  },
  {
    id: "eq-ev",
    category: "EV chargers",
    supplier: "Fronius",
    model: "Wattpilot Home 11 J 2.0",
    description: "11 kW smart EV charger with solar surplus control",
    unitCostCents: 73500,
    sellingPriceCents: 99000,
    taxRate: 20,
    active: true,
    unit: "unit",
  },
  {
    id: "eq-monitoring",
    category: "Miscellaneous",
    supplier: "Internal",
    model: "Monitoring & handover pack",
    description: "Online monitoring setup, labels and documentation",
    unitCostCents: 12500,
    sellingPriceCents: 24000,
    taxRate: 20,
    active: true,
    unit: "set",
  },
];

export const defaultSizingInput: SizingInput = {
  annualConsumption: 8200,
  monthlyBill: 192,
  daytimePercent: 38,
  roofType: "Pitched – tile",
  roofArea: 62,
  orientation: "South-east",
  pitch: 28,
  shading: "Low",
  gridConnection: "Three-phase",
  backupHours: 8,
  independencePercent: 75,
  preferredSolarKw: null,
  notes:
    "Main roof plane is unobstructed. Chimney shading is limited to winter mornings.",
};

function line(equipmentId: string, quantity: number): QuoteLine {
  const item = equipment.find((entry) => entry.id === equipmentId)!;
  return {
    id: `line-${equipmentId}`,
    equipmentId,
    category: item.category,
    description: `${item.model} — ${item.description}`,
    quantity,
    unitCostCents: item.unitCostCents,
    unitPriceCents: item.sellingPriceCents,
    taxRate: item.taxRate,
    unit: item.unit,
  };
}

const sizing = calculateSizing(defaultSizingInput, organization.settings, 0);
const demoLines = [
  line("eq-panel-aiko", 18),
  line("eq-inverter-fronius", 1),
  line("eq-battery-byd", 1),
  line("eq-mounting", 18),
  line("eq-protection", 1),
  line("eq-labor", 3),
  line("eq-monitoring", 1),
];

const completedQuote: Quotation = {
  id: "quote-demo",
  number: "HQ-2026-0018",
  customerId: "cust-marina",
  status: "sent",
  createdAt: "2026-07-22",
  updatedAt: "2026-07-24",
  expiresAt: "2026-08-21",
  sizingInput: defaultSizingInput,
  sizing,
  lines: demoLines,
  discountType: "percentage",
  discountValue: 2.5,
  internalNotes:
    "Allow one additional day if roof access requires scaffold tower.",
  customerNotes:
    "Includes system registration, monitoring setup and a complete homeowner handover.",
};

export function createDemoWorkspace(): WorkspaceState {
  return {
    organization: structuredClone(organization),
    customers: structuredClone(customers),
    equipment: structuredClone(equipment),
    quotations: [
      structuredClone(completedQuote),
      {
        ...structuredClone(completedQuote),
        id: "quote-draft",
        number: "HQ-2026-0019",
        customerId: "cust-luka",
        status: "draft",
        createdAt: "2026-07-25",
        updatedAt: "2026-07-25",
        expiresAt: "2026-08-24",
        discountValue: 0,
      },
      {
        ...structuredClone(completedQuote),
        id: "quote-accepted",
        number: "HQ-2026-0017",
        customerId: "cust-elena",
        status: "accepted",
        createdAt: "2026-07-12",
        updatedAt: "2026-07-18",
        expiresAt: "2026-08-11",
        lines: demoLines.filter((item) => item.category !== "Batteries"),
        discountValue: 1,
      },
    ],
    productionEntries: [],
  };
}

export function createEmptyWorkspace(email = ""): WorkspaceState {
  const workspace = createDemoWorkspace();
  return {
    organization: {
      ...workspace.organization,
      name: "",
      logoUrl: "",
      address: "",
      email,
      phone: "",
      taxNumber: "",
    },
    customers: [],
    equipment: [],
    quotations: [],
    productionEntries: [],
  };
}
