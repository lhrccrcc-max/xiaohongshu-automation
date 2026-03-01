/**
 * Express Backend Server
 * Connects to Supabase and exposes REST API for the frontend
 */

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3001;

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// Serve static files in production (Vercel handles this differently)
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../dist')));
}

// ─── Supabase Client ─────────────────────────────────────────────────────────
const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_ANON_KEY!;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_ANON_KEY in environment variables');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

// ─── Helper ───────────────────────────────────────────────────────────────────
function handleError(res: express.Response, error: any) {
  console.error('[API Error]', error);
  res.status(500).json({ message: error.message || 'Internal server error' });
}

const today = () => new Date().toISOString().split('T')[0];

// ─── BLOGGERS ─────────────────────────────────────────────────────────────────

// GET /api/bloggers - list all bloggers
app.get('/api/bloggers', async (_req, res) => {
  const { data, error } = await supabase
    .from('bloggers')
    .select('*')
    .order('updated_at', { ascending: false });

  if (error) return handleError(res, error);
  res.json(data);
});

// POST /api/bloggers - add a blogger
app.post('/api/bloggers', async (req, res) => {
  const { id, name, avatar, category, progress_total = 3 } = req.body;

  if (!id || !name) {
    return res.status(400).json({ message: 'id and name are required' });
  }

  const { data, error } = await supabase
    .from('bloggers')
    .insert([{
      id,
      name,
      avatar: avatar || `https://picsum.photos/seed/${id}/200`,
      category,
      status: 'waiting',
      progress_current: 0,
      progress_total,
    }])
    .select()
    .single();

  if (error) return handleError(res, error);
  res.status(201).json(data);
});

// PATCH /api/bloggers/:id - update a blogger
app.patch('/api/bloggers/:id', async (req, res) => {
  const { id } = req.params;
  const updates = { ...req.body, updated_at: new Date().toISOString() };

  const { data, error } = await supabase
    .from('bloggers')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) return handleError(res, error);
  res.json(data);
});

// DELETE /api/bloggers/:id - remove a blogger
app.delete('/api/bloggers/:id', async (req, res) => {
  const { id } = req.params;

  const { error } = await supabase.from('bloggers').delete().eq('id', id);
  if (error) return handleError(res, error);
  res.json({ success: true });
});

// ─── ACCOUNTS ─────────────────────────────────────────────────────────────────

// GET /api/accounts - list all accounts
app.get('/api/accounts', async (_req, res) => {
  const { data, error } = await supabase
    .from('accounts')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) return handleError(res, error);
  res.json(data);
});

// POST /api/accounts - add account
app.post('/api/accounts', async (req, res) => {
  const { id, name, avatar } = req.body;

  if (!id || !name) {
    return res.status(400).json({ message: 'id and name are required' });
  }

  // Check max 3 accounts
  const { count } = await supabase
    .from('accounts')
    .select('*', { count: 'exact', head: true });

  if ((count ?? 0) >= 3) {
    return res.status(400).json({ message: '最多管理 3 个账号' });
  }

  const { data, error } = await supabase
    .from('accounts')
    .insert([{
      id,
      name,
      avatar: avatar || `https://picsum.photos/seed/${id}/200`,
      status: 'offline',
      tasks_done: 0,
      tasks_total: 20,
      is_current: false,
    }])
    .select()
    .single();

  if (error) return handleError(res, error);
  res.status(201).json(data);
});

