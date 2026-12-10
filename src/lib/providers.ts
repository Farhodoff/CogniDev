/**
 * Unified cloud-AI layer: DeepSeek, Gemini, Claude, Llama (Meta).
 * Keys live behind the native keychain (or an in-memory browser session cache), never in localStorage.
 * Chain: enabled cloud provider → local Ollama → offline template.
 */

import { keychainDelete, keychainGet, keychainSet, migrateLegacySecrets } from './vault';

export type CloudProviderId = 'deepseek' | 'gemini' | 'claude' | 'openai' | 'groq' | 'openrouter' | 'llama' | 'muse';
export type AiSource = 'ollama' | 'fallback' | CloudProviderId;

export interface ProviderDef {
  id: CloudProviderId;
  name: string;
  modelDefault: string;
  keyHint: string;
  keyUrl: string;
}

export const PROVIDERS: ProviderDef[] = [
  { id: 'gemini', name: 'Gemini', modelDefault: 'gemini-1.5-flash', keyHint: 'AIza… (aistudio.google.com)', keyUrl: 'https://aistudio.google.com/apikey' },
  { id: 'claude', name: 'Claude', modelDefault: 'claude-3-5-sonnet-20241022', keyHint: 'sk-ant-… (console.anthropic.com)', keyUrl: 'https://console.anthropic.com/settings/keys' },
  { id: 'openai', name: 'ChatGPT', modelDefault: 'gpt-4o-mini', keyHint: 'sk-… (platform.openai.com)', keyUrl: 'https://platform.openai.com/api-keys' },
  { id: 'deepseek', name: 'DeepSeek', modelDefault: 'deepseek-chat', keyHint: 'sk-… (platform.deepseek.com)', keyUrl: 'https://platform.deepseek.com/api_keys' },
  { id: 'groq', name: 'Groq (Open-Source)', modelDefault: 'llama-3.3-70b-versatile', keyHint: 'gsk_… (console.groq.com)', keyUrl: 'https://console.groq.com/keys' },
  { id: 'openrouter', name: 'OpenRouter', modelDefault: 'deepseek/deepseek-r1', keyHint: 'sk-or-… (openrouter.ai)', keyUrl: 'https://openrouter.ai/keys' },
  { id: 'llama', name: 'Llama (Meta)', modelDefault: 'Llama-4-Scout-17B-16E-Instruct', keyHint: 'LLM… (llama.developer.meta.com)', keyUrl: 'https://llama.developer.meta.com/' },
  { id: 'muse', name: 'Muse (Meta Model API)', modelDefault: 'muse-spark-1.3', keyHint: 'LLM_… (Meta Model API key)', keyUrl: 'https://api.meta.ai/' },
];

export interface ProviderState {
  enabled: boolean;
  /** Present only for the current process/session; never serialized. */
  apiKey: string;
  model: string;
  hasKey?: boolean;
}

type StoredProviders = Partial<Record<CloudProviderId, { enabled?: boolean; model?: string; hasKey?: boolean }>>;

const LS_KEY = 'cognidev.ai.providers.v1';
const secretCache = new Map<CloudProviderId, string>();

function loadAll(): StoredProviders {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredProviders;
      // Ignore legacy apiKey fields even if migration has not completed yet.
      for (const state of Object.values(parsed)) if (state && 'apiKey' in state) delete (state as Record<string, unknown>).apiKey;
      return parsed;
    }
  } catch {
    /* ignore */
  }
  return {};
}

function saveAll(s: StoredProviders) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function getProvider(id: CloudProviderId): ProviderState {
  const def = PROVIDERS.find((p) => p.id === id)!;
  const s = loadAll()[id];
  const apiKey = secretCache.get(id) ?? '';
  return { enabled: s?.enabled ?? false, apiKey, hasKey: s?.hasKey ?? Boolean(apiKey), model: s?.model || def.modelDefault };
}

export async function getProviderKey(id: CloudProviderId): Promise<string> {
  const cached = secretCache.get(id);
  if (cached) return cached;
  await migrateLegacySecrets();
  const key = (await keychainGet(`provider:${id}`))?.trim() ?? '';
  if (key) secretCache.set(id, key);
  return key;
}

