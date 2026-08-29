import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

// 未配置环境变量时页面可正常渲染，仅展示配置引导
export const supabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

// 所有 Supabase 请求 10 秒超时：防止网络挂起导致页面无限 loading
export const QUERY_TIMEOUT_MS = 10_000;

const timeoutFetch: typeof fetch = (input, init) => {
  const outer = init?.signal;
  const signal = outer ? AbortSignal.any([AbortSignal.timeout(QUERY_TIMEOUT_MS), outer]) : AbortSignal.timeout(QUERY_TIMEOUT_MS);
  return fetch(input, { ...init, signal });
};

// 把数据库/网络错误翻译成用户能看懂的指引
export function translateDbError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/relation|schema cache|PGRST205|PGRST202|does not exist/i.test(msg))
    return "数据表还没建：请先在 Supabase SQL Editor 执行 supabase/schema.sql（见 README 第 2 步）";
  if (/JWT|apikey|Invalid API key|Unauthorized/i.test(msg))
    return "Supabase 密钥无效：请检查 .env.local 里的 NEXT_PUBLIC_SUPABASE_ANON_KEY 是否复制完整";
  if (/Failed to fetch|NetworkError|fetch failed|aborted|TimeoutError|signal/i.test(msg))
    return "网络请求失败或超时：请检查本机网络；免费版 Supabase 项目长期不活跃会被暂停，去控制台点 Restore 恢复";
  return msg;
}

let cached: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!cached) {
    cached = createBrowserClient(
      SUPABASE_URL || "https://placeholder.invalid",
      SUPABASE_ANON_KEY || "placeholder-key",
      { global: { fetch: timeoutFetch } }
    );
  }
  return cached;
}

// Supabase Storage 图片上传（bucket: post-images，公开读）
export const IMAGE_BUCKET = "post-images";

export async function uploadImages(files: File[]): Promise<string[]> {
  const urls: string[] = [];
  for (const file of files) {
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase().storage.from(IMAGE_BUCKET).upload(path, file, {
      cacheControl: "3600",
      upsert: false,
    });
    if (error) throw new Error(`图片上传失败：${error.message}`);
    const { data } = supabase().storage.from(IMAGE_BUCKET).getPublicUrl(path);
    urls.push(data.publicUrl);
  }
  return urls;
}
