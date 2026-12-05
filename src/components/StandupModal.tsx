import { useEffect, useState } from 'react';
import { X, Cpu, Check, Copy, GitBranch, RefreshCw, Send } from 'lucide-react';
import { useSynapse } from '../lib/store';
import { callAi } from '../lib/ai';
import { SOURCE_LABELS } from '../lib/providers';
import { MiniMarkdown } from './WorkspaceEditor';
import DailyChecklist from './DailyChecklist';

export default function StandupModal() {
  const {
    showStandupModal,
    setStandupModal,
    standup,
    standupSource,
    generateGitStandup,
    dispatchDailyReportToTelegramAction,
    setTelegramModal,
    setStandup,
    saveStandupSession,
    createDeterministicStandupDraft,
    tasks,
    habits,
  } = useSynapse();
  const [copied, setCopied] = useState(false);
  const [draftText, setDraftText] = useState(standup ?? '');
  const [loadingGit, setLoadingGit] = useState(false);
  const [sendingTelegram, setSendingTelegram] = useState(false);
  const [telegramStatus, setTelegramStatus] = useState<string | null>(null);
  // The editor must follow the persisted legacy standup when an external routine updates it.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setDraftText(standup ?? ''), [standup]);

  if (!showStandupModal || !standup) return null;

  const smoothDraft = async () => {
    if (!window.confirm('Silliqlash uchun draftdagi commit xabarlari va task nomlari AI provayderiga yuborilishi mumkin. Davom etilsinmi?')) return;
    try {
      const result = await callAi(draftText, 'Standup matnini qisqa, aniq o‘zbekcha formatda silliqlang. Faktlarni o‘zgartirmang.', undefined);
      setDraftText(result.text);
      setStandup(result.text, result.source);
    } catch { /* deterministic draft remains available */ }
  };

  const saveDraft = async () => {
    const content = draftText.trim();
    if (!content) return;
    setStandup(content, 'fallback');
    const today = new Date().toISOString().slice(0, 10);
    const done = tasks.filter((task) => task.status === 'completed').map((task) => task.id);
    const planned = tasks.filter((task) => task.status === 'active' || task.status === 'in_review').map((task) => task.id);
    const blockers = tasks.filter((task) => task.status === 'blocker' || task.priority === 'P0 Blocker').map((task) => task.id);
    const checklistDone = habits.filter((habit) => habit.history?.[today]).length;
    await saveStandupSession({ id: `standup-${today}-${Date.now()}`, kind: 'custom', date: today, status: 'saved', tasks_done: done, tasks_planned: planned, blockers, notes: content, source: 'text', checklist_done: checklistDone, checklist_total: habits.length, checklist_streak: Math.max(0, ...habits.map((habit) => habit.streak || 0)), created_at: new Date().toISOString() });
  };

  function copyMarkdown() {
    navigator.clipboard?.writeText(standup ?? '').catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleRefreshWithGit() {
    setLoadingGit(true);
    try {
      await generateGitStandup();
    } finally {
      setLoadingGit(false);
    }
  }

  async function handleSendToTelegram() {
    if (!standup) return;
    setSendingTelegram(true);
    setTelegramStatus(null);
    try {
      const count = await dispatchDailyReportToTelegramAction(standup);
      if (count > 0) {
        setTelegramStatus('Yuborildi!');
        setTimeout(() => setTelegramStatus(null), 2500);
      } else {
        setTelegramStatus('Bot sozlanmagan');
        setTimeout(() => {
          setTelegramStatus(null);
          setTelegramModal(true);
        }, 1200);
      }
    } catch {
      setTelegramStatus('Xatolik');
      setTimeout(() => setTelegramStatus(null), 2000);
    } finally {
      setSendingTelegram(false);
    }
  }
  const isGitSource = String(standupSource).includes('git');
  const sourceLabel = isGitSource
    ? '🐙 Real Git Diff & Commitlar'
    : (standupSource && (SOURCE_LABELS as Record<string, string>)[standupSource]) || 'Oflayn shablon';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm select-none"
      onClick={() => setStandupModal(false)}
    >
      <div
        className="w-full max-w-[680px] overflow-hidden rounded-2xl border border-white/10 bg-[#17181d] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-white/[0.07] px-5 py-3.5">
          {isGitSource ? (
            <GitBranch size={16} className="text-emerald-400" />
          ) : (
            <Cpu size={16} className="text-violet-300" />
          )}
          <h2 className="text-[14px] font-bold text-white">Kunlik Standup</h2>
          <span
            className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
              isGitSource
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : standupSource === 'fallback'
                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                : 'bg-violet-500/15 text-violet-300 border border-violet-500/30'
            }`}
          >
            {sourceLabel}
          </span>
          <button
            onClick={() => setStandupModal(false)}
            className="ml-auto rounded-lg p-1.5 text-zinc-500 hover:bg-white/5 hover:text-white transition"
          >
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto space-y-3 px-5 py-4 scrollbar-thin">
          <textarea value={draftText} onChange={(e) => setDraftText(e.target.value)} className="min-h-[240px] w-full rounded-xl border border-white/10 bg-black/20 p-3 text-[13px] leading-relaxed text-zinc-200 outline-none focus:border-violet-400/50" aria-label="Standup qoralamasi" />
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3"><DailyChecklist /></div>
          <details><summary className="cursor-pointer text-[11px] text-zinc-500">Preview</summary><MiniMarkdown source={draftText} /></details>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] px-5 py-3 bg-black/20">
          <button
            onClick={handleRefreshWithGit}
            disabled={loadingGit}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-[12px] font-medium text-emerald-300 transition disabled:opacity-40"
            title="Oxirgi 24 soatdagi barcha git commitlar va diff statistikasi asosida standup tuzish"
          >
            <RefreshCw size={12} className={loadingGit ? 'animate-spin' : ''} />
            <span>{loadingGit ? 'Git tahlil qilinmoqda…' : '🐙 Git Diff orqali qayta tuzish'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button onClick={() => { void createDeterministicStandupDraft(); }} className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[12px] text-emerald-300">Qoralama yaratish</button>
            <button onClick={() => { void smoothDraft(); }} className="rounded-lg border border-purple-500/30 px-3 py-1.5 text-[12px] text-purple-300">Silliqlash</button>
            <button onClick={() => { void saveDraft(); }} className="rounded-lg bg-violet-600 px-3 py-1.5 text-[12px] font-semibold text-white">Saqlash</button>
            <button
              onClick={handleSendToTelegram}
              disabled={sendingTelegram}
              className="flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 px-3 py-1.5 text-[12.5px] font-medium text-sky-300 transition disabled:opacity-40"
              title="Telegram bot orqali shaxsiy profilingizga jo'natish"
            >
              <Send size={13} className={sendingTelegram ? 'animate-pulse' : ''} />
              <span>{telegramStatus || (sendingTelegram ? 'Yuborilmoqda…' : 'Telegramga jo‘natish')}</span>
            </button>
            <button
              onClick={copyMarkdown}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-3.5 py-1.5 text-[12.5px] font-medium text-zinc-200 hover:bg-white/10 transition"
            >
              {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              {copied ? 'Nusxalandi' : 'Nusxa olish'}
            </button>
            <button
              onClick={() => setStandupModal(false)}
              className="rounded-lg bg-violet-600 hover:bg-violet-500 px-4 py-1.5 text-[12.5px] font-semibold text-white shadow-sm transition"
            >
              Yopish
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