export function setProvider(id: CloudProviderId, patch: Partial<ProviderState>) {
  const all = loadAll();
  const cur = getProvider(id);
  const { apiKey, ...metadataPatch } = patch;
  all[id] = { enabled: cur.enabled, model: cur.model, hasKey: cur.hasKey, ...metadataPatch };
  if (apiKey !== undefined) {
    const value = apiKey.trim();
    if (value) { secretCache.set(id, value); all[id]!.hasKey = true; void keychainSet(`provider:${id}`, value); }
    else { secretCache.delete(id); all[id]!.hasKey = false; void keychainDelete(`provider:${id}`); }
  }
  saveAll(all);
}

export function enabledProviders(): CloudProviderId[] {
  const order = getProviderOrder();
  return order.filter((id) => {
    const s = getProvider(id);
    return s.enabled && (s.hasKey === true || s.apiKey.trim().length > 0);
  });
}

/** First enabled provider in user order — the one AI buttons will use. */
export function firstEnabledProvider(): ProviderDef | null {
  for (const id of getProviderOrder()) {
    const s = getProvider(id);
    if (s.enabled && (s.hasKey === true || s.apiKey.trim().length > 0)) {
      return PROVIDERS.find((p) => p.id === id) ?? null;
    }
  }
  return null;
}

const ORDER_KEY = 'cognidev.ai.order.v1';

/** User-defined try order; new providers append at the end. */
export function getProviderOrder(): CloudProviderId[] {
  const ids = PROVIDERS.map((p) => p.id);
  try {
    const raw = JSON.parse(localStorage.getItem(ORDER_KEY) ?? '[]') as string[];
    const known = raw.filter((x): x is CloudProviderId => ids.includes(x as CloudProviderId));
    for (const id of ids) if (!known.includes(id)) known.push(id);
    return known;
  } catch {
    return ids;
  }
}

export function moveProvider(id: CloudProviderId, dir: -1 | 1) {
  const order = getProviderOrder();
  const i = order.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= order.length) return order;
  [order[i], order[j]] = [order[j], order[i]];
  try {
    localStorage.setItem(ORDER_KEY, JSON.stringify(order));
  } catch {
    /* ignore */
  }
  return order;
}

export const SOURCE_LABELS: Record<AiSource, string> = {
  ollama: 'Ollama · Mahalliy AI',
  fallback: 'Oflayn shablon',
  gemini: 'Gemini · Google AI',
  claude: 'Claude · Anthropic',
  openai: 'ChatGPT · OpenAI',
  deepseek: 'DeepSeek · Cloud',
  groq: 'Groq · Open-Source Ultra-Fast',
  openrouter: 'OpenRouter · Multi-Model',
  llama: 'Llama · Meta Cloud',
  muse: 'Muse · Meta AI',
};

async function withTimeout(ms: number): Promise<{ ctrl: AbortController; done: () => void }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return { ctrl, done: () => clearTimeout(timer) };
}

function extractOpenAiText(data: unknown): string | null {
  const c = (data as { choices?: Array<{ message?: { content?: string } }> })?.choices?.[0]?.message?.content;
  return typeof c === 'string' && c.trim() ? c.trim() : null;
}

async function chatOpenAI(prompt: string, system: string, key: string, model: string): Promise<string | null> {
  try {
    const { ctrl, done } = await withTimeout(45000);
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content: prompt },
        ],
        stream: false,
      }),
      signal: ctrl.signal,
    });
    done();
    if (!res.ok) return null;
    return extractOpenAiText(await res.json());
  } catch {
    return null;
  }
}

async function chatDeepSeek(prompt: string, system: string, key: string, model: string): Promise<string | null> {
  try {
    const { ctrl, done } = await withTimeout(45000);
    const res = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content: prompt },
        ],
        stream: false,
      }),
      signal: ctrl.signal,
    });
    done();
    if (!res.ok) return null;
    return extractOpenAiText(await res.json());
  } catch {
    return null;
  }
}

