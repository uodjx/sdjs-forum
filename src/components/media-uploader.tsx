"use client";

import { useRef, useState } from "react";
import imageCompression from "browser-image-compression";
import { FileVideo, ImagePlus, X } from "lucide-react";
import Image from "next/image";
import { IMAGE_BUCKET, supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const MAX_FILES = 9;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_VIDEO_SIZE = 50 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 120;
const VIDEO_EXT = /\.(mp4|webm)(\?|$)/i;
const GIF_EXT = /\.(gif)(\?|$)/i;

export function isVideoUrl(url: string): boolean {
  return VIDEO_EXT.test(url);
}
export function isGifUrl(url: string): boolean {
  return GIF_EXT.test(url);
}

// 读取视频时长（拒绝超长视频）
function probeVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const el = document.createElement("video");
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      URL.revokeObjectURL(el.src);
      resolve(el.duration || 0);
    };
    el.onerror = () => {
      URL.revokeObjectURL(el.src);
      reject(new Error("视频文件无法读取，请换一个 MP4/WebM 文件"));
    };
    el.src = URL.createObjectURL(file);
  });
}

export function MediaUploader({
  value,
  onChange,
  maxVideos = 2,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
  maxVideos?: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState("");

  const videoCount = value.filter(isVideoUrl).length;

  const pick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const room = MAX_FILES - value.length;
    if (room <= 0) {
      toast.error(`最多 ${MAX_FILES} 个附件`);
      return;
    }
    const list = Array.from(files).slice(0, room);
    let pendingVideos = videoCount;
    for (const f of list) {
      const isVideo = f.type.startsWith("video/");
      const isImage = f.type.startsWith("image/");
      if (!isVideo && !isImage) {
        toast.error(`仅支持图片（JPG/PNG/WebP/GIF）或视频（MP4/WebM）：${f.name}`);
        return;
      }
      if (isVideo) {
        if (f.type !== "video/mp4" && f.type !== "video/webm") {
          toast.error("视频仅支持 MP4 / WebM 格式");
          return;
        }
        if (f.size > MAX_VIDEO_SIZE) {
          toast.error(`视频 ${f.name} 超过 50MB，请压缩后再上传`);
          return;
        }
        if (++pendingVideos > maxVideos) {
          toast.error(`最多 ${maxVideos} 个视频`);
          return;
        }
      } else if (f.size > MAX_IMAGE_SIZE) {
        toast.error(`图片 ${f.name} 超过 5MB`);
        return;
      }
    }

    setUploading(true);
    try {
      const urls: string[] = [];
      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        setProgress(`${i + 1}/${list.length}`);
        let payload: Blob = f;
        // GIF 含动画帧，跳过压缩避免变成静态图
        if (f.type === "image/gif") {
          if (f.size > MAX_IMAGE_SIZE) throw new Error(`GIF ${f.name} 超过 5MB`);
        } else if (f.type.startsWith("video/")) {
          const duration = await probeVideoDuration(f);
          if (duration > MAX_VIDEO_SECONDS) {
            throw new Error(`视频 ${f.name} 时长 ${Math.round(duration)} 秒，超过 ${MAX_VIDEO_SECONDS} 秒上限`);
          }
        } else {
          payload = await imageCompression(f, {
            maxSizeMB: 1.2,
            maxWidthOrHeight: 1600,
            useWebWorker: true,
          });
        }
        const ext = f.type === "image/gif" ? "gif" : f.name.split(".").pop() || "bin";
        const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error } = await supabase().storage.from(IMAGE_BUCKET).upload(path, payload, {
          cacheControl: "31536000",
          upsert: false,
          contentType: f.type,
        });
        if (error) throw new Error(`上传失败：${error.message}`);
        const { data } = supabase().storage.from(IMAGE_BUCKET).getPublicUrl(path);
        urls.push(data.publicUrl);
      }
      onChange([...value, ...urls]);
      toast.success("上传成功");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "上传失败");
    } finally {
      setUploading(false);
      setProgress("");
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {value.map((url, i) => (
          <div key={i} className="relative h-20 w-20">
            {isVideoUrl(url) ? (
              <span className="flex h-full w-full flex-col items-center justify-center gap-1 rounded-lg border border-bd bg-surface2 text-text2">
                <FileVideo size={18} />
                <span className="text-[10px]">视频</span>
              </span>
            ) : (
              <span className="relative block h-full w-full overflow-hidden rounded-lg border border-bd">
                <Image src={url} alt={`附件${i + 1}`} fill sizes="80px" className="object-cover" unoptimized={isGifUrl(url)} />
                {isGifUrl(url) && (
                  <span className="absolute bottom-0.5 left-0.5 rounded bg-black/60 px-1 text-[9px] font-bold text-white">GIF</span>
                )}
              </span>
            )}
            <button
              type="button"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
              className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-bd bg-surface text-text2 shadow-sm transition-colors hover:text-red"
              aria-label="删除附件"
            >
              <X size={11} />
            </button>
          </div>
        ))}
        {value.length < MAX_FILES && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className={cn(
              "flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-bd-strong text-xs text-text2 transition-colors hover:border-brand hover:text-brand",
              uploading && "animate-pulse"
            )}
          >
            {uploading ? (
              <span className="tnum">上传 {progress}</span>
            ) : (
              <>
                <ImagePlus size={18} strokeWidth={1.75} />
                图/GIF/视频
              </>
            )}
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
        multiple
        className="hidden"
        onChange={(e) => pick(e.target.files)}
        aria-label="选择图片、GIF 或视频"
      />
      <p className="mt-1 text-[11px] text-text2">
        最多 9 个附件；图片 ≤5MB（GIF 保留动效不压缩）；视频 MP4/WebM ≤50MB 且 ≤2 分钟
      </p>
    </div>
  );
}
