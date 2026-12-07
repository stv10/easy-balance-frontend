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
  Role,
  LoginResponse,
  UserProfile,
  AdminUser,
  Invitation,
  InvitationValidation,
  AuthResult,
} from '../types/api';

const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080/api';

// Spring's default reason phrases carry no useful information for the user.
const GENERIC_REASON_PHRASES = new Set([
  'bad request',
  'unauthorized',
  'forbidden',
  'not found',
  'method not allowed',
  'conflict',
  'unprocessable entity',
  'unprocessable content',
  'internal server error',
  'service unavailable',
]);
const MAX_PLAIN_ERROR_LENGTH = 200;

// Extracts a meaningful backend message ({"error": "..."} JSON or short plain text), else the fallback.
async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const text = (await res.text()).trim();
    if (!text) return fallback;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      // Not JSON: accept only short, non-HTML text.
      return text.length <= MAX_PLAIN_ERROR_LENGTH && !text.includes('<') ? text : fallback;
    }
    if (parsed && typeof parsed === 'object' && 'error' in parsed) {
      const error = (parsed as { error: unknown }).error;
      if (typeof error === 'string' && error.trim() && !GENERIC_REASON_PHRASES.has(error.trim().toLowerCase())) {
        return error;
      }
    }
    return fallback;
  } catch {
    return fallback;
  }
}

const NETWORK_ERROR = 'No se pudo conectar con el servidor';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