// PATCH /api/accounts/:id/switch - set as current account
app.patch('/api/accounts/:id/switch', async (req, res) => {
  const { id } = req.params;

  // Remove is_current from all
  const { error: clearError } = await supabase
    .from('accounts')
    .update({ is_current: false })
    .neq('id', '___none___');

  if (clearError) return handleError(res, clearError);

  // Set new current
  const { data, error } = await supabase
    .from('accounts')
    .update({ is_current: true, status: 'online', updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();

  if (error) return handleError(res, error);
  res.json(data);
});

// DELETE /api/accounts/:id
app.delete('/api/accounts/:id', async (req, res) => {
  const { id } = req.params;
  const { error } = await supabase.from('accounts').delete().eq('id', id);
  if (error) return handleError(res, error);
  res.json({ success: true });
});

// ─── SETTINGS ─────────────────────────────────────────────────────────────────

// GET /api/settings
app.get('/api/settings', async (_req, res) => {
  const { data, error } = await supabase
    .from('settings')
    .select('*')
    .limit(1)
    .single();

  if (error && error.code === 'PGRST116') {
    // No settings row yet - create default
    const { data: newData, error: insertError } = await supabase
      .from('settings')
      .insert([{
        exclude_keywords: ['诈骗', '推广'],
        forbidden_words: '垃圾,虚假,刷屏',
        exclude_emojis: ['💩', '👎', '😡'],
        blacklist: [],
        max_post_age_days: 20,
        min_watch_seconds: 5,
        max_repeat_count: 10,
        auto_like_enabled: true,
        skip_liked: true,
      }])
      .select()
      .single();

    if (insertError) return handleError(res, insertError);
    return res.json(newData);
  }

  if (error) return handleError(res, error);
  res.json(data);
});

// PATCH /api/settings
app.patch('/api/settings', async (req, res) => {
  const { data: existing } = await supabase
    .from('settings')
    .select('id')
    .limit(1)
    .single();

  if (!existing) {
    return res.status(404).json({ message: 'Settings not found' });
  }

  const { data, error } = await supabase
    .from('settings')
    .update({ ...req.body, updated_at: new Date().toISOString() })
    .eq('id', existing.id)
    .select()
    .single();

  if (error) return handleError(res, error);
  res.json(data);
});

// ─── STATS ────────────────────────────────────────────────────────────────────

// GET /api/stats - today's stats
app.get('/api/stats', async (_req, res) => {
  const dateStr = today();

  let { data, error } = await supabase
    .from('daily_stats')
    .select('*')
    .eq('date', dateStr)
    .single();

  if (error && error.code === 'PGRST116') {
    // Create today's stats row
    const { data: newData, error: insertError } = await supabase
      .from('daily_stats')
      .insert([{ date: dateStr, total_processed: 0, recordings_count: 0, active_accounts: 0 }])
      .select()
      .single();

    if (insertError) return handleError(res, insertError);
    return res.json(newData);
  }

  if (error) return handleError(res, error);
  res.json(data);
});

// GET /api/stats/history - last 7 days
app.get('/api/stats/history', async (_req, res) => {
  const { data, error } = await supabase
    .from('daily_stats')
    .select('*')
    .order('date', { ascending: false })
    .limit(7);

  if (error) return handleError(res, error);
  res.json(data);
});

// PATCH /api/stats - update today's stats
app.patch('/api/stats', async (req, res) => {
  const dateStr = today();

  const { data, error } = await supabase
    .from('daily_stats')
    .update({ ...req.body, updated_at: new Date().toISOString() })
    .eq('date', dateStr)
    .select()
    .single();

  if (error) return handleError(res, error);
  res.json(data);
});

// ─── AUTOMATION ───────────────────────────────────────────────────────────────

// POST /api/automation/start
app.post('/api/automation/start', async (_req, res) => {
  const now = new Date().toISOString();
  const dateStr = today();

  // Set waiting bloggers to recording
  await supabase
    .from('bloggers')
    .update({ status: 'recording', last_active: now, updated_at: now })
    .eq('status', 'waiting');

  // Count online accounts
  const { count: onlineCount } = await supabase
    .from('accounts')
    .select('*', { count: 'exact', head: true })
    .eq('status', 'online');

  // Upsert today's stats
  await supabase
    .from('daily_stats')
    .upsert(
      {
        date: dateStr,
        active_accounts: onlineCount ?? 0,
        total_processed: 1,
        updated_at: now
      },
      { onConflict: 'date', ignoreDuplicates: false }
    );

  res.json({ success: true, message: '自动化任务已启动' });
});

// POST /api/automation/stop
app.post('/api/automation/stop', async (_req, res) => {
  const now = new Date().toISOString();

  // Set recording bloggers back to waiting
  await supabase
    .from('bloggers')
    .update({ status: 'waiting', updated_at: now })
    .eq('status', 'recording');

  res.json({ success: true, message: '自动化任务已停止' });
});

// ─── EXPORT ───────────────────────────────────────────────────────────────────

// GET /api/export/excel - export bloggers as CSV (Excel-compatible)
app.get('/api/export/excel', async (_req, res) => {
  const { data: bloggers } = await supabase.from('bloggers').select('*');
  const { data: stats } = await supabase
    .from('daily_stats')
    .select('*')
    .order('date', { ascending: false })
    .limit(30);

  const bom = '\uFEFF';

  // Bloggers CSV
  const bloggerHeaders = 'ID,昵称,分类,状态,当日进度,最后活跃时间\n';
  const bloggerRows = (bloggers || [])
    .map(b =>
      [
        b.id,
        b.name,
        b.category || '',
        b.status,
        `${b.progress_current}/${b.progress_total}`,
        b.last_active ? new Date(b.last_active).toLocaleString('zh-CN') : '—',
      ].join(',')
    )
    .join('\n');

  // Stats CSV
  const statsHeaders = '\n\n日期,今日处理,今日录屏,活跃账号\n';
  const statsRows = (stats || [])
    .map(s => [s.date, s.total_processed, s.recordings_count, s.active_accounts].join(','))
    .join('\n');

  const csv = bom + bloggerHeaders + bloggerRows + statsHeaders + statsRows;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="xiaohongshu_export_${today()}.csv"`
  );
  res.send(csv);
});

// ─── SPA Fallback (production) ────────────────────────────────────────────────
if (process.env.NODE_ENV === 'production') {
  app.get('*', (_req, res) => {
    res.sendFile(path.join(__dirname, '../dist/index.html'));
  });
}

// ─── Start Server ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`✅ API server running on http://localhost:${PORT}`);
  console.log(`   Supabase URL: ${supabaseUrl}`);
});

export default app;
