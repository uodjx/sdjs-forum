"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { LogIn } from "lucide-react";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { toEmail } from "@/lib/utils";
import { NotConfigured } from "@/components/ui";
import { toast } from "sonner";

const schema = z.object({
  username: z.string().trim().min(1, "请输入用户名"),
  password: z.string().min(1, "请输入密码"),
});
type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const router = useRouter();
  const { refresh } = useSession();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    const account = values.username.trim();
    // 用户名直接登录；输入完整邮箱则按邮箱登录
    const email = account.includes("@") ? account : toEmail(account);
    const { error } = await supabase().auth.signInWithPassword({ email, password: values.password });
    if (error) {
      const msg = error.message;
      if (msg.includes("Invalid login")) toast.error("用户名或密码不对", { duration: 5000 });
      else if (msg.includes("not confirmed"))
        toast.error("账号还未激活：请到 Supabase 后台 Authentication → Providers → Email 关闭 Confirm email 后重试（详见 README 第 3 步）", { duration: 9000 });
      else if (msg.includes("Too many")) toast.error("尝试太频繁，请一分钟后再试", { duration: 5000 });
      else if (/Failed to fetch|NetworkError|timeout/i.test(msg))
        toast.error("连接不上数据库：检查网络，或确认 Supabase 项目未暂停（免费版会自动暂停）", { duration: 7000 });
      else toast.error(msg, { duration: 6000 });
      return;
    }
    await refresh();
    toast.success("欢迎回来！");
    router.push("/");
  };

  if (!supabaseConfigured) return <NotConfigured feature="登录" />;

  return (
    <div className="mx-auto max-w-sm py-10">
      <div className="mb-6 text-center">
        <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand text-white">
          <LogIn size={22} />
        </span>
        <h1 className="text-xl font-semibold tracking-tight">登录学生论坛</h1>
        <p className="mt-1 text-[13px] text-text2">山东技师学院学生论坛 · 和全校同学一起聊起来</p>
      </div>
      <form onSubmit={handleSubmit(onSubmit)} className="card space-y-4 p-5" noValidate>
        <div>
          <label htmlFor="username" className="mb-1 block text-[13px] font-medium">
            用户名
          </label>
          <input
            id="username"
            autoComplete="username"
            placeholder="注册时的用户名"
            className="input-base w-full px-3 py-2"
            {...register("username")}
          />
          {errors.username && <p className="mt-1 text-xs text-red">{errors.username.message}</p>}
        </div>
        <div>
          <label htmlFor="password" className="mb-1 block text-[13px] font-medium">
            密码
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            className="input-base w-full px-3 py-2"
            {...register("password")}
          />
          {errors.password && <p className="mt-1 text-xs text-red">{errors.password.message}</p>}
        </div>
        <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
          {isSubmitting ? "登录中…" : "登录"}
        </button>
        <p className="text-center text-[13px] text-text2">
          还没有账号？{" "}
          <Link href="/register" className="font-medium text-brand hover:underline">
            去注册
          </Link>
        </p>
      </form>
    </div>
  );
}
