/**
 * Supabase client configuration
 * Used by both frontend (via Vite env) and backend (via process.env)
 */
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// ─── Database Row Types ───────────────────────────────────────────────────────

export interface BloggerRow {
  id: string;
  name: string;
  avatar: string | null;
  status: 'waiting' | 'recording' | 'completed' | 'online' | 'offline';
  category: string | null;
  progress_current: number;
  progress_total: number;
  last_active: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccountRow {
  id: string;
  name: string;
  avatar: string | null;
  status: 'online' | 'offline';
  tasks_done: number;
  tasks_total: number;
  is_current: boolean;
  created_at: string;
  updated_at: string;
}

export interface SettingsRow {
  id: number;
  exclude_keywords: string[];
  forbidden_words: string;
  exclude_emojis: string[];
  blacklist: string[];
  max_post_age_days: number;
  min_watch_seconds: number;
  max_repeat_count: number;
  auto_like_enabled: boolean;
  skip_liked: boolean;
  updated_at: string;
}

export interface StatsRow {
  id: number;
  date: string;
  total_processed: number;
  recordings_count: number;
  active_accounts: number;
  updated_at: string;
}
