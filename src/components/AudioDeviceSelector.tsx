"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  Headphones,
  Mic,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  createDenoisedMicPipeline,
  DenoisedMicHandle,
} from "@/lib/rnnoisePipeline";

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
    noiseSuppressionMode,
    setNoiseSuppressionMode,
    micSensitivityDb,
    setMicSensitivityDb,
    showToast,
  } = useApp();

  const [open, setOpen] = useState(false);
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [sinkSupported, setSinkSupported] = useState(true);
  const [testingMic, setTestingMic] = useState(false);
  const [micLevelDb, setMicLevelDb] = useState(-90);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const testAudioRef = useRef<HTMLAudioElement | null>(null);
  const testRawStreamRef = useRef<MediaStream | null>(null);
  const testHandleRef = useRef<DenoisedMicHandle | null>(null);

  const stopMicTest = useCallback(() => {
    if (testHandleRef.current) {
      testHandleRef.current.destroy();
      testHandleRef.current = null;
    }
    if (testRawStreamRef.current) {
      testRawStreamRef.current.getTracks().forEach((t) => t.stop());
      testRawStreamRef.current = null;
    }
    if (testAudioRef.current) {
      testAudioRef.current.srcObject = null;
    }
    setTestingMic(false);
  }, []);

  const toggleMicTest = async () => {
    if (testingMic) {
      stopMicTest();
      return;
    }
    try {
      const raw = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...(audioInputDeviceId ? { deviceId: { exact: audioInputDeviceId } } : {}),
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      });
      testRawStreamRef.current = raw;
      const handle = await createDenoisedMicPipeline(
        raw,
        noiseSuppressionMode,
        micSensitivityDb
      );
      testHandleRef.current = handle;
      if (testAudioRef.current) {
        testAudioRef.current.srcObject = handle.stream;
        const sinkEl = testAudioRef.current as HTMLAudioElement & {
          setSinkId?: (id: string) => Promise<void>;
        };
        if (typeof sinkEl.setSinkId === "function" && audioOutputDeviceId) {
          sinkEl.setSinkId(audioOutputDeviceId).catch(() => {});
        }
        await testAudioRef.current.play().catch(() => {});
      }
      setTestingMic(true);
    } catch {
      stopMicTest();
      showToast("Mikrofon testi başlatılamadı.");
    }
  };

  useEffect(() => {
    testHandleRef.current?.setMode(noiseSuppressionMode);
  }, [noiseSuppressionMode]);

  useEffect(() => {
    testHandleRef.current?.setSensitivityDb(micSensitivityDb);
  }, [micSensitivityDb]);

  useEffect(() => {
    if (!testingMic) {
      setMicLevelDb(-90);
      return;
    }
    const t = setInterval(() => {
      if (testHandleRef.current) {
        setMicLevelDb(testHandleRef.current.getLevelDb());
      }
    }, 60);
    return () => clearInterval(t);
  }, [testingMic]);

  useEffect(() => {
    return () => stopMicTest();
  }, [stopMicTest]);

  const loadDevices = useCallback(
    async (requestPermission = false) => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.enumerateDevices
      ) {
        return;
      }
      setLoading(true);
      try {
        if (requestPermission && navigator.mediaDevices.getUserMedia) {
          try {
            const tmp = await navigator.mediaDevices.getUserMedia({
              audio: true,
              video: false,
            });
            tmp.getTracks().forEach((t) => t.stop());
          } catch {
            showToast(
              "Mikrofon izni verilmediği için cihaz isimleri gizli olabilir."
            );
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
    },
    [showToast]
  );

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
    const missingIds = [...inputs, ...outputs].some(
      (d) => !d.deviceId || !d.label
    );
    loadDevices(missingIds);
    const onDocClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open, loadDevices, inputs, outputs]);

  const hasUnnamedDevices = [...inputs, ...outputs].some(
    (d) => d.deviceId && !d.label
  );

  return (
    <div ref={containerRef} className="relative">
      <audio ref={testAudioRef} autoPlay playsInline className="hidden" />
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
        <span className={compact ? "hidden sm:inline" : "inline"}>
          Ses Aygıtları
        </span>
      </button>

      {open && (
        <div
          className={`absolute top-full mt-2 z-50 w-76 rounded-xl border border-white/15 bg-[#12161D] p-3 shadow-2xl space-y-3 ${
            align === "left" ? "left-0" : "right-0"
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
            <span className="text-xs font-semibold text-white">
              Ses Giriş, Çıkış &amp; Gürültü Ayarları
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => loadDevices(true)}
                disabled={loading}
                title="Cihazları Yenile / İzin Al"
                className="rounded-md p-1 text-gray-400 hover:bg-white/10 hover:text-white disabled:opacity-40"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                />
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
            {!sinkSupported && (
              <p className="text-[10px] text-amber-300">
                Tarayıcın çıkış aygıtı değiştirmeyi (setSinkId) desteklemiyor.
              </p>
            )}
          </div>

          {/* RNNoise Gürültü Engelleme Seviyesi + Mikrofon Testi */}
          <div className="space-y-1.5 border-t border-white/10 pt-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-300">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              <span>Çift AI Gürültü &amp; Tık Kesici (GTCRN + RNNoise)</span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: "AGGRESSIVE", label: "Agresif" },
                  { id: "NORMAL", label: "Normal" },
                  { id: "OFF", label: "Kapalı" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setNoiseSuppressionMode(m.id)}
                  className={`rounded-lg py-1 text-[10px] font-semibold transition ${
                    noiseSuppressionMode === m.id
                      ? "bg-emerald-500 text-black"
                      : "bg-white/10 text-gray-300 hover:bg-white/20"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="space-y-1 pt-1">
              <div className="flex items-center justify-between text-[10px] text-gray-300">
                <span>Mikrofon Hassasiyet Eşiği</span>
                <span className="font-semibold text-emerald-300">
                  {micSensitivityDb <= -78 ? "Otomatik" : `${micSensitivityDb} dB`}
                </span>
              </div>
              <input
                type="range"
                min={-80}
                max={-30}
                step={1}
                value={micSensitivityDb}
                onChange={(e) => setMicSensitivityDb(Number(e.target.value))}
                className="w-full accent-emerald-500 h-1.5"
              />
              {testingMic && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full transition-all duration-75 ${
                      micLevelDb >= micSensitivityDb
                        ? "bg-emerald-400"
                        : "bg-amber-400/60"
                    }`}
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, ((micLevelDb + 80) / 50) * 100)
                      )}%`,
                    }}
                  />
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={toggleMicTest}
              className={`w-full rounded-lg py-1.5 text-[11px] font-semibold transition ${
                testingMic
                  ? "bg-rose-500/25 text-rose-200 border border-rose-500/40"
                  : "bg-indigo-600/80 text-white hover:bg-indigo-500"
              }`}
            >
              {testingMic
                ? "Mikrofon Testini Durdur"
                : "Mikrofonu Test Et (Kendini Dinle)"}
            </button>
            <a
              href="/indir"
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 transition"
            >
              <Download className="h-3.5 w-3.5" />
              <span>OBS Eklentisi &amp; Masaüstü Uygulamasını İndir</span>
            </a>
            <p className="flex items-start gap-1 text-[10px] leading-snug text-gray-400">
              <Volume2 className="h-3 w-3 shrink-0 mt-0.5 text-gray-500" />
              <span>
                YouTube oynatıcıları tarayıcı gereği sistem varsayılan çıkışını kullanır.
              </span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