async function chatGemini(prompt: string, system: string, key: string, model: string): Promise<string | null> {
  const modelsToTry = [model, 'gemini-1.5-flash', 'gemini-2.0-flash'];
  const uniqueModels = Array.from(new Set(modelsToTry.filter(Boolean)));

  for (const m of uniqueModels) {
    try {
      const { ctrl, done } = await withTimeout(45000);
      const text = system ? `${system}\n\n${prompt}` : prompt;
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents: [{ parts: [{ text }] }] }),
          signal: ctrl.signal,
        },
      );
      done();
      if (!res.ok) {
        if (res.status === 404 || res.status === 403) continue;
        return null;
      }
      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts as Array<{ text?: string }> | undefined;
      const out = (parts ?? []).map((p) => p.text ?? '').join('').trim();
      if (out) return out;
    } catch {
      continue;
    }
  }
  return null;
}

async function chatClaude(prompt: string, system: string, key: string, model: string): Promise<string | null> {
  try {
    const { ctrl, done } = await withTimeout(45000);
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: 1500,
        ...(system ? { system } : {}),
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: ctrl.signal,
    });
    done();
    if (!res.ok) return null;
    const data = await res.json();
    const blocks = data?.content as Array<{ type?: string; text?: string }> | undefined;
    const out = (blocks ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('').trim();
    return out || null;
  } catch {
    return null;
  }
}

async function chatLlama(prompt: string, system: string, key: string, model: string): Promise<string | null> {
  try {
    const { ctrl, done } = await withTimeout(45000);
    const res = await fetch('https://api.llama.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content: prompt },
        ],
        max_tokens: 1500,
        stream: false,
      }),
      signal: ctrl.signal,
    });
    done();
    if (!res.ok) return null;
    return extractLlamaText(await res.json());
  } catch {
    return null;
  }
}

/**
 * Llama API has two shapes: OpenAI-compatible (choices[].message.content)
 * and native (completion_message). Accept both, plus generic fallbacks.
 */
function extractLlamaText(data: unknown): string | null {
  const openAi = extractOpenAiText(data);
  if (openAi) return openAi;
  const d = data as {
    completion_message?: { content?: unknown; text?: unknown } | string;
    message?: { content?: unknown };
    response?: unknown;
    output_text?: unknown;
    text?: unknown;
  };
  const cm = d?.completion_message;
  if (typeof cm === 'string' && cm.trim()) return cm.trim();
  const cc = (cm as { content?: unknown; text?: unknown } | undefined)?.content
    ?? (cm as { text?: unknown } | undefined)?.text;
  const fromContent = textFromUnknown(cc);
  if (fromContent) return fromContent;
  const mc = d?.message?.content;
  const fromMsg = textFromUnknown(mc);
  if (fromMsg) return fromMsg;
  for (const k of ['response', 'output_text', 'text'] as const) {
    const v = textFromUnknown(d?.[k]);
    if (v) return v;
  }
  return null;
}

function textFromUnknown(v: unknown): string | null {
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (Array.isArray(v)) {
    const out = v
      .map((b) => (typeof b === 'string' ? b : (b as { text?: unknown })?.text))
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .join('')
      .trim();
    return out || null;
  }
  if (v && typeof v === 'object') {
    const t = (v as { text?: unknown }).text;
    if (typeof t === 'string' && t.trim()) return t.trim();
  }
  return null;
}

export interface ProviderHit {
  text: string;
  source: CloudProviderId;
  model: string;
}

/**
 * Muse (Meta Model API, api.meta.ai) — OpenAI-compatible chat endpoint.
 * Reasoning model: only model/messages/stream are sent (no temperature
 * tweaks — docs recommend defaults). Response: choices[0].message.content.
 */
async function chatMuse(prompt: string, system: string, key: string, model: string): Promise<string | null> {
  try {
    const { ctrl, done } = await withTimeout(45000);
    const res = await fetch('https://api.meta.ai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content: prompt },
        ],
        stream: false,
      }),
      signal: ctrl.signal,
    });
    done();
    if (!res.ok) return null;
    return extractOpenAiText(await res.json());
  } catch {
    return null;
  }
}

