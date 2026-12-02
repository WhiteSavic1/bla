"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  Flag,
  Globe,
  Hand,
  Link2,
  Lock,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  Phone,
  Pin,
  Plus,
  Search,
  Send,
  ShieldBan,
  Trash2,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { CommunityRoom } from "@/types/persona";

export function CommunitiesView() {
  const {
    currentUser,
    users,
    isAdmin,
    getUserLevel,
    getUserXp,
    communityRooms,
    activeCommunityRoomId,
    setActiveCommunityRoomId,
    createCommunityRoom,
    joinCommunityRoom,
    leaveCommunityRoom,
    sendCommunityMessage,
    toggleCommunityRoomMode,
    updateCommunityWritePermission,
    toggleCommunityModerator,
    requestToSpeakInRoom,
    grantRoomSpeaker,
    grantRoomScreenShare,
    deleteCommunityRoom,
    pinCommunityMessage,
    createCommunityPoll,
    voteCommunityPoll,
    onlineUserIds,
    submitReport,
    toggleBlockUser,
    blockedUserIds,
    startVoiceCall,
    openProfile,
    activeSubTab,
    setActiveSubTab,
    showToast,
    requestConfirm,
  } = useApp();

  const [filterKind, setFilterKind] = useState<"ALL" | "COMMUNITY" | "TEMP_ROOM">("ALL");
  const [roomSearch, setRoomSearch] = useState("");
  const [showMembers, setShowMembers] = useState(false);
  const [showPollCreator, setShowPollCreator] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptionsText, setPollOptionsText] = useState("Evet\nHayır");
  React.useEffect(() => {
    if (activeSubTab?.startsWith("room/")) {
      const targetId = activeSubTab.slice(5);
      const found = communityRooms.find((r) => r.id === targetId);
      if (found) {
        if (found.memberIds.includes(currentUser.id) || isAdmin) {
          setActiveCommunityRoomId(found.id);
        } else if (found.access === "PASSCODE") {
          setPasscodePromptRoom(found);
          setPasscodeInput("");
        } else {
          joinCommunityRoom(found.id);
        }
      }
      return;
    }
    if (activeSubTab === "servers") setFilterKind("COMMUNITY");
    else if (activeSubTab === "rooms") setFilterKind("TEMP_ROOM");
    else setFilterKind("ALL");
  }, [activeSubTab, communityRooms.length]);
  const [showCreate, setShowCreate] = useState(false);
  const [kind, setKind] = useState<"COMMUNITY" | "TEMP_ROOM">("TEMP_ROOM");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [access, setAccess] = useState<"PUBLIC" | "FRIENDS" | "PASSCODE">("PUBLIC");
  const [passcode, setPasscode] = useState("");
  const [maxMembers, setMaxMembers] = useState<5 | 10 | 0>(5);
  const [mode, setMode] = useState<"TEXT" | "VOICE">("TEXT");
  const [writePermission, setWritePermission] = useState<"ALL" | "ADMIN_ONLY">("ALL");
  const [showRoomSettings, setShowRoomSettings] = useState(false);
  const [msgText, setMsgText] = useState("");
  const [passcodePromptRoom, setPasscodePromptRoom] = useState<CommunityRoom | null>(null);
  const [passcodeInput, setPasscodeInput] = useState("");

  const userLevel = getUserLevel(currentUser.id);
  const userXp = getUserXp(currentUser.id);
  const requiredLevel = kind === "COMMUNITY" ? 5 : 2;
  const canCreate = userLevel >= requiredLevel || isAdmin;

  const activeRoom = communityRooms.find((r) => r.id === activeCommunityRoomId) || null;
  const searchNorm = roomSearch.trim().toLocaleLowerCase("tr-TR");
  const visibleRooms = communityRooms.filter((r) => {
    const matchesKind = filterKind === "ALL" || r.kind === filterKind;
    if (!matchesKind) return false;
    if (!searchNorm) return true;
    return (
      r.name.toLocaleLowerCase("tr-TR").includes(searchNorm) ||
      (r.description || "").toLocaleLowerCase("tr-TR").includes(searchNorm) ||
      r.ownerNickname.toLocaleLowerCase("tr-TR").includes(searchNorm)
    );
  });

  const copyRoomLink = (room: CommunityRoom) => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/communities/room/${room.id}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    showToast(`"${room.name}" bağlantısı kopyalandı!`);
  };

  const confirmDeleteRoom = (room: CommunityRoom) => {
    const label = room.kind === "COMMUNITY" ? "topluluk sunucusunu" : "geçici odayı";
    requestConfirm({
      title: room.kind === "COMMUNITY" ? "Sunucuyu Sil" : "Odayı Sil",
      message: `"${room.name}" ${label} kalıcı olarak silmek istediğine emin misin?`,
      confirmLabel: "Evet, Sil",
      onConfirm: () => {
        deleteCommunityRoom(room.id);
        setActiveSubTab(null);
      },
    });
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = createCommunityRoom({
      kind,
      name,
      description,
      access,
      passcode,
      maxMembers,
      mode,
      writePermission: kind === "COMMUNITY" ? writePermission : "ALL",
    });
    if (ok) {
      setName("");
      setDescription("");
      setPasscode("");
      setShowCreate(false);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !msgText.trim()) return;
    sendCommunityMessage(activeRoom.id, msgText);
    setMsgText("");
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pt-18 pb-28 space-y-5">
      {/* Üst Başlık */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#151821]/90 p-4">
        <div>
          <h1 className="text-lg font-bold text-white">
            Topluluk Sunucuları &amp; Açık Odalar
          </h1>
          <p className="text-xs text-gray-400">
            Yeni insanlarla tanışmak için herkese açık veya sınırlı odalara katıl ya da kendi topluluğunu kur.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300">
            Lv.{userLevel} · {userXp} XP
          </span>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-black hover:bg-emerald-400 transition"
          >
            <Plus className="h-4 w-4" />
            <span>Oda / Topluluk Aç</span>
          </button>
        </div>
      </div>

      {/* Oluşturma Formu */}
      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-emerald-500/30 bg-[#151821] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Yeni Oda veya Topluluk Sunucusu
            </h2>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="text-gray-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {!canCreate && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              {kind === "COMMUNITY"
                ? "Topluluk sunucusu kurmak için en az "
                : "Geçici oda açmak için en az "}
              <strong>Seviye {requiredLevel}</strong> olmalısın. Şu an Seviye {userLevel} ({userXp} XP) durumundasın. Görevler bölümünden XP kazanabilirsin!
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-gray-300">Tür</label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setKind("TEMP_ROOM")}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    kind === "TEMP_ROOM"
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                      : "border-white/10 bg-[#0F1115] text-gray-300"
                  }`}
                >
                  Geçici / Açık Oda
                </button>
                <button
                  type="button"
                  onClick={() => setKind("COMMUNITY")}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    kind === "COMMUNITY"
                      ? "border-indigo-400 bg-indigo-500/20 text-indigo-200"
                      : "border-white/10 bg-[#0F1115] text-gray-300"
                  }`}
                >
                  Topluluk Sunucusu
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-gray-300">
                Kaç kişi katılabilir?
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { val: 5, label: "1-5 Kişi" },
                    { val: 10, label: "1-10 Kişi" },
                    { val: 0, label: "Sınırsız" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setMaxMembers(opt.val)}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                      maxMembers === opt.val
                        ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                        : "border-white/10 bg-[#0F1115] text-gray-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-gray-300">
                İletişim Türü (Sonradan değiştirilebilir)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMode("TEXT")}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    mode === "TEXT"
                      ? "border-sky-400 bg-sky-500/20 text-sky-200"
                      : "border-white/10 bg-[#0F1115] text-gray-300"
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Sadece Genel Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("VOICE")}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    mode === "VOICE"
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                      : "border-white/10 bg-[#0F1115] text-gray-300"
                  }`}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Sesli + Chat</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-gray-300">
                Kimler Katılabilir?
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "PUBLIC", label: "Herkes" },
                    { id: "FRIENDS", label: "Arkadaşlar" },
                    { id: "PASSCODE", label: "Şifreli" },
                  ] as const
                ).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setAccess(a.id)}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                      access === a.id
                        ? "border-indigo-400 bg-indigo-500/20 text-indigo-200"
                        : "border-white/10 bg-[#0F1115] text-gray-300"
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {kind === "COMMUNITY" && (
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-gray-300">
                Kimler Mesaj Atabilir? (Sonradan topluluk ayarlarından değiştirilebilir)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setWritePermission("ALL")}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    writePermission === "ALL"
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                      : "border-white/10 bg-[#0F1115] text-gray-300"
                  }`}
                >
                  Herkes Mesaj Yazabilir
                </button>
                <button
                  type="button"
                  onClick={() => setWritePermission("ADMIN_ONLY")}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    writePermission === "ADMIN_ONLY"
                      ? "border-amber-400 bg-amber-500/20 text-amber-200"
                      : "border-white/10 bg-[#0F1115] text-gray-300"
                  }`}
                >
                  Sadece Kurucu &amp; Yöneticiler
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Oda / Topluluk adı..."
              className="rounded-xl border border-white/10 bg-[#0F1115] px-3.5 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
              required
            />
            {access === "PASSCODE" ? (
              <input
                type="text"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Oda giriş şifresi (örn: 1234)"
                className="rounded-xl border border-white/10 bg-[#0F1115] px-3.5 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
              />
            ) : (
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Kısa açıklama (isteğe bağlı)..."
                className="rounded-xl border border-white/10 bg-[#0F1115] px-3.5 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
              />
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!canCreate}
              className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-semibold text-black hover:bg-emerald-400 disabled:opacity-40 transition"
            >
              {kind === "COMMUNITY" ? "Topluluk Kur" : "Oda Oluştur (+25 XP)"}
            </button>
          </div>
        </form>
      )}

      {/* Filtre Sekmeleri & Oda Arama */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "ALL", label: "Tümü" },
              { id: "TEMP_ROOM", label: "Açık / Geçici Odalar" },
              { id: "COMMUNITY", label: "Topluluk Sunucuları" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setFilterKind(t.id);
                setActiveSubTab(
                  t.id === "COMMUNITY" ? "servers" : t.id === "TEMP_ROOM" ? "rooms" : null
                );
              }}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                filterKind === t.id
                  ? "bg-indigo-600 text-white"
                  : "border border-white/10 bg-[#151821] text-gray-300 hover:bg-white/5"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            value={roomSearch}
            onChange={(e) => setRoomSearch(e.target.value)}
            placeholder="Oda veya sunucu adıyla ara..."
            className="w-full rounded-xl border border-white/10 bg-[#151821] pl-8 pr-3 py-1.5 text-xs text-white placeholder-gray-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Ana Alan: Oda Listesi + Aktif Oda */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className={`${activeRoom ? "hidden lg:block" : "block"} lg:col-span-5 space-y-2.5`}>
          {visibleRooms.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#151821]/80 p-6 text-center text-xs text-gray-400">
              Henüz açık bir oda veya topluluk yok. İlk odayı sen açabilirsin!
            </div>
          ) : (
            visibleRooms.map((room) => {
              const isJoined = room.memberIds.includes(currentUser.id);
              const isSelected = activeRoom?.id === room.id;
              return (
                <div
                  key={room.id}
                  className={`rounded-2xl border p-3.5 space-y-2 transition ${
                    isSelected
                      ? "border-emerald-500/50 bg-emerald-950/20"
                      : "border-white/10 bg-[#151821]/90 hover:border-white/20"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                            room.kind === "COMMUNITY"
                              ? "bg-indigo-500/20 text-indigo-300"
                              : "bg-emerald-500/20 text-emerald-300"
                          }`}
                        >
                          {room.kind === "COMMUNITY" ? "TOPLULUK" : "GEÇİCİ ODA"}
                        </span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-gray-300">
                          {room.mode === "VOICE" ? "Sesli + Chat" : "Genel Chat"}
                        </span>
                        {room.access === "PASSCODE" && (
                          <Lock className="h-3 w-3 text-amber-300" />
                        )}
                        {room.access === "PUBLIC" && (
                          <Globe className="h-3 w-3 text-emerald-300" />
                        )}
                      </div>
                      <div className="mt-1 truncate text-sm font-semibold text-white">
                        {room.name}
                      </div>
                      {room.description && (
                        <div className="truncate text-[11px] text-gray-400">
                          {room.description}
                        </div>
                      )}
                    </div>
                    <span className="shrink-0 flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-[11px] text-gray-300">
                      <Users className="h-3 w-3" />
                      <span>
                        {room.memberIds.length}
                        {room.maxMembers > 0 ? `/${room.maxMembers}` : ""}
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] text-gray-500">
                      Kurucu: {room.ownerNickname}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyRoomLink(room)}
                        title="Özel Oda Linkini Kopyala"
                        className="rounded-lg bg-white/5 p-1.5 text-gray-300 hover:bg-white/15 hover:text-white"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                      </button>
                      {(room.ownerId === currentUser.id || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => confirmDeleteRoom(room)}
                          title={room.kind === "COMMUNITY" ? "Sunucuyu Sil" : "Odayı Sil"}
                          className="rounded-lg bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {isJoined ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCommunityRoomId(room.id);
                            setActiveSubTab(`room/${room.id}`);
                          }}
                          className="rounded-lg bg-emerald-500/20 px-3 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30"
                        >
                          Odaya Gir
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (room.access === "PASSCODE" && !isAdmin) {
                              setPasscodePromptRoom(room);
                              setPasscodeInput("");
                            } else if (joinCommunityRoom(room.id)) {
                              setActiveSubTab(`room/${room.id}`);
                            }
                          }}
                          className="rounded-lg bg-indigo-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500"
                        >
                          Katıl
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Sağ: Aktif Oda Sohbeti & Sesli İzin Yönetimi */}
        <div className={`${activeRoom ? "block" : "hidden lg:block"} lg:col-span-7`}>
          {!activeRoom ? (
            <div className="flex h-96 items-center justify-center rounded-2xl border border-white/10 bg-[#151821]/70 p-6 text-center text-xs text-gray-400">
              Sohbet etmek veya sesli odaya katılmak için soldan bir oda seçin.
            </div>
          ) : (
            <div className="flex h-[calc(100dvh-13rem)] min-h-[420px] max-h-[620px] flex-col rounded-2xl border border-white/10 bg-[#151821]/95 overflow-hidden">
              {/* Oda Üst Çubuk */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 sm:px-4 py-3">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCommunityRoomId(null);
                      setActiveSubTab(null);
                    }}
                    className="lg:hidden rounded-lg bg-white/10 p-1.5 text-gray-200 hover:bg-white/20 shrink-0"
                    title="Odalara Dön"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="truncate text-sm font-bold text-white">{activeRoom.name}</h2>
                      <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-gray-300 shrink-0">
                        {activeRoom.mode === "VOICE" ? "Sesli + Chat" : "Sadece Chat"}
                      </span>
                    </div>
                    <div className="text-[11px] text-gray-400">
                      {activeRoom.memberIds.length} kişi odada
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowMembers((v) => !v)}
                    title="Odadaki Üyeler"
                    className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
                      showMembers
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                        : "border-white/10 bg-white/5 text-gray-200 hover:bg-white/15"
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>{activeRoom.memberIds.length}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPollCreator((v) => !v)}
                    title="Oda İçi Anket Aç"
                    className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
                      showPollCreator
                        ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                        : "border-white/10 bg-white/5 text-gray-200 hover:bg-white/15"
                    }`}
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Anket</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copyRoomLink(activeRoom)}
                    title="Özel Oda Linkini Kopyala"
                    className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] text-gray-200 hover:bg-white/15"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Linki Kopyala</span>
                  </button>
                  {(activeRoom.ownerId === currentUser.id ||
                    (activeRoom.moderatorIds || []).includes(currentUser.id) ||
                    isAdmin) &&
                    activeRoom.kind === "COMMUNITY" && (
                      <button
                        type="button"
                        onClick={() => setShowRoomSettings((v) => !v)}
                        className="rounded-lg border border-amber-500/30 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25"
                      >
                        Topluluk Ayarları
                      </button>
                    )}
                  {(activeRoom.ownerId === currentUser.id ||
                    (activeRoom.moderatorIds || []).includes(currentUser.id) ||
                    isAdmin) && (
                    <button
                      type="button"
                      onClick={() => toggleCommunityRoomMode(activeRoom.id)}
                      className="rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-1.5 text-[11px] font-medium text-indigo-200 hover:bg-indigo-500/25"
                    >
                      {activeRoom.mode === "VOICE"
                        ? "Yazılıya Çevir"
                        : "Sesliye Çevir"}
                    </button>
                  )}

                  {activeRoom.mode === "VOICE" && (
                    <button
                      type="button"
                      onClick={() =>
                        startVoiceCall(
                          activeRoom.id,
                          activeRoom.name,
                          activeRoom.memberIds.filter((id) => id !== currentUser.id)
                        )
                      }
                      className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-semibold text-black hover:bg-emerald-400"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>Sese Bağlan</span>
                    </button>
                  )}

                  {activeRoom.ownerId === currentUser.id || isAdmin ? (
                    <button
                      type="button"
                      onClick={() => confirmDeleteRoom(activeRoom)}
                      className="flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1.5 text-[11px] text-rose-300 hover:bg-rose-500/30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{activeRoom.kind === "COMMUNITY" ? "Sunucuyu Sil" : "Odayı Sil"}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => leaveCommunityRoom(activeRoom.id)}
                      className="flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] text-gray-300 hover:bg-rose-500/20 hover:text-rose-200"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Ayrıl</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Topluluk Ayarları (Mesaj İzni & Moderatör Atama) */}
              {activeRoom.kind === "COMMUNITY" &&
                showRoomSettings &&
                (activeRoom.ownerId === currentUser.id ||
                  (activeRoom.moderatorIds || []).includes(currentUser.id) ||
                  isAdmin) && (
                  <div className="border-b border-amber-500/25 bg-amber-950/20 px-4 py-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-amber-200">
                        Topluluk Ayarları
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowRoomSettings(false)}
                        className="text-gray-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-[11px] text-gray-300">Mesaj İzni:</span>
                      <button
                        type="button"
                        onClick={() => updateCommunityWritePermission(activeRoom.id, "ALL")}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                          activeRoom.writePermission !== "ADMIN_ONLY"
                            ? "bg-emerald-500 text-black"
                            : "bg-white/10 text-gray-300"
                        }`}
                      >
                        Herkes Yazabilir
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCommunityWritePermission(activeRoom.id, "ADMIN_ONLY")}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                          activeRoom.writePermission === "ADMIN_ONLY"
                            ? "bg-amber-500 text-black"
                            : "bg-white/10 text-gray-300"
                        }`}
                      >
                        Sadece Kurucu &amp; Yöneticiler
                      </button>
                    </div>
                    {(activeRoom.ownerId === currentUser.id || isAdmin) &&
                      activeRoom.memberIds.filter((id) => id !== activeRoom.ownerId).length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-gray-300">Yöneticiler:</span>
                          {activeRoom.memberIds
                            .filter((id) => id !== activeRoom.ownerId)
                            .map((mid) => {
                              const mu = users.find((u) => u.id === mid);
                              const isMod = (activeRoom.moderatorIds || []).includes(mid);
                              return (
                                <button
                                  key={`mod_${mid}`}
                                  type="button"
                                  onClick={() => toggleCommunityModerator(activeRoom.id, mid)}
                                  className={`rounded-lg border px-2 py-0.5 text-[11px] transition ${
                                    isMod
                                      ? "border-amber-400 bg-amber-500/20 text-amber-200"
                                      : "border-white/10 bg-white/5 text-gray-300 hover:bg-white/10"
                                  }`}
                                >
                                  {mu?.nickname || "Üye"} {isMod ? "★ Yönetici" : "(Yönetici Yap)"}
                                </button>
                              );
                            })}
                        </div>
                      )}
                  </div>
                )}

              {/* Geçici Odada Sesli İzin / Sahne Kontrolleri */}
              {activeRoom.mode === "VOICE" && activeRoom.kind === "TEMP_ROOM" && (
                <div className="border-b border-emerald-500/20 bg-emerald-950/20 px-4 py-2.5 space-y-2">
                  {activeRoom.ownerId !== currentUser.id &&
                    !activeRoom.allowedSpeakers.includes(currentUser.id) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-amber-200">
                          Konuşma iznin yok (otomatik susturulmuş durumdasın).
                        </span>
                        <button
                          type="button"
                          onClick={() => requestToSpeakInRoom(activeRoom.id)}
                          className="flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-amber-400"
                        >
                          <Hand className="h-3.5 w-3.5" />
                          <span>Konuşma İzni İste</span>
                        </button>
                      </div>
                    )}

                  {activeRoom.ownerId === currentUser.id && (
                    <div className="space-y-1.5">
                      {activeRoom.speakRequests.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-amber-300">
                            İzin İstekleri:
                          </span>
                          {activeRoom.speakRequests.map((req) => (
                            <span
                              key={req.userId}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-100"
                            >
                              <span>{req.nickname}</span>
                              <button
                                type="button"
                                onClick={() => grantRoomSpeaker(activeRoom.id, req.userId, true)}
                                className="rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-semibold text-black"
                              >
                                Onayla
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] text-gray-400">Katılımcı İzinleri:</span>
                        {activeRoom.memberIds
                          .filter((id) => id !== activeRoom.ownerId)
                          .map((mid) => {
                            const mu = users.find((u) => u.id === mid);
                            const canSpeak = activeRoom.allowedSpeakers.includes(mid);
                            const canShare = activeRoom.allowedScreenSharers.includes(mid);
                            return (
                              <div
                                key={mid}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0F1115] px-2 py-1 text-[10px] text-gray-200"
                              >
                                <span>{mu?.nickname || "Üye"}</span>
                                <button
                                  type="button"
                                  onClick={() => grantRoomSpeaker(activeRoom.id, mid, !canSpeak)}
                                  title={canSpeak ? "Konuşma İznini Al" : "Konuşma İzni Ver"}
                                  className={`rounded p-1 ${
                                    canSpeak
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : "bg-white/5 text-gray-500"
                                  }`}
                                >
                                  {canSpeak ? (
                                    <Mic className="h-3 w-3" />
                                  ) : (
                                    <MicOff className="h-3 w-3" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => grantRoomScreenShare(activeRoom.id, mid, !canShare)}
                                  title={canShare ? "Ekran İzni Açık" : "Ekran İzni Ver"}
                                  className={`rounded p-1 ${
                                    canShare
                                      ? "bg-indigo-500/25 text-indigo-300"
                                      : "bg-white/5 text-gray-500"
                                  }`}
                                >
                                  <Monitor className="h-3 w-3" />
                                </button>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Üye Listesi */}
              {showMembers && (
                <div className="border-b border-white/10 bg-[#0F1115]/90 px-4 py-2.5 flex flex-wrap gap-1.5">
                  {activeRoom.memberIds.map((mid) => {
                    const mu = users.find((u) => u.id === mid);
                    const isOwner = mid === activeRoom.ownerId;
                    const isMod = (activeRoom.moderatorIds || []).includes(mid);
                    const isOn = onlineUserIds.includes(mid);
                    return (
                      <button
                        key={mid}
                        type="button"
                        onClick={() => openProfile(mid)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-gray-200 hover:bg-white/10"
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isOn ? "bg-emerald-400" : "bg-gray-500"
                          }`}
                        />
                        <span>{mu?.nickname || "Üye"}</span>
                        {isOwner && (
                          <span className="text-[9px] font-semibold text-amber-300">Kurucu</span>
                        )}
                        {!isOwner && isMod && (
                          <span className="text-[9px] font-semibold text-indigo-300">Yönetici</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Hızlı Anket Oluşturucu */}
              {showPollCreator && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    createCommunityPoll(
                      activeRoom.id,
                      pollQuestion,
                      pollOptionsText.split("\n")
                    );
                    setPollQuestion("");
                    setShowPollCreator(false);
                  }}
                  className="border-b border-amber-500/20 bg-amber-950/15 px-4 py-3 space-y-2"
                >
                  <input
                    type="text"
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Anket sorusu yaz..."
                    className="w-full rounded-lg border border-white/10 bg-[#0F1115] px-3 py-1.5 text-xs text-white focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={pollOptionsText}
                    onChange={(e) => setPollOptionsText(e.target.value)}
                    placeholder="Her satıra bir seçenek..."
                    className="w-full rounded-lg border border-white/10 bg-[#0F1115] px-3 py-1.5 text-xs text-white focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPollCreator(false)}
                      className="rounded-lg px-3 py-1 text-[11px] text-gray-400 hover:text-white"
                    >
                      İptal
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-semibold text-black hover:bg-amber-400"
                    >
                      Anketi Başlat
                    </button>
                  </div>
                </form>
              )}

              {/* Sabitlenmiş Mesaj */}
              {activeRoom.pinnedMessage && (
                <div className="flex items-center justify-between gap-2 border-b border-indigo-500/25 bg-indigo-950/30 px-4 py-2 text-[11px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <Pin className="h-3.5 w-3.5 text-indigo-300 shrink-0" />
                    <span className="font-semibold text-indigo-200 shrink-0">
                      {activeRoom.pinnedMessage.senderName}:
                    </span>
                    <span className="truncate text-gray-200">
                      {activeRoom.pinnedMessage.body}
                    </span>
                  </div>
                  {(activeRoom.ownerId === currentUser.id ||
                    (activeRoom.moderatorIds || []).includes(currentUser.id) ||
                    isAdmin) && (
                    <button
                      type="button"
                      onClick={() => pinCommunityMessage(activeRoom.id, null)}
                      className="text-gray-400 hover:text-white shrink-0"
                      title="Sabitlemeyi Kaldır"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Mesajlar ve Aktif Anketler */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {(activeRoom.polls || []).map((poll) => {
                  const totalVotes = poll.options.reduce(
                    (acc, o) => acc + o.voterIds.length,
                    0
                  );
                  return (
                    <div
                      key={poll.id}
                      className="rounded-xl border border-amber-500/25 bg-amber-950/15 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-amber-200">
                          📊 {poll.question}
                        </span>
                        <span className="text-[10px] text-gray-400">
                          {totalVotes} oy · {poll.creatorName}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {poll.options.map((opt) => {
                          const voted = opt.voterIds.includes(currentUser.id);
                          const pct =
                            totalVotes > 0
                              ? Math.round((opt.voterIds.length / totalVotes) * 100)
                              : 0;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                voteCommunityPoll(activeRoom.id, poll.id, opt.id)
                              }
                              className={`relative w-full overflow-hidden rounded-lg border px-3 py-1.5 text-left text-xs transition ${
                                voted
                                  ? "border-amber-400/60 bg-amber-500/20 text-white"
                                  : "border-white/10 bg-[#0F1115] text-gray-200 hover:border-white/25"
                              }`}
                            >
                              <div
                                className="absolute inset-y-0 left-0 bg-amber-500/20 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                              <div className="relative flex items-center justify-between gap-2">
                                <span>{opt.text}</span>
                                <span className="text-[10px] tabular-nums text-amber-200">
                                  %{pct} ({opt.voterIds.length})
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {activeRoom.messages
                  .filter((m) => !blockedUserIds.includes(m.senderId))
                  .map((m) => {
                    const isMe = m.senderId === currentUser.id;
                    const sender = users.find((u) => u.id === m.senderId);
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                      >
                        <div className="flex items-center gap-1.5 text-[10px] text-gray-400 mb-0.5">
                          <button
                            type="button"
                            onClick={() => openProfile(m.senderId)}
                            className="font-semibold hover:text-white"
                          >
                            {sender?.nickname || m.senderNickname || "Kullanıcı"}
                          </button>
                          <span>· {m.createdAt}</span>
                          {(activeRoom.ownerId === currentUser.id ||
                            (activeRoom.moderatorIds || []).includes(currentUser.id) ||
                            isAdmin) && (
                            <button
                              type="button"
                              title="Mesajı Sabitle"
                              onClick={() =>
                                pinCommunityMessage(activeRoom.id, {
                                  id: m.id,
                                  senderName: sender?.nickname || m.senderNickname || "Kullanıcı",
                                  body: m.body,
                                })
                              }
                              className="text-gray-500 hover:text-indigo-300"
                            >
                              <Pin className="h-3 w-3" />
                            </button>
                          )}
                          {!isMe && (
                            <>
                              <button
                                type="button"
                                title="Kullanıcıyı / Mesajı Bildir"
                                onClick={() =>
                                  submitReport(
                                    "ROOM",
                                    m.senderId,
                                    `${sender?.nickname || m.senderNickname || "Kullanıcı"} (${activeRoom.name}: "${m.body.slice(0, 40)}")`
                                  )
                                }
                                className="text-gray-500 hover:text-rose-400"
                              >
                                <Flag className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                title="Kullanıcıyı Engelle"
                                onClick={() => toggleBlockUser(m.senderId)}
                                className="text-gray-500 hover:text-amber-300"
                              >
                                <ShieldBan className="h-3 w-3" />
                              </button>
                            </>
                          )}
                        </div>
                        <div
                          className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs ${
                            isMe
                              ? "bg-indigo-600 text-white"
                              : "bg-white/10 text-gray-100"
                          }`}
                        >
                          {m.body}
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* Mesaj Gönderme */}
              {activeRoom.writePermission === "ADMIN_ONLY" &&
              activeRoom.ownerId !== currentUser.id &&
              !(activeRoom.moderatorIds || []).includes(currentUser.id) &&
              !isAdmin ? (
                <div className="border-t border-white/10 px-4 py-3 text-center text-xs text-amber-300/80">
                  Bu toplulukta yalnızca kurucu ve yöneticiler mesaj yazabilir.
                </div>
              ) : (
                <form
                  onSubmit={handleSend}
                  className="flex items-center gap-2 border-t border-white/10 p-3"
                >
                  <input
                    type="text"
                    value={msgText}
                    onChange={(e) => setMsgText(e.target.value)}
                    placeholder="Odaya mesaj yaz..."
                    className="flex-1 rounded-xl border border-white/10 bg-[#0F1115] px-3.5 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-indigo-600 p-2 text-white hover:bg-indigo-500"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Şifreli Oda Giriş Modalı */}
      {passcodePromptRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xs rounded-2xl border border-white/15 bg-[#151821] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">
              {passcodePromptRoom.name} — Oda Şifresi
            </h3>
            <input
              type="text"
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="Şifreyi gir..."
              className="w-full rounded-xl border border-white/10 bg-[#0F1115] px-3 py-2 text-xs text-white focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasscodePromptRoom(null)}
                className="rounded-lg px-3 py-1.5 text-xs text-gray-300 hover:bg-white/5"
              >
                İptal
              </button>
              <button
                type="button"
                onClick={() => {
                  const ok = joinCommunityRoom(passcodePromptRoom.id, passcodeInput);
                  if (ok) setPasscodePromptRoom(null);
                }}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Gir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
