"use client";

import {
  Archive,
  ArrowLeft,
  ArrowRight,
  BatteryCharging,
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  ClipboardList,
  Copy,
  Download,
  Edit3,
  FileText,
  Gauge,
  Home,
  LayoutDashboard,
  Leaf,
  LoaderCircle,
  LogOut,
  Menu,
  Package,
  PanelTop,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Sun,
  Trash2,
  TrendingUp,
  UserRound,
  Users,
  X,
  Zap,
} from "lucide-react";
import Decimal from "decimal.js";
import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  createDemoWorkspace,
  createEmptyWorkspace,
  defaultSizingInput,
} from "./lib/demo-data";
import { useDomLocalization } from "./lib/dom-localization";
import { calculateQuoteTotals } from "./lib/finance";
import { type Locale, translateUiText } from "./lib/i18n";
import { downloadQuotationPdf } from "./lib/pdf";
import {
  calculateProductionSummary,
  MIN_COMPARISON_MONTHS,
} from "./lib/production";
import {
  addDays,
  lineFromEquipment,
  newQuotation,
  quotationNumber,
  recommendedLines,
  today,
} from "./lib/quote-helpers";
import { calculateSizing, sizingExplanation } from "./lib/sizing";
import type {
  Customer,
  EquipmentCategory,
  EquipmentItem,
  ProductionEntry,
  Quotation,
  QuoteLine,
  QuoteStatus,
  WorkspaceState,
} from "./lib/types";

type View = "dashboard" | "customers" | "quotes" | "catalogue" | "settings";
type QuoteStep = "customer" | "sizing" | "equipment" | "review";

const CATEGORIES: EquipmentCategory[] = [
  "Solar panels",
  "Inverters",
  "Batteries",
  "Mounting",
  "Protection",
  "EV chargers",
  "Labor",
  "Miscellaneous",
];

const STATUS_LABELS: Record<QuoteStatus, string> = {
  draft: "Draft",
  sent: "Sent",
  accepted: "Accepted",
  rejected: "Rejected",
  expired: "Expired",
};

const currency = (cents: number, code: string) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: code,
    maximumFractionDigits: 0,
  }).format(cents / 100);

const preciseCurrency = (cents: number, code: string) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: code,
    minimumFractionDigits: 2,
  }).format(cents / 100);