async function chatGroq(prompt: string, system: string, key: string, model: string): Promise<string | null> {
  try {
    const { ctrl, done } = await withTimeout(45000);
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content: prompt },
        ],
        stream: false,
      }),
      signal: ctrl.signal,
    });
    done();
    if (!res.ok) return null;
    return extractOpenAiText(await res.json());
  } catch {
    return null;
  }
}

async function chatOpenRouter(prompt: string, system: string, key: string, model: string): Promise<string | null> {
  try {
    const { ctrl, done } = await withTimeout(45000);
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
        'HTTP-Referer': 'https://github.com/Farhodoff/CogniDev',
        'X-Title': 'CogniDev Desktop',
      },
      body: JSON.stringify({
        model,
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content: prompt },
        ],
        stream: false,
      }),
      signal: ctrl.signal,
    });
    done();
    if (!res.ok) return null;
    return extractOpenAiText(await res.json());
  } catch {
    return null;
  }
}

/** Try a single specified cloud provider. Returns null if key missing or failed. */
export async function trySingleProvider(id: CloudProviderId, prompt: string, system = ''): Promise<ProviderHit | null> {
  const s = getProvider(id);
  const apiKey = await getProviderKey(id);
  if (!apiKey) return null;
  let text: string | null = null;
  if (id === 'gemini') text = await chatGemini(prompt, system, apiKey, s.model.trim());
  else if (id === 'claude') text = await chatClaude(prompt, system, apiKey, s.model.trim());
  else if (id === 'openai') text = await chatOpenAI(prompt, system, apiKey, s.model.trim());
  else if (id === 'deepseek') text = await chatDeepSeek(prompt, system, apiKey, s.model.trim());
  else if (id === 'groq') text = await chatGroq(prompt, system, apiKey, s.model.trim());
  else if (id === 'openrouter') text = await chatOpenRouter(prompt, system, apiKey, s.model.trim());
  else if (id === 'llama') text = await chatLlama(prompt, system, apiKey, s.model.trim());
  else if (id === 'muse') text = await chatMuse(prompt, system, apiKey, s.model.trim());
  if (text) return { text, source: id, model: s.model.trim() };
  return null;
}

/** Try enabled cloud providers in registry order. Returns null when none works. */
export async function tryCloudProviders(prompt: string, system = ''): Promise<ProviderHit | null> {
  for (const id of enabledProviders()) {
    const hit = await trySingleProvider(id, prompt, system);
    if (hit) return hit;
  }
  return null;
}

async function testGeminiDirect(key: string, model: string): Promise<{ ok: boolean; detail: string }> {
  try {
    const { ctrl, done } = await withTimeout(15000);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ parts: [{ text: 'ok' }] }] }),
        signal: ctrl.signal,
      },
    );
    done();
    if (res.ok) {
      return { ok: true, detail: `Ulandi ✓ (${model})` };
    }
    const data = await res.json().catch(() => null);
    const msg = data?.error?.message || `HTTP ${res.status}`;
    if (msg.includes('API key not valid') || msg.includes('API_KEY_INVALID')) {
      return { ok: false, detail: 'API kalit xato (aistudio.google.com dan oling)' };
    }
    if (msg.includes('not found') || res.status === 404) {
      return { ok: false, detail: `Model '${model}' topilmadi. 'gemini-1.5-flash' ni yozing` };
    }
    if (msg.toLowerCase().includes('location') || msg.toLowerCase().includes('country')) {
      return { ok: false, detail: 'Mintaqada cheklangan (VPN zarur bo‘lishi mumkin)' };
    }
    if (msg.toLowerCase().includes('quota') || res.status === 429) {
      return { ok: false, detail: 'Google API kvotasi tugagan' };
    }
    return { ok: false, detail: `Xatolik: ${msg.slice(0, 60)}` };
  } catch (err: unknown) {
    return { ok: false, detail: `Tarmoq xatosi: ${err instanceof Error ? err.message : 'Ulanib bo‘lmadi'}` };
  }
}

