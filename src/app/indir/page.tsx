import React from "react";
import { Download, Mic, Radio, ShieldCheck, CheckCircle2, ArrowLeft } from "lucide-react";
import Link from "next/link";

export const metadata = {
  title: "Satır Arası · Masaüstü & OBS Gürültü Engelleyici İndir",
  description:
    "Çift katmanlı yapay zeka (GTCRN + RNNoise) ve 20ms öngörülü fare/klavye tık kesici masaüstü uygulaması ve OBS Studio eklentisi.",
};

export default function IndirPage() {
  return (
    <main className="min-h-screen bg-[#0B0E14] text-white px-4 py-10 flex items-center justify-center">
      <div className="w-full max-w-2xl space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-medium text-gray-400 hover:text-emerald-400 transition"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Satır Arası Ana Sayfaya Dön</span>
        </Link>

        <div className="rounded-2xl border border-white/10 bg-[#121722] p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Windows 10 / 11 (64-bit) · Ücretsiz Kurulum Paketi</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Satır Arası Gürültü &amp; Tık Engelleyici
              </h1>
              <p className="text-sm text-gray-400 leading-relaxed">
                Çift katmanlı yapay zeka (<strong>GTCRN + RNNoise SIMD</strong>) ve{" "}
                <strong>20ms öngörülü (lookahead) tık kesici</strong> ile konuşurken bile fare ve
                klavye seslerini kelimelerin başını yutmadan temizler.
              </p>
            </div>
          </div>

          <a
            href="/downloads/SatirArasi_Gurultu_Engelleyici.zip"
            download="SatirArasi_Gurultu_Engelleyici.zip"
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-4 px-6 text-base shadow-lg shadow-emerald-500/20 transition"
          >
            <Download className="h-5 w-5" />
            <span>Paketi İndir (OBS Eklentisi + Masaüstü Uygulaması · 5 MB)</span>
          </a>

          <div className="grid sm:grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
                <Radio className="h-4 w-4" />
                <span>1. OBS Studio (Sanal Kablosuz)</span>
              </div>
              <ol className="text-xs text-gray-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>İndirdiğin ZIP dosyasını sağ tıklayıp klasöre çıkart.</li>
                <li>
                  <code className="text-emerald-300">OBS_Eklenti_Kur.bat</code> dosyasına çift tıkla.
                </li>
                <li>OBS Studio&apos;yu yeniden başlat.</li>
                <li>
                  Mikrofon → <strong>Filtreler (+)</strong> menüsünden{" "}
                  <strong>Satır Arası Gürültü &amp; Tık Engelleyici</strong> ekle.
                </li>
              </ol>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-indigo-300">
                <Mic className="h-4 w-4" />
                <span>2. Masaüstü &amp; Discord</span>
              </div>
              <ol className="text-xs text-gray-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>
                  Klasördeki <code className="text-indigo-300">SatirArasi_Masaustu.exe</code>{" "}
                  uygulamasını aç.
                </li>
                <li>
                  <em>Başlat</em> ve <em>Kendini Dinle</em> ile sesi anında test et.
                </li>
                <li>
                  Discord için ücretsiz{" "}
                  <a
                    href="https://vb-audio.com/Cable/"
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-300 underline"
                  >
                    VB-Cable
                  </a>{" "}
                  kurup çıkışta <strong>CABLE Input</strong>, Discord girişinde{" "}
                  <strong>CABLE Output</strong> seç.
                </li>
              </ol>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-white/10 text-[11px] text-gray-400">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              Ek kurulum veya VC++ paketi gerektirmez
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              OBS 28 / 30 / 31 / 32 (64-bit) uyumlu
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