const readStoredRole = (): Role | null => {
  const stored = localStorage.getItem('role');
  return stored === 'ADMIN' || stored === 'USER' ? stored : null;
};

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
  const [role, setRole] = useState<Role | null>(readStoredRole);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    localStorage.removeItem('role');
    setToken(null);
    setUsername(null);
    setRole(null);
    setAccounts([]);
    setTags([]);
    setSummary(null);
    setIsLoading(true);
    summaryMonthRef.current = undefined;
    summaryRequestRef.current++;
  }, []);

  const storeSession = useCallback((data: LoginResponse) => {
    localStorage.setItem('token', data.token);
    localStorage.setItem('username', data.username);
    localStorage.setItem('role', data.role);
    setToken(data.token);
    setUsername(data.username);
    setRole(data.role);
  }, []);

  const login = useCallback(async (u: string, p: string): Promise<AuthResult> => {
    try {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ username: u, password: p }),
      });
      if (!res.ok) {
        return { ok: false, error: await readErrorMessage(res, 'Usuario o contraseña incorrectos') };
      }
      storeSession((await res.json()) as LoginResponse);
      return { ok: true };
    } catch (err) {
      console.error('Login failed:', err);
      return { ok: false, error: NETWORK_ERROR };
    }
  }, [storeSession]);

  const validateInvitation = useCallback(async (inviteToken: string): Promise<InvitationValidation> => {
    let res: Response;
    try {
      res = await fetch(`${baseUrl}/auth/invitations/${encodeURIComponent(inviteToken)}`);
    } catch {
      throw new Error(NETWORK_ERROR);
    }
    if (!res.ok) throw new Error(await readErrorMessage(res, 'La invitación no es válida'));
    return res.json();
  }, []);

  const acceptInvitation = useCallback(
    async (inviteToken: string, u: string, p: string): Promise<AuthResult> => {
      try {
        const res = await fetch(`${baseUrl}/auth/accept-invitation`, {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify({ token: inviteToken, username: u, password: p }),
        });
        if (!res.ok) {
          return { ok: false, error: await readErrorMessage(res, 'No se pudo aceptar la invitación') };
        }
        storeSession((await res.json()) as LoginResponse);
        return { ok: true };
      } catch (err) {
        console.error('Accept invitation failed:', err);
        return { ok: false, error: NETWORK_ERROR };
      }
    },
    [storeSession],
  );

  // API functions only close over `token` and `logout` (state setters are stable),
  // so building them in one memo keeps their identity stable until login/logout.
  const api = useMemo(() => {
    const authenticatedFetch = async (url: string, options: RequestInit = {}): Promise<Response> => {
      const headers = new Headers(options.headers || {});
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(url, { ...options, headers });
      // Only 401 means the session is gone; 403 can be a plain permission error.
      if (res.status === 401) {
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

    const getProfile = async (): Promise<UserProfile> => {
      const res = await authenticatedFetch(`${baseUrl}/profile`);
      if (!res.ok) throw new Error(await readErrorMessage(res, 'No se pudo cargar el perfil'));
      return res.json();
    };

    const updateProfilePreferences = async (prefs: { emailAlertsEnabled: boolean }): Promise<UserProfile> => {
      const res = await authenticatedFetch(`${baseUrl}/profile/preferences`, {
        method: 'PATCH',
        headers: JSON_HEADERS,
        body: JSON.stringify(prefs),
      });
      if (!res.ok) throw new Error(await readErrorMessage(res, 'No se pudieron guardar las preferencias'));
      return res.json();
    };

    const changePassword = async (currentPassword: string, newPassword: string): Promise<void> => {
      const res = await authenticatedFetch(`${baseUrl}/profile/change-password`, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!res.ok) throw new Error(await readErrorMessage(res, 'No se pudo cambiar la contraseña'));
    };

    const getAdminUsers = async (): Promise<AdminUser[]> => {
      const res = await authenticatedFetch(`${baseUrl}/admin/users`);
      if (!res.ok) throw new Error(await readErrorMessage(res, 'No se pudieron cargar los usuarios'));
      return res.json();
    };

    const updateUserStatus = async (id: string, enabled: boolean): Promise<AdminUser> => {
      const res = await authenticatedFetch(`${baseUrl}/admin/users/${id}/status`, {
        method: 'PATCH',
        headers: JSON_HEADERS,
        body: JSON.stringify({ enabled }),
      });
      if (!res.ok) throw new Error(await readErrorMessage(res, 'No se pudo actualizar el usuario'));
      return res.json();
    };

    const deleteUser = async (id: string): Promise<void> => {
      const res = await authenticatedFetch(`${baseUrl}/admin/users/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(await readErrorMessage(res, 'No se pudo eliminar el usuario'));
    };

    const getAdminInvitations = async (): Promise<Invitation[]> => {
      const res = await authenticatedFetch(`${baseUrl}/admin/invitations`);
      if (!res.ok) throw new Error(await readErrorMessage(res, 'No se pudieron cargar las invitaciones'));
      return res.json();
    };

    const createInvitation = async (email: string): Promise<Invitation> => {
      const res = await authenticatedFetch(`${baseUrl}/admin/invitations`, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ email }),
      });
      if (!res.ok) throw new Error(await readErrorMessage(res, 'No se pudo crear la invitación'));
      return res.json();
    };

    const resendInvitation = async (id: string): Promise<Invitation> => {
      const res = await authenticatedFetch(`${baseUrl}/admin/invitations/${id}/resend`, { method: 'POST' });
      if (!res.ok) throw new Error(await readErrorMessage(res, 'No se pudo reenviar la invitación'));
      return res.json();
    };

    const deleteInvitation = async (id: string): Promise<void> => {
      const res = await authenticatedFetch(`${baseUrl}/admin/invitations/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(await readErrorMessage(res, 'No se pudo cancelar la invitación'));
    };

    return {
      getProfile,
      updateProfilePreferences,
      changePassword,
      getAdminUsers,
      updateUserStatus,
      deleteUser,
      getAdminInvitations,
      createInvitation,
      resendInvitation,
      deleteInvitation,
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

  // Sessions stored before roles existed have no role: resolve it once from the profile.
  useEffect(() => {
    if (!token || role) return;
    void api.getProfile().then((p) => {
      localStorage.setItem('role', p.role);
      setRole(p.role);
    }).catch((err) => console.error('Error loading profile:', err));
  }, [token, role, api]);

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
      role,
      expenseVersion,
      login,
      validateInvitation,
      acceptInvitation,
      logout,
      ...api,
    }),
    [accounts, tags, summary, isLoading, token, username, role, expenseVersion, login, validateInvitation, acceptInvitation, logout, api],
  );

  return <ApiContext.Provider value={value}>{children}</ApiContext.Provider>;
};
