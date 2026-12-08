export type Currency = "ARS" | "USD";
export type DualAmount = { ars: string; usd: string };

export type AccountType =
  | "checking"
  | "savings"
  | "cash"
  | "credit_card"
  | "investment"
  | "crypto_wallet"
  | "other";

export type Account = {
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  balance: string;
  closingDay: number | null;
  dueDaysAfterClosing: number | null;
  dueDay: number | null;
  dueMonthOffset: number | null;
  creditLimit: string | null;
  /** Space that owns this shared account; null for personal accounts. */
  groupId: string | null;
  canWrite: boolean;
  canManage: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TxType = "income" | "expense" | "transfer";
export type TxStatus = "paid" | "pending" | "scheduled";
export type RecurringRule = "weekly" | "biweekly" | "monthly" | "yearly";

export type Transaction = {
  id: string;
  /** Who recorded it (relevant in shared spaces). */
  userId?: string;
  accountId: string;
  categoryId: string | null;
  groupIds: string[];
  type: TxType;
  amountArs: string;
  amountUsd: string;
  exchangeRate: string;
  currency: Currency;
  description: string | null;
  paymentMethod: string | null;
  transactionDate: string;
  dueDate: string | null;
  status: TxStatus;
  isRecurring: boolean;
  recurringRule: RecurringRule | null;
  recurringParentId: string | null;
  linkedTransactionId: string | null;
  transferDirection: "out" | "in" | null;
  installmentTotal: number | null;
  installmentCurrent: number | null;
  /** Set when the movement mirrors an external system (e.g. Pepper). */
  external?: ExternalRef | null;
  createdAt: string;
};

export type ExternalRef = {
  provider: string;
  kind: "payment" | "cost" | "other";
  /** Owned by the other system: only the category can change in Metron. */
  readOnly: boolean;
  /** Confirmed or edited by a user: syncs no longer touch it. */
  detached: boolean;
};

export type IntegrationSyncResult = {
  payments: { paid: number; pending: number };
  costs: { scheduled: number; oneTimeIgnored: number; inactiveIgnored: number };
  created: number;
  updated: number;
  deleted: number;
  skippedCurrency: number;
  accounts: Array<{ pepperId: string; name: string; currency: string; metronAccountId: string | null }>;
};

export type SpaceIntegration = {
  id: string;
  groupId: string;
  provider: "pepper";
  baseUrl: string;
  lastSyncAt: string | null;
  lastError: string | null;
  lastResult: IntegrationSyncResult | null;
  settings: {
    accountMap: Record<string, string>;
    fallbackAccountId: string | null;
    costMonths: number;
  };
  createdAt: string;
};

export type Category = {
  id: string;
  userId: string;
  name: string;
  type: "income" | "expense";
  color: string;
  icon: string;
  parentId: string | null;
};

export type SpaceRole = "owner" | "admin" | "editor" | "viewer";
export type InvitableRole = Exclude<SpaceRole, "owner">;
export type SpaceKind = "household" | "business" | "other";

/** A shared space (Hogar, Sodium, ...). Named TransactionGroup in the API. */
export type TransactionGroup = {
  id: string;
  userId: string;
  ownerEmail: string;
  name: string;
  color: string;
  kind: SpaceKind;
  createdAt: string;
  updatedAt: string;
  role: SpaceRole;
  canWrite: boolean;
  canManage: boolean;
  accountCount: number;
  members: TransactionGroupMember[];
  pendingInvites: TransactionGroupInvite[];
};

export type TransactionGroupMember = {
  userId: string;
  email: string;
  role: SpaceRole;
  joinedAt: string;
};

export type TransactionGroupInvite = {
  id: string;
  groupId: string;
  groupName: string;
  groupColor: string;
  groupKind: SpaceKind;
  ownerEmail: string;
  email: string;
  role: InvitableRole;
  invitedByEmail: string;
  status: string;
  createdAt: string;
};

export type Rates = { blue: string; oficial: string; mep: string };

export type MonthlySummary = {
  year: number;
  month: number;
  income: DualAmount;
  expense: DualAmount;
  net: DualAmount;
  savingsRate: number | null;
  byCategory: Array<{ categoryId: string | null } & DualAmount>;
};

export type CreditCardStatus = {
  accountId: string;
  currency: Currency;
  creditLimit: string | null;
  closingDay: number;
  dueDaysAfterClosing: number | null;
  dueDay: number | null;
  dueMonthOffset: number | null;
  previousCloseDate: string;
  previousDueDate: string;
  currentCloseDate: string;
  currentDueDate: string;
  nextCloseDate: string;
  nextDueDate: string;
  currentStatement: { ars: string; usd: string };
  nextStatement: { ars: string; usd: string };
  utilization: number | null;
};

export type MonthlySeriesPoint = {
  year: number;
  month: number;
  label: string;
  monthStart: string;
  income: DualAmount;
  expense: DualAmount;
  net: DualAmount;
};

export type NetWorthHistoryPoint = {
  year: number;
  month: number;
  label: string;
  snapshotDate: string;
  exchangeRate: string;
  netWorth: DualAmount;
};

export type CategoryProjectionPoint = {
  categoryId: string | null;
  targetYear: number;
  targetMonth: number;
  baselineMonths: Array<{
    year: number;
    month: number;
    label: string;
    expense: DualAmount;
  }>;
  projected: DualAmount;
  average: DualAmount;
  stdDev: DualAmount;
  volatilityRatio: number | null;
  confidence: "stable" | "variable" | "volatile" | "new";
};

export type CashflowForecast = {
  from: string;
  to: string;
  items: Transaction[];
};

export type GoalStatus = "wishlist" | "active" | "completed" | "paused";

export type SavingsGoal = {
  id: string;
  name: string;
  targetAmount: string;
  currency: Currency;
  targetDate: string | null;
  currentAmount: string;
  monthlyContribution: string;
  annualReturnPct: string;
  initialAmount: string;
  planStartDate: string;
  plan: {
    remaining: string;
    progressPct: number;
    expectedThisMonth: string;
    checkedThisMonth: boolean;
    monthsRemaining: number | null;
    requiredMonthly: string | null;
    projectedAtTarget: string | null;
    targetGap: string | null;
    status: string;
    estimatedMonth: string | null;
    projection: Array<{ month: string; balance: string; withoutInterest: string }>;
    history: Array<{ month: string; actual: string | null; planned: string | null; delta: string | null; status: string }>;
  };
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
};

export type GoalFinances = {
  months: number;
  from: string | null;
  to: string | null;
  confidence: "limited" | "established";
  averageIncome: DualAmount;
  averageExpense: DualAmount;
  averageNet: DualAmount;
  capacity: DualAmount;
  committed: { ars: string | null; usd: string | null };
  conversionRate: string | null;
  activeGoalCount: number;
  items: Array<{ month: string; income: DualAmount; expense: DualAmount; net: DualAmount }>;
};

export type AssetType = "crypto" | "stock" | "cedear" | "bond" | "plazo_fijo" | "fci" | "other";

export type Investment = {
  id: string;
  symbol: string;
  name: string;
  assetType: AssetType;
  quantity: string;
  purchasePriceUsd: string;
  purchasePriceArs: string;
  purchaseDate: string;
  exchangeRateAtPurchase: string;
  currentPriceUsd: string | null;
  currentPriceArs: string | null;
  lastPriceUpdatedAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  metrics: {
    invested: DualAmount;
    currentValue: DualAmount;
    pnl: DualAmount;
    pnlPct: {
      ars: number | null;
      usd: number | null;
    };
  };
};

export type InvestmentSummary = {
  invested: DualAmount;
  currentValue: DualAmount;
  pnl: DualAmount;
  pnlPct: {
    ars: number | null;
    usd: number | null;
  };
  byAssetType: Array<{
    assetType: AssetType;
    value: DualAmount;
  }>;
};

export type BudgetItem = {
  id: string;
  categoryId: string;
  categoryName: string;
  color: string;
  icon: string;
  amount: string;
  currency: Currency;
  /** Paid this month. */
  spent: DualAmount;
  /** Pending or scheduled this month. */
  committed: DualAmount;
  /** Monthly average of the 3 previous months. */
  average: DualAmount;
};

export type UnbudgetedCategory = Omit<BudgetItem, "id" | "amount" | "currency">;

export type BudgetMonth = {
  year: number;
  month: number;
  /** 0..1 share of the month already gone. */
  monthElapsed: number;
  items: BudgetItem[];
  unbudgeted: UnbudgetedCategory[];
  canEdit: boolean;
};

export type CardCalendarEvent = {
  accountId: string;
  accountName: string;
  currency: Currency;
  closeDate: string;
  dueDate: string;
  closeInRange: boolean;
  dueInRange: boolean;
  statement: DualAmount;
  paid: DualAmount;
};

export type CalendarRange = {
  from: string;
  to: string;
  items: Transaction[];
  cards: CardCalendarEvent[];
};
