-- ============================================================
-- 在原有 Schema 基础上新增 automation_commands 表
-- 在 Supabase SQL Editor 中运行此文件
-- ============================================================

-- automation_commands：网页控制台 → Agent 的指令通道
CREATE TABLE IF NOT EXISTS public.automation_commands (
  id           SERIAL PRIMARY KEY,
  action       TEXT        NOT NULL DEFAULT 'start',   -- start | stop
  status       TEXT        NOT NULL DEFAULT 'pending', -- pending | running | done | cancelled
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

ALTER TABLE public.automation_commands ENABLE ROW LEVEL SECURITY;
CREATE POLICY "anon_all" ON public.automation_commands
  FOR ALL TO anon USING (true) WITH CHECK (true);

-- agent_logs：Agent 实时上报日志，网页控制台展示
CREATE TABLE IF NOT EXISTS public.agent_logs (
  id         SERIAL PRIMARY KEY,
  level      TEXT        NOT NULL DEFAULT 'info',  -- info | warn | error | success
  message    TEXT        NOT NULL,
  blogger_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.agent_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "anon_all" ON public.agent_logs
  FOR ALL TO anon USING (true) WITH CHECK (true);

-- 为日志表开启 Realtime（网页控制台实时推送）
ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_logs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.automation_commands;
ALTER PUBLICATION supabase_realtime ADD TABLE public.bloggers;
