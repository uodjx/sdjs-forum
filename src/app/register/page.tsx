"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { UserPlus } from "lucide-react";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { toEmail } from "@/lib/utils";
import { NotConfigured } from "@/components/ui";
import { toast } from "sonner";

const USERNAME_RE = /^[\u4e00-\u9fa5A-Za-z0-9_]{2,20}$/;

const schema = z
  .object({
    username: z.string().trim().regex(USERNAME_RE, "用户名 2-20 位，只能是中文、字母、数字或下划线"),
    anonName: z.string().trim().max(20, "匿名昵称最长 20 字").optional(),
    password: z.string().min(6, "密码至少 6 位"),
    password2: z.string(),
  })
  .refine((d) => d.password === d.password2, {
    message: "两次密码输入不一致",
    path: ["password2"],
  });
type FormValues = z.infer<typeof schema>;

export default function RegisterPage() {
  const router = useRouter();
  const { refresh } = useSession();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (v: FormValues) => {
    const username = v.username.trim();
    const { data, error } = await supabase().auth.signUp({
      email: toEmail(username),
      password: v.password,
      options: {
        data: {
          username,
          anonymous_name: v.anonName?.trim() || "匿名同学",
        },
      },
    });
    if (error) {
      if (error.message.includes("already registered")) toast.error("这个用户名被占了，换一个试试");
      else toast.error(error.message);
      return;
    }
    if (data.user && !data.session) {
      toast.error(
        "注册成功但需要确认邮箱：请到 Supabase 后台 Authentication → Providers → Email 关闭 Confirm email（README 第 3 步），老用户在 Authentication → Users 里手动 Confirm 后即可登录",
        { duration: 10000 }
      );
      router.push("/login");
      return;
    }
    await refresh();
    toast.success("注册成功，欢迎加入！");
    router.push("/");
  };

  if (!supabaseConfigured) return <NotConfigured feature="注册" />;

  return (
    <div className="mx-auto max-w-sm py-10">
      <div className="mb-6 text-center">
        <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand text-white">
          <UserPlus size={22} />
        </span>
        <h1 className="text-xl font-semibold tracking-tight">加入学生论坛</h1>
        <p className="mt-1 text-[13px] text-text2">山东技师学院学生论坛 · 用户名 + 密码即可，无需手机号</p>
      </div>
      <form onSubmit={handleSubmit(onSubmit)} className="card space-y-4 p-5" noValidate>
        <div>
          <label htmlFor="username" className="mb-1 block text-[13px] font-medium">
            用户名 <span className="font-normal text-text2">（将显示在帖子旁）</span>
          </label>
          <input
            id="username"
            autoComplete="username"
            placeholder="如：机电小王"
            className="input-base w-full px-3 py-2"
            {...register("username")}
          />
          {errors.username && <p className="mt-1 text-xs text-red">{errors.username.message}</p>}
        </div>
        <div>
          <label htmlFor="anon" className="mb-1 block text-[13px] font-medium">
            匿名昵称 <span className="font-normal text-text2">（发匿名帖/树洞时显示，可留空）</span>
          </label>
          <input id="anon" placeholder="默认：匿名同学" className="input-base w-full px-3 py-2" {...register("anonName")} />
          {errors.anonName && <p className="mt-1 text-xs text-red">{errors.anonName.message}</p>}
        </div>
        <div>
          <label htmlFor="password" className="mb-1 block text-[13px] font-medium">
            密码
          </label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            className="input-base w-full px-3 py-2"
            {...register("password")}
          />
          {errors.password && <p className="mt-1 text-xs text-red">{errors.password.message}</p>}
        </div>
        <div>
          <label htmlFor="password2" className="mb-1 block text-[13px] font-medium">
            再输一遍密码
          </label>
          <input
            id="password2"
            type="password"
            autoComplete="new-password"
            className="input-base w-full px-3 py-2"
            {...register("password2")}
          />
          {errors.password2 && <p className="mt-1 text-xs text-red">{errors.password2.message}</p>}
        </div>
        <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
          {isSubmitting ? "注册中…" : "注册"}
        </button>
        <p className="text-center text-[13px] text-text2">
          已有账号？{" "}
          <Link href="/login" className="font-medium text-brand hover:underline">
            去登录
          </Link>
        </p>
      </form>
    </div>
  );
}
