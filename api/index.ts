import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';

// ── Supabase ──────────────────────────────────────────────────────────────────
const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_ANON_KEY!
);

// ── Helpers ───────────────────────────────────────────────────────────────────
function send(res: VercelResponse, status: number, data: unknown) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.status(status).json(data);
}

function err(res: VercelResponse, e: unknown) {
  console.error(e);
  send(res, 500, { message: (e as Error).message ?? 'Internal server error' });
}

const today = () => new Date().toISOString().split('T')[0];

// ── Main Handler ──────────────────────────────────────────────────────────────
export default async function handler(req: VercelRequest, res: VercelResponse) {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }

  // Parse path: strip leading /api
  const rawPath = (req.url ?? '/').replace(/^\/api/, '').replace(/\?.*$/, '') || '/';
  const method = req.method?.toUpperCase() ?? 'GET';

  // ── GET /bloggers ─────────────────────────────────────────────────────────
  if (rawPath === '/bloggers' && method === 'GET') {
    try {
      const { data, error } = await supabase
        .from('bloggers').select('*').order('updated_at', { ascending: false });
      if (error) return err(res, error);
      return send(res, 200, data);
    } catch (e) { return err(res, e); }
  }

  // ── POST /bloggers ────────────────────────────────────────────────────────
  if (rawPath === '/bloggers' && method === 'POST') {
    try {
      const { id, name, avatar, category, progress_total = 3 } = req.body ?? {};
      if (!id || !name) return send(res, 400, { message: 'id and name are required' });
      const { data, error } = await supabase.from('bloggers').insert([{
        id, name,
        avatar: avatar || `https://picsum.photos/seed/${id}/200`,
        category, status: 'waiting', progress_current: 0, progress_total,
      }]).select().single();
      if (error) return err(res, error);
      return send(res, 201, data);
    } catch (e) { return err(res, e); }
  }

  // ── PATCH /bloggers/:id ───────────────────────────────────────────────────
  const bloggerPatch = rawPath.match(/^\/bloggers\/([^/]+)$/);
  if (bloggerPatch && method === 'PATCH') {
    try {
      const { data, error } = await supabase.from('bloggers')
        .update({ ...req.body, updated_at: new Date().toISOString() })
        .eq('id', bloggerPatch[1]).select().single();
      if (error) return err(res, error);
      return send(res, 200, data);
    } catch (e) { return err(res, e); }
  }

  // ── DELETE /bloggers/:id ──────────────────────────────────────────────────
  if (bloggerPatch && method === 'DELETE') {
    try {
      const { error } = await supabase.from('bloggers').delete().eq('id', bloggerPatch[1]);
      if (error) return err(res, error);
      return send(res, 200, { success: true });
    } catch (e) { return err(res, e); }
  }

  // ── GET /accounts ─────────────────────────────────────────────────────────
  if (rawPath === '/accounts' && method === 'GET') {
    try {
      const { data, error } = await supabase
        .from('accounts').select('*').order('created_at', { ascending: true });
      if (error) return err(res, error);
      return send(res, 200, data);
    } catch (e) { return err(res, e); }
  }

  // ── POST /accounts ────────────────────────────────────────────────────────
  if (rawPath === '/accounts' && method === 'POST') {
    try {
      const { id, name, avatar } = req.body ?? {};
      if (!id || !name) return send(res, 400, { message: 'id and name are required' });
      const { count } = await supabase.from('accounts').select('*', { count: 'exact', head: true });
      if ((count ?? 0) >= 3) return send(res, 400, { message: '最多管理 3 个账号' });
      const { data, error } = await supabase.from('accounts').insert([{
        id, name,
        avatar: avatar || `https://picsum.photos/seed/${id}/200`,
        status: 'offline', tasks_done: 0, tasks_total: 20, is_current: false,
      }]).select().single();
      if (error) return err(res, error);
      return send(res, 201, data);
    } catch (e) { return err(res, e); }
  }

  // ── PATCH /accounts/:id/switch ────────────────────────────────────────────
  const accountSwitch = rawPath.match(/^\/accounts\/([^/]+)\/switch$/);
  if (accountSwitch && method === 'PATCH') {
    try {
      await supabase.from('accounts').update({ is_current: false }).neq('id', '___none___');
      const { data, error } = await supabase.from('accounts')
        .update({ is_current: true, status: 'online', updated_at: new Date().toISOString() })
        .eq('id', accountSwitch[1]).select().single();
      if (error) return err(res, error);
      return send(res, 200, data);
    } catch (e) { return err(res, e); }
  }

  // ── DELETE /accounts/:id ──────────────────────────────────────────────────
  const accountId = rawPath.match(/^\/accounts\/([^/]+)$/);
  if (accountId && method === 'DELETE') {
    try {
      const { error } = await supabase.from('accounts').delete().eq('id', accountId[1]);
      if (error) return err(res, error);
      return send(res, 200, { success: true });
    } catch (e) { return err(res, e); }
  }

  // ── GET /settings ─────────────────────────────────────────────────────────
  if (rawPath === '/settings' && method === 'GET') {
    try {
      let { data, error } = await supabase.from('settings').select('*').limit(1).single();
      if (error && error.code === 'PGRST116') {
        const ins = await supabase.from('settings').insert([{
          exclude_keywords: ['诈骗', '推广'], forbidden_words: '垃圾,虚假,刷屏',
          exclude_emojis: ['💩', '👎', '😡'], blacklist: [],
          max_post_age_days: 20, min_watch_seconds: 5, max_repeat_count: 10,
          auto_like_enabled: true, skip_liked: true,
        }]).select().single();
        data = ins.data; error = ins.error;
      }
      if (error) return err(res, error);
      return send(res, 200, data);
    } catch (e) { return err(res, e); }
  }

  // ── PATCH /settings ───────────────────────────────────────────────────────
  if (rawPath === '/settings' && method === 'PATCH') {
    try {
      const { data: existing } = await supabase.from('settings').select('id').limit(1).single();
      if (!existing) return send(res, 404, { message: 'Settings not found' });
      const { data, error } = await supabase.from('settings')
        .update({ ...req.body, updated_at: new Date().toISOString() })
        .eq('id', existing.id).select().single();
      if (error) return err(res, error);
      return send(res, 200, data);
    } catch (e) { return err(res, e); }
  }

  // ── GET /stats ────────────────────────────────────────────────────────────
  if (rawPath === '/stats' && method === 'GET') {
    try {
      const dateStr = today();
      let { data, error } = await supabase.from('daily_stats').select('*').eq('date', dateStr).single();
      if (error && error.code === 'PGRST116') {
        const ins = await supabase.from('daily_stats')
          .insert([{ date: dateStr, total_processed: 0, recordings_count: 0, active_accounts: 0 }])
          .select().single();
        data = ins.data; error = ins.error;
      }
      if (error) return err(res, error);
      return send(res, 200, data);
    } catch (e) { return err(res, e); }
  }

  // ── GET /stats/history ────────────────────────────────────────────────────
  if (rawPath === '/stats/history' && method === 'GET') {
    try {
      const { data, error } = await supabase.from('daily_stats')
        .select('*').order('date', { ascending: false }).limit(7);
      if (error) return err(res, error);
      return send(res, 200, data);
    } catch (e) { return err(res, e); }
  }

  // ── PATCH /stats ──────────────────────────────────────────────────────────
  if (rawPath === '/stats' && method === 'PATCH') {
    try {
      const { data, error } = await supabase.from('daily_stats')
        .update({ ...req.body, updated_at: new Date().toISOString() })
        .eq('date', today()).select().single();
      if (error) return err(res, error);
      return send(res, 200, data);
    } catch (e) { return err(res, e); }
  }

  // ── POST /automation/start ────────────────────────────────────────────────
  // 向 automation_commands 表写入 pending 指令，本地 Agent 轮询后执行
  if (rawPath === '/automation/start' && method === 'POST') {
    try {
      const { data, error } = await supabase
        .from('automation_commands')
        .insert([{ action: 'start', status: 'pending' }])
        .select()
        .single();
      if (error) return err(res, error);
      return send(res, 200, { success: true, message: '指令已发送，等待本地 Agent 执行', command_id: data.id });
    } catch (e) { return err(res, e); }
  }

  // ── POST /automation/stop ─────────────────────────────────────────────────
  if (rawPath === '/automation/stop' && method === 'POST') {
    try {
      const { data, error } = await supabase
        .from('automation_commands')
        .insert([{ action: 'stop', status: 'pending' }])
        .select()
        .single();
      if (error) return err(res, error);
      return send(res, 200, { success: true, message: '停止指令已发送', command_id: data.id });
    } catch (e) { return err(res, e); }
  }

  // ── GET /automation/status ────────────────────────────────────────────────
  if (rawPath === '/automation/status' && method === 'GET') {
    try {
      const { data } = await supabase
        .from('automation_commands')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(1);
      const latest = data?.[0] ?? null;
      const isRunning = latest?.status === 'running';
      return send(res, 200, { running: isRunning, latest });
    } catch (e) { return err(res, e); }
  }

  // ── GET /logs ─────────────────────────────────────────────────────────────
  if (rawPath === '/logs' && method === 'GET') {
    try {
      const { data, error } = await supabase
        .from('agent_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) return err(res, error);
      return send(res, 200, data);
    } catch (e) { return err(res, e); }
  }

  // ── GET /export/excel ─────────────────────────────────────────────────────
  if (rawPath === '/export/excel' && method === 'GET') {
    try {
      const { data: bloggers } = await supabase.from('bloggers').select('*');
      const { data: stats } = await supabase.from('daily_stats')
        .select('*').order('date', { ascending: false }).limit(30);
      const bom = '\uFEFF';
      const bloggerRows = (bloggers ?? []).map(b =>
        [b.id, b.name, b.category || '', b.status,
         `${b.progress_current}/${b.progress_total}`,
         b.last_active ? new Date(b.last_active).toLocaleString('zh-CN') : '—'
        ].join(',')
      ).join('\n');
      const statsRows = (stats ?? []).map(s =>
        [s.date, s.total_processed, s.recordings_count, s.active_accounts].join(',')
      ).join('\n');
      const csv = bom
        + 'ID,昵称,分类,状态,当日进度,最后活跃时间\n' + bloggerRows
        + '\n\n日期,今日处理,今日录屏,活跃账号\n' + statsRows;
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="export_${today()}.csv"`);
      return res.status(200).send(csv);
    } catch (e) { return err(res, e); }
  }

  // ── 404 ───────────────────────────────────────────────────────────────────
  return send(res, 404, { message: `Route not found: ${method} ${rawPath}` });
}
