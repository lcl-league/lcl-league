// Create with AI: talks to the secure "ai-background" Supabase function (the OpenAI key never reaches the browser).
import { sb } from '../lib/supabase';
import { BRAND_PRESETS } from '../engine/presets.js';
import { background } from './proc';

const TEST = import.meta.env.VITE_TEST_AUTH === '1';
export type Quota = { allowed: boolean; used: number; limit: number; max_quality: 'low' | 'medium' | 'high' } | null;

export async function aiQuota(): Promise<Quota | undefined> {
  if (TEST) return { allowed: true, used: 2, limit: 20, max_quality: 'medium' };
  const { data, error } = await sb.rpc('ai_quota');
  if (error) return /function|schema cache|does not exist/i.test(error.message) ? undefined : null;
  return data as Quota;
}
export async function aiGenerate(prompt: string, n: number, quality: string): Promise<{ images: string[]; used?: number; limit?: number }> {
  if (TEST) {   // screenshots only: stand-in pictures drawn locally
    await new Promise(r => setTimeout(r, 400));
    const looks = ['fire', 'lightning', 'night'] as const;
    return { images: Array.from({ length: n }, (_, i) => background({ look: looks[i % 3], a: '#1f6dff', b: '#ff6a00', seed: Date.now() + i }, .5).toDataURL('image/jpeg', .8)) };
  }
  const { data, error } = await sb.functions.invoke('ai-background', { body: { prompt, n, quality } });
  if (error) {
    let m = error.message;
    try { const j = await (error as any).context.json(); m = j.error || m; } catch { /* */ }
    if (/Failed to send|not found|404|FunctionsFetchError|Failed to fetch/i.test(m)) m = 'The AI service isn’t set up on the server yet.';
    throw new Error(m);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

// colour words for a team (from the site's team colour presets)
export function teamColourWords(name?: string): string {
  const k = String(name || '').toLowerCase().replace(/\s+lcl$/, '').trim();
  const p = (BRAND_PRESETS as any)[k];
  return p ? `${p[3]} and ${p[4]}` : '';
}
export const AI_LOOKS: [string, string][] = [
  ['Stadium night', 'a packed floodlit cricket stadium at night, thousands of crowd lights, powerful floodlights with lens flare, thin smoke haze'],
  ['Fire battle', 'roaring flames rising from the bottom corners, glowing embers and sparks, heat haze, dramatic contrast'],
  ['Lightning', 'electric storm sky above the stadium, bright lightning bolts, electric blue glow, rain mist'],
  ['Golden glory', 'golden god-rays from above, floating gold confetti and sparkles, warm championship glow'],
  ['Neon future', 'futuristic neon arena, glowing grid floor, cyan and magenta light strips, sleek reflections'],
  ['Smoke & colour', 'thick coloured smoke clouds swirling from both sides, holi powder bursts, soft spotlight beams']
];
// "Enhance my prompt": adds the details a sports designer would ask for (done here, no AI call needed)
export function enhancePrompt(p: string, o: { a?: string; b?: string; look?: string } = {}) {
  const base = p.trim() || 'A dramatic cricket match background';
  const parts = [base.replace(/[.\s]+$/, '')];
  const ca = teamColourWords(o.a), cb = teamColourWords(o.b);
  if (ca && cb) parts.push(`left half lit in ${ca} tones, right half lit in ${cb} tones, the two colours clashing at a diagonal split in the middle`);
  if (o.look) parts.push(AI_LOOKS.find(x => x[0] === o.look)?.[1] || '');
  parts.push('ultra-detailed cinematic sports promo look, volumetric light, deep shadows, rich colour grading, shallow depth of field on the crowd');
  return parts.filter(Boolean).join('. ') + '.';
}

export const aiAdmin = {
  get: async () => { const { data, error } = await sb.rpc('ai_settings_admin'); if (error) throw new Error(error.message); return data as any; },
  set: async (s: { enabled: boolean; who: string; daily_limit: number; max_quality: string }) => { const { error } = await sb.rpc('ai_settings_set', { p_enabled: s.enabled, p_who: s.who, p_daily_limit: s.daily_limit, p_max_quality: s.max_quality }); if (error) throw new Error(error.message); }
};
