"use client";

import { useState } from "react";
import { Modal } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import { toast } from "sonner";

const REASONS = ["垃圾广告", "人身攻击 / 网暴", "色情低俗", "违法违规", "谣言误导", "其他"];

export function ReportDialog({
  targetType,
  targetId,
  open,
  onClose,
}: {
  targetType: "post" | "comment" | "user";
  targetId: string;
  open: boolean;
  onClose: () => void;
}) {
  const { user } = useSession();
  const [reason, setReason] = useState(REASONS[0]);
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!user) {
      toast.error("请先登录再举报");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase().from("reports").insert({
        target_type: targetType,
        target_id: targetId,
        reporter_id: user.id,
        reason,
        detail,
      });
      if (error) throw error;
      toast.success("举报已提交，管理员会尽快处理");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "提交失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="举报" width={400}>
      <p className="mb-3 text-[13px] text-text2">告诉管理员哪里不对劲，我们会尽快处理。</p>
      <div className="mb-3 grid grid-cols-2 gap-1.5">
        {REASONS.map((r) => (
          <button
            key={r}
            onClick={() => setReason(r)}
            className={`btn h-auto py-1.5 text-xs ${reason === r ? "btn-danger !text-red" : "btn-secondary text-text2"}`}
          >
            {r}
          </button>
        ))}
      </div>
      <textarea
        value={detail}
        onChange={(e) => setDetail(e.target.value)}
        placeholder="补充说明（可选）"
        className="input-base mb-3 h-20 w-full resize-none px-3 py-2 text-[13px]"
      />
      <button onClick={submit} disabled={busy} className="btn btn-primary w-full">
        {busy ? "提交中…" : "提交举报"}
      </button>
    </Modal>
  );
}