async function testDeepSeekDirect(key: string, model: string): Promise<{ ok: boolean; detail: string }> {
  try {
    const { ctrl, done } = await withTimeout(15000);
    const res = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'ok' }],
        max_tokens: 5,
        stream: false,
      }),
      signal: ctrl.signal,
    });
    done();
    if (res.ok) {
      return { ok: true, detail: `Ulandi ✓ (${model})` };
    }
    const data = await res.json().catch(() => null);
    const msg = data?.error?.message || `HTTP ${res.status}`;
    if (msg.toLowerCase().includes('insufficient balance')) {
      return { ok: false, detail: 'Balans yetarli emas (platform.deepseek.com da hisobni to‘ldiring)' };
    }
    if (msg.toLowerCase().includes('authentication') || msg.toLowerCase().includes('invalid') || res.status === 401) {
      return { ok: false, detail: 'API kalit xato (sk-...)' };
    }
    return { ok: false, detail: `Xatolik: ${msg.slice(0, 60)}` };
  } catch (err: unknown) {
    return { ok: false, detail: `Tarmoq xatosi: ${err instanceof Error ? err.message : 'Ulanib bo‘lmadi'}` };
  }
}

async function testMuseDirect(key: string, model: string): Promise<{ ok: boolean; detail: string }> {
  if (!key.startsWith('LLM_')) {
    return { ok: false, detail: 'Muse API kaliti LLM_ bilan boshlanishi kerak' };
  }
  try {
    const { ctrl, done } = await withTimeout(15000);
    const res = await fetch('https://api.meta.ai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Reply with exactly: ok' }],
        stream: false,
      }),
      signal: ctrl.signal,
    });
    done();
    if (res.ok) return { ok: true, detail: `Ulandi ✓ (${model})` };

    const data = await res.json().catch(() => null);
    const msg = data?.error?.message || `HTTP ${res.status}`;
    if (res.status === 401 || res.status === 403) {
      return { ok: false, detail: 'Muse API kaliti yaroqsiz yoki ruxsati yetarli emas' };
    }
    if (res.status === 404 || msg.toLowerCase().includes('model')) {
      return { ok: false, detail: `Model '${model}' topilmadi. muse-spark-1.3 ni tanlang` };
    }
    if (res.status === 429) return { ok: false, detail: 'Muse API rate limit yoki balans cheklovi' };
    return { ok: false, detail: `Muse xatoligi: ${msg.slice(0, 80)}` };
  } catch (err: unknown) {
    return { ok: false, detail: `Muse tarmoq xatosi: ${err instanceof Error ? err.message : 'Ulanib bo‘lmadi'}` };
  }
}

/** Quick connectivity check for the Test button. */
export async function testProvider(id: CloudProviderId): Promise<{ ok: boolean; detail: string }> {
  const s = getProvider(id);
  const key = await getProviderKey(id);
  const model = s.model.trim();
  if (!key) return { ok: false, detail: 'API kalit kiritilmagan' };

  if (id === 'gemini') return testGeminiDirect(key, model);
  if (id === 'deepseek') return testDeepSeekDirect(key, model);
  if (id === 'muse') return testMuseDirect(key, model);

  const text = await (async () => {
    if (id === 'claude') return chatClaude('Reply with exactly: ok', '', key, model);
    if (id === 'openai') return chatOpenAI('Reply with exactly: ok', '', key, model);
    if (id === 'groq') return chatGroq('Reply with exactly: ok', '', key, model);
    if (id === 'openrouter') return chatOpenRouter('Reply with exactly: ok', '', key, model);
    return chatLlama('Reply with exactly: ok', '', key, model);
  })();
  if (text) return { ok: true, detail: `Ulandi ✓ (${model})` };
  return { ok: false, detail: 'Ulanmadi — kalit/modelni tekshiring' };
}

const ACTIVE_MODEL_OVERRIDE_KEY = 'cognidev.ai.model_override';

export function getActiveModelOverride(): string | null {
  try {
    return localStorage.getItem(ACTIVE_MODEL_OVERRIDE_KEY);
  } catch {
    return null;
  }
}

