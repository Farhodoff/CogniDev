import { useState, useEffect } from 'react';
import { Bot, Check, ChevronDown, ChevronUp, Loader2, X, HardDrive, RefreshCw, Activity as ActivityIcon } from 'lucide-react';
import {
  PROVIDERS, getProvider, getProviderKey, setProvider, testProvider, getProviderOrder, moveProvider,
  type CloudProviderId,
} from '../lib/providers';
import { getJevKey, loadJevKey, setJevKey, testJev } from '../lib/jev';

import { checkLocalOllama, getLocalAiSettings, pullLocalModel, setLocalAiSettings } from '../lib/localAi';
import { clearAiPrivacyLog, getAiMode, getAiPrivacyLog, setAiMode, type AiMode } from '../lib/aiRouter';
import { deleteIntegrationToken } from '../lib/integrations';
import type { ExternalProvider } from '../lib/types';
import { invoke } from '@tauri-apps/api/core';
import { isTauri } from '../lib/vault';
import { isTeamCockpitEnabled, setTeamCockpitEnabled } from '../lib/featureFlags';
import { useSynapse } from '../lib/store';
import type { StandupKind, StandupScheduleEntry } from '../lib/types';
type StandupScheduleKind = Exclude<StandupKind, 'custom'>;

export default function AiProvidersModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tick, setTick] = useState(0);
  const [testing, setTesting] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, { ok: boolean; detail: string }>>({});
  const [jevKey, setJevKeyState] = useState(getJevKey());
  const [keysReady, setKeysReady] = useState(false);
  const [metricsConfig, setMetricsConfig] = useState<{ host: string; port: number; token: string } | null>(null);
  const [metricsPort, setMetricsPort] = useState('8787');
  const [metricsMessage, setMetricsMessage] = useState<string | null>(null);
  const [teamCockpitEnabled, setTeamCockpitEnabledState] = useState(isTeamCockpitEnabled());
  const { standupSettings, updateStandupSettings, externalAccounts, saveExternalAccount } = useSynapse();
  const [standupDraft, setStandupDraft] = useState(standupSettings);
  const [ollamaStatus, setOllamaStatus] = useState<{ checked: boolean; online: boolean; models: string[]; host?: string }>({
    checked: false,
    online: false,
    models: [],
  });
  const [localSettings, setLocalSettings] = useState(getLocalAiSettings());
  const [aiMode, setAiModeState] = useState<AiMode>(getAiMode());
  const [pullStatus, setPullStatus] = useState('');
  const [localError, setLocalError] = useState('');
  const [privacyLog, setPrivacyLog] = useState(getAiPrivacyLog());

  useEffect(() => {
    if (open) {
      setKeysReady(false);
      void Promise.all([
        ...PROVIDERS.map(async (p) => { await getProviderKey(p.id); }),
        loadJevKey().then((key) => setJevKeyState(key)),
      ]).finally(() => setKeysReady(true));
      if (isTauri) invoke<{ host: string; port: number; token: string }>('get_metrics_config').then((config) => { setMetricsConfig(config); setMetricsPort(String(config.port)); }).catch(() => { });
      checkLocalOllama(localSettings).then((res) => {
        setOllamaStatus({ checked: true, online: res.online, models: res.models, host: localSettings.host });
      }).catch(() => { });
    }
  }, [open, localSettings]);

  if (!open) return null;
  void tick;

  function refresh() {
    setTick((t) => t + 1);
  }

  function updateStandupEntry(kind: StandupScheduleKind, patch: Partial<StandupScheduleEntry>) {
    const next = { ...standupDraft, [kind]: { ...standupDraft[kind], ...patch } };
    setStandupDraft(next);
    updateStandupSettings(next).catch(() => { });
  }

  async function regenerateMetricsToken() {
    try {
      const config = await invoke<{ host: string; port: number; token: string }>('regenerate_metrics_token');
      setMetricsConfig(config);
      setMetricsMessage('Token qayta yaratildi');
    } catch (error) { setMetricsMessage(error instanceof Error ? error.message : 'Token qayta yaratilmagan'); }
  }

  async function saveMetricsPort() {
    const port = Number(metricsPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) { setMetricsMessage('Port 1–65535 oralig‘ida bo‘lishi kerak'); return; }
    try {
      const config = await invoke<{ host: string; port: number; token: string }>('set_metrics_port', { port });
      setMetricsConfig(config);
      setMetricsMessage('Port saqlandi. Yangi port keyingi ishga tushirishda faol bo‘ladi.');
    } catch (error) { setMetricsMessage(error instanceof Error ? error.message : 'Port saqlanmadi'); }
  }

  async function onTest(id: CloudProviderId) {
    setTesting(id);
    try {
      const res = await testProvider(id);
      setResults((r) => ({ ...r, [id]: res }));
    } finally {
      setTesting(null);
    }
  }

  async function onTestJev() {
    setTesting('jev');
    try {
      const res = await testJev();
      setResults((r) => ({ ...r, jev: res }));
    } finally {
      setTesting(null);
    }
  }

  async function onTestOllama() {
    setTesting('ollama');
    try {
      const res = await checkLocalOllama(localSettings);
      setOllamaStatus({ checked: true, online: res.online, models: res.models, host: localSettings.host });
    } finally { setTesting(null); }
  }

  function saveLocalHost(raw: string) {
    try { setLocalSettings(setLocalAiSettings({ host: raw })); setLocalError(''); } catch (error) { setLocalError(error instanceof Error ? error.message : 'Manzil noto‘g‘ri'); }
  }

  async function onPullModel() {
    setPullStatus('Yuklanmoqda...');
    try { const model = localSettings.model || 'llama3.2'; setLocalSettings(setLocalAiSettings({ model })); await pullLocalModel(model, setPullStatus, localSettings); setPullStatus('Model yuklandi ✓'); await onTestOllama(); }
    catch (error) { setPullStatus(error instanceof Error ? error.message : 'Model yuklanmadi'); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-[600px] overflow-hidden rounded-2xl border border-white/10 bg-[#17181d] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-white/[0.07] px-5 py-3.5">
          <Bot size={15} className="text-violet-300" />
          <h2 className="text-[14px] font-bold text-white">AI Provayderlar</h2>
          <button onClick={onClose} className="ml-auto rounded-lg p-1.5 text-zinc-500 hover:bg-white/5 hover:text-white">
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[62vh] space-y-3 overflow-y-auto px-5 py-4">
          <div className="rounded-xl border border-sky-500/20 bg-sky-500/[0.04] p-3.5 space-y-3">
            <div><span className="text-[13px] font-bold text-zinc-100">Standup</span><p className="mt-1 text-[11px] text-zinc-500">Jadval, hafta kunlari va snooze. Default: 10:00 / 14:00 / 22:00.</p></div>
            {(['morning', 'midday', 'evening'] as StandupScheduleKind[]).map((kind) => {
              const entry = standupDraft[kind];
              const label = kind === 'morning' ? 'Ertalab' : kind === 'midday' ? 'Oraliq' : 'Kechki';
              return <div key={kind} className="rounded-lg border border-white/10 bg-black/20 p-2 space-y-2">
                <div className="flex items-center gap-2"><button type="button" onClick={() => updateStandupEntry(kind, { enabled: !entry.enabled })} className={`rounded-full px-2 py-0.5 text-[10px] ${entry.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-500'}`}>{entry.enabled ? 'Yoqilgan' : 'O‘chiq'}</button><span className="text-xs text-zinc-200">{label}</span><input type="time" value={entry.time} onChange={(e) => updateStandupEntry(kind, { time: e.target.value })} className="ml-auto rounded border border-white/10 bg-black/40 px-1.5 py-1 text-xs text-white" /></div>
                <div className="flex flex-wrap gap-1">{[1, 2, 3, 4, 5, 6, 7].map((day) => <button key={day} type="button" onClick={() => updateStandupEntry(kind, { weekdays: entry.weekdays.includes(day) ? entry.weekdays.filter((item) => item !== day) : [...entry.weekdays, day].sort() })} className={`rounded px-1.5 py-0.5 text-[10px] ${entry.weekdays.includes(day) ? 'bg-sky-500/20 text-sky-200' : 'bg-white/5 text-zinc-600'}`}>{day}</button>)}</div>
                <div className="flex gap-2"><button type="button" onClick={() => updateStandupEntry(kind, { snooze_until: new Date(Date.now() + 30 * 60 * 1000).toISOString() })} className="rounded border border-white/10 px-2 py-1 text-[10px] text-zinc-300">30 daqiqa snooze</button><button type="button" onClick={() => updateStandupEntry(kind, { snooze_until: null })} className="rounded border border-white/10 px-2 py-1 text-[10px] text-zinc-500">Snooze tozalash</button></div>
              </div>;
            })}
          </div>
          <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-3.5">
            <div className="flex items-center justify-between"><span className="text-[13px] font-bold text-zinc-100">Experimental</span><button type="button" onClick={() => { const next = !teamCockpitEnabled; setTeamCockpitEnabledState(next); setTeamCockpitEnabled(next); }} className={`rounded-full px-2 py-0.5 text-[10px] ${teamCockpitEnabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'}`}>{teamCockpitEnabled ? 'Yoqilgan' : 'O‘chiq'}</button></div>
            <p className="mt-1 text-[11px] text-zinc-500">Team Cockpit — sinxronizatsiya (sync) tayyor bo‘lguncha ishlamaydi.</p>
          </div>
          {isTauri && metricsConfig && (
            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/[0.04] p-3.5 space-y-2">
              <div className="flex items-center gap-2"><ActivityIcon /><span className="text-[13px] font-bold text-zinc-100">Local Metrics API</span><span className="ml-auto font-mono text-[10px] text-emerald-300">127.0.0.1:{metricsConfig.port}</span></div>
              <div className="flex gap-2"><input value={metricsPort} onChange={(e) => setMetricsPort(e.target.value)} className="w-24 rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 font-mono text-xs text-white" /><button onClick={saveMetricsPort} className="rounded-lg bg-cyan-600 px-2.5 py-1 text-xs text-white">Portni saqlash</button></div>
              <div className="flex gap-2"><input readOnly value={metricsConfig.token} className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 font-mono text-[10px] text-zinc-300" /><button onClick={regenerateMetricsToken} className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-zinc-200">Qayta generatsiya</button></div>
              {metricsMessage && <p className="text-[10px] text-cyan-300">{metricsMessage}</p>}
            </div>
          )}
          <p className="text-[12px] leading-relaxed text-zinc-500">
            Yoqilgan provayderlar <span className="text-zinc-300">yuqoridan pastga</span> tartibda uriniladi → keyin lokal Ollama → oxirida oflayn shablon. ↑↓ bilan birinchi ishlaydigan AI'ni belgilang. Kalitlar faqat xavfsiz keychain’da (brauzerda esa joriy sessiya xotirasida) saqlanadi.
          </p>

          {getProviderOrder().map((id, idx, arr) => {
            const p = PROVIDERS.find((x) => x.id === id)!;
            const s = getProvider(p.id);
            const r = results[p.id];
            return (
              <div key={p.id} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex flex-col gap-0">
                    <button
                      onClick={() => { moveProvider(p.id, -1); refresh(); }}
                      disabled={idx === 0}
                      title="Yuqoriga (birinchi urinish)"
                      className="rounded p-0.5 text-zinc-500 hover:text-white disabled:opacity-25"
                    >
                      <ChevronUp size={13} />
                    </button>
                    <button
                      onClick={() => { moveProvider(p.id, 1); refresh(); }}
                      disabled={idx === arr.length - 1}
                      title="Pastga"
                      className="rounded p-0.5 text-zinc-500 hover:text-white disabled:opacity-25"
                    >
                      <ChevronDown size={13} />
                    </button>
                  </div>
                  <button
                    onClick={() => { setProvider(p.id, { enabled: !s.enabled }); refresh(); }}
                    className={`flex h-5 w-9 items-center rounded-full p-0.5 transition ${s.enabled ? 'bg-emerald-500' : 'bg-zinc-700'}`}
                    title={s.enabled ? 'O‘chirish' : 'Yoqish'}
                  >
                    <span className={`h-4 w-4 rounded-full bg-white transition-transform ${s.enabled ? 'translate-x-4' : ''}`} />
                  </button>
                  <span className="text-[13.5px] font-bold text-zinc-100">{p.name}</span>
                  <a href={p.keyUrl} target="_blank" rel="noreferrer" className="ml-auto text-[11px] text-sky-400 hover:underline">
                    kalit olish →
                  </a>
                </div>
                <div className="mt-2.5 grid grid-cols-[1fr_170px] gap-2">
                  <input
                    type="password"
                    value={s.apiKey}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      const autoEnable = val.length > 5 && !s.enabled;
                      setProvider(p.id, { apiKey: val, ...(autoEnable ? { enabled: true } : {}) });
                      refresh();
                    }}
                    placeholder={p.keyHint}
                    className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono text-[12px] text-zinc-100 placeholder:text-zinc-600 focus:border-violet-400/60 focus:outline-none"
                  />
                  <input
                    value={s.model}
                    onChange={(e) => { setProvider(p.id, { model: e.target.value }); refresh(); }}
                    placeholder="model"
                    title="Model ID (o‘zgartirish mumkin)"
                    className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono text-[12px] text-zinc-100 placeholder:text-zinc-600 focus:border-violet-400/60 focus:outline-none"
                  />
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    onClick={() => onTest(p.id)}
                    disabled={testing !== null || !keysReady}
                    className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[12px] font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-50 transition"
                  >
                    {testing === p.id ? <Loader2 size={12} className="animate-spin" /> : null} Tekshirish
                  </button>
                  {r && (
                    <span className={`flex items-center gap-1 font-mono text-[11px] ${r.ok ? 'text-emerald-300' : 'text-red-300'}`}>
                      {r.ok && <Check size={12} />} {r.detail}
                    </span>
                  )}
                </div>
                {p.id === 'muse' && (
                  <p className="mt-2 rounded-lg border border-blue-500/15 bg-blue-500/[0.05] px-2.5 py-1.5 text-[10.5px] leading-relaxed text-blue-200/70">
                    Meta Model API · <span className="font-mono">https://api.meta.ai/v1</span> · Bearer <span className="font-mono">LLM_…</span> · tavsiya etilgan model: <span className="font-mono">muse-spark-1.3</span>
                  </p>
                )}
              </div>
            );
          })}

          <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/[0.04] p-3.5 space-y-2">
            <span className="text-[13px] font-bold text-zinc-100">Integratsiyalar · read-only</span>
            <p className="text-[11px] text-zinc-400">GitHub, Linear va Jira default holatda faqat o‘qiladi. Tokenlar keychain’da saqlanadi; tashqariga yozish o‘chiq.</p>
            <div className="grid grid-cols-3 gap-2">{(['github', 'linear', 'jira'] as ExternalProvider[]).map((provider) => { const account = externalAccounts.find((item) => item.provider === provider); return <button key={provider} type="button" onClick={() => { const enabled = !account?.enabled; void saveExternalAccount({ provider, base_url: provider === 'jira' ? 'https://jira.example.com' : '', display_name: provider, enabled }); }} className={`rounded border px-2 py-1.5 text-[10px] ${account?.enabled ? 'border-emerald-500/40 text-emerald-300' : 'border-white/10 text-zinc-400'}`}>{provider} · {account?.enabled ? 'ulangan' : 'ulash'}</button>; })}</div>
            <button type="button" onClick={() => { void Promise.all((['github', 'linear', 'jira'] as ExternalProvider[]).map((provider) => deleteIntegrationToken(provider))); }} className="rounded border border-rose-500/20 px-2 py-1 text-[10px] text-rose-300">Tokenlarni keychain’dan o‘chirish</button>
          </div>

          <div className="rounded-xl border border-violet-500/20 bg-violet-500/[0.04] p-3.5 space-y-2">
            <div className="flex items-center justify-between"><span className="text-[13px] font-bold text-zinc-100">AI maxfiylik rejimi</span><select value={aiMode} onChange={(e) => { const mode = e.target.value as AiMode; setAiMode(mode); setAiModeState(mode); }} className="rounded border border-white/10 bg-black/40 px-2 py-1 text-xs text-white"><option value="local_only">Faqat mahalliy</option><option value="local_then_cloud">Mahalliy, keyin bulut (tasdiq bilan)</option><option value="cloud">Bulut (har safar tasdiq bilan)</option></select></div>
            <p className="text-[11px] text-zinc-400">Yangi o‘rnatishda mahalliy rejim default. Bulut rejimida ham har bir funksiya yuboriladigan maydonlarni ko‘rsatib tasdiq so‘raydi.</p>
            <div className="flex items-center justify-between"><span className="text-[11px] text-zinc-500">Jurnal: {privacyLog.length} ta metadata yozuvi</span><button type="button" onClick={() => { clearAiPrivacyLog(); setPrivacyLog([]); }} className="rounded border border-white/10 px-2 py-1 text-[10px] text-zinc-300">Jurnalni tozalash</button></div>
          </div>

          {/* Local Ollama Status & Config */}
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-3.5">
            <div className="flex items-center gap-2.5">
              <HardDrive size={15} className="text-emerald-400" />
              <span className="text-[13.5px] font-bold text-zinc-100">
                Ollama <span className="font-mono text-[10.5px] font-normal text-emerald-300">Mahalliy AI (100% Oflayn va Bepul)</span>
              </span>
              <span
                className={`ml-auto rounded-full px-2 py-0.5 font-mono text-[10.5px] font-semibold ${ollamaStatus.online
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                  }`}
              >
                {ollamaStatus.online ? '● Online' : '○ Offline'}
              </span>
            </div>

            <p className="mt-1 text-[11.5px] leading-relaxed text-zinc-400">
              {ollamaStatus.online ? (
                ollamaStatus.models.length > 0 ? (
                  <>
                    Aniqlangan modellar: <span className="font-mono text-zinc-200">{ollamaStatus.models.join(', ')}</span>
                  </>
                ) : (
                  <span className="text-amber-300">
                    Ollama ishlab turibdi, lekin model yuklanmagan! Terminalda: <code className="rounded bg-black/40 px-1 py-0.5 font-mono text-amber-200">ollama run llama3.2</code>
                  </span>
                )
              ) : (
                'Ollama ulanmadi. localhost:11434 yoki 127.0.0.1:11434 xizmati o‘chiq.'
              )}
            </p>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <input value={localSettings.host} onChange={(e) => setLocalSettings((current) => ({ ...current, host: e.target.value }))} onBlur={(e) => saveLocalHost(e.target.value)} className="min-w-0 flex-1 rounded border border-white/10 bg-black/40 px-2 py-1 font-mono text-[10px] text-white" aria-label="Ollama manzili" />
              <select value={localSettings.model} onChange={(e) => setLocalSettings(setLocalAiSettings({ model: e.target.value }))} className="max-w-[160px] rounded border border-white/10 bg-black/40 px-2 py-1 text-[10px] text-white"><option value="">Avtomatik model</option>{ollamaStatus.models.map((model) => <option key={model} value={model}>{model}</option>)}</select>
              <span className="font-mono text-[11px] text-zinc-500">
                {ollamaStatus.host || 'http://127.0.0.1:11434'}
              </span>
              <button
                onClick={onTestOllama}
                disabled={testing !== null}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[12px] font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-50 transition"
              >
                <RefreshCw size={12} className={testing === 'ollama' ? 'animate-spin' : ''} />
                <span>Tekshirish</span>
              </button>
              <button type="button" onClick={() => void onPullModel()} disabled={testing !== null} className="rounded-lg border border-amber-500/20 px-2 py-1 text-[10px] text-amber-300">Model pull</button>
            </div>
            {localError && <p className="mt-2 text-[10px] text-rose-300">{localError}</p>}
            {pullStatus && <p className="mt-2 text-[10px] text-amber-300">{pullStatus}</p>}
          </div>

          {/* Jev — decision model (no text generation) */}
          <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/[0.04] p-3.5">
            <div className="flex items-center gap-2.5">
              <span className="text-[13.5px] font-bold text-zinc-100">Jev <span className="font-mono text-[10.5px] font-normal text-cyan-300">System One · triage/qarorlar</span></span>
              <a href="https://console.typesafe.ai/keys" target="_blank" rel="noreferrer" className="ml-auto text-[11px] text-sky-400 hover:underline">
                kalit olish →
              </a>
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-zinc-500">
              Matn yozmaydi — vazifalarni prioritet/blokerlik bo‘yicha ishonch foizi bilan baholaydi. "To‘siqlarni Tahlil Qilish" da ishlatiladi.
            </p>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="password"
                value={jevKey}
                onChange={(e) => { setJevKeyState(e.target.value); setJevKey(e.target.value); }}
                placeholder="TYPESAFE_API_KEY (console.typesafe.ai)"
                className="flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono text-[12px] text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-400/60 focus:outline-none"
              />
              <button
                onClick={onTestJev}
                disabled={testing !== null}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[12px] font-medium text-zinc-200 hover:bg-white/10 disabled:opacity-50 transition"
              >
                {testing === 'jev' ? <Loader2 size={12} className="animate-spin" /> : null} Tekshirish
              </button>
            </div>
            {results.jev && (
              <span className={`mt-1.5 flex items-center gap-1 font-mono text-[11px] ${results.jev.ok ? 'text-emerald-300' : 'text-red-300'}`}>
                {results.jev.ok && <Check size={12} />} {results.jev.detail}
              </span>
            )}
          </div>
        </div>

        <div className="flex justify-end border-t border-white/[0.07] px-5 py-3">
          <button onClick={onClose} className="rounded-lg bg-violet-600 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:brightness-110 shadow-sm transition">
            Saqlash va Yopish
          </button>
        </div>
      </div>
    </div>
  );
}