const dateLabel = (date: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00`));

const fieldNumber = (value: string, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const statusTone = (status: QuoteStatus) => `status status-${status}`;

const isUntouchedLegacyDemo = (state: WorkspaceState) =>
  state.organization.name === "HelioCraft Energy" &&
  state.organization.settings.onboardingComplete !== true &&
  state.customers.length === 3 &&
  state.customers.some((customer) => customer.id === "cust-marina") &&
  state.equipment.some((item) => item.id === "eq-panel-aiko") &&
  state.quotations.length === 3 &&
  state.quotations.some((quote) => quote.id === "quote-demo");

const isDefaultDemoOrganization = (state: WorkspaceState) =>
  state.organization.name === "HelioCraft Energy" &&
  state.organization.email === "hello@heliocraft.example";

function NavIcon({ view }: { view: View }) {
  const icons = {
    dashboard: LayoutDashboard,
    customers: Users,
    quotes: FileText,
    catalogue: Package,
    settings: Settings,
  };
  const Icon = icons[view];
  return <Icon size={18} strokeWidth={1.8} />;
}

function LanguageSwitcher({ locale }: { locale: Locale }) {
  return (
    <div className="language-switcher" role="group" aria-label="Language">
      <a href="?lang=en" aria-current={locale === "en" ? "page" : undefined}>
        <span>EN</span>
        English
      </a>
      <a href="?lang=bg" aria-current={locale === "bg" ? "page" : undefined}>
        <span>BG</span>
        Български
      </a>
    </div>
  );
}

function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}

function Field({
  label,
  hint,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`field ${className}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

function SaveIndicator({ state }: { state: "loading" | "saved" | "error" }) {
  return (
    <span className={`save-indicator ${state}`}>
      {state === "loading" ? (
        <LoaderCircle size={14} className="spin" />
      ) : state === "saved" ? (
        <CircleCheck size={14} />
      ) : (
        <CircleAlert size={14} />
      )}
      {state === "loading"
        ? "Saving…"
        : state === "saved"
          ? "Saved"
          : "Couldn’t save"}
    </span>
  );
}

function WorkspaceLoading() {
  return (
    <main className="workspace-gate" aria-busy="true">
      <div className="workspace-gate-card">
        <span className="brand-mark" aria-hidden="true">
          <Sun size={24} />
        </span>
        <LoaderCircle className="spin" size={24} />
        <div>
          <h1>Opening your workspace</h1>
          <p>Loading your organization and saved quotations…</p>
        </div>
      </div>
    </main>
  );
}

function OrganizationOnboarding({
  locale,
  userEmail,
  userName,
  onCancel,
  onComplete,
}: {
  locale: Locale;
  userEmail: string;
  userName: string;
  onCancel?: () => void;
  onComplete: (
    organization: WorkspaceState["organization"],
    includeExampleData: boolean,
  ) => Promise<void>;
}) {
  const [organization, setOrganization] = useState(() => {
    const initial = createEmptyWorkspace(userEmail).organization;
    if (locale === "en") return initial;
    return {
      ...initial,
      settings: {
        ...initial.settings,
        terms: translateUiText(locale, initial.settings.terms),
        warranty: translateUiText(locale, initial.settings.warranty),
        disclaimer: translateUiText(locale, initial.settings.disclaimer),
      },
    };
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const includeExampleData = submitter?.value === "example";
    setSubmitting(true);
    setError("");
    try {
      await onComplete(organization, includeExampleData);
    } catch {
      setError(
        "We couldn’t create your organization. Please check the details and try again.",
      );
      setSubmitting(false);
    }
  };

  return (
    <main className="onboarding-shell">
      <section className="onboarding-intro">
        <div className="brand onboarding-brand">
          <span className="brand-mark" aria-hidden="true">
            <Sun size={21} />
          </span>
          <span>
            <strong>InstallerQuote</strong>
            <small>Solar proposals</small>
          </span>
        </div>
        <LanguageSwitcher locale={locale} />
        <p className="section-kicker">Welcome, {userName}</p>
        <h1>Set up your installation company.</h1>
        <p>
          Your customers, catalogue and quotations will be private to this
          organization. You can start empty or load realistic examples to
          explore the workflow.
        </p>
        <div className="onboarding-assurance">
          <CircleCheck size={18} />
          <span>
            <strong>Separate company workspace</strong>
            <small>Signed in as {userEmail}</small>
          </span>
          <span />
        </div>
      </section>

      <form className="onboarding-form card" onSubmit={submit}>
        <div>
          <p className="eyebrow">Organization details</p>
          <h2>Create your workspace</h2>
          <p>This information appears on customer quotations.</p>
        </div>
        <div className="form-grid two">
          <Field label="Company name" className="span-two">
            <input
              required
              autoFocus
              maxLength={120}
              value={organization.name}
              onChange={(event) =>
                setOrganization({
                  ...organization,
                  name: event.target.value,
                })
              }
              placeholder="e.g. Black Sea Solar"
            />
          </Field>
          <Field label="Business email">
            <input
              required
              type="email"
              maxLength={320}
              value={organization.email}
              onChange={(event) =>
                setOrganization({
                  ...organization,
                  email: event.target.value,
                })
              }
            />
          </Field>
          <Field label="Phone">
            <input
              maxLength={80}
              value={organization.phone}
              onChange={(event) =>
                setOrganization({
                  ...organization,
                  phone: event.target.value,
                })
              }
              placeholder="+359…"
            />
          </Field>
          <Field label="Company address" className="span-two">
            <textarea
              required
              rows={3}
              maxLength={500}
              value={organization.address}
              onChange={(event) =>
                setOrganization({
                  ...organization,
                  address: event.target.value,
                })
              }
              placeholder="Street, city, postcode, country"
            />
          </Field>
          <Field label="Tax / VAT number">
            <input
              maxLength={80}
              value={organization.taxNumber}
              onChange={(event) =>
                setOrganization({
                  ...organization,
                  taxNumber: event.target.value,
                })
              }
              placeholder="BG…"
            />
          </Field>
          <Field label="Currency">
            <select
              value={organization.settings.currency}
              onChange={(event) =>
                setOrganization({
                  ...organization,
                  settings: {
                    ...organization.settings,
                    currency: event.target.value,
                  },
                })
              }
            >
              <option value="EUR">EUR — Euro</option>
              <option value="BGN">BGN — Bulgarian lev</option>
              <option value="GBP">GBP — British pound</option>
            </select>
          </Field>
          <Field label="Default tax rate (%)">
            <input
              required
              type="number"
              min="0"
              max="100"
              step="0.1"
              value={organization.settings.defaultTaxRate}
              onChange={(event) =>
                setOrganization({
                  ...organization,
                  settings: {
                    ...organization.settings,
                    defaultTaxRate: fieldNumber(event.target.value),
                  },
                })
              }
            />
          </Field>
        </div>
        {error && (
          <p className="form-error" role="alert">
            <CircleAlert size={16} /> {error}
          </p>
        )}
        <div className="onboarding-actions">
          {onCancel && (
            <button
              className="button button-ghost"
              type="button"
              onClick={onCancel}
              disabled={submitting}
            >
              <ArrowLeft size={16} /> Back
            </button>
          )}
          <button
            className="button button-secondary"
            type="submit"
            name="setupMode"
            value="example"
            disabled={submitting}
          >
            <BookOpen size={16} /> Load example data
          </button>
          <button
            className="button button-primary"
            type="submit"
            name="setupMode"
            value="empty"
            disabled={submitting}
          >
            {submitting ? (
              <LoaderCircle size={16} className="spin" />
            ) : (
              <ArrowRight size={16} />
            )}
            Create empty workspace
          </button>
        </div>
        <small className="onboarding-note">
          Example data is optional and can be deleted or edited at any time.
        </small>
      </form>
    </main>
  );
}

export default function InstallerQuoteApp({
  locale,
  userEmail,
  userName,
}: {
  locale: Locale;
  userEmail: string;
  userName: string;
}) {
  const localizationRoot = useRef<HTMLDivElement>(null);
  useDomLocalization(localizationRoot, locale);

  return (
    <div className="localized-root" ref={localizationRoot}>
      <InstallerQuoteWorkspace
        locale={locale}
        userEmail={userEmail}
        userName={userName}
      />
    </div>
  );
}

function InstallerQuoteWorkspace({
  locale,
  userEmail,
  userName,
}: {
  locale: Locale;
  userEmail: string;
  userName: string;
}) {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() =>
    createDemoWorkspace(),
  );
  const [view, setView] = useState<View>("dashboard");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    null,
  );
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);
  const [quoteStep, setQuoteStep] = useState<QuoteStep>("customer");
  const [hydrated, setHydrated] = useState(true);
  const [saveState, setSaveState] = useState<"loading" | "saved" | "error">(
    "saved",
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [workspaceMode, setWorkspaceMode] = useState<
    "loading" | "ready" | "onboarding"
  >("ready");
  const [onboardingCanCancel, setOnboardingCanCancel] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const completeOnboarding = async (
    organization: WorkspaceState["organization"],
    includeExampleData: boolean,
  ) => {
    const completedOrganization = {
      ...organization,
      settings: { ...organization.settings, onboardingComplete: true },
    };
    const nextWorkspace = includeExampleData
      ? createDemoWorkspace()
      : createEmptyWorkspace(userEmail);
    nextWorkspace.organization = completedOrganization;
    setWorkspace(nextWorkspace);
    setWorkspaceMode("ready");
    setHydrated(true);
    setSaveState("saved");
    setToast(
      includeExampleData
        ? "Organization created with example data"
        : "Organization created",
    );
  };

  const openOrganizationSetup = () => {
    setOnboardingCanCancel(true);
    setWorkspaceMode("onboarding");
  };

  const patchWorkspace = useCallback(
    (updater: (current: WorkspaceState) => WorkspaceState) => {
      setWorkspace((current) => updater(current));
    },
    [],
  );

  if (workspaceMode === "loading") {
    return <WorkspaceLoading />;
  }

  if (workspaceMode === "onboarding") {
    return (
      <OrganizationOnboarding
        locale={locale}
        userEmail={userEmail}
        userName={userName}
        onCancel={
          onboardingCanCancel
            ? () => {
                setWorkspaceMode("ready");
                setHydrated(true);
              }
            : undefined
        }
        onComplete={completeOnboarding}
      />
    );
  }

  const navigate = (next: View) => {
    setView(next);
    setMobileNavOpen(false);
    if (next !== "quotes") setSelectedQuoteId(null);
  };

  const startQuote = (customerId?: string) => {
    if (!hydrated) {
      setToast("Finishing workspace setup. Please try again in a moment.");
      return;
    }
    const customer = customerId || workspace.customers[0]?.id;
    if (!customer) {
      navigate("customers");
      setToast("Create a customer before starting a quotation.");
      return;
    }
    const quote = newQuotation(
      workspace.quotations.map((entry) => entry.number),
      customer,
      defaultSizingInput,
      workspace.organization,
      workspace.equipment,
    );
    patchWorkspace((current) => ({
      ...current,
      quotations: [quote, ...current.quotations],
    }));
    setSelectedQuoteId(quote.id);
    setQuoteStep("customer");
    setView("quotes");
    setToast(`${quote.number} created`);
  };

  const updateQuote = (quoteId: string, patch: Partial<Quotation>) => {
    patchWorkspace((current) => ({
      ...current,
      quotations: current.quotations.map((quote) =>
        quote.id === quoteId
          ? { ...quote, ...patch, updatedAt: today() }
          : quote,
      ),
    }));
  };

  const duplicateQuote = (quote: Quotation) => {
    const duplicate: Quotation = {
      ...structuredClone(quote),
      id: crypto.randomUUID(),
      number: quotationNumber(
        workspace.quotations.map((entry) => entry.number),
      ),
      status: "draft",
      createdAt: today(),
      updatedAt: today(),
      expiresAt: addDays(today(), workspace.organization.settings.validityDays),
      lines: quote.lines.map((line) => ({
        ...line,
        id: crypto.randomUUID(),
      })),
    };
    patchWorkspace((current) => ({
      ...current,
      quotations: [duplicate, ...current.quotations],
    }));
    setSelectedQuoteId(duplicate.id);
    setQuoteStep("customer");
    setView("quotes");
    setToast(`${quote.number} duplicated as ${duplicate.number}`);
  };

  const navItems: { id: View; label: string }[] = [
    { id: "dashboard", label: "Overview" },
    { id: "customers", label: "Customers" },
    { id: "quotes", label: "Quotations" },
    { id: "catalogue", label: "Catalogue" },
    { id: "settings", label: "Settings" },
  ];

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? "mobile-open" : ""}`}>
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Sun size={21} />
          </span>
          <span>
            <strong>InstallerQuote</strong>
            <small>Solar proposals</small>
          </span>
          <button
            className="icon-button mobile-close"
            aria-label="Close navigation"
            onClick={() => setMobileNavOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <button
          type="button"
          className="org-switcher"
          onClick={() => navigate("settings")}
          title="Open organization settings"
        >
          <span className="avatar">
            {workspace.organization.name.slice(0, 2).toUpperCase()}
          </span>
          <span>
            <small>Organization</small>
            <strong>{workspace.organization.name}</strong>
          </span>
          <Settings size={15} />
        </button>
        <nav aria-label="Primary">
          {navItems.map((item) => (
            <button
              key={item.id}
              className={view === item.id ? "active" : ""}
              onClick={() => navigate(item.id)}
            >
              <NavIcon view={item.id} />
              {item.label}
              {item.id === "quotes" && (
                <span className="nav-count">{workspace.quotations.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-tip">
          <Leaf size={18} />
          <div>
            <strong>Preliminary estimates</strong>
            <p>Always verify the final design on site.</p>
          </div>
        </div>
        <LanguageSwitcher locale={locale} />
        <div className="profile">
          <span className="avatar avatar-user">
            {userName.slice(0, 1).toUpperCase()}
          </span>
          <span>
            <strong>{userName}</strong>
            <small>{userEmail}</small>
          </span>
          <span />
        </div>
      </aside>

      {mobileNavOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button menu-button"
              aria-label="Open navigation"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu size={21} />
            </button>
            <div>
              <p className="eyebrow">Installer workspace</p>
              <h1>
                {view === "dashboard"
                  ? "Good afternoon"
                  : navItems.find((item) => item.id === view)?.label}
              </h1>
            </div>
          </div>
          <div className="topbar-actions">
            <span className="demo-mode-label">Demo — sample data only</span>
            <button
              className="button button-primary"
              data-testid="new-quote"
              disabled={!hydrated}
              onClick={() => startQuote()}
            >
              <Plus size={17} />
              New quotation
            </button>
          </div>
        </header>

        <div className="content">
          {isDefaultDemoOrganization(workspace) && (
            <section className="demo-workspace-banner">
              <div>
                <p className="eyebrow">Demo organization</p>
                <h2>HelioCraft is sample data, not your company.</h2>
                <p>
                  Replace it with your own installer profile when you are ready
                  to use InstallerQuote for real quotations.
                </p>
              </div>
              <button
                className="button button-primary"
                onClick={openOrganizationSetup}
              >
                <Building2 size={17} /> Set up my company
              </button>
            </section>
          )}
          {view === "dashboard" && (
            <Dashboard
              workspace={workspace}
              onNewQuote={() => startQuote()}
              onSelectQuote={(id) => {
                setSelectedQuoteId(id);
                setView("quotes");
                setQuoteStep("review");
              }}
              onNavigate={navigate}
            />
          )}
          {view === "customers" && (
            <CustomersView
              workspace={workspace}
              selectedId={selectedCustomerId}
              onSelect={setSelectedCustomerId}
              onChange={patchWorkspace}
              onStartQuote={startQuote}
              onOpenQuote={(id) => {
                setSelectedQuoteId(id);
                setQuoteStep("review");
                setView("quotes");
              }}
              onToast={setToast}
            />
          )}
          {view === "quotes" && (
            <QuotesView
              workspace={workspace}
              selectedQuoteId={selectedQuoteId}
              step={quoteStep}
              onStep={setQuoteStep}
              onSelect={setSelectedQuoteId}
              onUpdate={updateQuote}
              onChange={patchWorkspace}
              onNew={() => startQuote()}
              onDuplicate={duplicateQuote}
              onBack={() => setSelectedQuoteId(null)}
              onToast={setToast}
            />
          )}
          {view === "catalogue" && (
            <CatalogueView
              workspace={workspace}
              onChange={patchWorkspace}
              onToast={setToast}
            />
          )}
          {view === "settings" && (
            <SettingsView
              workspace={workspace}
              onChange={patchWorkspace}
              onToast={setToast}
            />
          )}
        </div>
      </main>
      {toast && (
        <div className="toast" role="status">
          <CircleCheck size={17} />
          {toast}
        </div>
      )}
    </div>
  );
}

function Dashboard({
  workspace,
  onNewQuote,
  onSelectQuote,
  onNavigate,
}: {
  workspace: WorkspaceState;
  onNewQuote: () => void;
  onSelectQuote: (id: string) => void;
  onNavigate: (view: View) => void;
}) {
  const counts = workspace.quotations.reduce(
    (result, quote) => ({
      ...result,
      [quote.status]: result[quote.status] + 1,
    }),
    { draft: 0, sent: 0, accepted: 0, rejected: 0, expired: 0 },
  );
  const quoteValue = (quote: Quotation) =>
    calculateQuoteTotals(quote.lines, quote.discountType, quote.discountValue)
      .finalTotalCents;
  const pipeline = workspace.quotations
    .filter((quote) => ["draft", "sent"].includes(quote.status))
    .reduce((sum, quote) => sum + quoteValue(quote), 0);
  const accepted = workspace.quotations
    .filter((quote) => quote.status === "accepted")
    .reduce((sum, quote) => sum + quoteValue(quote), 0);
  const maxBar = Math.max(...Object.values(counts), 1);
  const currencyCode = workspace.organization.settings.currency;
  const featuredQuote = workspace.quotations[0];

  return (
    <div className="page-stack dashboard-page">
      <section className="welcome-panel">
        <div>
          <span className="section-kicker">Your quotation desk</span>
          <h2>Turn a site conversation into a confident proposal.</h2>
          <p>
            Size the system, protect your margin, and give customers a clear,
            professional document—all in one place.
          </p>
          <div className="welcome-actions">
            <button className="button button-primary" onClick={onNewQuote}>
              <Plus size={17} />
              Create a quotation
            </button>
            <button
              className="button button-secondary"
              onClick={() => onNavigate("customers")}
            >
              <UserRound size={17} />
              Add customer
            </button>
          </div>
        </div>
        <div className="sun-visual" aria-hidden="true">
          <span className="sun-core">
            <Sun size={52} />
          </span>
          <span className="orbit orbit-one" />
          <span className="orbit orbit-two" />
          <span className="energy-pill energy-one">
            <Zap size={14} />{" "}
            {featuredQuote
              ? `${(featuredQuote.sizing.annualProduction / 1000).toFixed(1)} MWh`
              : "Ready to size"}
          </span>
          <span className="energy-pill energy-two">
            <BatteryCharging size={14} />{" "}
            {featuredQuote
              ? `${featuredQuote.sizing.gridImportReduction.toFixed(0)} kWh saved`
              : "No estimates yet"}
          </span>
        </div>
      </section>

      <section className="metric-grid" aria-label="Quotation metrics">
        <MetricCard
          label="Pipeline value"
          value={currency(pipeline, currencyCode)}
          detail={`${counts.draft + counts.sent} active quotations`}
          icon={<TrendingUp size={19} />}
          tone="green"
        />
        <MetricCard
          label="Accepted value"
          value={currency(accepted, currencyCode)}
          detail={`${counts.accepted} accepted this period`}
          icon={<CircleCheck size={19} />}
          tone="navy"
        />
        <MetricCard
          label="Awaiting response"
          value={String(counts.sent)}
          detail="Sent to customers"
          icon={<FileText size={19} />}
          tone="amber"
        />
        <MetricCard
          label="Drafts"
          value={String(counts.draft)}
          detail="Ready to continue"
          icon={<Edit3 size={19} />}
          tone="blue"
        />
      </section>

      <div className="dashboard-grid">
        <section className="card recent-card">
          <div className="section-heading">
            <div>
              <h2>Recent quotations</h2>
              <p>Your latest customer proposals and their current status.</p>
            </div>
            <button
              className="text-button"
              onClick={() => onNavigate("quotes")}
            >
              View all <ArrowRight size={15} />
            </button>
          </div>
          {workspace.quotations.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>System</th>
                    <th>Status</th>
                    <th>Total</th>
                    <th aria-label="Open" />
                  </tr>
                </thead>
                <tbody>
                  {workspace.quotations.slice(0, 5).map((quote) => {
                    const customer = workspace.customers.find(
                      (entry) => entry.id === quote.customerId,
                    );
                    return (
                      <tr key={quote.id}>
                        <td>
                          <button
                            className="table-primary"
                            onClick={() => onSelectQuote(quote.id)}
                          >
                            <span className="mini-avatar">
                              {customer?.name.slice(0, 1) || "?"}
                            </span>
                            <span>
                              <strong>
                                {customer?.name || "Unknown customer"}
                              </strong>
                              <small>{quote.number}</small>
                            </span>
                          </button>
                        </td>
                        <td>
                          <strong>{quote.sizing.solarKw.toFixed(1)} kWp</strong>
                          <small>
                            {quote.sizing.batteryKwh.toFixed(0)} kWh battery
                          </small>
                        </td>
                        <td>
                          <span className={statusTone(quote.status)}>
                            {STATUS_LABELS[quote.status]}
                          </span>
                        </td>
                        <td className="money-cell">
                          {currency(quoteValue(quote), currencyCode)}
                        </td>
                        <td>
                          <button
                            className="icon-button"
                            aria-label={`Open ${quote.number}`}
                            onClick={() => onSelectQuote(quote.id)}
                          >
                            <ArrowRight size={17} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={<FileText size={22} />}
              title="No quotations yet"
              text="Add your first customer, then turn their property details into a priced proposal."
              action={
                <button
                  className="button button-secondary button-small"
                  onClick={() => onNavigate("customers")}
                >
                  <UserRound size={15} /> Add first customer
                </button>
              }
            />
          )}
        </section>

        <section className="card status-card">
          <div className="section-heading">
            <div>
              <h2>Quotation health</h2>
              <p>{workspace.quotations.length} quotations in total</p>
            </div>
          </div>
          <div className="status-breakdown">
            {(["draft", "sent", "accepted", "rejected"] as QuoteStatus[]).map(
              (status) => (
                <div className="status-row" key={status}>
                  <div>
                    <span className={`dot dot-${status}`} />
                    <strong>{STATUS_LABELS[status]}</strong>
                    <span>{counts[status]}</span>
                  </div>
                  <div className="bar-track">
                    <span
                      className={`bar bar-${status}`}
                      style={{ width: `${(counts[status] / maxBar) * 100}%` }}
                    />
                  </div>
                </div>
              ),
            )}
          </div>
          <div className="tip-block">
            <Gauge size={20} />
            <div>
              <strong>Protect your margin</strong>
              <p>
                InstallerQuote flags quotation margins below your{" "}
                {workspace.organization.settings.defaultMargin}% target.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  icon: ReactNode;
  tone: string;
}) {
  return (
    <article className="metric-card">
      <span className={`metric-icon ${tone}`}>{icon}</span>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
        <small>{detail}</small>
      </div>
    </article>
  );
}

function CustomersView({
  workspace,
  selectedId,
  onSelect,
  onChange,
  onStartQuote,
  onOpenQuote,
  onToast,
}: {
  workspace: WorkspaceState;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange: (updater: (current: WorkspaceState) => WorkspaceState) => void;
  onStartQuote: (customerId: string) => void;
  onOpenQuote: (id: string) => void;
  onToast: (message: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Customer | "new" | null>(null);
  const selected = workspace.customers.find(
    (customer) => customer.id === selectedId,
  );
  const filtered = workspace.customers.filter((customer) =>
    `${customer.name} ${customer.email} ${customer.address}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  const saveCustomer = (customer: Customer) => {
    onChange((current) => ({
      ...current,
      customers:
        editing === "new"
          ? [customer, ...current.customers]
          : current.customers.map((entry) =>
              entry.id === customer.id ? customer : entry,
            ),
    }));
    onSelect(customer.id);
    setEditing(null);
    onToast(editing === "new" ? "Customer created" : "Customer updated");
  };

  const deleteCustomer = (customer: Customer) => {
    if (!window.confirm(`Delete ${customer.name} and their quotation history?`))
      return;
    onChange((current) => {
      const removedQuotationIds = new Set(
        current.quotations
          .filter((quote) => quote.customerId === customer.id)
          .map((quote) => quote.id),
      );
      return {
        ...current,
        customers: current.customers.filter(
          (entry) => entry.id !== customer.id,
        ),
        quotations: current.quotations.filter(
          (quote) => quote.customerId !== customer.id,
        ),
        productionEntries: current.productionEntries.filter(
          (entry) => !removedQuotationIds.has(entry.quotationId),
        ),
      };
    });
    onSelect(null);
    onToast("Customer deleted");
  };

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Customer records</p>
          <h2>Customers</h2>
          <p>
            Keep contacts, properties, notes and quotation history together.
          </p>
        </div>
        <button
          className="button button-primary"
          data-testid="add-customer"
          onClick={() => setEditing("new")}
        >
          <Plus size={17} /> Add customer
        </button>
      </div>
      <div className={`master-detail ${selected ? "has-detail" : ""}`}>
        <section className="card list-panel">
          <label className="search-box">
            <Search size={17} />
            <span className="sr-only">Search customers</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, email or address…"
            />
          </label>
          <div className="customer-list">
            {filtered.length ? (
              filtered.map((customer) => {
                const quoteCount = workspace.quotations.filter(
                  (quote) => quote.customerId === customer.id,
                ).length;
                return (
                  <button
                    className={`customer-row ${
                      selectedId === customer.id ? "selected" : ""
                    }`}
                    key={customer.id}
                    onClick={() => onSelect(customer.id)}
                  >
                    <span className="customer-avatar">
                      {customer.name
                        .split(" ")
                        .slice(0, 2)
                        .map((part) => part[0])
                        .join("")}
                    </span>
                    <span className="customer-meta">
                      <strong>{customer.name}</strong>
                      <small>{customer.email}</small>
                      <em>
                        {quoteCount} quotation{quoteCount === 1 ? "" : "s"}
                      </em>
                    </span>
                    <ArrowRight size={16} />
                  </button>
                );
              })
            ) : (
              <EmptyState
                icon={<Users size={24} />}
                title="No customers found"
                text="Try a different search or create a new customer."
              />
            )}
          </div>
        </section>

        <section className="card detail-panel">
          {selected ? (
            <>
              <div className="detail-header">
                <div>
                  <span className="customer-avatar large">
                    {selected.name
                      .split(" ")
                      .slice(0, 2)
                      .map((part) => part[0])
                      .join("")}
                  </span>
                  <div>
                    <h2>{selected.name}</h2>
                    <p>Customer since {dateLabel(selected.createdAt)}</p>
                  </div>
                </div>
                <div className="row-actions">
                  <button
                    className="icon-button"
                    aria-label="Edit customer"
                    onClick={() => setEditing(selected)}
                  >
                    <Edit3 size={17} />
                  </button>
                  <button
                    className="icon-button danger"
                    aria-label="Delete customer"
                    onClick={() => deleteCustomer(selected)}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </div>
              <div className="contact-grid">
                <div>
                  <small>Email</small>
                  <a href={`mailto:${selected.email}`}>{selected.email}</a>
                </div>
                <div>
                  <small>Phone</small>
                  <a href={`tel:${selected.phone}`}>{selected.phone}</a>
                </div>
                <div className="wide">
                  <small>Installation address</small>
                  <p>{selected.address}</p>
                </div>
                <div className="wide">
                  <small>Notes</small>
                  <p>{selected.notes || "No customer notes yet."}</p>
                </div>
              </div>
              <div className="subsection-heading">
                <div>
                  <h3>Quotation history</h3>
                  <p>Saved proposals for this property.</p>
                </div>
                <button
                  className="button button-primary button-small"
                  onClick={() => onStartQuote(selected.id)}
                >
                  <Plus size={15} /> New quote
                </button>
              </div>
              <div className="history-list">
                {workspace.quotations
                  .filter((quote) => quote.customerId === selected.id)
                  .map((quote) => (
                    <button
                      key={quote.id}
                      onClick={() => onOpenQuote(quote.id)}
                    >
                      <FileText size={18} />
                      <span>
                        <strong>{quote.number}</strong>
                        <small>
                          {quote.sizing.solarKw.toFixed(1)} kWp · Updated{" "}
                          {dateLabel(quote.updatedAt)}
                        </small>
                      </span>
                      <span className={statusTone(quote.status)}>
                        {STATUS_LABELS[quote.status]}
                      </span>
                      <ArrowRight size={16} />
                    </button>
                  ))}
                {!workspace.quotations.some(
                  (quote) => quote.customerId === selected.id,
                ) && (
                  <EmptyState
                    icon={<FileText size={22} />}
                    title="No quotations yet"
                    text="Start with a sizing assessment for this customer."
                  />
                )}
              </div>
            </>
          ) : (
            <EmptyState
              icon={<UserRound size={28} />}
              title="Select a customer"
              text="Choose a customer to see their details and quotation history."
              action={
                <button
                  className="button button-secondary"
                  onClick={() => setEditing("new")}
                >
                  <Plus size={16} /> Add customer
                </button>
              }
            />
          )}
        </section>
      </div>
      {editing && (
        <CustomerModal
          customer={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSave={saveCustomer}
        />
      )}
    </div>
  );
}

