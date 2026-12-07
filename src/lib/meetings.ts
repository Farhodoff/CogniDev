import type { MeetingItem, MeetingAiConfig, MeetingActionItem } from './types';
import { routeAi } from './aiRouter';

export const DEFAULT_MEETINGS_AI_CONFIG: MeetingAiConfig = {
  useDedicatedKey: false,
  provider: 'gemini',
  apiKey: '',
  model: 'gemini-2.0-flash',
  sttEngine: 'rubai',
  noiseSuppression: true,
  autoGainControl: true,
  echoCancellation: true,
};

const LS_CONFIG_KEY = 'cognidev.meetings.ai_config.v1';

export function getMeetingAiConfig(): MeetingAiConfig {
  try {
    const raw = localStorage.getItem(LS_CONFIG_KEY);
    if (raw) {
      return { ...DEFAULT_MEETINGS_AI_CONFIG, ...JSON.parse(raw) };
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_MEETINGS_AI_CONFIG;
}

export function saveMeetingAiConfig(cfg: MeetingAiConfig): void {
  try {
    localStorage.setItem(LS_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    /* ignore */
  }
}

export const INITIAL_MEETINGS: MeetingItem[] = [];

export type MeetingTemplateId = 'general' | 'standup' | 'one_on_one' | 'tech_review' | 'retro_planning';

export interface MeetingTemplateOption {
  id: MeetingTemplateId;
  label: string;
  icon: string;
  badge: string;
  description: string;
  systemPromptAddition: string;
}

export const MEETING_TEMPLATES: MeetingTemplateOption[] = [
  {
    id: 'general',
    label: 'Umumiy Uchrashuv',
    icon: '🌐',
    badge: 'General',
    description: 'Biznes va umumiy jamoa uchrashuvlari, strategik kelishuvlar',
    systemPromptAddition: `Umumiy yig'ilish uslubida tahlil qiling: asosiy muhokama mavzulari, strategik xulosalar va umumiy topshiriqlarni belgilang.`,
  },
  {
    id: 'standup',
    label: 'Daily Standup / Scrum',
    icon: '⚡',
    badge: 'Standup',
    description: 'Kecha nima qilindi, bugun nima rejalashtirildi va to‘siqlar (Blockers)',
    systemPromptAddition: `Daily Standup / Scrum formati:
- Summary qismida har bir ishtirokchining bugungi rejasi va to'siqlari (blockers) haqida umumiy hisobot bering.
- decisions ga qabul qilingan reja yoki konsensuslarni yozing.
- action_items ga aynan bugun qilinadigan ishlar va to'siqlarni yechish topshiriqlarini 'P0 Blocker' yoki 'High Priority' bilan kiriting.
- key_takeaways ga eng muhim to'siqlar va e'tibor qaratilishi kerak bo'lgan masalalarni yozing.`,
  },
  {
    id: 'one_on_one',
    label: '1-on-1 Suhbat',
    icon: '👥',
    badge: '1-on-1',
    description: 'Xodim holati, motivatsiya, o‘zaro fikr-mulohaza (feedback) va rivojlanish',
    systemPromptAddition: `1-on-1 yakkama-yakka suhbat formati:
- Summary qismida xodimning kayfiyati, joriy ishlardan qoniqishi, duch kelayotgan qiyinchiliklari va maqsadlarini ifodalang.
- decisions ga ikkala tomon kelishib olgan tamoyillar va kelgusi rejani yozing.
- action_items ga xodim va rahbar bajarishi kerak bo'lgan shaxsiy va professional rivojlanish qadamlarini qo'shing.
- key_takeaways ga xodim motivatsiyasi, unga kerakli yordam va berilgan fikr-mulohazalarni (feedback) yozing.`,
  },
  {
    id: 'tech_review',
    label: 'Texnik / Architecture Review',
    icon: '🏗️',
    badge: 'Tech / ADR',
    description: 'Arxitektura qarorlari (ADR), kod tahlili, texnik qarz va tizim xavflari',
    systemPromptAddition: `Texnik arxitektura va Code Review formati (ADR uslubida):
- Summary qismida texnik muammo va tavsiya etilgan yechimlar haqida aniq muhandislik tahlilini bering.
- decisions ga qabul qilingan texnik arxitektura qarorini (Architectural Decision Record - nima sababdan tanlandi, qanday alternativalar rad etildi) yozing.
- action_items ga refaktoring, kod yozish, testlash yoki DevOps bo'yicha texnik topshiriqlarni aniq yozing.
- key_takeaways ga tizim barqarorligi, xavfsizlik, miqyoslanish (scalability) va texnik qarz xavflarini kiriting.`,
  },
  {
    id: 'retro_planning',
    label: 'Sprint Rejalashtirish & Retro',
    icon: '🎯',
    badge: 'Sprint / Retro',
    description: 'Nimalar yaxshi bo‘ldi, nimani yaxshilash kerak va keyingi sprint maqsadlari',
    systemPromptAddition: `Sprint Rejalashtirish va Retrospektiva formati:
- Summary qismida sprint natijalari, yakunlangan vazifalar va umumiy sur'at (velocity) haqida xulosa bering.
- decisions ga jamoa nimani boshlaydi (Start), nimani to'xtatadi (Stop) va nimani davom ettiradi (Continue) kabi kelishuvlarni yozing.
- action_items ga keyingi sprintga kiritiladigan ustuvor backlog vazifalarini yozing.
- key_takeaways ga retrospektivaning asosiy saboqlari va jarayonni yaxshilash g'oyalarini yozing.`,
  },
];

export function getMeetingTemplate(id?: string): MeetingTemplateOption {
  return MEETING_TEMPLATES.find((t) => t.id === id) || MEETING_TEMPLATES[0];
}

export interface MeetingAnalysisResult {
  title: string;
  summary: string;
  decisions: string[];
  action_items: MeetingActionItem[];
  key_takeaways: string[];
  providerUsed: string;
  modelUsed: string;
  templateUsed?: MeetingTemplateId;
}

/**
 * Calls Dedicated AI endpoint or system-enabled cloud provider to parse meeting transcript.
 */
export async function analyzeMeetingWithAi(
  transcript: string,
  _cfgOverride?: MeetingAiConfig,
  templateId: MeetingTemplateId = 'general',
  liveNotes?: string
): Promise<MeetingAnalysisResult> {
  const template = getMeetingTemplate(templateId);

  const systemPrompt = `Siz professional AI kotib va transkript tahlilchisisiz.
Uchrashuv formati: ${template.label} (${template.badge}).
${liveNotes?.trim() ? "\nEslatma: Foydalanuvchi uchrashuv davomida qaydlar yozib borgan, ularni mazmunda inobatga oling." : ""}

Quyidagi audio/uchrashuv transkriptini tahlil qiling va FAQAT quyidagi JSON formatida javob bering:

{
  "title": "Audio yoki uchrashuv mavzusini ifodalovchi qisqa sarlavha",
  "summary": "Transkriptning aniq, tushunarli va qisqa mazmuni (3-5 jumla, o'zbek tilida). Faqat matnda aytilgan gaplarga tayaning, o'ylab topilgan vazifa yoki taxmin qo'shmang.",
  "key_takeaways": [
    "Matndagi muhim fikr 1",
    "Matndagi muhim fikr 2"
  ]
}

Hech qanday boshqa so'z, task ro'yxati yoki markdown belgilarisiz faqat toza JSON bering.`;

  let userPrompt = `Uchrashuv transkripti:\n\n${transcript}`;
  if (liveNotes?.trim()) {
    userPrompt += `\n\n━━━━━━━━━━━━━━━━━━━━\nUchrashuv davomida yozilgan jonli qaydlar va kun tartibi:\n${liveNotes.trim()}`;
  }

  const routed = await routeAi({ feature: 'meeting', prompt: userPrompt, system: systemPrompt, cloudFields: ['meeting transcript', 'live notes', 'meeting template'] });
  if (routed.text) {
    const parsed = parseMeetingJson(routed.text, routed.source, routed.model || 'local');
    if (parsed) return parsed;
  }
  if (routed.source === 'fallback') return ruleBasedMeetingAnalysis(transcript);

  // The router owns every provider attempt. Keep this deterministic fallback local.
  return ruleBasedMeetingAnalysis(transcript);
}

/**
 * Ask a specific question about the meeting.
 * Evaluates in order:
 * 1. Dedicated Key (Gemini 2.0 Flash / OpenAI / Groq / DeepSeek)
 * 2. Global Cloud Providers (if enabled in settings)
 * 3. Local Ollama (if any model is running locally)
 * 4. Context-aware intelligent semantic extractor (summaries, decisions, tasks, assignees, quotes)
 */
export async function askMeetingQuestion(
  transcript: string,
  question: string,
  contextMeeting?: Partial<MeetingItem> | null,
  _cfgOverride?: MeetingAiConfig
): Promise<string> {
  const systemPrompt = `Siz uchrashuv va audio yozuvlar bo'yicha aqlli yordamchisiz.
Quyida transkript berilgan. Foydalanuvchining savoliga FAQAT shu transkript ma'lumotlariga tayanib, aniq va lo'nda o'zbek tilida javob bering.
Agar transkriptda bu haqida aytilmagan bo'lsa, "Transkriptda bu mavzu tilga olinmagan" deb ochiq ayting.`;

  // Katta transkriptlar uchun savolga mos qismlarni + boshi/oxirini tanlab olish
  let contextTranscript = transcript;
  if (transcript.length > 24000) {
    const words = question
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3);
    const chunks: string[] = [];
    const chunkSize = 2500;
    for (let i = 0; i < transcript.length; i += chunkSize) {
      chunks.push(transcript.slice(i, i + chunkSize));
    }
    const scored = chunks.map((chunk, idx) => {
      const lower = chunk.toLowerCase();
      const hits = words.reduce((acc, w) => acc + (lower.includes(w) ? 1 : 0), 0);
      return { chunk, idx, hits };
    });
    const topChunks = scored
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 6)
      .sort((a, b) => a.idx - b.idx)
      .map((s) => s.chunk);
    const head = transcript.slice(0, 4000);
    const tail = transcript.slice(-3000);
    contextTranscript = `[BOSHI]\n${head}\n\n[SAVOLGA MOS QISMLAR]\n${topChunks.join('\n...\n')}\n\n[OXIRI]\n${tail}`;
  }

  const userPrompt = `Transkript:\n${contextTranscript}\n\nSavol: ${question}`;
  const routed = await routeAi({ feature: 'meeting', prompt: userPrompt, system: systemPrompt, cloudFields: ['meeting transcript', 'user question'] });
  if (routed.text) return routed.text;
  if (routed.source === 'fallback') return smartMeetingAnswer(transcript, question, contextMeeting);

  // The router owns every provider attempt. Keep this deterministic fallback local.
  return smartMeetingAnswer(transcript, question, contextMeeting);
}

function smartMeetingAnswer(
  transcript: string,
  question: string,
  contextMeeting?: Partial<MeetingItem> | null
): string {
  const qClean = question.trim().toLowerCase();

  // Extract clean sentences from transcript
  const rawSentences = transcript
    .split(/(?<=[.!?\n])\s+/)
    .map((s) => s.trim().replace(/^[-•*#\d.]+\s*/, ''))
    .filter((s) => s.length > 5);

  // A. Summary / Mazmun / Xulosa
  if (/(xulosa|mazmun|nima haqida|mavzu|summary|haqida gap|qisqacha)/i.test(qClean)) {
    if (contextMeeting?.summary && !contextMeeting.summary.includes('Uchrashuv yozib olindi')) {
      const takeaways = (contextMeeting.key_takeaways || []).map((t) => `• ${t}`).join('\n');
      return `Uchrashuvning qisqacha mazmuni:\n\n${contextMeeting.summary}${takeaways ? `\n\nAsosiy xulosalar:\n${takeaways}` : ''}`;
    }
    const keyPoints = rawSentences.slice(0, 3).map((s) => `• ${s}`).join('\n');
    return `Uchrashuvdan olingan asosiy xulosalar:\n\n${keyPoints || (transcript.length > 200 ? transcript.slice(0, 200) + '...' : transcript)}`;
  }

  // B. Decisions / Qarorlar
  if (/(qaror|kelishil|kelishuv|to'xtam|decision|natija|tanlandi)/i.test(qClean)) {
    if (contextMeeting?.decisions && contextMeeting.decisions.length > 0) {
      return `Uchrashuvda qabul qilingan qarorlar:\n\n${contextMeeting.decisions.map((d, i) => `${i + 1}. ${d}`).join('\n')}`;
    }
    const decisionMatches = rawSentences.filter((s) =>
      /(kelishdik|qaror|to'xtaldik|tanladik|ma'qul|tasdiq|kelishuv|hal bo'ldi)/i.test(s)
    );
    if (decisionMatches.length > 0) {
      return `Uchrashuvda kelishilgan asosiy bandlar:\n\n${decisionMatches.slice(0, 5).map((d, i) => `${i + 1}. ${d}`).join('\n')}`;
    }
    return `Uchrashuv davomida alohida rasmiy qaror nomi keltirilmagan. Muhokama qilingan masalalar transkripsiyada saqlangan.`;
  }

  // C. Tasks / Action items / Assignees
  if (/(vazifa|topshiriq|kimga|mas'ul|task|assignee|kim nima|bajaradi|qilishi)/i.test(qClean)) {
    if (contextMeeting?.action_items && contextMeeting.action_items.length > 0) {
      return `Uchrashuv bo'yicha belgilangan topshiriqlar:\n\n${contextMeeting.action_items
        .map(
          (a, i) =>
            `${i + 1}. ${a.text} — Mas'ul: ${a.assignee || 'Jamoa'}${a.due_date ? ` (Muddati: ${a.due_date})` : ''}`
        )
        .join('\n')}`;
    }
    const taskMatches = rawSentences.filter((s) =>
      /(kerak|qilsin|bajarilsin|vazifa|topshiriq|yozsin|tayyorla|mas'ul)/i.test(s)
    );
    if (taskMatches.length > 0) {
      return `Transkriptdan aniqlangan harakatlar va topshiriqlar:\n\n${taskMatches.slice(0, 5).map((t, i) => `${i + 1}. ${t}`).join('\n')}`;
    }
    return `Transkriptda aniq taqsimlangan topshiriqlar qayd etilmagan.`;
  }

  // D. Next Plan / Reja
  if (/(keyingi|reja|keyin nima|qadam|next|plan|muddat|qachon)/i.test(qClean)) {
    const futureMatches = rawSentences.filter((s) =>
      /(ertaga|keyin|rejada|hafta|ko'rib chiqamiz|boshlaymiz|kelasi|tayyor)/i.test(s)
    );
    if (futureMatches.length > 0) {
      return `Keyingi rejalar va kutilayotgan ishlar:\n\n${futureMatches.slice(0, 4).map((f, i) => `${i + 1}. ${f}`).join('\n')}`;
    }
    if (contextMeeting?.action_items?.length) {
      return `Keyingi navbatda bajariladigan ishlar:\n\n${contextMeeting.action_items.map((a, i) => `${i + 1}. ${a.text}`).join('\n')}`;
    }
  }

  // E. Semantic keyword search in transcript
  const stopWords = new Set([
    'uchrashuv', 'haqida', 'nima', 'qanday', 'qachon', 'kim', 'nega', 'qaysi',
    'bilan', 'uchun', 'bo\'yicha', 'deb', 'edi', 'bor', 'yo\'q', 'kerak', 'transkript',
    'transkripsiya', 'bormi', 'ekan', 'ham', 'bu', 'shu', 'o\'sha', 'va'
  ]);
  const queryTokens = qClean
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));

  if (queryTokens.length > 0) {
    const scored = rawSentences.map((sent) => {
      const lower = sent.toLowerCase();
      let score = 0;
      for (const tok of queryTokens) {
        if (lower.includes(tok)) score += 1;
      }
      return { sent, score };
    }).filter((x) => x.score > 0);

    scored.sort((a, b) => b.score - a.score);

    if (scored.length > 0) {
      const matchedQuotes = scored.slice(0, 4).map((s) => `• "${s.sent}"`).join('\n');
      return `Transkriptdan savolingiz bo'yicha tegishli parchalar:\n\n${matchedQuotes}\n\nUchrashuvda ushbu mavzu yuzasidan yuqoridagi fikrlar bildirildi.`;
    }
  }

  // Fallback: clear and honest, referencing real context
  const sampleSentences = rawSentences.slice(0, 2).map((s) => `• ${s}`).join('\n');
  return `Transkriptda ushbu savol bo'yicha aniq ma'lumot topilmadi.\n\nUchrashuvda tilga olingan asosiy fikrlar:\n${sampleSentences || 'Transkripsiya matni mavjud.'}\n\nQisqacha xulosa yoki vazifalarni bilish uchun quyidagi tayyor tugmalardan foydalanishingiz mumkin.`;
}

/**
 * Uses AI to identify speaker turns and format the transcript with speaker tags.
 */
export async function diarizeTranscriptWithAi(
  transcript: string,
  _cfgOverride?: MeetingAiConfig
): Promise<string> {
  const systemPrompt = `Siz professional audio kotib va nutq tahlilchisi (Speech Diarization AI) mutaxassisiz.
Quyidagi uchrashuv transkriptini diqqat bilan o'rganing va gapiruvchi turli shaxslarni (spikerlarni) mantiqiy dialog ko'rinishida ajrating.
Har bir yangi spiker uchun aniq quyidagi formatda yangi qatordan yozing:
[Spiker 1]: Matn...
[Spiker 2]: Javob matni...
[Spiker 1]: Keyingi fikr...

Agar matnda gapiruvchilarning ismlari aytilgan bo'lsa (masalan: "Farhod", "Sardor", "Lola"), [Farhod], [Sardor] kabi aniq ismlardan foydalaning.
Faqat spikerlarga ajratilgan toza transkript matnini qaytaring, boshqa hech qanday izoh yoki kirish so'zi qo'shmang.`;

  const userPrompt = `Uchrashuv transkripti:\n\n${transcript}`;

  const routed = await routeAi({ feature: 'meeting', prompt: userPrompt, system: systemPrompt, cloudFields: ['meeting transcript'] });
  if (routed.text.trim()) return routed.text.trim();

  // Deterministic fallback: alternate every 2-3 sentences between Spiker 1 and Spiker 2
  const sentences = transcript.split(/(?<=[.!?\n])\s+/).filter((s) => s.trim().length > 0);
  if (sentences.length <= 1) return `[Spiker 1]: ${transcript}`;

  let out = '';
  let currentSpeaker = 1;
  let countInTurn = 0;

  for (let i = 0; i < sentences.length; i++) {
    if (countInTurn === 0) {
      out += (out ? '\n\n' : '') + `[Spiker ${currentSpeaker}]: ${sentences[i]}`;
    } else {
      out += ' ' + sentences[i];
    }
    countInTurn++;
    if (countInTurn >= 2) {
      currentSpeaker = currentSpeaker === 1 ? 2 : 1;
      countInTurn = 0;
    }
  }

  return out;
}

/**
 * Renames a speaker tag across the entire transcript (e.g. "[Spiker 1]" -> "[Farhod]").
 */
export function renameSpeakerInTranscript(
  transcript: string,
  oldName: string,
  newName: string
): string {
  if (!oldName.trim() || !newName.trim()) return transcript;
  const cleanOld = oldName.replace(/^\[+|\]+$/g, '').trim();
  const cleanNew = newName.replace(/^\[+|\]+$/g, '').trim();
  const escaped = cleanOld.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\[${escaped}\\]`, 'gi');
  return transcript.replace(regex, `[${cleanNew}]`);
}


function parseMeetingJson(raw: string, provider: string, model: string): MeetingAnalysisResult | null {
  try {
    let clean = raw.trim();
    if (clean.startsWith('```json')) clean = clean.slice(7);
    if (clean.startsWith('```')) clean = clean.slice(3);
    if (clean.endsWith('```')) clean = clean.slice(0, -3);
    clean = clean.trim();

    const json = JSON.parse(clean);
    return {
      title: json.title || 'Audio xulosasi',
      summary: json.summary || 'Transkript tahlil qilindi.',
      decisions: [],
      action_items: [],
      key_takeaways: Array.isArray(json.key_takeaways) ? json.key_takeaways : [],
      providerUsed: provider,
      modelUsed: model,
    };
  } catch {
    return null;
  }
}

function ruleBasedMeetingAnalysis(transcript: string): MeetingAnalysisResult {
  const lines = transcript
    .split(/(?<=[.!?\n])\s+/)
    .map((l) => l.trim().replace(/^[-•*#\d.]+\s*/, ''))
    .filter((l) => l.length > 4);

  const title = lines[0]?.slice(0, 50) || 'Audio Yozuv & Transkript';

  const summary =
    lines.length > 1
      ? lines.slice(0, 4).join('. ').replace(/\.\.+/g, '.') + '.'
      : lines[0] || transcript.slice(0, 200) || 'Audio transkripsiyasi saqlandi.';

  return {
    title,
    summary,
    decisions: [],
    action_items: [],
    key_takeaways: [],
    providerUsed: 'Lokal Tahlil',
    modelUsed: 'summary-parser',
  };
}

/**
 * Exports meeting data to clean Markdown.
 */
export function exportMeetingToMarkdown(m: MeetingItem): string {
  const mins = Math.floor(m.duration / 60);
  const secs = m.duration % 60;
  const timeStr = `${mins}m ${secs}s`;

  return `# 🎙️ ${m.title}
**Sana:** ${new Date(m.date).toLocaleString('uz-UZ')}  
**Davomiyligi:** ${timeStr}  
**Teglar:** ${m.tags.map((t) => `#${t}`).join(' ')}

---

## 📌 Qisqacha Mazmun
${m.summary ?? 'Mavjud emas.'}

## 🎯 Qabul qilingan Qarorlar
${(m.decisions ?? []).map((d) => `- [x] ${d}`).join('\n') || '- Qarorlar qayd etilmagan'}

## ✅ Vazifalar va Topshiriqlar
${(m.action_items ?? []).map((a) => `- [ ] **${a.text}** — *Mas'ul:* ${a.assignee ?? 'Jamoa'} | *Muddati:* ${a.due_date ?? 'Belgilanmagan'} [${a.priority ?? 'Normal'}]`).join('\n') || '- Vazifalar yo\'q'}

## 💡 Asosiy Xulosalar
${(m.key_takeaways ?? []).map((k) => `• ${k}`).join('\n') || '- Xulosalar yo\'q'}

---

## 📑 Transkripsiya
\`\`\`
${m.transcript}
\`\`\`
`;
}

/**
 * Exports meeting data to Telegram Markdown format.
 */
export function exportMeetingToTelegram(m: MeetingItem): string {
  const mins = Math.floor((m.duration || 0) / 60);
  const secs = (m.duration || 0) % 60;
  const timeStr = `${mins > 0 ? `${mins} daq ` : ''}${secs} soniya`;
  const dateStr = new Date(m.date).toLocaleString('uz-UZ', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  let out = `🎙 *${m.title}*\n`;
  out += `📅 ${dateStr} | ⏱ ${timeStr}\n`;
  if (m.tags?.length) {
    out += `${m.tags.map((t) => `#${t.replace(/\s+/g, '_')}`).join(' ')}\n`;
  }
  out += `\n━━━━━━━━━━━━━━━━━━━━\n\n`;

  if (m.summary) {
    out += `📝 *Qisqacha mazmun:*\n${m.summary}\n\n`;
  }

  if (m.decisions?.length) {
    out += `💡 *Qabul qilingan qarorlar:*\n`;
    m.decisions.forEach((d) => {
      out += `• ${d}\n`;
    });
    out += `\n`;
  }

  if (m.action_items?.length) {
    out += `🎯 *Topshiriqlar (Action Items):*\n`;
    m.action_items.forEach((a) => {
      const status = a.completed ? '✅' : '▫️';
      const assignee = a.assignee ? ` — @${a.assignee}` : '';
      const due = a.due_date ? ` (⏰ ${a.due_date})` : '';
      const priority = a.priority && a.priority !== 'Normal' ? ` [${a.priority}]` : '';
      out += `${status} ${a.text}${assignee}${due}${priority}\n`;
    });
    out += `\n`;
  }

  if (m.key_takeaways?.length) {
    out += `📌 *Asosiy xulosalar:*\n`;
    m.key_takeaways.forEach((k) => {
      out += `• ${k}\n`;
    });
    out += `\n`;
  }

  return out.trim();
}

/**
 * Exports meeting data to Slack mrkdwn format.
 */
export function exportMeetingToSlack(m: MeetingItem): string {
  const mins = Math.floor((m.duration || 0) / 60);
  const secs = (m.duration || 0) % 60;
  const timeStr = `${mins > 0 ? `${mins}m ` : ''}${secs}s`;
  const dateStr = new Date(m.date).toLocaleString('uz-UZ');

  let out = `*🎙 ${m.title}*\n`;
  out += `_${dateStr} | Davomiyligi: ${timeStr}_\n\n`;

  if (m.summary) {
    out += `*📝 Qisqacha Mazmun:*\n> ${m.summary.replace(/\n/g, '\n> ')}\n\n`;
  }

  if (m.decisions?.length) {
    out += `*💡 Qabul qilingan qarorlar:*\n`;
    m.decisions.forEach((d) => {
      out += `• ${d}\n`;
    });
    out += `\n`;
  }

  if (m.action_items?.length) {
    out += `*🎯 Topshiriqlar:*\n`;
    m.action_items.forEach((a) => {
      const box = a.completed ? '[x]' : '[ ]';
      const assignee = a.assignee ? ` _(${a.assignee})_` : '';
      const due = a.due_date ? ` \`Muddat: ${a.due_date}\`` : '';
      const prio = a.priority && a.priority !== 'Normal' ? ` *${a.priority}*` : '';
      out += `• ${box} *${a.text}*${assignee}${due}${prio}\n`;
    });
    out += `\n`;
  }

  if (m.key_takeaways?.length) {
    out += `*📌 Asosiy Xulosalar:*\n`;
    m.key_takeaways.forEach((k) => {
      out += `• ${k}\n`;
    });
    out += `\n`;
  }

  return out.trim();
}

/**
 * Exports meeting data to human-readable plain text.
 */
export function exportMeetingToPlainText(m: MeetingItem): string {
  const mins = Math.floor((m.duration || 0) / 60);
  const secs = (m.duration || 0) % 60;
  const timeStr = `${mins > 0 ? `${mins}m ` : ''}${secs}s`;
  const dateStr = new Date(m.date).toLocaleString('uz-UZ');

  let out = `========================================\n`;
  out += `  UCHRASHUV: ${m.title.toUpperCase()}\n`;
  out += `  Sana: ${dateStr} | Davomiyligi: ${timeStr}\n`;
  out += `========================================\n\n`;

  if (m.summary) {
    out += `[QISQACHA MAZMUN]\n${m.summary}\n\n`;
  }

  if (m.decisions?.length) {
    out += `[QABUL QILINGAN QARORLAR]\n`;
    m.decisions.forEach((d, i) => {
      out += `  ${i + 1}. ${d}\n`;
    });
    out += `\n`;
  }

  if (m.action_items?.length) {
    out += `[TOPSHIRIQLAR VA VAZIFALAR]\n`;
    m.action_items.forEach((a, i) => {
      const status = a.completed ? '[BAJARILDI]' : '[KUTILMOQDA]';
      const assignee = a.assignee ? ` | Mas'ul: ${a.assignee}` : '';
      const due = a.due_date ? ` | Muddat: ${a.due_date}` : '';
      const prio = a.priority ? ` | Prioritet: ${a.priority}` : '';
      out += `  ${i + 1}. ${status} ${a.text}${assignee}${due}${prio}\n`;
    });
    out += `\n`;
  }

  if (m.key_takeaways?.length) {
    out += `[ASOSIY XULOSALAR]\n`;
    m.key_takeaways.forEach((k) => {
      out += `  • ${k}\n`;
    });
    out += `\n`;
  }

  if (m.transcript) {
    out += `----------------------------------------\n`;
    out += `[TRANSKRIPT]\n${m.transcript}\n`;
  }

  return out.trim();
}

/**
 * Helper to download text file to local filesystem.
 */
export function downloadTextFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Text-to-Speech (TTS) reader for meeting summary using Web Speech API.
 */
export function speakText(
  text: string,
  onStart?: () => void,
  onEnd?: () => void
): { stop: () => void } {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { stop: () => {} };
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1.0;
  utterance.pitch = 1.0;

  // Prefer Uzbek or English voice
  const voices = window.speechSynthesis.getVoices();
  const uzVoice = voices.find((v) => v.lang.startsWith('uz') || v.lang.startsWith('tr') || v.lang.startsWith('ru'));
  if (uzVoice) utterance.voice = uzVoice;

  utterance.onstart = () => onStart?.();
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();

  window.speechSynthesis.speak(utterance);

  return {
    stop: () => {
      window.speechSynthesis.cancel();
      onEnd?.();
    },
  };
}
