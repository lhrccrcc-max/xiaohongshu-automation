/**
 * Frontend API client
 * All calls hit our Express backend at /api/*
 * The backend proxies to Supabase with server-side credentials
 */

const BASE = '/api';

async function request<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: 'Unknown error' }));
    throw new Error(err.message || `HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

// ─── Bloggers ─────────────────────────────────────────────────────────────────

export const fetchBloggers = () => request<any[]>('/bloggers');

export const createBlogger = (data: {
  id: string;
  name: string;
  avatar?: string;
  category?: string;
  progress_total?: number;
}) => request<any>('/bloggers', { method: 'POST', body: JSON.stringify(data) });

export const updateBlogger = (id: string, data: Partial<{
  name: string;
  avatar: string;
  status: string;
  category: string;
  progress_current: number;
  progress_total: number;
}>) => request<any>(`/bloggers/${id}`, { method: 'PATCH', body: JSON.stringify(data) });

export const deleteBlogger = (id: string) =>
  request<{ success: boolean }>(`/bloggers/${id}`, { method: 'DELETE' });

// ─── Accounts ─────────────────────────────────────────────────────────────────

export const fetchAccounts = () => request<any[]>('/accounts');

export const createAccount = (data: {
  id: string;
  name: string;
  avatar?: string;
}) => request<any>('/accounts', { method: 'POST', body: JSON.stringify(data) });

export const switchAccount = (id: string) =>
  request<any>(`/accounts/${id}/switch`, { method: 'PATCH' });

export const deleteAccount = (id: string) =>
  request<{ success: boolean }>(`/accounts/${id}`, { method: 'DELETE' });

// ─── Settings ─────────────────────────────────────────────────────────────────

export const fetchSettings = () => request<any>('/settings');

export const updateSettings = (data: Partial<{
  exclude_keywords: string[];
  forbidden_words: string;
  exclude_emojis: string[];
  blacklist: string[];
  max_post_age_days: number;
  min_watch_seconds: number;
  max_repeat_count: number;
  auto_like_enabled: boolean;
  skip_liked: boolean;
}>) => request<any>('/settings', { method: 'PATCH', body: JSON.stringify(data) });

// ─── Stats ────────────────────────────────────────────────────────────────────

export const fetchStats = () => request<any>('/stats');

export const fetchStatsHistory = () => request<any[]>('/stats/history');

// ─── Automation ───────────────────────────────────────────────────────────────

export const startAutomation = () =>
  request<{ success: boolean; message: string }>('/automation/start', { method: 'POST' });

export const stopAutomation = () =>
  request<{ success: boolean; message: string }>('/automation/stop', { method: 'POST' });

// ─── Export ───────────────────────────────────────────────────────────────────

export const exportData = () =>
  fetch(BASE + '/export/excel').then(res => {
    if (!res.ok) throw new Error('Export failed');
    return res.blob();
  });

// ─── Agent Logs & Status ──────────────────────────────────────────────────────
export const fetchLogs = () => request<any[]>('/logs');

export const fetchAutomationStatus = () => request<{ running: boolean; latest: any }>('/automation/status');
