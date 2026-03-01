/**
 * Xiaohongshu 任务自动化控制台
 * Full-stack app — all data from real API (no mock data)
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Home, ListTodo, BarChart3, UserCircle, Settings,
  ChevronRight, Play, Square, Plus, Search, Filter,
  CheckCircle2, Clock, Timer, Repeat, Heart,
  Calendar, X, Download, Info, Wifi, WifiOff,
  Loader2, Trash2, RefreshCw, AlertCircle,
} from 'lucide-react';
import { Blogger, Account, ViewType } from './types';
import * as api from './lib/api';

/* ── Shared UI ─────────────────────────────────────────────────────────── */

const Spinner = ({ size = 24 }: { size?: number }) => (
  <Loader2 size={size} className="animate-spin text-[#1152d4]" />
);

const ErrorBanner = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div className="flex items-center gap-3 bg-red-50 border border-red-100 rounded-xl p-4">
    <AlertCircle size={18} className="text-red-500 shrink-0" />
    <p className="text-sm text-red-700 flex-1">{message}</p>
    {onRetry && <button onClick={onRetry}><RefreshCw size={16} className="text-red-500" /></button>}
  </div>
);

const Toggle = ({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) => (
  <button
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${checked ? 'bg-[#1152d4]' : 'bg-slate-200'}`}
  >
    <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
  </button>
);

/* ── Bottom Nav ────────────────────────────────────────────────────────── */

const BottomNav = ({ currentView, setView }: { currentView: ViewType; setView: (v: ViewType) => void }) => (
  <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-6 py-2 pb-8 z-50 flex justify-between items-center max-w-md mx-auto">
    {[
      { id: 'home', icon: Home, label: '首页' },
      { id: 'tasks', icon: ListTodo, label: '任务' },
      { id: 'data', icon: BarChart3, label: '数据' },
      { id: 'account', icon: UserCircle, label: '账号' },
      { id: 'settings', icon: Settings, label: '设置' },
    ].map((item) => (
      <button
        key={item.id}
        onClick={() => setView(item.id as ViewType)}
        className={`flex flex-col items-center gap-1 transition-colors ${currentView === item.id ? 'text-[#1152d4]' : 'text-slate-400'}`}
      >
        <item.icon size={24} fill={currentView === item.id ? 'currentColor' : 'none'} />
        <span className="text-[10px] font-medium">{item.label}</span>
      </button>
    ))}
  </nav>
);

/* ── Header ────────────────────────────────────────────────────────────── */

const Header = ({ title, subtitle, showSettings = true }: { title: string; subtitle?: string; showSettings?: boolean }) => (
  <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-slate-100 pt-12 pb-4 px-6">
    <div className="flex items-center justify-between">
      <div>
        {subtitle && <h2 className="text-sm font-medium text-slate-500">{subtitle}</h2>}
        <h1 className="text-xl font-bold tracking-tight text-slate-900">{title}</h1>
      </div>
      {showSettings && (
        <button className="flex items-center justify-center w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 transition-colors">
          <Settings size={20} className="text-slate-600" />
        </button>
      )}
    </div>
  </header>
);

/* ── Data Mappers ──────────────────────────────────────────────────────── */

function mapBlogger(row: any): Blogger {
  return {
    id: row.id,
    name: row.name,
    avatar: row.avatar || `https://picsum.photos/seed/${row.id}/200`,
    status: row.status,
    category: row.category,
    time: row.last_active
      ? new Date(row.last_active).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
      : undefined,
    progress: { current: row.progress_current ?? 0, total: row.progress_total ?? 3 },
    lastActive: row.last_active,
  };
}

function mapAccount(row: any): Account {
  return {
    id: row.id,
    name: row.name,
    avatar: row.avatar || `https://picsum.photos/seed/${row.id}/200`,
    status: row.status,
    tasksDone: row.tasks_done ?? 0,
    tasksTotal: row.tasks_total ?? 20,
    isCurrent: row.is_current ?? false,
  };
}

/* ── HOME ──────────────────────────────────────────────────────────────── */

// 日志条目颜色映射
const logColor: Record<string, string> = {
  success: 'text-green-600',
  error:   'text-red-500',
  warn:    'text-amber-500',
  info:    'text-slate-600',
};
const logBg: Record<string, string> = {
  success: 'bg-green-50',
  error:   'bg-red-50',
  warn:    'bg-amber-50',
  info:    'bg-slate-50',
};
const logDot: Record<string, string> = {
  success: 'bg-green-500',
  error:   'bg-red-500',
  warn:    'bg-amber-400',
  info:    'bg-blue-400',
};

