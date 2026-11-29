"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Headphones, Mic, RefreshCw, SlidersHorizontal, Volume2, X } from "lucide-react";
import { useApp } from "@/context/AppContext";

interface AudioDeviceSelectorProps {
  compact?: boolean;
  align?: "left" | "right";
}

export function AudioDeviceSelector({
  compact = false,
  align = "right",
}: AudioDeviceSelectorProps) {
  const {
    audioInputDeviceId,
    setAudioInputDeviceId,
    audioOutputDeviceId,
    setAudioOutputDeviceId,
    showToast,
  } = useApp();

  const [open, setOpen] = useState(false);
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [sinkSupported, setSinkSupported] = useState(true);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadDevices = useCallback(async (requestPermission = false) => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    setLoading(true);
    try {
      if (requestPermission && navigator.mediaDevices.getUserMedia) {
        try {
          const tmp = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          tmp.getTracks().forEach((t) => t.stop());
        } catch {
          showToast("Mikrofon izni verilmediği için cihaz isimleri gizli olabilir.");
        }
      }
      const list = await navigator.mediaDevices.enumerateDevices();
      setInputs(list.filter((d) => d.kind === "audioinput"));
      setOutputs(list.filter((d) => d.kind === "audiooutput"));
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      const testAudio = document.createElement("audio") as HTMLAudioElement & {
        setSinkId?: (id: string) => Promise<void>;
      };
      setSinkSupported(typeof testAudio.setSinkId === "function");
    }
    loadDevices(false);
    const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    const onChange = () => {
      loadDevices(false);
    };
    md?.addEventListener?.("devicechange", onChange);
    return () => {
      md?.removeEventListener?.("devicechange", onChange);
    };
  }, [loadDevices]);

  useEffect(() => {
    if (!open) return;
    const missingIds = [...inputs, ...outputs].some((d) => !d.deviceId || !d.label);
    loadDevices(missingIds);
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open, loadDevices]);

  const hasUnnamedDevices =
    [...inputs, ...outputs].some((d) => d.deviceId && !d.label);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Giriş ve Çıkış Ses Aygıtlarını Seç"
        className={`flex items-center gap-1 rounded-lg border transition ${
          compact
            ? "px-2 py-1 text-[11px]"
            : "px-2.5 py-1.5 text-[11px] font-medium"
        } ${
          open || audioInputDeviceId || audioOutputDeviceId
            ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
            : "border-white/10 bg-white/10 text-gray-200 hover:bg-white/20"
        }`}
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
        <span className={compact ? "hidden sm:inline" : "inline"}>Ses Aygıtları</span>
      </button>

      {open && (
        <div
          className={`absolute top-full mt-2 z-50 w-72 rounded-xl border border-white/15 bg-[#12161D] p-3 shadow-2xl space-y-3 ${
            align === "left" ? "left-0" : "right-0"
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
            <span className="text-xs font-semibold text-white">
              Ses Giriş & Çıkış Aygıtları
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => loadDevices(true)}
                disabled={loading}
                title="Cihazları Yenile / İzin Al"
                className="rounded-md p-1 text-gray-400 hover:bg-white/10 hover:text-white disabled:opacity-40"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md p-1 text-gray-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {hasUnnamedDevices && (
            <button
              type="button"
              onClick={() => loadDevices(true)}
              className="w-full rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20 transition"
            >
              Cihaz isimlerini görmek için mikrofon izni ver
            </button>
          )}

          {/* Giriş Aygıtı (Mikrofon) */}
          <div className="space-y-1">
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-gray-300">
              <Mic className="h-3.5 w-3.5 text-emerald-400" />
              <span>Giriş Aygıtı (Mikrofon)</span>
            </label>
            <select
              value={audioInputDeviceId}
              onChange={(e) => {
                setAudioInputDeviceId(e.target.value);
                showToast("Giriş aygıtı güncellendi.");
              }}
              className="w-full rounded-lg border border-white/10 bg-[#181D26] px-2.5 py-1.5 text-[11px] text-white focus:border-emerald-500 focus:outline-none"
            >
              <option value="">Varsayılan Mikrofon</option>
              {inputs.map((dev, idx) => (
                <option key={dev.deviceId || `in_${idx}`} value={dev.deviceId}>
                  {dev.label || `Mikrofon ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>

          {/* Çıkış Aygıtı (Hoparlör / Kulaklık) */}
          <div className="space-y-1">
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-gray-300">
              <Headphones className="h-3.5 w-3.5 text-indigo-400" />
              <span>Çıkış Aygıtı (Hoparlör / Kulaklık)</span>
            </label>
            <select
              value={audioOutputDeviceId}
              disabled={!sinkSupported}
              onChange={(e) => {
                setAudioOutputDeviceId(e.target.value);
                showToast("Çıkış aygıtı güncellendi.");
              }}
              className="w-full rounded-lg border border-white/10 bg-[#181D26] px-2.5 py-1.5 text-[11px] text-white focus:border-emerald-500 focus:outline-none disabled:opacity-50"
            >
              <option value="">Varsayılan Çıkış Aygıtı</option>
              {outputs.map((dev, idx) => (
                <option key={dev.deviceId || `out_${idx}`} value={dev.deviceId}>
                  {dev.label || `Hoparlör ${idx + 1}`}
                </option>
              ))}
            </select>
            {!sinkSupported ? (
              <p className="text-[10px] text-amber-300">
                Tarayıcın çıkış aygıtı değiştirmeyi (setSinkId) desteklemiyor.
              </p>
            ) : (
              <p className="flex items-start gap-1 text-[10px] leading-snug text-gray-400">
                <Volume2 className="h-3 w-3 shrink-0 mt-0.5 text-gray-500" />
                <span>
                  Sesli arama ve önizleme sesleri seçili çıkışa gider. YouTube oynatıcıları tarayıcı gereği sistem varsayılanını kullanır.
                </span>
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