function CustomerModal({
  customer,
  onClose,
  onSave,
}: {
  customer: Customer | null;
  onClose: () => void;
  onSave: (customer: Customer) => void;
}) {
  const [form, setForm] = useState<Customer>(
    customer || {
      id: crypto.randomUUID(),
      name: "",
      email: "",
      phone: "",
      address: "",
      notes: "",
      createdAt: today(),
    },
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.address.trim()) return;
    onSave({
      ...form,
      name: form.name.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
    });
  };
  return (
    <div className="modal-backdrop">
      <form className="modal" onSubmit={submit}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">Customer record</p>
            <h2>{customer ? "Edit customer" : "Add a customer"}</h2>
          </div>
          <button
            className="icon-button"
            type="button"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>
        <div className="form-grid two">
          <Field label="Full name">
            <input
              data-testid="customer-name"
              required
              value={form.name}
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
              placeholder="e.g. Sofia Marinova"
            />
          </Field>
          <Field label="Email address">
            <input
              data-testid="customer-email"
              required
              type="email"
              value={form.email}
              onChange={(event) =>
                setForm({ ...form, email: event.target.value })
              }
              placeholder="sofia@example.com"
            />
          </Field>
          <Field label="Phone number">
            <input
              value={form.phone}
              onChange={(event) =>
                setForm({ ...form, phone: event.target.value })
              }
              placeholder="+359…"
            />
          </Field>
          <Field label="Installation address">
            <input
              required
              value={form.address}
              onChange={(event) =>
                setForm({ ...form, address: event.target.value })
              }
              placeholder="Street, city, postcode, country"
            />
          </Field>
          <Field label="Notes" className="span-two">
            <textarea
              rows={4}
              value={form.notes}
              onChange={(event) =>
                setForm({ ...form, notes: event.target.value })
              }
              placeholder="Property access, priorities, context…"
            />
          </Field>
        </div>
        <div className="modal-actions">
          <button
            type="button"
            className="button button-ghost"
            onClick={onClose}
          >
            Cancel
          </button>
          <button className="button button-primary" data-testid="save-customer">
            <Check size={16} /> Save customer
          </button>
        </div>
      </form>
    </div>
  );
}

