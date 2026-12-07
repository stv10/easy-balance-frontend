import { createContext } from 'react';
import type {
  Account,
  DashboardSummary,
  BudgetConfig,
  MonthlyBudgetConfig,
  FixedExpense,
  Expense,
  SSPRequest,
  SSPResponse,
  Tag,
  MonthlyExpensesAnalytics,
  TagMonthHistory,
  MonthlyTrendsResponse,
  CreateExpenseDTO,
  UpdateExpenseDTO,
  Role,
  UserProfile,
  AdminUser,
  Invitation,
  InvitationValidation,
  AuthResult,
} from '../types/api';

export interface ApiContextType {
  accounts: Account[];
  tags: Tag[];
  summary: DashboardSummary | null;
  isLoading: boolean;
  token: string | null;
  username: string | null;
  role: Role | null;
  expenseVersion: number;
  login: (username: string, password: string) => Promise<AuthResult>;
  validateInvitation: (token: string) => Promise<InvitationValidation>;
  acceptInvitation: (token: string, username: string, password: string) => Promise<AuthResult>;
  getProfile: () => Promise<UserProfile>;
  updateProfilePreferences: (prefs: { emailAlertsEnabled: boolean }) => Promise<UserProfile>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  getAdminUsers: () => Promise<AdminUser[]>;
  updateUserStatus: (id: string, enabled: boolean) => Promise<AdminUser>;
  deleteUser: (id: string) => Promise<void>;
  getAdminInvitations: () => Promise<Invitation[]>;
  createInvitation: (email: string) => Promise<Invitation>;
  resendInvitation: (id: string) => Promise<Invitation>;
  deleteInvitation: (id: string) => Promise<void>;
  logout: () => void;
  loadAccounts: () => Promise<void>;
  loadTags: () => Promise<void>;
  loadSummary: (yearMonth?: string) => Promise<void>;
  loadAll: (yearMonth?: string) => void;
  getConfig: () => Promise<BudgetConfig>;
  updateConfig: (config: BudgetConfig) => Promise<BudgetConfig>;
  addAccount: (account: Account) => Promise<Account>;
  updateAccount: (id: string, account: Account) => Promise<Account>;
  deleteAccount: (id: string) => Promise<void>;
  createTag: (tag: { name: string; icon?: string; color?: string }) => Promise<Tag>;
  updateTag: (id: string, tag: { name: string; icon: string; color?: string }) => Promise<Tag>;
  deleteTag: (id: string) => Promise<void>;
  getFixedExpenses: () => Promise<FixedExpense[]>;
  addFixedExpense: (expense: FixedExpense) => Promise<FixedExpense>;
  updateFixedExpense: (id: string, expense: FixedExpense) => Promise<FixedExpense>;
  deleteFixedExpense: (id: string) => Promise<void>;
  getExpenses: () => Promise<Expense[]>;
  getExpensesSSP: (request: SSPRequest) => Promise<SSPResponse<Expense>>;
  createExpenses: (expenses: CreateExpenseDTO[]) => Promise<Expense[]>;
  addExpense: (expense: CreateExpenseDTO) => Promise<Expense>;
  updateExpenses: (expenses: UpdateExpenseDTO[]) => Promise<Expense[]>;
  deleteExpense: (id: string) => Promise<void>;
  getMonthlyExpensesAnalytics: (yearMonth?: string) => Promise<MonthlyExpensesAnalytics>;
  getMonthlyTrends: (months?: number, endYearMonth?: string) => Promise<MonthlyTrendsResponse>;
  getTagHistory: (tagId: string | null, yearMonth?: string) => Promise<TagMonthHistory[]>;
  getExpensesByTag: (tagId: string | null, yearMonth?: string) => Promise<Expense[]>;
  updateExpenseTag: (expenseId: string, tagId: string | null) => Promise<Expense>;
  bulkUpdateExpenseTag: (expenseIds: string[], tagId: string | null) => Promise<Expense[]>;
  generateMonthlyExpenses: (yearMonth: string) => Promise<void>;
  regenerateMonthlyExpenses: (yearMonth: string) => Promise<void>;
  updateMonthlyBudget: (yearMonth: string, config: MonthlyBudgetConfig) => Promise<void>;
  resetMonthlyBudget: (yearMonth: string) => Promise<void>;
}

export const ApiContext = createContext<ApiContextType | undefined>(undefined);
