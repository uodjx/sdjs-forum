"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { cn } from "@/lib/utils";

// 懒加载视频播放器：点击封面后才真正加载视频流
export function VideoPlayer({
  src,
  className,
  compact = false,
}: {
  src: string;
  className?: string;
  compact?: boolean;
}) {
  const [started, setStarted] = useState(false);

  if (!started) {
    return (
      <button
        onClick={() => setStarted(true)}
        className={cn(
          "group relative flex items-center justify-center rounded-lg border border-bd bg-surface2 transition-colors hover:border-bd-strong",
          compact ? "h-24" : "aspect-video max-h-[420px] w-full",
          className
        )}
        aria-label="点击播放视频"
      >
        {compact ? (
          <>
            <Play size={18} />
            <span className="mt-1 text-[10px]">视频</span>
          </>
        ) : (
          <>
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-sm transition-transform group-hover:scale-105">
              <Play size={24} className="ml-0.5" />
            </span>
            <span className="absolute bottom-2 text-xs text-text2">点击播放视频</span>
          </>
        )}
      </button>
    );
  }

  return (
    <video
      src={src}
      controls
      playsInline
      preload="metadata"
      className={cn("w-full rounded-lg border border-bd bg-black", compact ? "h-24" : "max-h-[420px]", className)}
    />
  );
}
