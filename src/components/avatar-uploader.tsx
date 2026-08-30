"use client";

import { useCallback, useState } from "react";
import Cropper from "react-easy-crop";
import imageCompression from "browser-image-compression";
import { IMAGE_BUCKET, supabase } from "@/lib/supabase";
import { Modal, Spinner } from "@/components/ui";
import { toast } from "sonner";
import type { Area } from "react-easy-crop";

const MAX_AVATAR_SIZE = 5 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];

// 把裁剪区渲染成正方形 blob
async function cropToBlob(
  imageSrc: string,
  cropArea: Area,
  rotation = 0
): Promise<Blob> {
  const image = new window.Image();
  image.src = imageSrc;
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("图片加载失败"));
  });
  const canvas = document.createElement("canvas");
  const side = Math.min(cropArea.width, cropArea.height);
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.save();
  ctx.translate(256, 256);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(
    image,
    cropArea.x,
    cropArea.y,
    cropArea.width,
    cropArea.height,
    -256,
    -256,
    512,
    512
  );
  ctx.restore();
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b!), "image/png"));
}

export function AvatarUploader({
  userId,
  onUpdated,
}: {
  userId: string;
  onUpdated: (url: string) => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [croppedArea, setCroppedArea] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);

  const onCropComplete = useCallback((_: Area, area: Area) => setCroppedArea(area), []);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!ACCEPTED.includes(f.type)) {
      toast.error("仅支持 JPG / PNG / WebP 格式");
      return;
    }
    if (f.size > MAX_AVATAR_SIZE) {
      toast.error(`图片 ${f.name} 超过 5MB`);
      return;
    }
    setSrc(URL.createObjectURL(f));
  };

  const save = async () => {
    if (!src || !croppedArea) return;
    setSaving(true);
    try {
      const raw = await cropToBlob(src, croppedArea, rotation);
      const compressed = await imageCompression(new File([raw], "avatar.png", { type: "image/png" }), {
        maxSizeMB: 0.3,
        maxWidthOrHeight: 512,
        useWebWorker: true,
      });
      const path = `avatar-${userId}-${Date.now()}.png`;
      const { error } = await supabase()
        .storage.from(IMAGE_BUCKET)
        .upload(path, compressed, { upsert: true, contentType: "image/png" });
      if (error) throw error;
      const { data } = supabase().storage.from(IMAGE_BUCKET).getPublicUrl(path);
      const { error: upErr } = await supabase()
        .from("profiles")
        .update({ avatar_url: data.publicUrl })
        .eq("id", userId);
      if (upErr) throw upErr;
      onUpdated(data.publicUrl);
      setSrc(null);
      toast.success("头像已更新");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "上传失败");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        onClick={() => document.getElementById("avatar-file")?.click()}
        disabled={saving}
        className="btn btn-secondary btn-sm"
      >
        {saving ? "上传中…" : "更换头像"}
      </button>
      <input
        id="avatar-file"
        type="file"
        accept={ACCEPTED.join(",")}
        className="hidden"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
        aria-label="选择头像图片"
      />
      {saving && <Spinner />}

      <Modal open={src !== null} onClose={() => setSrc(null)} title="裁剪头像" width={420}>
        <div className="relative h-72 w-full overflow-hidden rounded-lg bg-surface2">
          {src && (
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              rotation={rotation}
              aspect={1}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onRotationChange={setRotation}
              onCropComplete={onCropComplete}
              showGrid
            />
          )}
        </div>
        <div className="mt-3 space-y-2">
          <label className="flex items-center gap-2 text-xs text-text2">
            缩放
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1 accent-[var(--brand)]"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-text2">
            旋转
            <input
              type="range"
              min={0}
              max={360}
              step={1}
              value={rotation}
              onChange={(e) => setRotation(Number(e.target.value))}
              className="flex-1 accent-[var(--brand)]"
            />
          </label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={() => setSrc(null)} className="btn btn-secondary btn-sm">
            取消
          </button>
          <button onClick={save} disabled={saving} className="btn btn-primary btn-sm">
            {saving ? "上传中…" : "确认并上传"}
          </button>
        </div>
      </Modal>
    </>
  );
}