export function setActiveModelOverride(model: string | null): void {
  try {
    if (model) {
      localStorage.setItem(ACTIVE_MODEL_OVERRIDE_KEY, model.trim());
    } else {
      localStorage.removeItem(ACTIVE_MODEL_OVERRIDE_KEY);
    }
  } catch {
    /* ignore */
  }
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

/**
 * Transcribe WAV audio bytes using user's configured cloud AI providers:
 * 1. Groq whisper-large-v3 (ultra-fast, accurate)
 * 2. Gemini Multimodal Audio (gemini-2.5-flash / gemini-1.5-flash inlineData)
 * 3. OpenAI whisper-1
 */
export async function transcribeAudioCloud(
  wav: Uint8Array,
  lang: string = 'uz'
): Promise<{ text: string; provider: string } | null> {
  const groq = getProvider('groq');
  const gemini = getProvider('gemini');
  const openai = getProvider('openai');
  const [groqKey, geminiKey, openaiKey] = await Promise.all([
    getProviderKey('groq'), getProviderKey('gemini'), getProviderKey('openai'),
  ]);

  // 1. Try Groq Whisper (lightning-fast, supports Uzbek, Russian, English)
  if (groq.enabled && groqKey) {
    try {
      const { ctrl, done } = await withTimeout(30000);
      const fd = new FormData();
      const blob = new Blob([wav as unknown as BlobPart], { type: 'audio/wav' });
      fd.append('file', blob, 'audio.wav');
      fd.append('model', 'whisper-large-v3');
      if (lang && lang !== 'auto') {
        fd.append('language', lang);
      }
      const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${groqKey}` },
        body: fd,
        signal: ctrl.signal,
      });
      done();
      if (res.ok) {
        const data = await res.json();
        if (data?.text && typeof data.text === 'string' && data.text.trim()) {
          return { text: data.text.trim(), provider: 'Groq Whisper' };
        }
      }
    } catch (e) {
      console.warn('[transcribeAudioCloud] Groq Whisper failed:', e);
    }
  }

  // 2. Try Gemini 2.5 / 1.5 Flash Multimodal Audio
  if (gemini.enabled && geminiKey) {
    try {
      const { ctrl, done } = await withTimeout(35000);
      const b64 = uint8ArrayToBase64(wav);
      const model = gemini.model.includes('flash') ? gemini.model : 'gemini-2.5-flash';
      const prompt =
        'Transcribe this audio clip accurately and verbatim in its original spoken language (primarily Uzbek, Russian, or English). Return ONLY the transcribed text, without any introductory or conversational text.';
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    inlineData: {
                      mimeType: 'audio/wav',
                      data: b64,
                    },
                  },
                  { text: prompt },
                ],
              },
            ],
          }),
          signal: ctrl.signal,
        }
      );
      done();
      if (res.ok) {
        const data = await res.json();
        const parts = data?.candidates?.[0]?.content?.parts as Array<{ text?: string }> | undefined;
        const out = (parts ?? []).map((p) => p.text ?? '').join('').trim();
        if (out) {
          return { text: out, provider: 'Gemini Audio' };
        }
      }
    } catch (e) {
      console.warn('[transcribeAudioCloud] Gemini audio failed:', e);
    }
  }

  // 3. Try OpenAI whisper-1
  if (openai.enabled && openaiKey) {
    try {
      const { ctrl, done } = await withTimeout(30000);
      const fd = new FormData();
      const blob = new Blob([wav as unknown as BlobPart], { type: 'audio/wav' });
      fd.append('file', blob, 'audio.wav');
      fd.append('model', 'whisper-1');
      if (lang && lang !== 'auto') {
        fd.append('language', lang);
      }
      const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${openaiKey}` },
        body: fd,
        signal: ctrl.signal,
      });
      done();
      if (res.ok) {
        const data = await res.json();
        if (data?.text && typeof data.text === 'string' && data.text.trim()) {
          return { text: data.text.trim(), provider: 'OpenAI Whisper' };
        }
      }
    } catch (e) {
      console.warn('[transcribeAudioCloud] OpenAI Whisper failed:', e);
    }
  }

  return null;
}


