"use client";

import { useRef, useState } from "react";
import imageCompression from "browser-image-compression";
import { ImagePlus, X } from "lucide-react";
import Image from "next/image";
import { IMAGE_BUCKET, supabase } from "@/lib/supabase";
import { toast } from "sonner";

const MAX_IMAGES = 9;
const MAX_SIZE = 5 * 1024 * 1024;

export function ImageUploader({
  value,
  onChange,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState("");

  const pick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const room = MAX_IMAGES - value.length;
    if (room <= 0) {
      toast.error(`最多 ${MAX_IMAGES} 张图`);
      return;
    }
    const list = Array.from(files).slice(0, room);
    for (const f of list) {
      if (!f.type.startsWith("image/")) {
        toast.error("只能上传图片文件");
        return;
      }
      if (f.size > MAX_SIZE) {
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
        // 上传前压缩：最长边 1600px、质量 0.8，大幅减小体积加快上传与加载
        const compressed = await imageCompression(f, {
          maxSizeMB: 1.2,
          maxWidthOrHeight: 1600,
          useWebWorker: true,
        });
        const ext = compressed.type === "image/png" ? "png" : "jpg";
        const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error } = await supabase().storage.from(IMAGE_BUCKET).upload(path, compressed, {
          cacheControl: "31536000",
          upsert: false,
          contentType: compressed.type,
        });
        if (error) throw new Error(`上传失败：${error.message}`);
        const { data } = supabase().storage.from(IMAGE_BUCKET).getPublicUrl(path);
        urls.push(data.publicUrl);
      }
      onChange([...value, ...urls]);
      toast.success("图片上传成功");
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
            <span className="relative block h-full w-full overflow-hidden rounded-lg border border-bd">
              <Image src={url} alt={`图片${i + 1}`} fill sizes="80px" className="object-cover" />
            </span>
            <button
              type="button"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
              className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-bd bg-surface text-text2 shadow-sm transition-colors hover:text-red"
              aria-label="删除图片"
            >
              <X size={11} />
            </button>
          </div>
        ))}
        {value.length < MAX_IMAGES && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-bd-strong text-xs text-text2 transition-colors hover:border-brand hover:text-brand"
          >
            {uploading ? (
              <span className="tnum animate-pulse">上传 {progress}</span>
            ) : (
              <>
                <ImagePlus size={18} strokeWidth={1.75} />
                加图片
              </>
            )}
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => pick(e.target.files)}
        aria-label="选择图片"
      />
      <p className="mt-1 text-[11px] text-text2">最多 9 张，自动压缩，单张不超过 5MB</p>
    </div>
  );
}
