import { tryCloudProviders, type AiSource } from './providers';
import { callLocalOllama } from './localAi';

export type AiMode = 'local_only' | 'local_then_cloud' | 'cloud';
export type AiFeature = 'standup' | 'commit_generator' | 'weekly_coach' | 'rubber_duck' | 'meeting' | 'finder' | 'general';
export interface AiRouteRequest { feature: AiFeature; prompt: string; system?: string; cloudFields: string[]; allowCloud?: () => Promise<boolean> | boolean; }
export interface AiRouteResult { text: string; source: AiSource; model?: string; cloudUsed: boolean; }

const MODE_KEY = 'cognidev.ai.mode.v1';
const LOG_KEY = 'cognidev.ai.privacy_log.v1';
const SESSION_CONSENT_KEY = 'cognidev.ai.cloud_consent.session';

export function getAiMode(): AiMode {
  try {
    const stored = localStorage.getItem(MODE_KEY) as AiMode | null;
    if (stored === 'local_only' || stored === 'local_then_cloud' || stored === 'cloud') return stored;
    // Existing installations retain their cloud-first behavior until the user chooses a mode.
    if (localStorage.getItem('cognidev.ai.providers.v1')) return 'cloud';
  } catch {}
  return 'local_only';
}

export function setAiMode(mode: AiMode): void { localStorage.setItem(MODE_KEY, mode); }
export function clearAiPrivacyLog(): void { localStorage.removeItem(LOG_KEY); }
export function getAiPrivacyLog(): Array<{ at: string; feature: AiFeature; provider: 'local' | 'cloud' | 'fallback'; fields: string[] }> {
  try { const value = JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); return Array.isArray(value) ? value : []; } catch { return []; }
}
function logAi(feature: AiFeature, provider: 'local' | 'cloud' | 'fallback', fields: string[]) {
  try { localStorage.setItem(LOG_KEY, JSON.stringify([{ at: new Date().toISOString(), feature, provider, fields }, ...getAiPrivacyLog()].slice(0, 50))); } catch {}
}

async function confirmCloud(feature: AiFeature, fields: string[], allowCloud?: () => Promise<boolean> | boolean): Promise<boolean> {
  if (sessionStorage.getItem(SESSION_CONSENT_KEY) === 'true') return true;
  const allowed = allowCloud ? await allowCloud() : typeof window !== 'undefined' && window.confirm(`“${feature}” uchun bulutli AI’ga quyidagi maydonlar yuboriladi: ${fields.join(', ')}. Davom etilsinmi?\n\nOK — shu sessiyada eslab qolish uchun rozilik.`);
  if (allowed) sessionStorage.setItem(SESSION_CONSENT_KEY, 'true');
  return Boolean(allowed);
}

export async function routeAi(request: AiRouteRequest): Promise<AiRouteResult> {
  const mode = getAiMode();
  const local = await callLocalOllama(request.prompt, request.system);
  if (local) { logAi(request.feature, 'local', request.cloudFields); return { text: local.text, source: 'ollama', model: local.model, cloudUsed: false }; }
  if (mode !== 'local_only' && await confirmCloud(request.feature, request.cloudFields, request.allowCloud)) {
    const cloud = await tryCloudProviders(request.prompt, request.system);
    if (cloud) { logAi(request.feature, 'cloud', request.cloudFields); return { text: cloud.text, source: cloud.source, model: cloud.model, cloudUsed: true }; }
  }
  logAi(request.feature, 'fallback', request.cloudFields);
  return { text: '', source: 'fallback', cloudUsed: false };
}
