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
  createdAt: string;
  updatedAt: string;
};

export type TxType = "income" | "expense" | "transfer";
export type TxStatus = "paid" | "pending" | "scheduled";
export type RecurringRule = "weekly" | "biweekly" | "monthly" | "yearly";

export type Transaction = {
  id: string;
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

export type TransactionGroup = {
  id: string;
  userId: string;
  ownerEmail: string;
  name: string;
  color: string;
  createdAt: string;
  updatedAt: string;
  role: "owner" | "member";
  members: TransactionGroupMember[];
  pendingInvites: TransactionGroupInvite[];
};

export type TransactionGroupMember = {
  userId: string;
  email: string;
  role: "owner" | "member";
  joinedAt: string;
};

export type TransactionGroupInvite = {
  id: string;
  groupId: string;
  groupName: string;
  groupColor: string;
  ownerEmail: string;
  email: string;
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
