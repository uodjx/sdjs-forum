"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Compass } from "lucide-react";
import type { Board } from "@/lib/types";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { NotConfigured, Tag, Skeleton } from "@/components/ui";

const TYPE_LABEL: Record<string, string> = {
  lost_found: "失物招领区",
  marketplace: "二手交易区",
  treehole: "匿名区",
};

export default function BoardsPage() {
  const { data: boards, isLoading } = useQuery({
    queryKey: ["boards"],
    queryFn: async () => {
      const { data } = await supabase().from("boards").select("*").order("sort_order");
      return (data as Board[]) ?? [];
    },
    enabled: supabaseConfigured,
  });

  if (!supabaseConfigured) return <NotConfigured feature="板块" />;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-4 flex items-center gap-2 text-lg font-semibold tracking-tight">
        <Compass size={18} className="text-brand" /> 全部板块
      </h1>
      <div className="grid gap-3 sm:grid-cols-2">
        {isLoading
          ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[74px] w-full rounded-[10px]" />)
          : (boards ?? []).map((b) => (
              <Link key={b.id} href={`/board/${b.id}`} className="card card-hover flex items-center gap-3.5 p-4">
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl"
                  style={{ background: `color-mix(in srgb, ${b.color} 14%, transparent)` }}
                >
                  {b.icon}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="text-sm font-semibold">{b.name}</h2>
                    {TYPE_LABEL[b.type] && <Tag color={b.color}>{TYPE_LABEL[b.type]}</Tag>}
                  </div>
                  <p className="clamp-2 mt-0.5 text-xs text-text2">{b.description}</p>
                </div>
              </Link>
            ))}
      </div>
    </div>
  );
}
