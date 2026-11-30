"use client";

import React from "react";
import { Award, CheckCircle2, Flame, Sparkles, Trophy } from "lucide-react";
import { useApp } from "@/context/AppContext";

export function QuestsView() {
  const {
    currentUser,
    getUserXp,
    getUserLevel,
    questProgress,
    claimQuestReward,
    isAdmin,
  } = useApp();

  const xp = getUserXp(currentUser.id);
  const level = getUserLevel(currentUser.id);
  const prevThreshold = 100 * (Math.pow(2, level - 1) - 1);
  const nextThreshold = 100 * (Math.pow(2, level) - 1);
  const levelSpan = Math.max(100, nextThreshold - prevThreshold);
  const currentInLevel = Math.max(0, xp - prevThreshold);
  const levelProgress = Math.min(100, Math.round((currentInLevel / levelSpan) * 100));
  const today = questProgress.dailyDate;
  const week = questProgress.weekKey;

  const dailyQuests = [
    {
      id: `d_${today}_post`,
      title: "Bugün 1 Paylaşım Yap",
      desc: "Akışa bir düşünce, şarkı veya alıntı bırak.",
      current: questProgress.dailyPosts,
      target: 1,
      xp: 30,
    },
    {
      id: `d_${today}_note`,
      title: "Günlüğüne veya Düşüncelerine 1 Not Yaz",
      desc: "Kişisel alanında bugünden bir iz bırak.",
      current: questProgress.dailyNotes,
      target: 1,
      xp: 25,
    },
    {
      id: `d_${today}_msg`,
      title: "Sohbet veya Odalarda 3 Mesaj Gönder",
      desc: "Arkadaşlarınla ya da topluluk odalarında sohbet et.",
      current: questProgress.dailyMessages,
      target: 3,
      xp: 20,
    },
  ];

  const weeklyQuests = [
    {
      id: `w_${week}_posts`,
      title: "Bu Hafta 5 Paylaşım Yap",
      desc: "Topluluk akışında aktif ol.",
      current: questProgress.weeklyPosts,
      target: 5,
      xp: 100,
    },
    {
      id: `w_${week}_notes`,
      title: "Bu Hafta 3 Özel Not / Günlük Yaz",
      desc: "Düzenli yazma alışkanlığı kazan.",
      current: questProgress.weeklyNotes,
      target: 3,
      xp: 75,
    },
    {
      id: `w_${week}_rooms`,
      title: "Bu Hafta 1 Topluluk veya Açık Oda Kur",
      desc: "Yeni insanlarla tanışmak için oda başlat.",
      current: questProgress.weeklyRooms,
      target: 1,
      xp: 60,
    },
  ];

  const renderQuestCard = (q: {
    id: string;
    title: string;
    desc: string;
    current: number;
    target: number;
    xp: number;
  }) => {
    const claimed = questProgress.claimedIds.includes(q.id);
    const done = q.current >= q.target;
    const pct = Math.min(100, Math.round((q.current / q.target) * 100));
    return (
      <div
        key={q.id}
        className="rounded-xl border border-white/10 bg-[#0F1115]/90 p-3.5 space-y-2.5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-white">{q.title}</div>
            <div className="text-[11px] text-gray-400">{q.desc}</div>
          </div>
          <span className="shrink-0 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300">
            +{q.xp} XP
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex-1 space-y-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="text-[10px] text-gray-400">
              İlerleme: {Math.min(q.current, q.target)} / {q.target}
            </div>
          </div>
          {claimed ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Alındı</span>
            </span>
          ) : done ? (
            <button
              type="button"
              onClick={() => claimQuestReward(q.id, q.xp)}
              className="rounded-lg bg-emerald-500 px-3 py-1 text-[11px] font-semibold text-black hover:bg-emerald-400 transition"
            >
              Ödülü Al
            </button>
          ) : (
            <span className="rounded-lg bg-white/5 px-2.5 py-1 text-[11px] text-gray-500">
              Devam Ediyor
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-4xl px-4 pt-18 pb-28 space-y-6">
      <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-[#151821] via-[#151821] to-amber-950/25 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-500/30">
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-white">
                  Seviye {level}
                </h1>
                <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                  {xp} XP
                </span>
              </div>
              <p className="text-xs text-gray-400">
                Her gün giriş yaptığında (+25 XP), paylaşım yaptığında (+20 XP) ve günlük/düşüncelerine yazdığında (+15 XP) XP kazanırsın.
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0F1115] px-3.5 py-2 text-xs space-y-0.5">
            <div className="text-[10px] text-gray-400">Oda &amp; Topluluk Yetkisi</div>
            <div
              className={`font-semibold ${
                level >= 2 || isAdmin ? "text-emerald-300" : "text-amber-300"
              }`}
            >
              {level >= 2 || isAdmin
                ? "Geçici Oda: Açık (Sv.2+)"
                : `Geçici Oda: Kilitli (Sv.2 — ${Math.max(0, 100 - xp)} XP kaldı)`}
            </div>
            <div
              className={`text-[11px] font-medium ${
                level >= 5 || isAdmin ? "text-emerald-300" : "text-indigo-300"
              }`}
            >
              {level >= 5 || isAdmin
                ? "Topluluk Sunucusu: Açık (Sv.5+)"
                : `Topluluk Sunucusu: Sv.5 gerekir (${Math.max(0, 1500 - xp)} XP kaldı)`}
            </div>
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-gray-400">
            <span>Seviye {level} İlerlemesi</span>
            <span>{currentInLevel} / {levelSpan} XP</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all"
              style={{ width: `${levelProgress}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-white/10 bg-[#151821]/90 p-5 space-y-3">
          <div className="flex items-center gap-2 text-orange-300">
            <Flame className="h-4 w-4" />
            <h2 className="text-sm font-semibold">Günlük Görevler</h2>
          </div>
          <div className="space-y-2.5">{dailyQuests.map(renderQuestCard)}</div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#151821]/90 p-5 space-y-3">
          <div className="flex items-center gap-2 text-indigo-300">
            <Sparkles className="h-4 w-4" />
            <h2 className="text-sm font-semibold">Haftalık Görevler</h2>
          </div>
          <div className="space-y-2.5">{weeklyQuests.map(renderQuestCard)}</div>
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#151821]/80 p-4 flex items-center gap-3 text-xs text-gray-300">
        <Award className="h-4 w-4 text-emerald-400 shrink-0" />
        <span>
          Günlük giriş ödülü her gün siteye ilk girdiğinde otomatik olarak hesabına (+25 XP) eklenir.
        </span>
      </div>
    </div>
  );
}