function QuotesView({
  workspace,
  selectedQuoteId,
  step,
  onStep,
  onSelect,
  onUpdate,
  onChange,
  onNew,
  onDuplicate,
  onBack,
  onToast,
}: {
  workspace: WorkspaceState;
  selectedQuoteId: string | null;
  step: QuoteStep;
  onStep: (step: QuoteStep) => void;
  onSelect: (id: string | null) => void;
  onUpdate: (id: string, patch: Partial<Quotation>) => void;
  onChange: (updater: (current: WorkspaceState) => WorkspaceState) => void;
  onNew: () => void;
  onDuplicate: (quote: Quotation) => void;
  onBack: () => void;
  onToast: (message: string) => void;
}) {
  const quote = workspace.quotations.find(
    (entry) => entry.id === selectedQuoteId,
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<QuoteStatus | "all">("all");

  if (quote) {
    return (
      <QuoteBuilder
        workspace={workspace}
        quote={quote}
        step={step}
        onStep={onStep}
        onUpdate={onUpdate}
        onChange={onChange}
        onBack={onBack}
        onDuplicate={() => onDuplicate(quote)}
        onToast={onToast}
      />
    );
  }

  const filtered = workspace.quotations.filter((entry) => {
    const customer = workspace.customers.find(
      (item) => item.id === entry.customerId,
    );
    const matchesSearch = `${entry.number} ${customer?.name || ""}`
      .toLowerCase()
      .includes(search.toLowerCase());
    return (
      matchesSearch && (statusFilter === "all" || entry.status === statusFilter)
    );
  });

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Sales pipeline</p>
          <h2>Quotations</h2>
          <p>
            Build, revise and track every proposal from draft to acceptance.
          </p>
        </div>
        <button className="button button-primary" onClick={onNew}>
          <Plus size={17} /> New quotation
        </button>
      </div>
      <section className="card">
        <div className="filter-bar">
          <label className="search-box">
            <Search size={17} />
            <span className="sr-only">Search quotations</span>
            <input
              placeholder="Search customer or quote number…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label className="select-wrap">
            <span className="sr-only">Filter by status</span>
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as QuoteStatus | "all")
              }
            >
              <option value="all">All statuses</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown size={15} />
          </label>
        </div>
        <div className="quote-card-grid">
          {filtered.map((entry) => {
            const customer = workspace.customers.find(
              (item) => item.id === entry.customerId,
            );
            const totals = calculateQuoteTotals(
              entry.lines,
              entry.discountType,
              entry.discountValue,
            );
            return (
              <article className="quote-card" key={entry.id}>
                <div className="quote-card-head">
                  <span className={statusTone(entry.status)}>
                    {STATUS_LABELS[entry.status]}
                  </span>
                  <button
                    className="icon-button"
                    aria-label={`Duplicate ${entry.number}`}
                    onClick={() => onDuplicate(entry)}
                  >
                    <Copy size={16} />
                  </button>
                </div>
                <p>{entry.number}</p>
                <h3>{customer?.name || "Unknown customer"}</h3>
                <span className="quote-property">{customer?.address}</span>
                <div className="quote-system">
                  <span>
                    <Sun size={16} />
                    <strong>{entry.sizing.solarKw.toFixed(1)} kWp</strong>
                    Solar
                  </span>
                  <span>
                    <BatteryCharging size={16} />
                    <strong>{entry.sizing.batteryKwh.toFixed(0)} kWh</strong>
                    Battery
                  </span>
                </div>
                <div className="quote-card-footer">
                  <span>
                    <small>Total incl. tax</small>
                    <strong>
                      {currency(
                        totals.finalTotalCents,
                        workspace.organization.settings.currency,
                      )}
                    </strong>
                  </span>
                  <button
                    className="button button-secondary button-small"
                    onClick={() => {
                      onSelect(entry.id);
                      onStep("review");
                    }}
                  >
                    Open <ArrowRight size={15} />
                  </button>
                </div>
              </article>
            );
          })}
          {!filtered.length && (
            <EmptyState
              icon={<FileText size={26} />}
              title="No quotations match"
              text="Change the filters or create a new quotation."
              action={
                <button className="button button-primary" onClick={onNew}>
                  <Plus size={16} /> New quotation
                </button>
              }
            />
          )}
        </div>
      </section>
    </div>
  );
}

function QuoteBuilder({
  workspace,
  quote,
  step,
  onStep,
  onUpdate,
  onChange,
  onBack,
  onDuplicate,
  onToast,
}: {
  workspace: WorkspaceState;
  quote: Quotation;
  step: QuoteStep;
  onStep: (step: QuoteStep) => void;
  onUpdate: (id: string, patch: Partial<Quotation>) => void;
  onChange: (updater: (current: WorkspaceState) => WorkspaceState) => void;
  onBack: () => void;
  onDuplicate: () => void;
  onToast: (message: string) => void;
}) {
  const steps: { id: QuoteStep; label: string; icon: ReactNode }[] = [
    { id: "customer", label: "Customer", icon: <UserRound size={16} /> },
    { id: "sizing", label: "System sizing", icon: <Sun size={16} /> },
    {
      id: "equipment",
      label: "Equipment & price",
      icon: <Package size={16} />,
    },
    { id: "review", label: "Review & PDF", icon: <FileText size={16} /> },
  ];
  const customer = workspace.customers.find(
    (entry) => entry.id === quote.customerId,
  );
  const totals = calculateQuoteTotals(
    quote.lines,
    quote.discountType,
    quote.discountValue,
  );
  const currentIndex = steps.findIndex((entry) => entry.id === step);
  const next = () =>
    onStep(steps[Math.min(steps.length - 1, currentIndex + 1)].id);
  const previous = () => onStep(steps[Math.max(0, currentIndex - 1)].id);

  return (
    <div className="page-stack quote-builder">
      <div className="builder-header">
        <button className="back-button" onClick={onBack}>
          <ArrowLeft size={16} /> All quotations
        </button>
        <div className="builder-title-row">
          <div>
            <div className="builder-title-line">
              <h2>{quote.number}</h2>
              <span className={statusTone(quote.status)}>
                {STATUS_LABELS[quote.status]}
              </span>
            </div>
            <p>
              {customer?.name || "Select a customer"} · Last updated{" "}
              {dateLabel(quote.updatedAt)}
            </p>
          </div>
          <div className="builder-actions">
            <button
              className="button button-ghost button-small"
              onClick={onDuplicate}
            >
              <Copy size={15} /> Duplicate
            </button>
            <label className="status-select">
              <span>Status</span>
              <select
                value={quote.status}
                onChange={(event) => {
                  onUpdate(quote.id, {
                    status: event.target.value as QuoteStatus,
                  });
                  onToast("Quotation status updated");
                }}
              >
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <nav className="stepper" aria-label="Quotation steps">
          {steps.map((entry, index) => (
            <button
              key={entry.id}
              className={`${step === entry.id ? "active" : ""} ${
                index < currentIndex ? "complete" : ""
              }`}
              onClick={() => onStep(entry.id)}
            >
              <span>
                {index < currentIndex ? <Check size={15} /> : entry.icon}
              </span>
              {entry.label}
            </button>
          ))}
        </nav>
      </div>

      {step === "customer" && (
        <CustomerStep
          workspace={workspace}
          quote={quote}
          onUpdate={onUpdate}
          onChange={onChange}
        />
      )}
      {step === "sizing" && (
        <SizingStep workspace={workspace} quote={quote} onUpdate={onUpdate} />
      )}
      {step === "equipment" && (
        <EquipmentStep
          workspace={workspace}
          quote={quote}
          onUpdate={onUpdate}
        />
      )}
      {step === "review" && (
        <ReviewStep
          workspace={workspace}
          quote={quote}
          customer={customer}
          totals={totals}
          onUpdate={onUpdate}
          onChange={onChange}
          onToast={onToast}
        />
      )}

      <div className="builder-footer">
        <button
          className="button button-ghost"
          onClick={currentIndex === 0 ? onBack : previous}
        >
          <ArrowLeft size={16} />
          {currentIndex === 0 ? "Save & close" : "Previous"}
        </button>
        {currentIndex < steps.length - 1 ? (
          <button
            className="button button-primary"
            data-testid="quote-next"
            onClick={next}
          >
            Continue <ArrowRight size={16} />
          </button>
        ) : (
          <button className="button button-secondary" onClick={onBack}>
            <Check size={16} /> Done
          </button>
        )}
      </div>
    </div>
  );
}

