export interface LocalAiSettings {
  host: string;
  model: string;
}

const SETTINGS_KEY = 'cognidev.ai.local.v1';
export const DEFAULT_LOCAL_AI_SETTINGS: LocalAiSettings = { host: 'http://127.0.0.1:11434', model: '' };

export function validateLoopbackHost(raw: string): string {
  let url: URL;
  try { url = new URL(raw.trim()); } catch { throw new Error('Ollama manzili noto‘g‘ri URL.'); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Ollama faqat HTTP/HTTPS manzilni qabul qiladi.');
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  if (!['127.0.0.1', 'localhost', '::1'].includes(hostname)) {
    throw new Error('Maxfiylik uchun Ollama faqat 127.0.0.1, localhost yoki ::1 hostida bo‘lishi mumkin.');
  }
  return `${url.protocol}//${hostname === '::1' ? `[${hostname}]` : hostname}${url.port ? `:${url.port}` : ''}`;
}

export function getLocalAiSettings(): LocalAiSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalAiSettings>;
      return { host: validateLoopbackHost(parsed.host || DEFAULT_LOCAL_AI_SETTINGS.host), model: parsed.model || '' };
    }
  } catch {}
  return DEFAULT_LOCAL_AI_SETTINGS;
}

export function setLocalAiSettings(patch: Partial<LocalAiSettings>): LocalAiSettings {
  const next = { ...getLocalAiSettings(), ...patch, host: validateLoopbackHost(patch.host || getLocalAiSettings().host) };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

export async function checkLocalOllama(settings = getLocalAiSettings()): Promise<{ online: boolean; models: string[]; selectedModel?: string; error?: string }> {
  try {
    const host = validateLoopbackHost(settings.host);
    const response = await fetch(`${host}/api/tags`, { signal: AbortSignal.timeout(2500) });
    if (!response.ok) return { online: false, models: [], error: `Ollama HTTP ${response.status}` };
    const data = await response.json() as { models?: Array<{ name?: string }> };
    const models = (data.models ?? []).map((model) => model.name || '').filter(Boolean);
    return { online: true, models, selectedModel: settings.model || models[0] };
  } catch (error) {
    return { online: false, models: [], error: error instanceof Error ? error.message : 'Ollama ulanmagan' };
  }
}

export async function callLocalOllama(prompt: string, system = '', settings = getLocalAiSettings(), timeoutMs = 35000): Promise<{ text: string; model: string } | null> {
  const status = await checkLocalOllama(settings);
  const model = settings.model || status.selectedModel;
  if (!status.online || !model) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${validateLoopbackHost(settings.host)}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt: system ? `${system}\n\n${prompt}` : prompt, stream: false, options: { num_predict: 700 } }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = await response.json() as { response?: string };
    return data.response?.trim() ? { text: data.response.trim(), model } : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

export async function pullLocalModel(model: string, onProgress?: (text: string) => void, settings = getLocalAiSettings()): Promise<void> {
  if (!model.trim()) throw new Error('Model nomini kiriting.');
  const response = await fetch(`${validateLoopbackHost(settings.host)}/api/pull`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: model.trim(), stream: true }),
  });
  if (!response.ok || !response.body) throw new Error(`Ollama model yuklash xatosi: HTTP ${response.status}`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    for (const line of decoder.decode(value).split('\n').filter(Boolean)) {
      try { const item = JSON.parse(line) as { status?: string; completed?: number; total?: number }; onProgress?.(`${item.status || ''}${item.total ? ` ${Math.round(((item.completed || 0) / item.total) * 100)}%` : ''}`); } catch {}
    }
  }
}
