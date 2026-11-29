"use client";

import React, { useEffect, useState } from "react";
import { Flag, X } from "lucide-react";
import { useApp } from "@/context/AppContext";

const REPORT_CATEGORIES = [
  "Argo / Küfür",
  "Manevi Değerlere Küfür / Hakaret",
  "Cinsellik / Müstehcen İçerik",
  "Taciz / Zorbalık",
  "Spam / Reklam",
  "Diğer",
];

export function ReportModal() {
  const { reportModalTarget, closeReportModal, confirmSubmitReport } = useApp();
  const [selectedCategory, setSelectedCategory] = useState(REPORT_CATEGORIES[0]);
  const [customReason, setCustomReason] = useState("");

  useEffect(() => {
    if (reportModalTarget) {
      setSelectedCategory(REPORT_CATEGORIES[0]);
      setCustomReason(reportModalTarget.defaultReason || "");
    }
  }, [reportModalTarget]);

  if (!reportModalTarget) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-[#151821] p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 text-rose-300">
            <Flag className="h-4 w-4" />
            <h3 className="text-sm font-semibold">Şikayet / Bildirim Gönder</h3>
          </div>
          <button
            type="button"
            onClick={closeReportModal}
            className="rounded-lg p-1 text-gray-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0F1115] px-3 py-2 text-xs text-gray-300">
          <span className="text-gray-400">Bildirilen: </span>
          <strong className="text-white">{reportModalTarget.targetLabel}</strong>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-gray-300">Sebep Seçin</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {REPORT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                  selectedCategory === cat
                    ? "border-rose-400 bg-rose-500/20 font-semibold text-rose-100"
                    : "border-white/10 bg-[#0F1115] text-gray-300 hover:bg-white/5"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-gray-300">
            Ek Açıklama (isteğe bağlı)
          </label>
          <textarea
            rows={3}
            value={customReason}
            onChange={(e) => setCustomReason(e.target.value)}
            placeholder="Yetkililerin incelemesi için kısa bir açıklama yazabilirsin..."
            className="w-full rounded-xl border border-white/10 bg-[#0F1115] p-3 text-xs text-white placeholder-gray-500 focus:border-rose-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={closeReportModal}
            className="rounded-xl border border-white/10 px-4 py-2 text-xs text-gray-300 hover:bg-white/5"
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={() => confirmSubmitReport(selectedCategory, customReason)}
            className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 transition"
          >
            Bildirimi Gönder
          </button>
        </div>
      </div>
    </div>
  );
}
