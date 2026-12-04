import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ApiContext } from './api-context';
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
} from '../types/api';

const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080/api';

export const ApiProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  // True while the latest summary request is in flight. Starts true because the summary has not loaded yet.
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const summaryMonthRef = useRef<string | undefined>(undefined);
  const summaryRequestRef = useRef(0);
  const [expenseVersion, setExpenseVersion] = useState(0);
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'));
  const [username, setUsername] = useState<string | null>(localStorage.getItem('username'));

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    setToken(null);
    setUsername(null);
    setAccounts([]);
    setTags([]);
    setSummary(null);
    setIsLoading(true);
    summaryMonthRef.current = undefined;
    summaryRequestRef.current++;
  }, []);

  const login = useCallback(async (u: string, p: string): Promise<boolean> => {
    try {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u, password: p }),
      });
      if (!res.ok) throw new Error('Invalid credentials');
      const data = await res.json();
      localStorage.setItem('token', data.token);
      localStorage.setItem('username', data.username);
      setToken(data.token);
      setUsername(data.username);
      return true;
    } catch (err) {
      console.error('Login failed:', err);
      return false;
    }
  }, []);

  // API functions only close over `token` and `logout` (state setters are stable),
  // so building them in one memo keeps their identity stable until login/logout.
  const api = useMemo(() => {
    const authenticatedFetch = async (url: string, options: RequestInit = {}): Promise<Response> => {
      const headers = new Headers(options.headers || {});
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(url, { ...options, headers });
      if (res.status === 401 || res.status === 403) {
        logout();
      }
      return res;
    };

    const loadAccounts = async () => {
      try {
        const res = await authenticatedFetch(`${baseUrl}/accounts`);
        if (!res.ok) throw new Error('Failed to load accounts');
        const data = await res.json();
        setAccounts(data);
      } catch (err) {
        console.error('Error loading accounts:', err);
      }
    };

    const loadTags = async () => {
      try {
        const res = await authenticatedFetch(`${baseUrl}/tags`);
        if (!res.ok) throw new Error('Failed to load tags');
        const data = await res.json();
        setTags(data);
      } catch (err) {
        console.error('Error loading tags:', err);
      }
    };

    // Without a yearMonth, reloads the month that was last requested, so callers that only
    // want a refresh (e.g. after editing an account) don't jump the dashboard to the current month.
    // Only the latest request may write `summary`/`isLoading`, so out-of-order responses are dropped.
    const loadSummary = async (yearMonth?: string) => {
      const month = yearMonth ?? summaryMonthRef.current;
      summaryMonthRef.current = month;
      const requestId = ++summaryRequestRef.current;
      setIsLoading(true);
      try {
        const url = month
          ? `${baseUrl}/dashboard/summary?yearMonth=${encodeURIComponent(month)}`
          : `${baseUrl}/dashboard/summary`;
        const res = await authenticatedFetch(url);
        if (!res.ok) throw new Error('Failed to load summary');
        const data = await res.json();
        if (requestId === summaryRequestRef.current) setSummary(data);
      } catch (err) {
        console.error('Error loading summary:', err);
      } finally {
        if (requestId === summaryRequestRef.current) setIsLoading(false);
      }
    };

    // For mutations that return a fresh summary. It only applies if it is for the month on screen;
    // if the user switched months meanwhile, the summary request for the new month must win.
    // When it does apply, it supersedes any summary request for that month still in flight.
    const applySummary = (yearMonth: string, data: DashboardSummary) => {
      if (yearMonth !== summaryMonthRef.current) return;
      summaryRequestRef.current++;
      setSummary(data);
      setIsLoading(false);
    };

    const loadAll = (yearMonth?: string) => {
      void Promise.all([loadAccounts(), loadSummary(yearMonth), loadTags()]);
    };

    const createTag = async (tagData: { name: string; icon?: string; color?: string }): Promise<Tag> => {
      const res = await authenticatedFetch(`${baseUrl}/tags`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tagData),
      });
      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(errorText || 'Failed to create tag');
      }
      const created = await res.json();
      setTags((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      return created;
    };

    const updateTag = async (id: string, tagData: { name: string; icon: string; color?: string }): Promise<Tag> => {
      const res = await authenticatedFetch(`${baseUrl}/tags/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tagData),
      });
      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(errorText || 'Failed to update tag');
      }
      const updated = await res.json();
      setTags((prev) => prev.map((t) => (t.id === id ? updated : t)).sort((a, b) => a.name.localeCompare(b.name)));
      return updated;
    };

    const deleteTag = async (id: string): Promise<void> => {
      const res = await authenticatedFetch(`${baseUrl}/tags/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete tag');
      setTags((prev) => prev.filter((t) => t.id !== id));
    };

    const getConfig = async (): Promise<BudgetConfig> => {
      const res = await authenticatedFetch(`${baseUrl}/config`);
      if (!res.ok) throw new Error('Failed to fetch config');
      return res.json();
    };

    const updateConfig = async (config: BudgetConfig): Promise<BudgetConfig> => {
      const res = await authenticatedFetch(`${baseUrl}/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (!res.ok) throw new Error('Failed to update config');
      return res.json();
    };

    const addAccount = async (account: Account): Promise<Account> => {
      const res = await authenticatedFetch(`${baseUrl}/accounts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(account),
      });
      if (!res.ok) throw new Error('Failed to add account');
      return res.json();
    };

    const updateAccount = async (id: string, account: Account): Promise<Account> => {
      const res = await authenticatedFetch(`${baseUrl}/accounts/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(account),
      });
      if (!res.ok) throw new Error('Failed to update account');
      return res.json();
    };

    const deleteAccount = async (id: string): Promise<void> => {
      const res = await authenticatedFetch(`${baseUrl}/accounts/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete account');
    };

    const getFixedExpenses = async (): Promise<FixedExpense[]> => {
      const res = await authenticatedFetch(`${baseUrl}/fixed-expenses`);
      if (!res.ok) throw new Error('Failed to fetch fixed expenses');
      return res.json();
    };

    const addFixedExpense = async (expense: FixedExpense): Promise<FixedExpense> => {
      const res = await authenticatedFetch(`${baseUrl}/fixed-expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(expense),
      });
      if (!res.ok) throw new Error('Failed to add fixed expense');
      return res.json();
    };

    const updateFixedExpense = async (id: string, expense: FixedExpense): Promise<FixedExpense> => {
      const res = await authenticatedFetch(`${baseUrl}/fixed-expenses/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(expense),
      });
      if (!res.ok) throw new Error('Failed to update fixed expense');
      return res.json();
    };

    const deleteFixedExpense = async (id: string): Promise<void> => {
      const res = await authenticatedFetch(`${baseUrl}/fixed-expenses/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete fixed expense');
    };

    const getExpenses = async (): Promise<Expense[]> => {
      const res = await authenticatedFetch(`${baseUrl}/expenses`);
      if (!res.ok) throw new Error('Failed to fetch expenses');
      return res.json();
    };

    const getExpensesSSP = async (request: SSPRequest): Promise<SSPResponse<Expense>> => {
      const res = await authenticatedFetch(`${baseUrl}/expenses/ssp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });
      if (!res.ok) throw new Error('Failed to fetch page of expenses');
      return res.json();
    };

    const createExpenses = async (expenses: CreateExpenseDTO[]): Promise<Expense[]> => {
      const res = await authenticatedFetch(`${baseUrl}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(expenses),
      });
      if (!res.ok) throw new Error('Failed to add expenses');
      const result = await res.json();
      setExpenseVersion(v => v + 1);
      await loadAccounts();
      return result;
    };

    const addExpense = async (expense: CreateExpenseDTO): Promise<Expense> => {
      const result = await createExpenses([expense]);
      return result[0];
    };

    const updateExpenses = async (expenses: UpdateExpenseDTO[]): Promise<Expense[]> => {
      const res = await authenticatedFetch(`${baseUrl}/expenses`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(expenses),
      });
      if (!res.ok) throw new Error('Failed to update expenses');
      const result = await res.json();
      setExpenseVersion(v => v + 1);
      await loadAccounts();
      return result;
    };

    const deleteExpense = async (id: string): Promise<void> => {
      const res = await authenticatedFetch(`${baseUrl}/expenses/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete expense');
      setExpenseVersion(v => v + 1);
    };

    const getMonthlyExpensesAnalytics = async (yearMonth?: string): Promise<MonthlyExpensesAnalytics> => {
      const url = yearMonth
        ? `${baseUrl}/expenses/analytics/monthly?yearMonth=${encodeURIComponent(yearMonth)}`
        : `${baseUrl}/expenses/analytics/monthly`;
      const res = await authenticatedFetch(url);
      if (!res.ok) throw new Error('Failed to load monthly expenses analytics');
      return res.json();
    };

    const getMonthlyTrends = async (months?: number, endYearMonth?: string): Promise<MonthlyTrendsResponse> => {
      const params = new URLSearchParams();
      if (months) params.append('months', String(months));
      if (endYearMonth) params.append('endYearMonth', endYearMonth);
      const query = params.toString();
      const res = await authenticatedFetch(`${baseUrl}/dashboard/trends${query ? `?${query}` : ''}`);
      if (!res.ok) throw new Error('Failed to load monthly trends');
      return res.json();
    };

    const getTagHistory = async (tagId: string | null, yearMonth?: string): Promise<TagMonthHistory[]> => {
      const params = new URLSearchParams();
      if (tagId) params.append('tagId', tagId);
      if (yearMonth) params.append('yearMonth', yearMonth);
      const res = await authenticatedFetch(`${baseUrl}/expenses/analytics/tag-history?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load tag history');
      return res.json();
    };

    const getExpensesByTag = async (tagId: string | null, yearMonth?: string): Promise<Expense[]> => {
      const params = new URLSearchParams();
      if (tagId) params.append('tagId', tagId);
      if (yearMonth) params.append('yearMonth', yearMonth);
      const res = await authenticatedFetch(`${baseUrl}/expenses/by-tag?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load expenses by tag');
      return res.json();
    };

    const updateExpenseTag = async (expenseId: string, tagId: string | null): Promise<Expense> => {
      const res = await authenticatedFetch(`${baseUrl}/expenses/${expenseId}/tag`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tagId }),
      });
      if (!res.ok) throw new Error('Failed to update expense tag');
      setExpenseVersion((v) => v + 1);
      return res.json();
    };

    const bulkUpdateExpenseTag = async (expenseIds: string[], tagId: string | null): Promise<Expense[]> => {
      const res = await authenticatedFetch(`${baseUrl}/expenses/bulk-tag`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expenseIds, tagId }),
      });
      if (!res.ok) throw new Error('Failed to bulk update expense tags');
      setExpenseVersion((v) => v + 1);
      return res.json();
    };

    const generateMonthlyExpenses = async (yearMonth: string): Promise<void> => {
      const res = await authenticatedFetch(`${baseUrl}/dashboard/generate?yearMonth=${yearMonth}`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Failed to generate monthly expenses');
      const data = await res.json();
      applySummary(yearMonth, data);
    };

    const regenerateMonthlyExpenses = async (yearMonth: string): Promise<void> => {
      const res = await authenticatedFetch(`${baseUrl}/dashboard/regenerate?yearMonth=${encodeURIComponent(yearMonth)}`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Failed to regenerate monthly expenses');
      const data = await res.json();
      // The response already carries the fresh summary; reloading it here would also
      // reset the remembered month to `yearMonth` if the user had switched months.
      applySummary(yearMonth, data);
      await loadAccounts();
      setExpenseVersion(v => v + 1);
    };

    const updateMonthlyBudget = async (yearMonth: string, config: MonthlyBudgetConfig): Promise<void> => {
      const res = await authenticatedFetch(`${baseUrl}/dashboard/budget?yearMonth=${encodeURIComponent(yearMonth)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (!res.ok) throw new Error('Failed to update monthly budget');
      const data = await res.json();
      applySummary(yearMonth, data);
    };

    const resetMonthlyBudget = async (yearMonth: string): Promise<void> => {
      const res = await authenticatedFetch(`${baseUrl}/dashboard/budget/reset?yearMonth=${encodeURIComponent(yearMonth)}`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Failed to reset monthly budget');
      const data = await res.json();
      applySummary(yearMonth, data);
    };

    return {
      loadAccounts,
      loadTags,
      loadSummary,
      loadAll,
      getConfig,
      updateConfig,
      addAccount,
      updateAccount,
      deleteAccount,
      createTag,
      updateTag,
      deleteTag,
      getFixedExpenses,
      addFixedExpense,
      updateFixedExpense,
      deleteFixedExpense,
      getExpenses,
      getExpensesSSP,
      createExpenses,
      addExpense,
      updateExpenses,
      deleteExpense,
      getMonthlyExpensesAnalytics,
      getMonthlyTrends,
      getTagHistory,
      getExpensesByTag,
      updateExpenseTag,
      bulkUpdateExpenseTag,
      generateMonthlyExpenses,
      regenerateMonthlyExpenses,
      updateMonthlyBudget,
      resetMonthlyBudget,
    };
  }, [token, logout]);

  // Accounts and tags are global. The summary is month-specific, so MonthViewTab loads it.
  useEffect(() => {
    if (token) {
      void Promise.all([api.loadAccounts(), api.loadTags()]);
    }
  }, [token, api]);

  const value = useMemo(
    () => ({
      accounts,
      tags,
      summary,
      isLoading,
      token,
      username,
      expenseVersion,
      login,
      logout,
      ...api,
    }),
    [accounts, tags, summary, isLoading, token, username, expenseVersion, login, logout, api],
  );

  return <ApiContext.Provider value={value}>{children}</ApiContext.Provider>;
};
