-- ============================================================
-- Xiaohongshu Automation — Supabase Database Schema
-- Run this SQL in your Supabase project → SQL Editor
-- ============================================================

-- bloggers
CREATE TABLE IF NOT EXISTS public.bloggers (
  id               TEXT PRIMARY KEY,
  name             TEXT NOT NULL,
  avatar           TEXT,
  status           TEXT NOT NULL DEFAULT 'waiting'
                   CHECK (status IN ('online','offline','waiting','completed','recording')),
  category         TEXT,
  progress_current INTEGER NOT NULL DEFAULT 0,
  progress_total   INTEGER NOT NULL DEFAULT 3,
  last_active      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- accounts
CREATE TABLE IF NOT EXISTS public.accounts (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  avatar      TEXT,
  status      TEXT NOT NULL DEFAULT 'offline'
              CHECK (status IN ('online','offline')),
  tasks_done  INTEGER NOT NULL DEFAULT 0,
  tasks_total INTEGER NOT NULL DEFAULT 20,
  is_current  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- settings
CREATE TABLE IF NOT EXISTS public.settings (
  id                SERIAL PRIMARY KEY,
  exclude_keywords  TEXT[]  NOT NULL DEFAULT '{}',
  forbidden_words   TEXT    NOT NULL DEFAULT '',
  exclude_emojis    TEXT[]  NOT NULL DEFAULT '{}',
  blacklist         TEXT[]  NOT NULL DEFAULT '{}',
  max_post_age_days INTEGER NOT NULL DEFAULT 20,
  min_watch_seconds INTEGER NOT NULL DEFAULT 5,
  max_repeat_count  INTEGER NOT NULL DEFAULT 10,
  auto_like_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  skip_liked        BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- daily_stats
CREATE TABLE IF NOT EXISTS public.daily_stats (
  id               SERIAL PRIMARY KEY,
  date             DATE        NOT NULL UNIQUE DEFAULT CURRENT_DATE,
  total_processed  INTEGER     NOT NULL DEFAULT 0,
  recordings_count INTEGER     NOT NULL DEFAULT 0,
  active_accounts  INTEGER     NOT NULL DEFAULT 0,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Row Level Security (open access for anon — single-user admin tool)
ALTER TABLE public.bloggers    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_stats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "anon_all" ON public.bloggers    FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "anon_all" ON public.accounts    FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "anon_all" ON public.settings    FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "anon_all" ON public.daily_stats FOR ALL TO anon USING (true) WITH CHECK (true);

-- Seed: default settings
INSERT INTO public.settings (exclude_keywords, forbidden_words, exclude_emojis, max_post_age_days, min_watch_seconds, max_repeat_count, auto_like_enabled, skip_liked)
VALUES (ARRAY['诈骗','推广'], '垃圾,虚假,刷屏', ARRAY['💩','👎','😡'], 20, 5, 10, TRUE, TRUE)
ON CONFLICT DO NOTHING;

-- Seed: sample bloggers
INSERT INTO public.bloggers (id, name, avatar, status, category, progress_current, progress_total) VALUES
  ('9823712', '小李去旅行',   'https://picsum.photos/seed/travel/200',  'completed', '旅游', 3, 3),
  ('1102933', '上海吃货小队', 'https://picsum.photos/seed/food/200',    'recording', '美食', 1, 3),
  ('8827112', '每日穿搭指南', 'https://picsum.photos/seed/fashion/200', 'waiting',   '时尚', 0, 3),
  ('3341120', '数码开箱王',   'https://picsum.photos/seed/tech/200',    'recording', '科技', 2, 3),
  ('6652190', '萌物杂货铺',   'https://picsum.photos/seed/cute/200',    'completed', '家居', 3, 3)
ON CONFLICT (id) DO NOTHING;

-- Seed: sample accounts
INSERT INTO public.accounts (id, name, avatar, status, tasks_done, tasks_total, is_current) VALUES
  ('94820104', 'TravelWithMe', 'https://picsum.photos/seed/user1/200', 'online',  12, 20, TRUE),
  ('10293847', 'FoodieDaily',  'https://picsum.photos/seed/user2/200', 'offline',  0, 20, FALSE)
ON CONFLICT (id) DO NOTHING;

-- Seed: today stats
INSERT INTO public.daily_stats (date, total_processed, recordings_count, active_accounts)
VALUES (CURRENT_DATE, 42, 286, 2)
ON CONFLICT (date) DO NOTHING;