const HomeScreen = () => {
  const [bloggers, setBloggers]   = useState<Blogger[]>([]);
  const [stats, setStats]         = useState<any>(null);
  const [accounts, setAccounts]   = useState<Account[]>([]);
  const [logs, setLogs]           = useState<any[]>([]);
  const [agentRunning, setAgentRunning] = useState(false);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState('');
  const [sending, setSending]     = useState(false);
  const logsEndRef                = useRef<HTMLDivElement>(null);

  // 数据加载
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [b, s, a, st, lg] = await Promise.all([
        api.fetchBloggers(),
        api.fetchStats(),
        api.fetchAccounts(),
        api.fetchAutomationStatus(),
        api.fetchLogs(),
      ]);
      setBloggers(b.map(mapBlogger));
      setStats(s);
      setAccounts(a.map(mapAccount));
      setAgentRunning(st.running);
      setLogs(lg.slice(0, 30));
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // 每 5 秒轮询日志和状态（agentRunning 时加速到 3 秒）
  useEffect(() => {
    const interval = agentRunning ? 3000 : 5000;
    const id = setInterval(async () => {
      try {
        const [st, lg, b, s] = await Promise.all([
          api.fetchAutomationStatus(),
          api.fetchLogs(),
          api.fetchBloggers(),
          api.fetchStats(),
        ]);
        setAgentRunning(st.running);
        setLogs(lg.slice(0, 30));
        setBloggers(b.map(mapBlogger));
        setStats(s);
      } catch (_) {}
    }, interval);
    return () => clearInterval(id);
  }, [agentRunning]);

  // 新日志自动滚动到底部
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const handleStart = async () => {
    setSending(true);
    try {
      await api.startAutomation();
      setAgentRunning(true);
      // 立刻刷新日志
      setTimeout(() => load(), 1000);
    } catch (e: any) { setError(e.message); }
    finally { setSending(false); }
  };

  const handleStop = async () => {
    setSending(true);
    try {
      await api.stopAutomation();
      setAgentRunning(false);
    } catch (e: any) { setError(e.message); }
    finally { setSending(false); }
  };

  const active = accounts.filter(a => a.status === 'online').length;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="px-4 py-6 pb-36 space-y-6">
      {error && <ErrorBanner message={error} onRetry={load} />}

      {/* Agent 状态横幅 */}
      <div className={`flex items-center gap-3 rounded-xl px-4 py-3 border ${
        agentRunning
          ? 'bg-green-50 border-green-100'
          : 'bg-slate-50 border-slate-100'
      }`}>
        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${agentRunning ? 'bg-green-500 animate-pulse' : 'bg-slate-400'}`} />
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-semibold ${agentRunning ? 'text-green-700' : 'text-slate-600'}`}>
            {agentRunning ? 'Agent 运行中 — 正在操作手机' : 'Agent 待机中'}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">
            {agentRunning ? '点「停止」可中断当前任务' : '点「开始自动化」下发指令到本地 Agent'}
          </p>
        </div>
        <button onClick={load} className="text-slate-400 hover:text-slate-600 shrink-0">
          <RefreshCw size={16} />
        </button>
      </div>

      {/* 统计卡片 */}
      <section className="grid grid-cols-2 gap-4">
        <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-100 flex flex-col justify-between h-32">
          <div className="flex justify-between items-start">
            <div className="w-9 h-9 rounded-lg bg-[#1152d4]/10 flex items-center justify-center text-[#1152d4]"><UserCircle size={20} /></div>
            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
              active > 0 ? 'text-green-600 bg-green-50' : 'text-slate-400 bg-slate-100'
            }`}>{active > 0 ? '在线' : '离线'}</span>
          </div>
          <div>
            <p className="text-3xl font-bold text-slate-900">{loading ? '—' : active}<span className="text-base text-slate-400 font-medium">/{loading ? '—' : accounts.length}</span></p>
            <p className="text-xs text-slate-500 mt-0.5">活跃账号</p>
          </div>
        </div>
        <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-100 flex flex-col justify-between h-32">
          <div className="flex justify-between items-start">
            <div className="w-9 h-9 rounded-lg bg-[#1152d4]/10 flex items-center justify-center text-[#1152d4]"><BarChart3 size={20} /></div>
            <span className="text-[10px] font-medium text-[#1152d4] bg-[#1152d4]/10 px-2 py-0.5 rounded-full">今日</span>
          </div>
          <div>
            <p className="text-3xl font-bold text-slate-900">{loading ? '—' : (stats?.total_processed ?? 0)}</p>
            <p className="text-xs text-slate-500 mt-0.5">已处理帖子</p>
          </div>
        </div>
      </section>

      {/* 博主进度列表 */}
      <section>
        <div className="flex items-center justify-between mb-3 px-1">
          <h3 className="text-base font-bold text-slate-900">博主任务进度</h3>
          <button onClick={load} className="text-xs font-medium text-[#1152d4] flex items-center gap-1"><RefreshCw size={12} /> 刷新</button>
        </div>
        {loading ? <div className="flex justify-center py-8"><Spinner /></div> : (
          <div className="space-y-2">
            {bloggers.slice(0, 5).map(blogger => (
              <div key={blogger.id} className="bg-white rounded-xl p-3.5 shadow-sm border border-slate-100 flex items-center gap-3">
                <div className="relative shrink-0">
                  <img src={blogger.avatar} alt={blogger.name} className="w-10 h-10 rounded-full object-cover bg-slate-100" />
                  <div className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 border-2 border-white rounded-full flex items-center justify-center text-white ${
                    blogger.status === 'completed' ? 'bg-green-500' : blogger.status === 'recording' ? 'bg-[#1152d4]' : 'bg-amber-400'
                  }`}>
                    {blogger.status === 'completed'
                      ? <CheckCircle2 size={8} />
                      : blogger.status === 'recording'
                        ? <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
                        : <Clock size={8} />}
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-sm font-semibold text-slate-900 truncate">{blogger.name}</p>
                    <span className="text-xs font-bold text-slate-500 ml-2 shrink-0">{blogger.progress?.current}/{blogger.progress?.total}</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${blogger.status === 'completed' ? 'bg-green-500' : 'bg-[#1152d4]'}`}
                      style={{ width: `${((blogger.progress?.current||0)/(blogger.progress?.total||1))*100}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
            {bloggers.length === 0 && (
              <div className="text-center py-10 space-y-2">
                <p className="text-slate-400 text-sm">暂无博主，请前往「任务」页面添加</p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 实时日志面板 */}
      <section>
        <div className="flex items-center justify-between mb-3 px-1">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            实时日志
            {agentRunning && <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />}
          </h3>
          <span className="text-xs text-slate-400">最近 30 条</span>
        </div>
        <div className="bg-slate-900 rounded-xl overflow-hidden border border-slate-800">
          <div className="flex items-center gap-1.5 px-3 py-2 border-b border-slate-700/50">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
            <span className="w-2.5 h-2.5 rounded-full bg-yellow-500" />
            <span className="w-2.5 h-2.5 rounded-full bg-green-500" />
            <span className="ml-2 text-[10px] text-slate-500 font-mono">agent.log</span>
          </div>
          <div className="h-52 overflow-y-auto p-3 space-y-1.5 font-mono text-xs">
            {logs.length === 0 ? (
              <p className="text-slate-500 text-center py-4">
                {agentRunning ? '等待 Agent 输出日志...' : '启动 Agent 后日志将实时显示'}
              </p>
            ) : (
              [...logs].reverse().map((lg: any) => (
                <div key={lg.id} className="flex items-start gap-2">
                  <span className="text-slate-600 shrink-0 text-[10px] mt-0.5">
                    {new Date(lg.created_at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                  <span className={`shrink-0 uppercase text-[9px] font-bold px-1 rounded mt-0.5 ${
                    lg.level === 'success' ? 'bg-green-900 text-green-400' :
                    lg.level === 'error'   ? 'bg-red-900 text-red-400' :
                    lg.level === 'warn'    ? 'bg-yellow-900 text-yellow-400' :
                    'bg-blue-900 text-blue-400'
                  }`}>{lg.level}</span>
                  <span className={`${
                    lg.level === 'success' ? 'text-green-400' :
                    lg.level === 'error'   ? 'text-red-400' :
                    lg.level === 'warn'    ? 'text-yellow-400' :
                    'text-slate-300'
                  } break-all`}>{lg.message}</span>
                </div>
              ))
            )}
            <div ref={logsEndRef} />
          </div>
        </div>
      </section>

      {/* 底部按钮 */}
      <div className="fixed bottom-20 left-0 right-0 px-4 pointer-events-none z-30">
        <div className="max-w-md mx-auto pointer-events-auto">
          {agentRunning ? (
            <button
              onClick={handleStop}
              disabled={sending}
              className="w-full bg-red-500 hover:bg-red-600 disabled:opacity-60 text-white font-bold h-14 rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
            >
              {sending ? <Spinner size={20} /> : <Square size={18} fill="currentColor" />}
              <span>{sending ? '发送中...' : '停止自动化'}</span>
            </button>
          ) : (
            <button
              onClick={handleStart}
              disabled={sending}
              className="w-full bg-[#1152d4] hover:bg-[#1152d4]/90 disabled:opacity-60 text-white font-bold h-14 rounded-xl shadow-lg shadow-[#1152d4]/30 flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
            >
              {sending ? <Spinner size={20} /> : <Play size={20} fill="currentColor" />}
              <span>{sending ? '指令发送中...' : '开始自动化'}</span>
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
};

/* ── TASKS ─────────────────────────────────────────────────────────────── */

const TasksScreen = () => {
  const [bloggers, setBloggers] = useState<Blogger[]>([]);
  const [filtered, setFiltered] = useState<Blogger[]>([]);
  const [search, setSearch] = useState('');
  const [skipLiked, setSkipLiked] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState('');
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [b, s] = await Promise.all([api.fetchBloggers(), api.fetchSettings()]);
      const mapped = b.map(mapBlogger);
      setBloggers(mapped); setFiltered(mapped);
      setSkipLiked(s.skip_liked ?? true);
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const q = search.toLowerCase();
    setFiltered(bloggers.filter(b => b.name.toLowerCase().includes(q) || b.id.includes(q)));
  }, [search, bloggers]);

  const handleAdd = async () => {
    if (!newId || !newName) return;
    setAdding(true);
    try {
      await api.createBlogger({ id: newId, name: newName, category: newCat || undefined });
      setShowForm(false); setNewId(''); setNewName(''); setNewCat('');
      await load();
    } catch (e: any) { alert(e.message); }
    finally { setAdding(false); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确认删除该博主？')) return;
    try { await api.deleteBlogger(id); setBloggers(p => p.filter(b => b.id !== id)); }
    catch (e: any) { alert(e.message); }
  };

  const handleToggle = async (v: boolean) => {
    setSkipLiked(v);
    try { await api.updateSettings({ skip_liked: v }); }
    catch (e: any) { setSkipLiked(!v); }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="px-4 py-6 pb-32 space-y-6">
      {error && <ErrorBanner message={error} onRetry={load} />}
      <div className="relative flex items-center w-full h-12 rounded-xl bg-white border border-slate-100 shadow-sm px-4">
        <Search size={18} className="text-slate-400 mr-2" />
        <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="搜索博主昵称或ID..." className="flex-1 bg-transparent outline-none text-sm" />
        {search && <button onClick={() => setSearch('')}><X size={16} className="text-slate-400" /></button>}
      </div>

      <div className="bg-white rounded-xl border border-slate-100 p-4 shadow-sm flex items-center justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2"><Heart size={18} className="text-rose-500" fill="currentColor" /><p className="text-slate-900 text-sm font-bold">排除已点赞/收藏</p></div>
          <p className="text-slate-500 text-xs">跳过近期已互动的博主内容，避免重复</p>
        </div>
        <Toggle checked={skipLiked} onChange={handleToggle} />
      </div>

      <div className="flex justify-between items-end px-1">
        <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">监控列表 ({filtered.length})</h2>
        <div className="flex items-center gap-3">
          <button className="text-xs font-medium text-[#1152d4] flex items-center gap-1"><Filter size={14} /> 筛选</button>
          <button onClick={() => setShowForm(v => !v)} className="text-xs font-medium text-[#1152d4] flex items-center gap-1"><Plus size={14} /> 添加</button>
        </div>
      </div>

      <AnimatePresence>
        {showForm && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="bg-white rounded-xl border border-[#1152d4]/20 p-4 shadow-sm space-y-3">
              <p className="text-sm font-bold text-slate-800">➕ 添加新博主</p>
              <input value={newId} onChange={e => setNewId(e.target.value)} placeholder="博主 ID（必填）" className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-[#1152d4]" />
              <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="博主昵称（必填）" className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-[#1152d4]" />
              <input value={newCat} onChange={e => setNewCat(e.target.value)} placeholder="分类（可选，如：美食）" className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-[#1152d4]" />
              <div className="flex gap-2 pt-1">
                <button onClick={handleAdd} disabled={adding || !newId || !newName} className="flex-1 bg-[#1152d4] text-white py-2.5 rounded-lg text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-2">
                  {adding && <Spinner size={14} />}{adding ? '添加中...' : '确认添加'}
                </button>
                <button onClick={() => setShowForm(false)} className="px-4 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-600">取消</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {loading ? <div className="flex justify-center py-10"><Spinner /></div> : (
        <div className="bg-white rounded-xl border border-slate-100 overflow-hidden">
          {filtered.length === 0
            ? <p className="text-center text-slate-400 py-12 text-sm">暂无数据，点击「添加」开始</p>
            : filtered.map(blogger => (
              <div key={blogger.id} className="flex items-center gap-4 px-4 py-4 border-b border-slate-50 last:border-0 hover:bg-slate-50 transition-colors group">
                <div className="relative shrink-0">
                  <img src={blogger.avatar} alt={blogger.name} className="w-12 h-12 rounded-full object-cover ring-2 ring-white shadow-sm" />
                  <div className={`absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full border-2 border-white ${blogger.status === 'completed' ? 'bg-emerald-500' : blogger.status === 'recording' ? 'bg-[#1152d4]' : 'bg-amber-400'}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-center mb-1">
                    <p className="text-slate-900 text-base font-semibold truncate">{blogger.name}</p>
                    <span className="text-xs font-medium text-slate-400 ml-2 shrink-0">{blogger.time || '—'}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded ${blogger.status === 'completed' ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-[#1152d4]'}`}>
                      {blogger.status === 'completed' ? <CheckCircle2 size={12} /> : <BarChart3 size={12} />}
                      <span className="text-xs font-medium">进度: {blogger.progress?.current}/{blogger.progress?.total}</span>
                    </div>
                    <span className="text-xs text-slate-400 truncate">ID: {blogger.id} · {blogger.category || '未分类'}</span>
                  </div>
                </div>
                <button onClick={() => handleDelete(blogger.id)} className="opacity-0 group-hover:opacity-100 transition-opacity p-2 text-slate-300 hover:text-red-400 rounded-lg">
                  <Trash2 size={16} />
                </button>
              </div>
            ))
          }
        </div>
      )}
    </motion.div>
  );
};

/* ── DATA ──────────────────────────────────────────────────────────────── */

const DataScreen = () => {
  const [bloggers, setBloggers] = useState<Blogger[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [countdown, setCountdown] = useState({ h: '00', m: '00', s: '00' });

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [b, s] = await Promise.all([api.fetchBloggers(), api.fetchStats()]);
      setBloggers(b.map(mapBlogger)); setStats(s);
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const tick = () => {
      const bjNow = Date.now() + 8 * 3600000;
      const nextMid = Math.ceil(bjNow / 86400000) * 86400000;
      const diff = nextMid - bjNow;
      setCountdown({ h: String(Math.floor(diff / 3600000)).padStart(2, '0'), m: String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0'), s: String(Math.floor((diff % 60000) / 1000)).padStart(2, '0') });
    };
    tick(); const id = setInterval(tick, 1000); return () => clearInterval(id);
  }, []);

  const handleExport = async () => {
    setExporting(true);
    try {
      const blob = await api.exportData();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `xiaohongshu_export_${new Date().toISOString().split('T')[0]}.csv`; a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) { alert('导出失败：' + e.message); }
    finally { setExporting(false); }
  };

  return (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="px-4 py-6 pb-32 space-y-6">
      {error && <ErrorBanner message={error} onRetry={load} />}
      <div className="flex flex-col items-center gap-4 py-4">
        <div className="flex items-center gap-2 text-[#1152d4] font-medium bg-[#1152d4]/10 px-3 py-1 rounded-full text-xs uppercase tracking-wider">
          <Clock size={14} /> 下次重置
        </div>
        <div className="flex gap-3 justify-center">
          {[{ v: countdown.h, l: '时', p: false }, { v: countdown.m, l: '分', p: false }, { v: countdown.s, l: '秒', p: true }].map((t, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="flex flex-col items-center gap-1">
                <div className="w-14 h-14 flex items-center justify-center rounded-xl bg-white border border-slate-200 shadow-sm">
                  <p className={`text-xl font-bold font-mono ${t.p ? 'text-[#1152d4]' : 'text-slate-900'}`}>{t.v}</p>
                </div>
                <p className="text-slate-500 text-[10px] uppercase font-semibold tracking-wide">{t.l}</p>
              </div>
              {i < 2 && <span className="text-slate-300 font-bold text-xl">:</span>}
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {[{ icon: UserCircle, label: '博主总数', val: loading ? '—' : bloggers.length }, { icon: Play, label: '今日录屏', val: loading ? '—' : (stats?.recordings_count ?? 0) }].map(({ icon: Icon, label, val }) => (
          <div key={label} className="flex flex-col gap-1 rounded-xl p-4 bg-gradient-to-br from-[#1152d4]/5 to-transparent border border-[#1152d4]/10">
            <div className="w-8 h-8 bg-white rounded-lg shadow-sm text-[#1152d4] flex items-center justify-center mb-2"><Icon size={18} /></div>
            <p className="text-slate-500 text-xs font-medium uppercase tracking-wide">{label}</p>
            <p className="text-slate-900 text-2xl font-bold">{val}</p>
          </div>
        ))}
      </div>

      <section>
        <div className="flex items-center justify-between py-2 mb-2">
          <h3 className="text-slate-900 text-lg font-bold">博主进度</h3>
          <span className="text-xs text-slate-400 font-medium">每日限制: 3</span>
        </div>
        {loading ? <div className="flex justify-center py-8"><Spinner /></div> : (
          <div className="space-y-3">
            {bloggers.map(blogger => (
              <div key={blogger.id} className="bg-white rounded-xl p-4 border border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <img src={blogger.avatar} alt={blogger.name} className="w-10 h-10 rounded-full object-cover" />
                      {blogger.status === 'completed' && <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 border-2 border-white rounded-full" />}
                    </div>
                    <div>
                      <p className="text-slate-900 font-semibold text-sm">{blogger.name}</p>
                      <p className={`text-xs font-medium flex items-center gap-1 ${blogger.status === 'completed' ? 'text-green-600' : blogger.status === 'recording' ? 'text-[#1152d4]' : 'text-slate-400'}`}>
                        {blogger.status === 'completed' ? <CheckCircle2 size={12} /> : <Clock size={12} className={blogger.status === 'recording' ? 'animate-pulse' : ''} />}
                        {blogger.status === 'completed' ? '已完成' : blogger.status === 'recording' ? '录制中...' : '等待中'}
                      </p>
                    </div>
                  </div>
                  <span className="text-slate-900 text-sm font-bold">{blogger.progress?.current}/{blogger.progress?.total}</span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-500 ${blogger.status === 'completed' ? 'bg-green-500' : 'bg-[#1152d4]'}`} style={{ width: `${((blogger.progress?.current || 0) / (blogger.progress?.total || 1)) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="fixed bottom-24 left-0 right-0 p-4 pointer-events-none">
        <div className="max-w-md mx-auto pointer-events-auto">
          <button onClick={handleExport} disabled={exporting} className="w-full flex items-center justify-center gap-2 bg-[#1152d4] hover:bg-blue-700 disabled:opacity-70 text-white rounded-xl py-3.5 shadow-lg shadow-blue-500/20 transition-all">
            {exporting ? <Spinner size={20} /> : <Download size={20} />}
            <span className="text-base font-bold tracking-wide">{exporting ? '导出中...' : '导出 Excel 表格'}</span>
          </button>
        </div>
      </div>
    </motion.div>
  );
};

/* ── ACCOUNT ───────────────────────────────────────────────────────────── */

const AccountScreen = () => {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [newId, setNewId] = useState('');
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [switching, setSwitching] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setAccounts((await api.fetchAccounts()).map(mapAccount)); }
    catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSwitch = async (id: string) => {
    setSwitching(id);
    try { await api.switchAccount(id); await load(); }
    finally { setSwitching(null); }
  };

  const handleAdd = async () => {
    if (!newId || !newName) return;
    setAdding(true);
    try { await api.createAccount({ id: newId, name: newName }); setShowForm(false); setNewId(''); setNewName(''); await load(); }
    catch (e: any) { alert(e.message); }
    finally { setAdding(false); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确认移除该账号？')) return;
    try { await api.deleteAccount(id); await load(); }
    catch (e: any) { alert(e.message); }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="px-4 py-6 pb-32 space-y-6">
      {error && <ErrorBanner message={error} onRetry={load} />}
      <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 flex items-start gap-3">
        <Info size={20} className="text-[#1152d4] mt-0.5 shrink-0" />
        <div>
          <p className="text-sm text-slate-700 font-medium">关于多账号管理</p>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">您可以同时管理最多 3 个小红书账号。任务自动化将在每日北京时间 00:00 重置。</p>
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider px-1">当前管理账号 ({loading ? '—' : accounts.length}/3)</h2>
        {loading ? <div className="flex justify-center py-8"><Spinner /></div> : (
          <>
            {accounts.map(account => (
              <div key={account.id} className={`relative bg-white rounded-2xl p-4 shadow-sm border-2 transition-all duration-200 ${account.isCurrent ? 'border-[#1152d4]' : 'border-slate-100'}`}>
                {account.isCurrent && <div className="absolute top-0 right-0 bg-[#1152d4] text-white text-[10px] font-bold px-3 py-1 rounded-bl-xl rounded-tr-lg">当前使用</div>}
                <div className="flex items-center gap-4">
                  <div className="relative">
                    <div className={`h-16 w-16 rounded-full bg-slate-100 overflow-hidden ${account.isCurrent ? 'ring-2 ring-offset-2 ring-[#1152d4]' : ''}`}>
                      <img src={account.avatar} alt={account.name} className={`h-full w-full object-cover ${account.status === 'offline' ? 'grayscale opacity-70' : ''}`} />
                    </div>
                    <div className={`absolute bottom-0 right-0 h-4 w-4 border-2 border-white rounded-full ${account.status === 'online' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-bold text-slate-900 truncate">{account.name}</h3>
                    <p className="text-xs text-slate-500 font-medium mb-2">ID: {account.id}</p>
                    <div className="flex items-center gap-2">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium border ${account.status === 'online' ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-slate-50 text-slate-500 border-slate-200'}`}>
                        {account.status === 'online' ? <Wifi size={12} className="mr-1" /> : <WifiOff size={12} className="mr-1" />}
                        {account.status === 'online' ? '在线' : '离线'}
                      </span>
                      <span className="text-[10px] text-slate-400">• 今日任务: {account.tasksDone}/{account.tasksTotal}</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-center gap-2">
                    {account.isCurrent
                      ? <CheckCircle2 size={28} className="text-[#1152d4]" />
                      : <button onClick={() => handleSwitch(account.id)} disabled={switching === account.id} className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50 active:scale-95 transition-all">
                          {switching === account.id ? <Spinner size={14} /> : '切换'}
                        </button>
                    }
                    <button onClick={() => handleDelete(account.id)} className="p-1 text-slate-300 hover:text-red-400 transition-colors"><Trash2 size={14} /></button>
                  </div>
                </div>
              </div>
            ))}

            {accounts.length < 3 && (
              showForm ? (
                <div className="bg-white rounded-2xl border-2 border-[#1152d4]/20 p-4 shadow-sm space-y-3">
                  <p className="text-sm font-bold text-slate-800">添加新账号</p>
                  <input value={newId} onChange={e => setNewId(e.target.value)} placeholder="账号 ID（必填）" className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-[#1152d4]" />
                  <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="账号昵称（必填）" className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-[#1152d4]" />
                  <div className="flex gap-2">
                    <button onClick={handleAdd} disabled={adding || !newId || !newName} className="flex-1 bg-[#1152d4] text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50">
                      {adding ? '添加中...' : '确认绑定'}
                    </button>
                    <button onClick={() => setShowForm(false)} className="px-4 border border-slate-200 rounded-xl text-sm text-slate-600">取消</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setShowForm(true)} className="w-full group flex flex-col items-center justify-center gap-3 bg-white rounded-2xl p-6 border-2 border-dashed border-slate-300 hover:border-[#1152d4]/50 hover:bg-slate-50 transition-all duration-200">
                  <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center group-hover:bg-blue-50 transition-colors"><Plus size={24} className="text-slate-400 group-hover:text-[#1152d4]" /></div>
                  <div className="text-center">
                    <p className="text-sm font-medium text-slate-900">添加新账号</p>
                    <p className="text-xs text-slate-500 mt-1">绑定第 {accounts.length + 1} 个小红书账号</p>
                  </div>
                </button>
              )
            )}
          </>
        )}
      </div>
    </motion.div>
  );
};

/* ── SETTINGS ──────────────────────────────────────────────────────────── */

const SettingsScreen = () => {
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [newKw, setNewKw] = useState('');
  const [blackInput, setBlackInput] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setSettings(await api.fetchSettings()); }
    catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const save = async (updates: any) => {
    setSaving(true);
    try { const updated = await api.updateSettings(updates); setSettings(updated); }
    catch (e: any) { alert('保存失败: ' + e.message); }
    finally { setSaving(false); }
  };

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (error) return <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>;
  if (!settings) return null;

  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="px-4 py-6 pb-32 space-y-8">
      {saving && <div className="flex items-center gap-2 text-xs text-[#1152d4] bg-[#1152d4]/5 px-3 py-2 rounded-lg"><Spinner size={14} /> 保存中...</div>}

      <section className="space-y-6">
        <h2 className="text-lg font-bold text-slate-900">内容过滤</h2>

        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-100">
          <label className="block text-sm font-semibold text-slate-700 mb-3">排除关键词</label>
          <div className="flex flex-wrap gap-2 mb-3">
            {(settings.exclude_keywords || []).map((tag: string) => (
              <span key={tag} className="inline-flex items-center gap-1 bg-red-50 text-red-700 text-xs font-medium px-2.5 py-1 rounded-full border border-red-100">
                {tag}
                <button onClick={() => save({ exclude_keywords: settings.exclude_keywords.filter((k: string) => k !== tag) })}><X size={14} className="cursor-pointer hover:text-red-900" /></button>
              </span>
            ))}
          </div>
          <div className="relative">
            <input type="text" value={newKw} onChange={e => setNewKw(e.target.value)} onKeyDown={e => e.key === 'Enter' && newKw.trim() && (save({ exclude_keywords: [...(settings.exclude_keywords || []), newKw.trim()] }), setNewKw(''))} placeholder="添加关键词..." className="w-full pl-3 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-[#1152d4] outline-none" />
            <button onClick={() => { if (newKw.trim()) { save({ exclude_keywords: [...(settings.exclude_keywords || []), newKw.trim()] }); setNewKw(''); } }}><Plus size={20} className="absolute right-2 top-1/2 -translate-y-1/2 text-[#1152d4] cursor-pointer" /></button>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-100 space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2">违禁词</label>
            <textarea rows={2} value={settings.forbidden_words || ''} onChange={e => setSettings((s: any) => ({ ...s, forbidden_words: e.target.value }))} onBlur={() => save({ forbidden_words: settings.forbidden_words })} placeholder="输入词语，用逗号分隔（如：垃圾，虚假，刷屏）" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-[#1152d4] outline-none resize-none" />
          </div>
          <div className="border-t border-slate-100 pt-4">
            <label className="block text-sm font-semibold text-slate-700 mb-2">排除表情</label>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {(settings.exclude_emojis || []).map((emoji: string) => (
                <div key={emoji} className="flex items-center justify-center w-10 h-10 bg-slate-50 rounded-lg text-xl border border-slate-200 shrink-0">{emoji}</div>
              ))}
              <div className="flex items-center justify-center w-10 h-10 bg-slate-50 rounded-lg border border-dashed border-slate-200 text-slate-400 shrink-0 cursor-pointer hover:text-[#1152d4]"><Plus size={20} /></div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-100">
          <div className="flex justify-between items-start mb-3">
            <label className="block text-sm font-semibold text-slate-700">博主黑名单</label>
            <span className="bg-slate-100 text-slate-500 text-[10px] px-2 py-0.5 rounded-full font-bold">已屏蔽 {(settings.blacklist || []).length} 人</span>
          </div>
          <div className="relative">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="text" value={blackInput} onChange={e => setBlackInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && blackInput.trim() && (save({ blacklist: [...(settings.blacklist || []), blackInput.trim()] }), setBlackInput(''))} placeholder="输入博主 ID 加入黑名单..." className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-[#1152d4] outline-none" />
          </div>
          {(settings.blacklist || []).length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {settings.blacklist.map((id: string) => (
                <span key={id} className="inline-flex items-center gap-1 bg-slate-100 text-slate-600 text-xs px-2.5 py-1 rounded-full">
                  {id}<button onClick={() => save({ blacklist: settings.blacklist.filter((b: string) => b !== id) })}><X size={12} className="cursor-pointer hover:text-red-500" /></button>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="space-y-6">
        <h2 className="text-lg font-bold text-slate-900">自动化逻辑</h2>
        <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden divide-y divide-slate-100">
          {[
            { icon: Calendar, color: 'bg-blue-50 text-[#1152d4]', label: '发布日期', sub: '过滤掉旧内容', key: 'max_post_age_days', unit: '天', step: 5, min: 1 },
            { icon: Timer, color: 'bg-purple-50 text-purple-600', label: '最小观看时长', sub: '确保有效互动', key: 'min_watch_seconds', unit: '秒+', step: 1, min: 1 },
            { icon: Repeat, color: 'bg-orange-50 text-orange-600', label: '重复次数', sub: '每会话最大重复数', key: 'max_repeat_count', unit: '次', step: 1, min: 1 },
          ].map(({ icon: Icon, color, label, sub, key, unit, step, min }) => (
            <div key={key} className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-full ${color} flex items-center justify-center`}><Icon size={20} /></div>
                <div><p className="text-sm font-semibold text-slate-800">{label}</p><p className="text-xs text-slate-500">{sub}</p></div>
              </div>
              <div className="flex items-center gap-2 bg-slate-100 rounded-lg p-1">
                <button onClick={() => save({ [key]: Math.max(min, settings[key] - step) })} className="w-6 h-6 flex items-center justify-center bg-white rounded shadow-sm text-slate-600 hover:text-[#1152d4]"><span className="text-lg font-bold">-</span></button>
                <span className="text-sm font-bold text-slate-900 w-14 text-center">{key === 'max_post_age_days' ? `< ${settings[key]}` : settings[key]}{unit}</span>
                <button onClick={() => save({ [key]: settings[key] + step })} className="w-6 h-6 flex items-center justify-center bg-white rounded shadow-sm text-slate-600 hover:text-[#1152d4]"><span className="text-lg font-bold">+</span></button>
              </div>
            </div>
          ))}
          <div className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-pink-50 text-pink-600 flex items-center justify-center"><Heart size={20} /></div>
              <div><p className="text-sm font-semibold text-slate-800">自动点赞/收藏</p><p className="text-xs text-slate-500">第10次循环触发</p></div>
            </div>
            <Toggle checked={settings.auto_like_enabled ?? true} onChange={v => save({ auto_like_enabled: v })} />
          </div>
        </div>
      </section>
    </motion.div>
  );
};

/* ── Root ──────────────────────────────────────────────────────────────── */

export default function App() {
  const [view, setView] = useState<ViewType>('home');
  const titles: Record<ViewType, string> = {
    home: '任务自动化控制台', tasks: '博主列表管理',
    data: '数据统计与导出', account: '账号管理', settings: '过滤与规则设置',
  };

  return (
    <div className="min-h-screen bg-[#f6f6f8] max-w-md mx-auto relative shadow-2xl overflow-x-hidden">
      <Header title={titles[view]} subtitle={view === 'home' ? '欢迎使用，管理员' : undefined} showSettings={view === 'home'} />
      <main className="flex-1">
        <AnimatePresence mode="wait">
          {view === 'home' && <HomeScreen key="home" />}
          {view === 'tasks' && <TasksScreen key="tasks" />}
          {view === 'data' && <DataScreen key="data" />}
          {view === 'account' && <AccountScreen key="account" />}
          {view === 'settings' && <SettingsScreen key="settings" />}
        </AnimatePresence>
      </main>
      <BottomNav currentView={view} setView={setView} />
    </div>
  );
}
