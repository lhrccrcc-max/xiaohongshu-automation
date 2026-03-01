-- ============================================================
-- 只运行这个！不要重新运行原来的 schema
-- 新增 automation_commands 和 agent_logs 两张表
-- ============================================================

-- 指令通道表（网页 → Agent）
CREATE TABLE IF NOT EXISTS public.automation_commands (
  id           SERIAL PRIMARY KEY,
  action       TEXT        NOT NULL DEFAULT 'start',
  status       TEXT        NOT NULL DEFAULT 'pending',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

ALTER TABLE public.automation_commands ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_all" ON public.automation_commands;
CREATE POLICY "anon_all" ON public.automation_commands
  FOR ALL TO anon USING (true) WITH CHECK (true);

-- Agent 日志表（实时显示在网页首页）
CREATE TABLE IF NOT EXISTS public.agent_logs (
  id         SERIAL PRIMARY KEY,
  level      TEXT        NOT NULL DEFAULT 'info',
  message    TEXT        NOT NULL,
  blogger_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.agent_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_all" ON public.agent_logs;
CREATE POLICY "anon_all" ON public.agent_logs
  FOR ALL TO anon USING (true) WITH CHECK (true);

-- 开启 Realtime（网页日志面板实时推送）
ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_logs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.automation_commands;
ALTER PUBLICATION supabase_realtime ADD TABLE public.bloggers;