function CustomerStep({
  workspace,
  quote,
  onUpdate,
  onChange,
}: {
  workspace: WorkspaceState;
  quote: Quotation;
  onUpdate: (id: string, patch: Partial<Quotation>) => void;
  onChange: (updater: (current: WorkspaceState) => WorkspaceState) => void;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const selected = workspace.customers.find(
    (customer) => customer.id === quote.customerId,
  );
  return (
    <div className="builder-grid">
      <section className="card form-card">
        <div className="section-heading">
          <div>
            <span className="step-label">Step 1 of 4</span>
            <h2>Who is this quotation for?</h2>
            <p>Select an existing customer or add a new property owner.</p>
          </div>
        </div>
        <div className="customer-select-grid">
          {workspace.customers.map((customer) => (
            <button
              key={customer.id}
              className={`select-card ${
                quote.customerId === customer.id ? "selected" : ""
              }`}
              onClick={() => onUpdate(quote.id, { customerId: customer.id })}
            >
              <span className="customer-avatar">
                {customer.name
                  .split(" ")
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join("")}
              </span>
              <span>
                <strong>{customer.name}</strong>
                <small>{customer.address}</small>
              </span>
              {quote.customerId === customer.id && (
                <span className="select-check">
                  <Check size={14} />
                </span>
              )}
            </button>
          ))}
          <button
            className="select-card add-card"
            onClick={() => setShowCreate(true)}
          >
            <span className="customer-avatar">
              <Plus size={18} />
            </span>
            <span>
              <strong>Add a new customer</strong>
              <small>Create a customer and use them here.</small>
            </span>
          </button>
        </div>
      </section>
      <aside className="card context-card">
        <span className="context-icon">
          <Home size={20} />
        </span>
        <h3>Property details</h3>
        {selected ? (
          <>
            <p>{selected.address}</p>
            <dl>
              <div>
                <dt>Email</dt>
                <dd>{selected.email}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{selected.phone || "Not provided"}</dd>
              </div>
            </dl>
            {selected.notes && (
              <div className="note-block">{selected.notes}</div>
            )}
          </>
        ) : (
          <p>Select a customer to see their property information.</p>
        )}
      </aside>
      {showCreate && (
        <CustomerModal
          customer={null}
          onClose={() => setShowCreate(false)}
          onSave={(customer) => {
            onChange((current) => ({
              ...current,
              customers: [customer, ...current.customers],
            }));
            onUpdate(quote.id, { customerId: customer.id });
            setShowCreate(false);
          }}
        />
      )}
    </div>
  );
}

function SizingStep({
  workspace,
  quote,
  onUpdate,
}: {
  workspace: WorkspaceState;
  quote: Quotation;
  onUpdate: (id: string, patch: Partial<Quotation>) => void;
}) {
  const settings = workspace.organization.settings;
  const input = quote.sizingInput;
  const installedTotal = calculateQuoteTotals(
    quote.lines,
    quote.discountType,
    quote.discountValue,
  ).finalTotalCents;
  const derivedPayback =
    quote.sizing.firstYearSavings > 0 && installedTotal > 0
      ? installedTotal / 100 / quote.sizing.firstYearSavings
      : null;
  const updateInput = (patch: Partial<typeof input>) => {
    const sizingInput = { ...input, ...patch };
    const sizing = calculateSizing(sizingInput, settings, installedTotal);
    const lines = recommendedLines(
      workspace.equipment,
      sizingInput,
      workspace.organization,
    );
    onUpdate(quote.id, { sizingInput, sizing, lines });
  };
  const explanations = sizingExplanation(input, settings, quote.sizing);
  return (
    <div className="builder-grid sizing-layout">
      <section className="card form-card">
        <div className="section-heading">
          <div>
            <span className="step-label">Step 2 of 4</span>
            <h2>Property & energy profile</h2>
            <p>
              Use a recent annual statement where available. Fields are
              validated and capped to reasonable residential limits.
            </p>
          </div>
        </div>
        <div className="form-section">
          <h3>
            <Zap size={17} /> Energy use
          </h3>
          <div className="form-grid three">
            <Field label="Annual consumption" hint="kWh per year">
              <input
                data-testid="annual-consumption"
                type="number"
                min="0"
                max="1000000"
                value={input.annualConsumption}
                onChange={(event) =>
                  updateInput({
                    annualConsumption: fieldNumber(event.target.value),
                  })
                }
              />
            </Field>
            <Field
              label="Average monthly bill"
              hint={`${settings.currency} per month`}
            >
              <input
                type="number"
                min="0"
                value={input.monthlyBill}
                onChange={(event) =>
                  updateInput({ monthlyBill: fieldNumber(event.target.value) })
                }
              />
            </Field>
            <Field label="Daytime consumption" hint="% used during solar hours">
              <input
                type="number"
                min="0"
                max="100"
                value={input.daytimePercent}
                onChange={(event) =>
                  updateInput({
                    daytimePercent: fieldNumber(event.target.value),
                  })
                }
              />
            </Field>
          </div>
        </div>
        <div className="form-section">
          <h3>
            <PanelTop size={17} /> Roof & site
          </h3>
          <div className="form-grid three">
            <Field label="Roof type">
              <select
                value={input.roofType}
                onChange={(event) =>
                  updateInput({ roofType: event.target.value })
                }
              >
                <option>Pitched – tile</option>
                <option>Pitched – metal</option>
                <option>Flat concrete</option>
                <option>Ground mount</option>
                <option>Other / mixed</option>
              </select>
            </Field>
            <Field label="Available roof area" hint="Square metres">
              <input
                type="number"
                min="0"
                max="1000"
                value={input.roofArea}
                onChange={(event) =>
                  updateInput({ roofArea: fieldNumber(event.target.value) })
                }
              />
            </Field>
            <Field label="Orientation">
              <select
                value={input.orientation}
                onChange={(event) =>
                  updateInput({ orientation: event.target.value })
                }
              >
                {[
                  "South",
                  "South-east",
                  "South-west",
                  "East",
                  "West",
                  "North",
                  "Flat / mixed",
                ].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </Field>
            <Field label="Roof pitch" hint="Degrees">
              <input
                type="number"
                min="0"
                max="90"
                value={input.pitch}
                onChange={(event) =>
                  updateInput({ pitch: fieldNumber(event.target.value) })
                }
              />
            </Field>
            <Field label="Shading level">
              <select
                value={input.shading}
                onChange={(event) =>
                  updateInput({ shading: event.target.value })
                }
              >
                {["None", "Low", "Moderate", "High"].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </Field>
            <Field label="Grid connection">
              <select
                value={input.gridConnection}
                onChange={(event) =>
                  updateInput({ gridConnection: event.target.value })
                }
              >
                <option>Single-phase</option>
                <option>Three-phase</option>
                <option>Unknown</option>
              </select>
            </Field>
          </div>
        </div>
        <div className="form-section">
          <h3>
            <BatteryCharging size={17} /> Goals & preferences
          </h3>
          <div className="form-grid three">
            <Field label="Desired backup duration" hint="Hours">
              <input
                type="number"
                min="0"
                max="72"
                value={input.backupHours}
                onChange={(event) =>
                  updateInput({ backupHours: fieldNumber(event.target.value) })
                }
              />
            </Field>
            <Field label="Energy independence target" hint="% of annual demand">
              <input
                type="number"
                min="10"
                max="100"
                value={input.independencePercent}
                onChange={(event) =>
                  updateInput({
                    independencePercent: fieldNumber(event.target.value),
                  })
                }
              />
            </Field>
            <Field label="Preferred solar size" hint="Optional kWp override">
              <input
                type="number"
                min="0.8"
                max="100"
                step="0.1"
                value={input.preferredSolarKw ?? ""}
                placeholder="Use recommendation"
                onChange={(event) =>
                  updateInput({
                    preferredSolarKw: event.target.value
                      ? fieldNumber(event.target.value)
                      : null,
                  })
                }
              />
            </Field>
            <Field label="Site notes" className="span-three">
              <textarea
                rows={3}
                value={input.notes}
                onChange={(event) => updateInput({ notes: event.target.value })}
              />
            </Field>
          </div>
        </div>
      </section>
      <aside className="sizing-results">
        <section className="card recommendation-card">
          <span className="recommendation-label">
            <Sun size={15} /> Preliminary recommendation
          </span>
          <h3>Balanced solar + storage</h3>
          <div className="capacity-pair">
            <label>
              <span>Solar array</span>
              <div>
                <input
                  aria-label="Override recommended solar capacity"
                  type="number"
                  min="0.8"
                  max="100"
                  step="0.1"
                  value={quote.sizing.solarKw}
                  onChange={(event) =>
                    onUpdate(quote.id, {
                      sizing: {
                        ...quote.sizing,
                        solarKw: fieldNumber(event.target.value),
                      },
                    })
                  }
                />
                <em>kWp</em>
              </div>
            </label>
            <label>
              <span>Battery storage</span>
              <div>
                <input
                  aria-label="Override recommended battery capacity"
                  type="number"
                  min="0"
                  max="200"
                  step="0.5"
                  value={quote.sizing.batteryKwh}
                  onChange={(event) =>
                    onUpdate(quote.id, {
                      sizing: {
                        ...quote.sizing,
                        batteryKwh: fieldNumber(event.target.value),
                      },
                    })
                  }
                />
                <em>kWh</em>
              </div>
            </label>
          </div>
          <button
            className="text-button"
            onClick={() => {
              const sizing = calculateSizing(input, settings, installedTotal);
              onUpdate(quote.id, { sizing });
            }}
          >
            <RefreshCw size={14} /> Reset to calculated values
          </button>
        </section>
        <section className="card performance-card">
          <h3>Estimated performance</h3>
          <div className="performance-grid">
            <div>
              <small>Annual production</small>
              <strong>
                {quote.sizing.annualProduction.toLocaleString()} kWh
              </strong>
            </div>
            <div>
              <small>Self-consumption</small>
              <strong>{quote.sizing.selfConsumptionPercent.toFixed(0)}%</strong>
            </div>
            <div>
              <small>Grid import reduction</small>
              <strong>{quote.sizing.gridImportReduction.toFixed(0)}%</strong>
            </div>
            <div>
              <small>First-year savings</small>
              <strong>
                {currency(
                  quote.sizing.firstYearSavings * 100,
                  settings.currency,
                )}
              </strong>
            </div>
            <div>
              <small>Simple payback</small>
              <strong>
                {quote.sizing.paybackYears || derivedPayback
                  ? `${(quote.sizing.paybackYears || derivedPayback)!.toFixed(
                      1,
                    )} years`
                  : "Calculated after pricing"}
              </strong>
            </div>
          </div>
        </section>
        <section className="card assumptions-card">
          <div className="assumption-head">
            <BookOpen size={18} />
            <div>
              <h3>How this was calculated</h3>
              <p>Transparent inputs, no black box.</p>
            </div>
          </div>
          <ol>
            {explanations.map((explanation, index) => (
              <li key={explanation}>
                <span>{index + 1}</span>
                {explanation}
              </li>
            ))}
          </ol>
          <div className="disclaimer">
            <CircleAlert size={17} />
            <p>{settings.disclaimer}</p>
          </div>
        </section>
      </aside>
    </div>
  );
}

function EquipmentStep({
  workspace,
  quote,
  onUpdate,
}: {
  workspace: WorkspaceState;
  quote: Quotation;
  onUpdate: (id: string, patch: Partial<Quotation>) => void;
}) {
  const [equipmentId, setEquipmentId] = useState(
    workspace.equipment.find((entry) => entry.active)?.id || "",
  );
  const [showCustom, setShowCustom] = useState(false);
  const totals = calculateQuoteTotals(
    quote.lines,
    quote.discountType,
    quote.discountValue,
  );
  const settings = workspace.organization.settings;
  const marginWarning =
    totals.grossMarginPercent < settings.defaultMargin &&
    totals.customerSubtotalCents > 0;
  const updateLine = (lineId: string, patch: Partial<QuoteLine>) =>
    onUpdate(quote.id, {
      lines: quote.lines.map((line) =>
        line.id === lineId ? { ...line, ...patch } : line,
      ),
    });

  const addSelected = () => {
    const item = workspace.equipment.find((entry) => entry.id === equipmentId);
    if (!item) return;
    onUpdate(quote.id, {
      lines: [...quote.lines, lineFromEquipment(item)],
    });
  };

  const refreshRecommended = () => {
    onUpdate(quote.id, {
      lines: recommendedLines(
        workspace.equipment,
        quote.sizingInput,
        workspace.organization,
      ),
    });
  };

  return (
    <div className="builder-grid pricing-layout">
      <section className="card form-card">
        <div className="section-heading">
          <div>
            <span className="step-label">Step 3 of 4</span>
            <h2>Equipment & pricing</h2>
            <p>
              Quantities are suggested from the system size and remain fully
              editable.
            </p>
          </div>
          <button
            className="button button-ghost button-small"
            onClick={refreshRecommended}
          >
            <RefreshCw size={15} /> Rebuild suggested list
          </button>
        </div>
        <div className="add-equipment-bar">
          <label>
            <span className="sr-only">Catalogue item</span>
            <select
              value={equipmentId}
              onChange={(event) => setEquipmentId(event.target.value)}
            >
              {workspace.equipment
                .filter((entry) => entry.active)
                .map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.category} · {item.model}
                  </option>
                ))}
            </select>
          </label>
          <button
            className="button button-secondary button-small"
            onClick={addSelected}
          >
            <Plus size={15} /> Add item
          </button>
          <button className="text-button" onClick={() => setShowCustom(true)}>
            Add custom line
          </button>
        </div>
        <div className="line-items">
          <div className="line-head">
            <span>Description</span>
            <span>Qty</span>
            <span>Unit price</span>
            <span>Tax</span>
            <span>Total</span>
            <span />
          </div>
          {quote.lines.map((line) => (
            <div className="line-row" key={line.id}>
              <div className="line-description">
                <span className="category-chip">{line.category}</span>
                <input
                  aria-label="Line item description"
                  value={line.description}
                  onChange={(event) =>
                    updateLine(line.id, { description: event.target.value })
                  }
                />
                <small>
                  Cost: {preciseCurrency(line.unitCostCents, settings.currency)}{" "}
                  / {line.unit}
                </small>
              </div>
              <label>
                <span className="mobile-label">Quantity</span>
                <input
                  aria-label="Quantity"
                  type="number"
                  min="0"
                  step="0.1"
                  value={line.quantity}
                  onChange={(event) =>
                    updateLine(line.id, {
                      quantity: fieldNumber(event.target.value),
                    })
                  }
                />
              </label>
              <label>
                <span className="mobile-label">Unit price</span>
                <div className="money-input">
                  <span>{settings.currency}</span>
                  <input
                    aria-label="Unit selling price"
                    type="number"
                    min="0"
                    step="0.01"
                    value={(line.unitPriceCents / 100).toFixed(2)}
                    onChange={(event) =>
                      updateLine(line.id, {
                        unitPriceCents: Math.round(
                          fieldNumber(event.target.value) * 100,
                        ),
                      })
                    }
                  />
                </div>
              </label>
              <label>
                <span className="mobile-label">Tax rate</span>
                <div className="suffix-input">
                  <input
                    aria-label="Tax rate"
                    type="number"
                    min="0"
                    max="100"
                    value={line.taxRate}
                    onChange={(event) =>
                      updateLine(line.id, {
                        taxRate: fieldNumber(event.target.value),
                      })
                    }
                  />
                  <span>%</span>
                </div>
              </label>
              <strong>
                {preciseCurrency(
                  line.quantity * line.unitPriceCents,
                  settings.currency,
                )}
              </strong>
              <button
                className="icon-button danger"
                aria-label={`Remove ${line.description}`}
                onClick={() =>
                  onUpdate(quote.id, {
                    lines: quote.lines.filter((entry) => entry.id !== line.id),
                  })
                }
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          {!quote.lines.length && (
            <EmptyState
              icon={<Package size={24} />}
              title="No line items"
              text="Add catalogue equipment or a custom item."
            />
          )}
        </div>
        <div className="pricing-options">
          <Field label="Discount type">
            <select
              value={quote.discountType}
              onChange={(event) =>
                onUpdate(quote.id, {
                  discountType: event.target.value as "percentage" | "fixed",
                })
              }
            >
              <option value="percentage">Percentage</option>
              <option value="fixed">Fixed amount</option>
            </select>
          </Field>
          <Field
            label={
              quote.discountType === "percentage"
                ? "Discount percentage"
                : `Discount (${settings.currency})`
            }
          >
            <input
              type="number"
              min="0"
              max={quote.discountType === "percentage" ? 100 : undefined}
              step="0.1"
              value={quote.discountValue}
              onChange={(event) =>
                onUpdate(quote.id, {
                  discountValue: fieldNumber(event.target.value),
                })
              }
            />
          </Field>
        </div>
      </section>
      <aside className="card totals-card sticky-card">
        <div className="totals-head">
          <span>
            <ClipboardList size={18} />
          </span>
          <div>
            <h3>Quotation summary</h3>
            <p>Live totals, including tax</p>
          </div>
        </div>
        <dl className="totals-list">
          <div>
            <dt>Material & labor cost</dt>
            <dd>
              {preciseCurrency(totals.costSubtotalCents, settings.currency)}
            </dd>
          </div>
          <div>
            <dt>Customer subtotal</dt>
            <dd>
              {preciseCurrency(totals.customerSubtotalCents, settings.currency)}
            </dd>
          </div>
          {totals.discountCents > 0 && (
            <div className="discount-row">
              <dt>Discount</dt>
              <dd>
                −{preciseCurrency(totals.discountCents, settings.currency)}
              </dd>
            </div>
          )}
          <div>
            <dt>Tax</dt>
            <dd>{preciseCurrency(totals.taxCents, settings.currency)}</dd>
          </div>
          <div className="grand-total">
            <dt>Final total</dt>
            <dd>
              {preciseCurrency(totals.finalTotalCents, settings.currency)}
            </dd>
          </div>
        </dl>
        <div className={`margin-card ${marginWarning ? "warning" : ""}`}>
          <div>
            <small>Gross profit</small>
            <strong>
              {preciseCurrency(totals.grossProfitCents, settings.currency)}
            </strong>
          </div>
          <div>
            <small>Gross margin</small>
            <strong>{totals.grossMarginPercent.toFixed(1)}%</strong>
          </div>
          {marginWarning && (
            <p>
              <CircleAlert size={15} /> Below your {settings.defaultMargin}%
              target margin
            </p>
          )}
        </div>
        <p className="totals-note">
          Tax is calculated per line after the proportional discount, using
          decimal-safe arithmetic.
        </p>
      </aside>
      {showCustom && (
        <CustomLineModal
          defaultTax={settings.defaultTaxRate}
          onClose={() => setShowCustom(false)}
          onSave={(line) => {
            onUpdate(quote.id, { lines: [...quote.lines, line] });
            setShowCustom(false);
          }}
        />
      )}
    </div>
  );
}

function CustomLineModal({
  defaultTax,
  onClose,
  onSave,
}: {
  defaultTax: number;
  onClose: () => void;
  onSave: (line: QuoteLine) => void;
}) {
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<EquipmentCategory>("Miscellaneous");
  const [quantity, setQuantity] = useState(1);
  const [cost, setCost] = useState(0);
  const [price, setPrice] = useState(0);
  return (
    <div className="modal-backdrop">
      <form
        className="modal modal-small"
        onSubmit={(event) => {
          event.preventDefault();
          onSave({
            id: crypto.randomUUID(),
            category,
            description,
            quantity,
            unitCostCents: Math.round(cost * 100),
            unitPriceCents: Math.round(price * 100),
            taxRate: defaultTax,
            unit: "item",
          });
        }}
      >
        <div className="modal-header">
          <div>
            <p className="eyebrow">Custom pricing</p>
            <h2>Add line item</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>
        <div className="form-grid two">
          <Field label="Description" className="span-two">
            <input
              required
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
          <Field label="Category">
            <select
              value={category}
              onChange={(event) =>
                setCategory(event.target.value as EquipmentCategory)
              }
            >
              {CATEGORIES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </Field>
          <Field label="Quantity">
            <input
              type="number"
              min="0"
              step="0.1"
              value={quantity}
              onChange={(event) => setQuantity(fieldNumber(event.target.value))}
            />
          </Field>
          <Field label="Unit cost">
            <input
              type="number"
              min="0"
              step="0.01"
              value={cost}
              onChange={(event) => setCost(fieldNumber(event.target.value))}
            />
          </Field>
          <Field label="Selling price">
            <input
              type="number"
              min="0"
              step="0.01"
              value={price}
              onChange={(event) => setPrice(fieldNumber(event.target.value))}
            />
          </Field>
        </div>
        <div className="modal-actions">
          <button
            type="button"
            className="button button-ghost"
            onClick={onClose}
          >
            Cancel
          </button>
          <button className="button button-primary">
            <Plus size={16} /> Add line
          </button>
        </div>
      </form>
    </div>
  );
}

function ReviewStep({
  workspace,
  quote,
  customer,
  totals,
  onUpdate,
  onChange,
  onToast,
}: {
  workspace: WorkspaceState;
  quote: Quotation;
  customer?: Customer;
  totals: ReturnType<typeof calculateQuoteTotals>;
  onUpdate: (id: string, patch: Partial<Quotation>) => void;
  onChange: (updater: (current: WorkspaceState) => WorkspaceState) => void;
  onToast: (message: string) => void;
}) {
  const [downloading, setDownloading] = useState(false);
  const org = workspace.organization;
  const download = async () => {
    if (!customer) return;
    setDownloading(true);
    try {
      const documentLocale: Locale =
        document.documentElement.lang === "bg" ? "bg" : "en";
      await downloadQuotationPdf(org, customer, quote, documentLocale);
      onToast("PDF quotation generated");
    } finally {
      setDownloading(false);
    }
  };
  return (
    <>
      <div className="review-layout">
        <section className="review-controls">
          <div className="card">
            <span className="step-label">Step 4 of 4</span>
            <h2>Review & export</h2>
            <p>
              Check the customer-facing content, then download a polished A4
              PDF.
            </p>
            <div className="form-stack">
              <Field label="Expiry date">
                <input
                  type="date"
                  value={quote.expiresAt}
                  onChange={(event) =>
                    onUpdate(quote.id, { expiresAt: event.target.value })
                  }
                />
              </Field>
              <Field label="Customer-facing notes">
                <textarea
                  rows={4}
                  value={quote.customerNotes}
                  onChange={(event) =>
                    onUpdate(quote.id, { customerNotes: event.target.value })
                  }
                />
              </Field>
              <Field
                label="Internal notes"
                hint="Never shown on the customer document"
              >
                <textarea
                  rows={4}
                  value={quote.internalNotes}
                  onChange={(event) =>
                    onUpdate(quote.id, { internalNotes: event.target.value })
                  }
                />
              </Field>
            </div>
            <div className="export-actions">
              <button
                className="button button-primary button-wide"
                data-testid="download-pdf"
                disabled={!customer || downloading}
                onClick={download}
              >
                {downloading ? (
                  <LoaderCircle size={17} className="spin" />
                ) : (
                  <Download size={17} />
                )}
                {downloading ? "Generating PDF…" : "Download PDF"}
              </button>
              <button
                className="button button-secondary button-wide"
                onClick={() => window.print()}
              >
                <FileText size={17} /> Print preview
              </button>
            </div>
            <div className="extension-note">
              <Archive size={18} />
              <div>
                <strong>Delivery extension point</strong>
                <p>
                  Email delivery and customer acceptance links are intentionally
                  deferred for the MVP. The saved status can be updated
                  manually.
                </p>
              </div>
            </div>
          </div>
        </section>
        <section className="quote-document-wrap">
          <QuoteDocument
            organization={org}
            customer={customer}
            quote={quote}
            totals={totals}
          />
        </section>
      </div>
      {quote.status === "accepted" && (
        <ProductionTracking
          quote={quote}
          entries={workspace.productionEntries.filter(
            (entry) => entry.quotationId === quote.id,
          )}
          electricityRate={org.settings.electricityRate}
          currencyCode={org.settings.currency}
          onSaved={(savedEntry) =>
            onChange((current) => ({
              ...current,
              productionEntries: [
                ...current.productionEntries.filter(
                  (entry) =>
                    !(
                      entry.quotationId === savedEntry.quotationId &&
                      entry.periodMonth === savedEntry.periodMonth &&
                      entry.periodYear === savedEntry.periodYear
                    ),
                ),
                savedEntry,
              ],
            }))
          }
          onToast={onToast}
        />
      )}
    </>
  );
}

const MONTHS = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat("en-GB", { month: "short" }).format(
    new Date(2026, index, 1),
  ),
);

function ProductionTracking({
  quote,
  entries,
  electricityRate,
  currencyCode,
  onSaved,
  onToast,
}: {
  quote: Quotation;
  entries: ProductionEntry[];
  electricityRate: number;
  currencyCode: string;
  onSaved: (entry: ProductionEntry) => void;
  onToast: (message: string) => void;
}) {
  const now = new Date();
  const initialEntry = entries.find(
    (entry) =>
      entry.periodMonth === now.getMonth() + 1 &&
      entry.periodYear === now.getFullYear(),
  );
  const [periodMonth, setPeriodMonth] = useState(now.getMonth() + 1);
  const [periodYear, setPeriodYear] = useState(now.getFullYear());
  const [kwhProduced, setKwhProduced] = useState(
    initialEntry?.kwhProduced ?? "",
  );
  const [notes, setNotes] = useState(initialEntry?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const selectedEntry = entries.find(
    (entry) =>
      entry.periodMonth === periodMonth && entry.periodYear === periodYear,
  );
  const summary = calculateProductionSummary(
    entries,
    electricityRate,
    periodYear,
    quote.sizing.annualProduction,
  );
  const maxMonthlyKwh = Math.max(...summary.monthlyKwh, 1);
  const earliestYear = Math.min(
    new Date(`${quote.createdAt}T12:00:00`).getFullYear(),
    now.getFullYear(),
  );
  const yearOptions = Array.from(
    { length: now.getFullYear() - earliestYear + 2 },
    (_, index) => earliestYear + index,
  ).reverse();

  const selectPeriod = (month: number, year: number) => {
    const existing = entries.find(
      (entry) => entry.periodMonth === month && entry.periodYear === year,
    );
    setPeriodMonth(month);
    setPeriodYear(year);
    setKwhProduced(existing?.kwhProduced ?? "");
    setNotes(existing?.notes ?? "");
    setError("");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    let produced: Decimal;
    try {
      produced = new Decimal(kwhProduced);
    } catch {
      setError("Enter a valid production amount.");
      return;
    }
    if (
      !produced.isFinite() ||
      produced.isNegative() ||
      produced.decimalPlaces() > 3 ||
      produced.gt(100_000_000)
    ) {
      setError("Use a non-negative kWh value with up to three decimal places.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const entry: ProductionEntry = {
        id: selectedEntry?.id ?? crypto.randomUUID(),
        quotationId: quote.id,
        periodMonth,
        periodYear,
        kwhProduced: produced.toString(),
        notes,
        createdAt: selectedEntry?.createdAt ?? today(),
        updatedAt: today(),
      };
      onSaved(entry);
      onToast(
        selectedEntry ? "Production entry updated" : "Production entry saved",
      );
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Production could not be saved.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card production-section">
      <div className="production-heading">
        <div>
          <p className="eyebrow">Installed system performance</p>
          <h2>Production tracking</h2>
          <p>
            Log meter or monitoring readings for this customer. Savings use the
            configured {electricityRate.toFixed(2)} {currencyCode}/kWh rate.
          </p>
        </div>
        <span className="production-rate">
          <Zap size={17} />
          Actual output
        </span>
      </div>

      <div className="production-layout">
        <form className="production-form" onSubmit={submit}>
          <div>
            <span className="step-label">
              {selectedEntry ? "Update monthly result" : "Log production"}
            </span>
            <h3>
              {selectedEntry ? "Edit this month" : "Add a monthly result"}
            </h3>
          </div>
          <div className="form-grid two">
            <Field label="Month">
              <select
                value={periodMonth}
                onChange={(event) =>
                  selectPeriod(Number(event.target.value), periodYear)
                }
              >
                {MONTHS.map((month, index) => (
                  <option value={index + 1} key={month}>
                    {month}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Year">
              <select
                value={periodYear}
                onChange={(event) =>
                  selectPeriod(periodMonth, Number(event.target.value))
                }
              >
                {yearOptions.map((year) => (
                  <option value={year} key={year}>
                    {year}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Electricity produced" hint="kWh">
              <input
                required
                type="number"
                min="0"
                max="100000000"
                step="0.001"
                inputMode="decimal"
                value={kwhProduced}
                onChange={(event) => setKwhProduced(event.target.value)}
                placeholder="e.g. 742.5"
              />
            </Field>
            <Field label="Notes" hint="Optional">
              <input
                value={notes}
                maxLength={5000}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Meter source or weather note"
              />
            </Field>
          </div>
          {error && (
            <p className="form-error" role="alert">
              <CircleAlert size={15} /> {error}
            </p>
          )}
          <button
            className="button button-primary"
            disabled={saving}
            data-testid="save-production"
          >
            {saving ? (
              <LoaderCircle size={16} className="spin" />
            ) : (
              <Save size={16} />
            )}
            {saving
              ? "Saving…"
              : selectedEntry
                ? "Update production"
                : "Save production"}
          </button>
        </form>

        <div className="production-summary">
          <div className="production-totals">
            <ProductionMetric
              label={`${periodYear} YTD production`}
              value={`${summary.ytdKwh.toLocaleString()} kWh`}
            />
            <ProductionMetric
              label={`${periodYear} YTD saved`}
              value={preciseCurrency(summary.ytdMoneySavedCents, currencyCode)}
            />
            <ProductionMetric
              label="All-time saved"
              value={preciseCurrency(
                summary.allTimeMoneySavedCents,
                currencyCode,
              )}
            />
          </div>

          <div
            className="production-chart"
            aria-label={`Monthly production for ${periodYear}`}
          >
            {summary.monthlyKwh.map((value, index) => (
              <button
                type="button"
                className="production-bar-column"
                key={MONTHS[index]}
                onClick={() => selectPeriod(index + 1, periodYear)}
                aria-label={`${MONTHS[index]} ${periodYear}: ${value.toLocaleString()} kWh`}
              >
                <span className="production-bar-track">
                  <span
                    className="production-bar"
                    style={{
                      height: value
                        ? `${Math.max(7, (value / maxMonthlyKwh) * 100)}%`
                        : "0%",
                    }}
                  />
                </span>
                <small>{MONTHS[index]}</small>
              </button>
            ))}
          </div>

          {summary.actualVsEstimatedPercent !== null &&
          summary.estimatedForLoggedMonthsKwh !== null ? (
            <div className="production-comparison">
              <TrendingUp size={19} />
              <div>
                <strong>
                  Actual output is{" "}
                  {Math.abs(summary.actualVsEstimatedPercent).toFixed(1)}%{" "}
                  {summary.actualVsEstimatedPercent >= 0 ? "above" : "below"}{" "}
                  the prorated estimate
                </strong>
                <p>
                  {summary.ytdKwh.toLocaleString()} kWh actual versus{" "}
                  {summary.estimatedForLoggedMonthsKwh.toLocaleString()} kWh
                  estimated across {summary.loggedMonths} logged months.
                </p>
              </div>
            </div>
          ) : (
            <p className="comparison-pending">
              Estimated vs actual appears after {MIN_COMPARISON_MONTHS} months
              are logged, so the comparison is not based on a single month.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function ProductionMetric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function QuoteDocument({
  organization,
  customer,
  quote,
  totals,
}: {
  organization: WorkspaceState["organization"];
  customer?: Customer;
  quote: Quotation;
  totals: ReturnType<typeof calculateQuoteTotals>;
}) {
  const settings = organization.settings;
  return (
    <article className="quote-document" id="quotation-document">
      <header>
        <div className="document-brand">
          {organization.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={organization.logoUrl} alt={`${organization.name} logo`} />
          ) : (
            <span className="document-mark">
              <Sun size={24} />
            </span>
          )}
          <div>
            <strong>{organization.name}</strong>
            <small>Solar & storage proposal</small>
          </div>
        </div>
        <div className="document-title">
          <h1>Quotation</h1>
          <p>{quote.number}</p>
          <small>Valid until {dateLabel(quote.expiresAt)}</small>
        </div>
      </header>
      <div className="document-parties">
        <div>
          <small>Prepared for</small>
          <h2>{customer?.name || "Customer not selected"}</h2>
          <p>{customer?.address}</p>
          <p>
            {customer?.email} · {customer?.phone}
          </p>
        </div>
        <div>
          <small>Prepared by</small>
          <h2>{organization.name}</h2>
          <p>{organization.address}</p>
          <p>
            {organization.email} · {organization.phone}
          </p>
        </div>
      </div>
      <section className="document-system">
        <div>
          <small>Solar array</small>
          <strong>{quote.sizing.solarKw.toFixed(1)} kWp</strong>
        </div>
        <div>
          <small>Battery</small>
          <strong>{quote.sizing.batteryKwh.toFixed(1)} kWh</strong>
        </div>
        <div>
          <small>Annual production</small>
          <strong>{quote.sizing.annualProduction.toLocaleString()} kWh</strong>
        </div>
        <div>
          <small>Grid import reduction</small>
          <strong>{quote.sizing.gridImportReduction.toFixed(0)}%</strong>
        </div>
      </section>
      <section className="document-section">
        <h3>Your proposed system</h3>
        <table>
          <thead>
            <tr>
              <th>Description</th>
              <th>Qty</th>
              <th>Unit price</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {quote.lines.map((line) => (
              <tr key={line.id}>
                <td>
                  {line.description}
                  <small>{line.category}</small>
                </td>
                <td>
                  {line.quantity} {line.unit}
                </td>
                <td>
                  {preciseCurrency(line.unitPriceCents, settings.currency)}
                </td>
                <td>
                  {preciseCurrency(
                    line.unitPriceCents * line.quantity,
                    settings.currency,
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className="document-bottom">
        <div className="document-notes">
          <h3>Proposal notes</h3>
          <p>{quote.customerNotes}</p>
        </div>
        <dl>
          <div>
            <dt>Subtotal</dt>
            <dd>
              {preciseCurrency(totals.customerSubtotalCents, settings.currency)}
            </dd>
          </div>
          {totals.discountCents > 0 && (
            <div>
              <dt>Discount</dt>
              <dd>
                −{preciseCurrency(totals.discountCents, settings.currency)}
              </dd>
            </div>
          )}
          <div>
            <dt>Tax</dt>
            <dd>{preciseCurrency(totals.taxCents, settings.currency)}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>
              {preciseCurrency(totals.finalTotalCents, settings.currency)}
            </dd>
          </div>
        </dl>
      </div>
      <section className="document-terms">
        <h3>Terms, warranty & exclusions</h3>
        <p>{settings.terms}</p>
        <p>{settings.warranty}</p>
        <p className="document-disclaimer">{settings.disclaimer}</p>
      </section>
      <div className="document-signatures">
        <span>Installer signature / date</span>
        <span>Customer acceptance / date</span>
      </div>
    </article>
  );
}

function CatalogueView({
  workspace,
  onChange,
  onToast,
}: {
  workspace: WorkspaceState;
  onChange: (updater: (current: WorkspaceState) => WorkspaceState) => void;
  onToast: (message: string) => void;
}) {
  const [category, setCategory] = useState<EquipmentCategory | "All">("All");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<EquipmentItem | "new" | null>(null);
  const filtered = workspace.equipment.filter(
    (item) =>
      (category === "All" || item.category === category) &&
      `${item.model} ${item.supplier} ${item.description}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const save = (item: EquipmentItem) => {
    onChange((current) => ({
      ...current,
      equipment:
        editing === "new"
          ? [item, ...current.equipment]
          : current.equipment.map((entry) =>
              entry.id === item.id ? item : entry,
            ),
    }));
    setEditing(null);
    onToast(
      editing === "new" ? "Catalogue item created" : "Catalogue item updated",
    );
  };
  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Price book</p>
          <h2>Equipment catalogue</h2>
          <p>
            Maintain supplier costs, customer prices and tax rates in one place.
          </p>
        </div>
        <button
          className="button button-primary"
          onClick={() => setEditing("new")}
        >
          <Plus size={17} /> Add item
        </button>
      </div>
      <section className="card">
        <div className="filter-bar">
          <label className="search-box">
            <Search size={17} />
            <span className="sr-only">Search equipment</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search model, supplier or description…"
            />
          </label>
          <label className="select-wrap">
            <span className="sr-only">Filter category</span>
            <select
              value={category}
              onChange={(event) =>
                setCategory(event.target.value as EquipmentCategory | "All")
              }
            >
              <option>All</option>
              {CATEGORIES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <ChevronDown size={15} />
          </label>
        </div>
        <div className="catalogue-grid">
          {filtered.map((item) => (
            <article
              className={`catalogue-card ${item.active ? "" : "inactive"}`}
              key={item.id}
            >
              <div className="catalogue-head">
                <span className="category-chip">{item.category}</span>
                <span className={`active-dot ${item.active ? "" : "off"}`}>
                  {item.active ? "Active" : "Inactive"}
                </span>
              </div>
              <h3>{item.model}</h3>
              <p>{item.description}</p>
              <small>{item.supplier}</small>
              <div className="catalogue-prices">
                <div>
                  <small>Unit cost</small>
                  <strong>
                    {preciseCurrency(
                      item.unitCostCents,
                      workspace.organization.settings.currency,
                    )}
                  </strong>
                </div>
                <div>
                  <small>Selling price</small>
                  <strong>
                    {preciseCurrency(
                      item.sellingPriceCents,
                      workspace.organization.settings.currency,
                    )}
                  </strong>
                </div>
                <div>
                  <small>Tax</small>
                  <strong>{item.taxRate}%</strong>
                </div>
              </div>
              <div className="catalogue-actions">
                <button
                  className="text-button"
                  onClick={() => setEditing(item)}
                >
                  <Edit3 size={14} /> Edit
                </button>
                <button
                  className="toggle"
                  role="switch"
                  aria-checked={item.active}
                  aria-label={`${item.active ? "Deactivate" : "Activate"} ${item.model}`}
                  onClick={() =>
                    onChange((current) => ({
                      ...current,
                      equipment: current.equipment.map((entry) =>
                        entry.id === item.id
                          ? { ...entry, active: !entry.active }
                          : entry,
                      ),
                    }))
                  }
                >
                  <span />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
      {editing && (
        <EquipmentModal
          item={editing === "new" ? null : editing}
          defaultTax={workspace.organization.settings.defaultTaxRate}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      )}
    </div>
  );
}

function EquipmentModal({
  item,
  defaultTax,
  onClose,
  onSave,
}: {
  item: EquipmentItem | null;
  defaultTax: number;
  onClose: () => void;
  onSave: (item: EquipmentItem) => void;
}) {
  const [form, setForm] = useState<EquipmentItem>(
    item || {
      id: crypto.randomUUID(),
      category: "Solar panels",
      supplier: "",
      model: "",
      description: "",
      unitCostCents: 0,
      sellingPriceCents: 0,
      taxRate: defaultTax,
      active: true,
      unit: "unit",
    },
  );
  return (
    <div className="modal-backdrop">
      <form
        className="modal"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(form);
        }}
      >
        <div className="modal-header">
          <div>
            <p className="eyebrow">Catalogue</p>
            <h2>{item ? "Edit item" : "Add equipment"}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>
        <div className="form-grid two">
          <Field label="Category">
            <select
              value={form.category}
              onChange={(event) =>
                setForm({
                  ...form,
                  category: event.target.value as EquipmentCategory,
                })
              }
            >
              {CATEGORIES.map((entry) => (
                <option key={entry}>{entry}</option>
              ))}
            </select>
          </Field>
          <Field label="Supplier">
            <input
              required
              value={form.supplier}
              onChange={(event) =>
                setForm({ ...form, supplier: event.target.value })
              }
            />
          </Field>
          <Field label="Model">
            <input
              required
              value={form.model}
              onChange={(event) =>
                setForm({ ...form, model: event.target.value })
              }
            />
          </Field>
          <Field label="Unit">
            <input
              required
              value={form.unit}
              onChange={(event) =>
                setForm({ ...form, unit: event.target.value })
              }
            />
          </Field>
          <Field label="Description" className="span-two">
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(event) =>
                setForm({ ...form, description: event.target.value })
              }
            />
          </Field>
          <Field label="Unit cost">
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.unitCostCents / 100}
              onChange={(event) =>
                setForm({
                  ...form,
                  unitCostCents: Math.round(
                    fieldNumber(event.target.value) * 100,
                  ),
                })
              }
            />
          </Field>
          <Field label="Selling price">
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.sellingPriceCents / 100}
              onChange={(event) =>
                setForm({
                  ...form,
                  sellingPriceCents: Math.round(
                    fieldNumber(event.target.value) * 100,
                  ),
                })
              }
            />
          </Field>
          <Field label="Tax rate">
            <input
              type="number"
              min="0"
              max="100"
              value={form.taxRate}
              onChange={(event) =>
                setForm({ ...form, taxRate: fieldNumber(event.target.value) })
              }
            />
          </Field>
          <Field label="Capacity (optional)" hint="kWp or kWh">
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.capacity ?? ""}
              onChange={(event) =>
                setForm({
                  ...form,
                  capacity: event.target.value
                    ? fieldNumber(event.target.value)
                    : undefined,
                })
              }
            />
          </Field>
        </div>
        <div className="modal-actions">
          <button
            type="button"
            className="button button-ghost"
            onClick={onClose}
          >
            Cancel
          </button>
          <button className="button button-primary">
            <Save size={16} /> Save item
          </button>
        </div>
      </form>
    </div>
  );
}

function SettingsView({
  workspace,
  onChange,
  onToast,
}: {
  workspace: WorkspaceState;
  onChange: (updater: (current: WorkspaceState) => WorkspaceState) => void;
  onToast: (message: string) => void;
}) {
  const [draft, setDraft] = useState(workspace.organization);
  const updateSetting = (
    key: keyof typeof draft.settings,
    value: string | number,
  ) => setDraft({ ...draft, settings: { ...draft.settings, [key]: value } });
  const save = (event: FormEvent) => {
    event.preventDefault();
    onChange((current) => ({ ...current, organization: draft }));
    onToast("Organization settings saved");
  };
  return (
    <form className="page-stack settings-page" onSubmit={save}>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Organization preferences</p>
          <h2>Settings</h2>
          <p>
            Control your branding, calculation defaults and document language.
          </p>
        </div>
        <button className="button button-primary">
          <Save size={17} /> Save settings
        </button>
      </div>
      <div className="settings-grid">
        <section className="card settings-card">
          <div className="settings-title">
            <span>
              <Building2 size={19} />
            </span>
            <div>
              <h3>Company & branding</h3>
              <p>Shown on every customer quotation.</p>
            </div>
          </div>
          <div className="form-grid two">
            <Field label="Organization name">
              <input
                required
                value={draft.name}
                onChange={(event) =>
                  setDraft({ ...draft, name: event.target.value })
                }
              />
            </Field>
            <Field label="Tax number">
              <input
                value={draft.taxNumber}
                onChange={(event) =>
                  setDraft({ ...draft, taxNumber: event.target.value })
                }
              />
            </Field>
            <Field label="Company email">
              <input
                required
                type="email"
                value={draft.email}
                onChange={(event) =>
                  setDraft({ ...draft, email: event.target.value })
                }
              />
            </Field>
            <Field label="Phone">
              <input
                value={draft.phone}
                onChange={(event) =>
                  setDraft({ ...draft, phone: event.target.value })
                }
              />
            </Field>
            <Field label="Address" className="span-two">
              <textarea
                rows={3}
                value={draft.address}
                onChange={(event) =>
                  setDraft({ ...draft, address: event.target.value })
                }
              />
            </Field>
            <Field
              label="Logo URL"
              className="span-two"
              hint="Use a secure image URL. A branded monogram is used when empty."
            >
              <input
                type="url"
                value={draft.logoUrl}
                onChange={(event) =>
                  setDraft({ ...draft, logoUrl: event.target.value })
                }
                placeholder="https://…"
              />
            </Field>
          </div>
        </section>
        <section className="card settings-card">
          <div className="settings-title">
            <span>
              <Gauge size={19} />
            </span>
            <div>
              <h3>Commercial defaults</h3>
              <p>Used for new quotations and margin checks.</p>
            </div>
          </div>
          <div className="form-grid two">
            <Field label="Currency">
              <select
                value={draft.settings.currency}
                onChange={(event) =>
                  updateSetting("currency", event.target.value)
                }
              >
                <option>EUR</option>
                <option>GBP</option>
                <option>BGN</option>
                <option>CHF</option>
                <option>USD</option>
              </select>
            </Field>
            <Field label="Default tax rate" hint="%">
              <input
                type="number"
                min="0"
                max="100"
                value={draft.settings.defaultTaxRate}
                onChange={(event) =>
                  updateSetting(
                    "defaultTaxRate",
                    fieldNumber(event.target.value),
                  )
                }
              />
            </Field>
            <Field label="Quotation validity" hint="Days">
              <input
                type="number"
                min="1"
                max="365"
                value={draft.settings.validityDays}
                onChange={(event) =>
                  updateSetting("validityDays", fieldNumber(event.target.value))
                }
              />
            </Field>
            <Field label="Target gross margin" hint="%">
              <input
                type="number"
                min="0"
                max="95"
                value={draft.settings.defaultMargin}
                onChange={(event) =>
                  updateSetting(
                    "defaultMargin",
                    fieldNumber(event.target.value),
                  )
                }
              />
            </Field>
          </div>
          <div className="payment-extension">
            <Archive size={18} />
            <div>
              <strong>Payments not connected</strong>
              <p>
                The pricing model is ready for a future deposit/payment provider
                without storing card data.
              </p>
            </div>
          </div>
        </section>
        <section className="card settings-card">
          <div className="settings-title">
            <span>
              <Sun size={19} />
            </span>
            <div>
              <h3>Sizing assumptions</h3>
              <p>Central defaults used by the transparent sizing engine.</p>
            </div>
          </div>
          <div className="form-grid two">
            <Field label="Regional solar yield" hint="kWh per kWp / year">
              <input
                type="number"
                min="300"
                max="2500"
                value={draft.settings.regionalYield}
                onChange={(event) =>
                  updateSetting(
                    "regionalYield",
                    fieldNumber(event.target.value),
                  )
                }
              />
            </Field>
            <Field label="Default target offset" hint="%">
              <input
                type="number"
                min="10"
                max="100"
                value={draft.settings.targetOffset}
                onChange={(event) =>
                  updateSetting("targetOffset", fieldNumber(event.target.value))
                }
              />
            </Field>
            <Field label="Battery efficiency" hint="%">
              <input
                type="number"
                min="50"
                max="100"
                value={draft.settings.batteryEfficiency}
                onChange={(event) =>
                  updateSetting(
                    "batteryEfficiency",
                    fieldNumber(event.target.value),
                  )
                }
              />
            </Field>
            <Field label="Depth of discharge" hint="%">
              <input
                type="number"
                min="50"
                max="100"
                value={draft.settings.depthOfDischarge}
                onChange={(event) =>
                  updateSetting(
                    "depthOfDischarge",
                    fieldNumber(event.target.value),
                  )
                }
              />
            </Field>
            <Field
              label="Electricity rate"
              hint={`${draft.settings.currency} per kWh`}
              className="span-two"
            >
              <input
                type="number"
                min="0"
                max="5"
                step="0.01"
                value={draft.settings.electricityRate}
                onChange={(event) =>
                  updateSetting(
                    "electricityRate",
                    fieldNumber(event.target.value),
                  )
                }
              />
            </Field>
          </div>
        </section>
        <section className="card settings-card">
          <div className="settings-title">
            <span>
              <FileText size={19} />
            </span>
            <div>
              <h3>Document language</h3>
              <p>Default customer-facing terms and protections.</p>
            </div>
          </div>
          <div className="form-stack">
            <Field label="Payment terms">
              <textarea
                rows={4}
                value={draft.settings.terms}
                onChange={(event) => updateSetting("terms", event.target.value)}
              />
            </Field>
            <Field label="Warranty text">
              <textarea
                rows={4}
                value={draft.settings.warranty}
                onChange={(event) =>
                  updateSetting("warranty", event.target.value)
                }
              />
            </Field>
            <Field label="Sizing disclaimer">
              <textarea
                rows={5}
                value={draft.settings.disclaimer}
                onChange={(event) =>
                  updateSetting("disclaimer", event.target.value)
                }
              />
            </Field>
          </div>
        </section>
      </div>
    </form>
  );
}
