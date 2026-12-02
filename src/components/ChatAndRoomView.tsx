"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Headphones,
  Send,
  Music,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Users,
  Check,
  X,
  Plus,
  Pencil,
  Trash2,
  Reply,
  Paperclip,
  FileText,
  Download,
  Volume2,
  RotateCcw,
  ListMusic,
  Smile,
  ArrowUp,
  ArrowDown,
  Phone,
  ListOrdered,
  Shuffle,
  MousePointerClick,
  AlignLeft,
  Pin,
  BookmarkPlus,
  History,
  UserPlus,
  Radio,
  RefreshCw,
  Sparkles,
  Search,
  LogOut,
  Vote,
  Bell,
  BellOff,
  Heart,
  Link2,
  Mic,
  Square,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { AudioDeviceSelector } from "@/components/AudioDeviceSelector";
import {
  extractSpotifyTrackId,
  extractYouTubeId,
  formatRelativeTime,
  SAMPLE_TRACK_CATALOG,
} from "@/lib/constants";
import { ChatAttachment, ChatMessage, TrackInfo } from "@/types/persona";
import { RealSongSearch } from "./RealSongSearch";
import { VoiceCallPanel } from "./VoiceCallPanel";

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
const QUICK_EMOJIS = ["❤️", "🎵", "✨", "😂", "🔥", "👏", "😊", "😮", "😢", "💯"];

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? "0" : ""}${r}`;
}

export function ChatAndRoomView() {
  const {
    conversations,
    activeConversationId,
    setActiveConversationId,
    setActiveSection,
    users,
    currentUser,
    friendIds,
    blockedUserIds,
    startDirectChatFromProfile,
    acceptConversation,
    rejectConversation,
    createGroupConversation,
    addMembersToGroup,
    removeMemberFromGroup,
    leaveGroupConversation,
    updateGroupAvatar,
    deleteConversation,
    pinnedConvIds,
    togglePinConversation,
    mutedConvIds,
    toggleMuteConversation,
    isConversationHiddenForMe,
    getVisibleMessagesForMe,
    sendChatMessage,
    editChatMessage,
    deleteChatMessage,
    pinChatMessage,
    toggleMessageReaction,
    markConversationRead,
    playGlobalTrack,
    openProfile,
    joinedRoomConvId,
    getRoomForConv,
    roomClockOffsetMs,
    roomDurationSec,
    openListeningRoom,
    closeListeningRoom,
    joinListeningRoom,
    leaveListeningRoom,
    playTrackInRoom,
    playPlaylistInRoom,
    addPlaylistToRoomQueue,
    moveRoomQueueTrack,
    removeRoomQueueTrack,
    clearRoomQueue,
    restartRoomTrack,
    seekRoomTrack,
    toggleRoomPlay,
    toggleCollaborativeQueue,
    addToRoomQueue,
    prevRoomTrack,
    skipRoomTrack,
    voteSkipRoomTrack,
    roomPlayMode,
    setRoomPlayMode,
    roomAutoRadio,
    setRoomAutoRadio,
    roomRecommendedTracks,
    roomRecommendationsLoading,
    refreshRoomRecommendations,
    saveRecommendedPlaylist,
    mediaShortcuts,
    playlists,
    addTrackToPlaylist,
    volume,
    setVolume,
    showToast,
    requestConfirm,
    startVoiceCall,
    onlineUserIds,
    apiBaseUrl,
    isTrackFavorite,
    toggleFavoriteTrack,
    activeSubTab,
    setActiveSubTab,
    joinGroupByInvite,
  } = useApp();

  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceRecSeconds, setVoiceRecSeconds] = useState(0);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!activeSubTab) return;
    if (activeSubTab.startsWith("join/")) {
      const targetConvId = activeSubTab.slice(5);
      if (joinGroupByInvite(targetConvId)) {
        setActiveSubTab(null);
        setMobileTab("MESSAGES");
      }
      return;
    }
    if (activeSubTab.startsWith("room/")) {
      const targetConvId = activeSubTab.slice(5);
      const found = conversations.find((c) => c.id === targetConvId);
      if (found) {
        setActiveConversationId(found.id);
        joinListeningRoom(found.id);
        setActiveSubTab(null);
        setMobileTab("ROOM");
      }
    }
  }, [activeSubTab, conversations.length]);

  const startVoiceNote = async () => {
    if (!activeConv || isRecordingVoice) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      recChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecRef.current = rec;
      rec.start();
      setIsRecordingVoice(true);
      setVoiceRecSeconds(0);
      if (recTimerRef.current) clearInterval(recTimerRef.current);
      recTimerRef.current = setInterval(() => {
        setVoiceRecSeconds((s) => s + 1);
      }, 1000);
    } catch {
      showToast("Sesli mesaj için mikrofon izni gerekli.");
    }
  };

  const stopVoiceNote = (send: boolean) => {
    const rec = mediaRecRef.current;
    if (recTimerRef.current) clearInterval(recTimerRef.current);
    recTimerRef.current = null;
    setIsRecordingVoice(false);
    if (!rec) return;
    if (!send) {
      rec.stop();
      mediaRecRef.current = null;
      return;
    }
    const targetConvId = activeConv?.id;
    const dur = voiceRecSeconds;
    rec.onstop = () => {
      rec.stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(recChunksRef.current, {
        type: rec.mimeType || "audio/webm",
      });
      if (blob.size > 2 * 1024 * 1024) {
        showToast("Sesli mesaj 2 MB sınırını aştı.");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== "string" || !targetConvId) return;
        sendChatMessage(
          targetConvId,
          `🎤 Sesli Mesaj (${formatSec(dur)})`,
          undefined,
          {
            name: `Sesli_Mesaj_${dur}s.webm`,
            mimeType: rec.mimeType || "audio/webm",
            sizeBytes: blob.size,
            dataUrl: reader.result,
          }
        );
      };
      reader.readAsDataURL(blob);
    };
    rec.stop();
    mediaRecRef.current = null;
  };

  const [activeCallsByConv, setActiveCallsByConv] = useState<
    Record<
      string,
      {
        callId: string;
        convId: string;
        participants: { id: string; nickname: string }[];
        targetUserIds?: string[];
      }
    >
  >({});

  const convIdsKey = React.useMemo(
    () =>
      conversations
        .map((c) => c.id)
        .filter(Boolean)
        .slice(0, 100)
        .join(","),
    [conversations]
  );

  useEffect(() => {
    if (!currentUser?.id) return;
    let cancelled = false;
    const pollCalls = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const res = await fetch(
          `${apiBaseUrl}/api/call?convIds=${encodeURIComponent(
            convIdsKey
          )}&userId=${encodeURIComponent(currentUser.id)}`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          activeCalls?: {
            callId: string;
            convId: string;
            participants: { id: string; nickname: string }[];
            targetUserIds?: string[];
          }[];
        };
        if (cancelled) return;
        const map: Record<
          string,
          {
            callId: string;
            convId: string;
            participants: { id: string; nickname: string }[];
            targetUserIds?: string[];
          }
        > = {};
        (data.activeCalls || []).forEach((c) => {
          if (c?.convId) map[c.convId] = c;
        });
        setActiveCallsByConv(map);
      } catch {
        // ignore
      }
    };
    pollCalls();
    const timer = setInterval(pollCalls, 7000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [apiBaseUrl, currentUser?.id, convIdsKey]);

  const [msgText, setMsgText] = useState("");
  const [showTrackSender, setShowTrackSender] = useState(false);
  const [trackTitle, setTrackTitle] = useState("");
  const [trackUrl, setTrackUrl] = useState("");
  const [trackPreviewUrl, setTrackPreviewUrl] = useState("");
  const [trackArtworkUrl, setTrackArtworkUrl] = useState("");
  const [trackArtist, setTrackArtist] = useState("");
  const [trackNote, setTrackNote] = useState("");
  const [trackMood, setTrackMood] =
    useState<TrackInfo["synthMood"]>("night");

  const [pendingAttachment, setPendingAttachment] =
    useState<ChatAttachment | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatMessage["replyTo"] | null>(
    null
  );
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState("");

  const [showGroupCreator, setShowGroupCreator] = useState(false);
  const [showAddGroupMembers, setShowAddGroupMembers] = useState(false);
  const [showNewChatPicker, setShowNewChatPicker] = useState(false);
  const [newChatSearch, setNewChatSearch] = useState("");
  const [groupName, setGroupName] = useState("");
  const [groupMemberSearch, setGroupMemberSearch] = useState("");
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([]);
  const [seenMsgMap, setSeenMsgMap] = useState<Record<string, string>>({});
  const [roomTime, setRoomTime] = useState(0);
  const roomDuration = roomDurationSec;
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>("");
  const [showLyrics, setShowLyrics] = useState(false);
  const [showRoomHistory, setShowRoomHistory] = useState(false);
  const [showQueueAdder, setShowQueueAdder] = useState(true);
  const [chatListTab, setChatListTab] = useState<"DM" | "GROUP">("DM");
  const [showChatSearch, setShowChatSearch] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState("");
  const [showChatMedia, setShowChatMedia] = useState(false);
  const [showAddToPlPicker, setShowAddToPlPicker] = useState(false);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsData, setLyricsData] = useState<{
    trackId: string;
    synced: { timeSec: number; text: string }[];
    plain: string | null;
  } | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const [typingByConv, setTypingByConv] = useState<
    Record<string, { userId: string; nickname: string; expiresAt: number }[]>
  >({});
  const lastTypingSentAtRef = useRef<number>(0);

  useEffect(() => {
    const onTyping = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          convId?: string;
          userId?: string;
          nickname?: string;
        }>
      ).detail;
      if (!detail?.convId || !detail.userId || detail.userId === currentUser.id) {
        return;
      }
      const now = Date.now();
      setTypingByConv((prev) => {
        const list = (prev[detail.convId!] || []).filter(
          (x) => x.expiresAt > now && x.userId !== detail.userId
        );
        return {
          ...prev,
          [detail.convId!]: [
            ...list,
            {
              userId: detail.userId!,
              nickname: detail.nickname || "Üye",
              expiresAt: now + 3500,
            },
          ],
        };
      });
    };
    window.addEventListener("satir_arasi_sse_typing", onTyping);
    const prune = setInterval(() => {
      const now = Date.now();
      setTypingByConv((prev) => {
        let changed = false;
        const next: typeof prev = {};
        for (const [cid, list] of Object.entries(prev)) {
          const alive = list.filter((x) => x.expiresAt > now);
          if (alive.length !== list.length) changed = true;
          if (alive.length > 0) next[cid] = alive;
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => {
      window.removeEventListener("satir_arasi_sse_typing", onTyping);
      clearInterval(prune);
    };
  }, [currentUser.id]);

  const notifyTyping = (convId: string) => {
    const now = Date.now();
    if (now - lastTypingSentAtRef.current < 2000) return;
    lastTypingSentAtRef.current = now;
    fetch("/api/typing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        convId,
        userId: currentUser.id,
        nickname: currentUser.nickname,
      }),
    }).catch(() => {});
  };
  const [localCallNotices, setLocalCallNotices] = useState<
    { id: string; convId: string; text: string; createdAt: string }[]
  >([]);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);

  useEffect(() => {
    const loadNotices = () => {
      try {
        const raw = localStorage.getItem(
          `satir_arasi_call_notices_${currentUser.id}`
        );
        if (raw) setLocalCallNotices(JSON.parse(raw));
      } catch {
        // ignore
      }
    };
    loadNotices();
    window.addEventListener("satir_arasi_call_notices_updated", loadNotices);
    return () =>
      window.removeEventListener("satir_arasi_call_notices_updated", loadNotices);
  }, [currentUser.id]);

  const addLocalCallNotice = (convId: string, text: string) => {
    setLocalCallNotices((prev) => {
      const next = [
        ...prev,
        {
          id: `cn_${Date.now()}`,
          convId,
          text,
          createdAt: new Date().toLocaleTimeString("tr-TR", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
      ];
      try {
        localStorage.setItem(
          `satir_arasi_call_notices_${currentUser.id}`,
          JSON.stringify(next)
        );
      } catch {
        // ignore
      }
      return next;
    });
  };

  const deleteLocalCallNotice = (noticeId: string) => {
    setLocalCallNotices((prev) => {
      const next = prev.filter((n) => n.id !== noticeId);
      try {
        localStorage.setItem(
          `satir_arasi_call_notices_${currentUser.id}`,
          JSON.stringify(next)
        );
      } catch {
        // ignore
      }
      return next;
    });
  };

  const getOtherPeerId = (c: (typeof conversations)[number]): string => {
    if (
      c.peerId === currentUser.id &&
      c.initiatorId &&
      c.initiatorId !== currentUser.id
    ) {
      return c.initiatorId;
    }
    if (c.memberIds && c.memberIds.length === 2) {
      return c.memberIds.find((id) => id !== currentUser.id) || c.peerId;
    }
    return c.peerId;
  };

  const getConvLastActivityMs = (c: (typeof conversations)[number]): number => {
    const msgs = c.messages || [];
    if (msgs.length > 0) {
      const last = msgs[msgs.length - 1];
      if (typeof last.createdAtMs === "number") return last.createdAtMs;
      const mNum = Number(String(last.id || "").replace(/\D+/g, ""));
      if (Number.isFinite(mNum) && mNum > 0) return mNum;
    }
    return 0;
  };

  const myConversations = conversations
    .filter((c) => {
      if (c.isGroup) {
        return !c.memberIds || c.memberIds.includes(currentUser.id);
      }
      const isMine =
        c.initiatorId === currentUser.id ||
        c.peerId === currentUser.id ||
        Boolean(c.memberIds?.includes(currentUser.id));
      if (!isMine) return false;
      const otherId = getOtherPeerId(c);
      if (blockedUserIds.includes(otherId)) return false;
      return (c.messages || []).length > 0 || c.id === activeConversationId;
    })
    .filter((c) => !isConversationHiddenForMe(c))
    .sort((a, b) => {
      const aPinned = pinnedConvIds.includes(a.id) ? 1 : 0;
      const bPinned = pinnedConvIds.includes(b.id) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      return getConvLastActivityMs(b) - getConvLastActivityMs(a);
    });

  const dmConversations = myConversations.filter((c) => !c.isGroup);
  const groupConversations = myConversations.filter((c) => Boolean(c.isGroup));
  const displayedConversations =
    chatListTab === "GROUP" ? groupConversations : dmConversations;

  const activeConv =
    myConversations.find((c) => c.id === activeConversationId) ||
    displayedConversations[0] ||
    myConversations[0];
  const peer =
    activeConv && !activeConv.isGroup
      ? users.find((u) => u.id === getOtherPeerId(activeConv))
      : null;

  const activeRoomConvId = joinedRoomConvId || activeConv?.id;
  const listeningRoom = getRoomForConv(activeRoomConvId);
  const isJoinedRoom =
    Boolean(activeRoomConvId) &&
    (listeningRoom.participantIds || []).includes(currentUser.id);

  const computeSyncedSec = () => {
    const base = listeningRoom.positionSec ?? 0;
    if (!listeningRoom.isPlaying || !listeningRoom.positionUpdatedAt) {
      return Math.max(0, Math.floor(base));
    }
    const serverNow = Date.now() + roomClockOffsetMs;
    const elapsed = Math.max(
      0,
      (serverNow - listeningRoom.positionUpdatedAt) / 1000
    );
    const raw = Math.floor(base + elapsed);
    return roomDuration > 0 ? Math.min(roomDuration, raw) : raw;
  };

  // Authoritative server-clock display (audio itself plays persistently in ListeningRoomAudioHost)
  useEffect(() => {
    if (!listeningRoom.currentTrack) {
      setRoomTime(0);
      return;
    }
    const tick = () => setRoomTime(computeSyncedSec());
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeConv?.id,
    listeningRoom.currentTrack?.id,
    listeningRoom.isPlaying,
    listeningRoom.positionSec,
    listeningRoom.positionUpdatedAt,
    roomClockOffsetMs,
    roomDuration,
  ]);

  useEffect(() => {
    const trk = listeningRoom.currentTrack;
    if (!showLyrics || !trk) return;
    if (lyricsData?.trackId === trk.id) return;
    let cancelled = false;
    setLyricsLoading(true);
    fetch(
      `/api/lyrics?title=${encodeURIComponent(trk.title)}&artist=${encodeURIComponent(
        trk.artist || ""
      )}`
    )
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        setLyricsData({
          trackId: trk.id,
          synced: Array.isArray(data?.synced) ? data.synced : [],
          plain: typeof data?.plain === "string" ? data.plain : null,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setLyricsData({ trackId: trk.id, synced: [], plain: null });
        }
      })
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showLyrics, listeningRoom.currentTrack?.id, listeningRoom.currentTrack?.title, listeningRoom.currentTrack?.artist, lyricsData?.trackId]);

  const activeSyncedIdx = React.useMemo(() => {
    if (!lyricsData || lyricsData.synced.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < lyricsData.synced.length; i++) {
      if (lyricsData.synced[i].timeSec <= roomTime + 0.4) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyricsData, roomTime]);

  useEffect(() => {
    if (showLyrics && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [activeSyncedIdx, showLyrics]);

  const prevConvIdRef = useRef<string | undefined>(undefined);
  const [openEmojiMsgId, setOpenEmojiMsgId] = useState<string | null>(null);
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<"CHATS" | "MESSAGES" | "ROOM">("MESSAGES");
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const isConvSwitch = prevConvIdRef.current !== activeConv?.id;
    prevConvIdRef.current = activeConv?.id;
    messagesEndRef.current?.scrollIntoView({
      behavior: isConvSwitch ? "auto" : "smooth",
    });
  }, [activeConv?.id, activeConv?.messages.length]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > MAX_FILE_BYTES) {
      showToast("Dosya boyutu sınırı: Maksimum 2 MB yükleyebilirsiniz.");
      return;
    }

    const allowed =
      file.type.startsWith("image/") ||
      file.type.startsWith("audio/") ||
      file.type === "application/pdf" ||
      file.type === "text/plain";

    if (!allowed) {
      showToast("Desteklenmeyen dosya türü (Görsel, Ses, PDF veya TXT).");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPendingAttachment({
          name: file.name,
          sizeBytes: file.size,
          mimeType: file.type,
          dataUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const attachChatFile = (file: File) => {
    if (file.size > MAX_FILE_BYTES) {
      showToast("Dosya boyutu en fazla 2 MB olabilir.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPendingAttachment({
          name: file.name || (file.type === "image/gif" ? "image.gif" : "image.png"),
          sizeBytes: file.size,
          mimeType: file.type || "image/png",
          dataUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleChatPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const fileItem = items.find((it) => it.kind === "file");
    if (fileItem) {
      const f = fileItem.getAsFile();
      if (f) {
        e.preventDefault();
        attachChatFile(f);
        return;
      }
    }
    const text = e.clipboardData?.getData("text")?.trim();
    if (text && /^https?:\/\/.+\.(gif|png|jpe?g|webp)(\?.*)?$/i.test(text)) {
      e.preventDefault();
      const isGif = /\.gif(\?.*)?$/i.test(text);
      setPendingAttachment({
        name: isGif ? "yapıştırılan.gif" : "yapıştırılan.png",
        sizeBytes: 0,
        mimeType: isGif ? "image/gif" : "image/png",
        dataUrl: text,
      });
    }
  };

  const handleGroupAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activeConv?.isGroup) return;
    if (file.size > MAX_FILE_BYTES) {
      showToast("Grup fotoğrafı / GIF en fazla 2 MB olabilir.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        updateGroupAvatar(activeConv.id, reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv) return;
    if (
      !msgText.trim() &&
      !trackTitle.trim() &&
      !trackUrl.trim() &&
      !pendingAttachment
    ) {
      return;
    }

    const trackPayload: TrackInfo | undefined =
      trackTitle.trim() || trackUrl.trim()
        ? {
            id: `chat_trk_${Date.now()}`,
            title: trackTitle.trim() || "Paylaşılan Şarkı",
            url: trackUrl.trim() || undefined,
            previewUrl: trackPreviewUrl || undefined,
            artworkUrl: trackArtworkUrl || undefined,
            artist: trackArtist.trim() || undefined,
            personalNote: trackNote.trim() || undefined,
            provider: trackPreviewUrl
              ? "ITUNES"
              : trackUrl.includes("spotify")
              ? "SPOTIFY"
              : trackUrl.includes("youtu")
              ? "YOUTUBE"
              : "AMBIENT",
            synthMood: trackMood,
          }
        : undefined;

    sendChatMessage(
      activeConv.id,
      msgText.trim(),
      trackPayload,
      pendingAttachment || undefined,
      replyingTo || undefined
    );

    setMsgText("");
    setTrackTitle("");
    setTrackUrl("");
    setTrackPreviewUrl("");
    setTrackArtworkUrl("");
    setTrackArtist("");
    setTrackNote("");
    setPendingAttachment(null);
    setReplyingTo(null);
    setShowTrackSender(false);
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim() || groupMemberIds.length === 0) return;
    createGroupConversation(groupName.trim(), groupMemberIds);
    setGroupName("");
    setGroupMemberIds([]);
    setShowGroupCreator(false);
  };

  const toggleGroupMember = (uid: string) => {
    setGroupMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const selectableFriends = users.filter(
    (u) =>
      u.id !== currentUser.id &&
      friendIds.includes(u.id) &&
      !blockedUserIds.includes(u.id)
  );
  const groupSearchNorm = groupMemberSearch.trim().toLocaleLowerCase("tr-TR");
  const filteredGroupFriends = groupSearchNorm
    ? selectableFriends.filter(
        (u) =>
          u.nickname.toLocaleLowerCase("tr-TR").includes(groupSearchNorm) ||
          u.username.toLocaleLowerCase("tr-TR").includes(groupSearchNorm)
      )
    : selectableFriends;

  // Okunmamış mesaj takibi (sol Sohbetler listesi bildirimi)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`satir_arasi_seen_msgs_${currentUser.id}`);
      if (raw) {
        setSeenMsgMap(JSON.parse(raw));
      } else {
        // İlk kez yükleniyorsa mevcut sohbetlerin son mesajlarını görülmüş say
        const init: Record<string, string> = {};
        myConversations.forEach((c) => {
          const last = c.messages[c.messages.length - 1];
          if (last) init[c.id] = last.id;
        });
        setSeenMsgMap(init);
        localStorage.setItem(
          `satir_arasi_seen_msgs_${currentUser.id}`,
          JSON.stringify(init)
        );
      }
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser.id]);

  const isViewingActiveConvMessages =
    Boolean(activeConv) &&
    (typeof window === "undefined" ||
      window.innerWidth >= 768 ||
      mobileTab === "MESSAGES");

  useEffect(() => {
    if (!activeConv || !isViewingActiveConvMessages) return;
    const last = activeConv.messages[activeConv.messages.length - 1];
    if (!last) return;
    markConversationRead(activeConv.id, last.id);
    setSeenMsgMap((prev) => {
      if (prev[activeConv.id] === last.id) return prev;
      const next = { ...prev, [activeConv.id]: last.id };
      try {
        localStorage.setItem(
          `satir_arasi_seen_msgs_${currentUser.id}`,
          JSON.stringify(next)
        );
      } catch {
        // ignore
      }
      return next;
    });
  }, [
    activeConv,
    activeConv?.id,
    activeConv?.messages.length,
    isViewingActiveConvMessages,
    currentUser.id,
  ]);

  const getUnreadCount = (conv: (typeof myConversations)[number]): number => {
    if (mutedConvIds.includes(conv.id)) return 0;
    if (
      activeConv?.id === conv.id &&
      isViewingActiveConvMessages
    ) {
      return 0;
    }
    const msgs = conv.messages || [];
    if (msgs.length === 0) return 0;
    const seenId = seenMsgMap[conv.id];
    if (seenId) {
      const idx = msgs.findIndex((m) => m.id === seenId);
      if (idx >= 0) {
        return msgs
          .slice(idx + 1)
          .filter((m) => m.senderId !== currentUser.id).length;
      }
    }
    let lastMyIdx = -1;
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].senderId === currentUser.id) {
        lastMyIdx = i;
        break;
      }
    }
    return msgs
      .slice(lastMyIdx + 1)
      .filter((m) => m.senderId !== currentUser.id).length;
  };

  return (
    <div className="mx-auto max-w-[1440px] w-full px-2.5 sm:px-4 pt-14 pb-20 md:pb-4 flex-1 min-h-0 flex flex-col overflow-x-hidden">
      {/* Mobil 3-Sekme Geçiş Çubuğu */}
      <div className="flex md:hidden items-center gap-1.5 mb-2.5 p-1 rounded-xl border border-white/10 bg-[#151821]/90 shrink-0">
        <button
          onClick={() => setMobileTab("CHATS")}
          className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition ${
            mobileTab === "CHATS"
              ? "bg-indigo-500 text-white"
              : "text-gray-400 hover:text-white"
          }`}
        >
          Sohbetler
        </button>
        <button
          onClick={() => setMobileTab("MESSAGES")}
          className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition ${
            mobileTab === "MESSAGES"
              ? "bg-indigo-500 text-white"
              : "text-gray-400 hover:text-white"
          }`}
        >
          Mesajlar
        </button>
        <button
          onClick={() => setMobileTab("ROOM")}
          className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition ${
            mobileTab === "ROOM"
              ? "bg-emerald-500 text-white"
              : "text-gray-400 hover:text-white"
          }`}
        >
          Dinleme Odası
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* Sol: Sohbet Listesi */}
        <div
          className={`${
            mobileTab === "CHATS" ? "flex" : "hidden"
          } md:flex md:col-span-3 rounded-2xl border border-white/10 bg-[#151821]/90 p-4 flex-col space-y-3 h-full min-h-0 overflow-hidden`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">Sohbetler</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setShowNewChatPicker((prev) => {
                    const next = !prev;
                    if (next) setMobileTab("MESSAGES");
                    return next;
                  });
                }}
                className="flex items-center gap-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25 transition"
              >
                <Plus className="h-3 w-3" />
                <span>Sohbet</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGroupCreator((prev) => !prev)}
                className="flex items-center gap-1 rounded-lg bg-indigo-600/20 border border-indigo-500/30 px-2 py-1 text-[11px] font-medium text-indigo-300 hover:bg-indigo-600/30 transition"
              >
                <Plus className="h-3 w-3" />
                <span>Grup</span>
              </button>
            </div>
          </div>

          {showGroupCreator && (
            <form
              onSubmit={handleCreateGroup}
              className="rounded-xl border border-indigo-500/30 bg-[#0F1115] p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-300">
                  Yeni Grup Sohbeti
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowGroupCreator(false);
                    setGroupMemberSearch("");
                  }}
                  className="text-gray-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Grup adı..."
                className="w-full rounded-lg border border-white/10 bg-[#151821] px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:border-indigo-500/50 focus:outline-none"
              />
              <input
                type="text"
                value={groupMemberSearch}
                onChange={(e) => setGroupMemberSearch(e.target.value)}
                placeholder="Arkadaş ara..."
                className="w-full rounded-lg border border-white/10 bg-[#151821] px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:border-indigo-500/50 focus:outline-none"
              />
              <div className="max-h-32 overflow-y-auto space-y-1">
                {filteredGroupFriends.length === 0 ? (
                  <p className="text-[11px] text-gray-500">
                    {selectableFriends.length === 0
                      ? "Eklenebilecek başka kullanıcı yok."
                      : "Aramaya uygun arkadaş bulunamadı."}
                  </p>
                ) : (
                  filteredGroupFriends.map((u) => {
                    const checked = groupMemberIds.includes(u.id);
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => toggleGroupMember(u.id)}
                        className={`flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-xs transition ${
                          checked
                            ? "bg-indigo-600/25 text-indigo-200 border border-indigo-500/30"
                            : "text-gray-300 hover:bg-white/5"
                        }`}
                      >
                        <span className="truncate">
                          {u.nickname}{" "}
                          <span className="text-[10px] text-gray-500">
                            @{u.username}
                          </span>
                        </span>
                        {checked && <Check className="h-3.5 w-3.5 text-indigo-400 shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
              <button
                type="submit"
                disabled={!groupName.trim() || groupMemberIds.length === 0}
                className="w-full rounded-lg bg-indigo-600 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 transition"
              >
                Grubu Oluştur ({groupMemberIds.length} kişi)
              </button>
            </form>
          )}

          {/* Sohbetler / Gruplar Sekmeleri */}
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#0F1115]/90 p-1 shrink-0">
            <button
              type="button"
              onClick={() => setChatListTab("DM")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                chatListTab === "DM"
                  ? "bg-indigo-600 text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <span>Sohbetler</span>
              <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[10px]">
                {dmConversations.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setChatListTab("GROUP")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                chatListTab === "GROUP"
                  ? "bg-emerald-600 text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <span>Gruplar</span>
              <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[10px]">
                {groupConversations.length}
              </span>
            </button>
          </div>

          {displayedConversations.length === 0 ? (
            <p className="text-xs text-gray-500">
              {chatListTab === "GROUP"
                ? "Henüz bir grup sohbetin yok."
                : "Henüz mesajlaştığın bir sohbet yok."}
            </p>
          ) : (
            <div className="space-y-2 flex-1 min-h-0 overflow-y-auto">
              {displayedConversations.map((conv) => {
                const isGroup = Boolean(conv.isGroup);
                const p = !isGroup
                  ? users.find((u) => u.id === getOtherPeerId(conv))
                  : undefined;
                if (!isGroup && !p) return null;
                const isSelected = activeConv?.id === conv.id;
                const displayTitle = isGroup
                  ? conv.groupName || "Grup Sohbeti"
                  : p!.nickname;
                const memberCount = conv.memberIds?.length ?? 0;
                const unreadCount = getUnreadCount(conv);
                const isInThisRoom = Boolean(
                  isJoinedRoom &&
                    (joinedRoomConvId === conv.id ||
                      listeningRoom.conversationId === conv.id)
                );
                const convRoomUsersCount = (
                  getRoomForConv(conv.id).participantIds || []
                ).length;
                const peerId = !isGroup ? getOtherPeerId(conv) : "";
                const activeCallInfo =
                  activeCallsByConv[conv.id] ||
                  (!isGroup && peerId
                    ? Object.values(activeCallsByConv).find(
                        (ac) =>
                          ac.participants.length <= 2 &&
                          ac.participants.some((pt) => pt.id === peerId) &&
                          (ac.participants.some((pt) => pt.id === currentUser.id) ||
                            ac.targetUserIds?.includes(currentUser.id))
                      )
                    : undefined);
                const isIncomingCall = Boolean(
                  activeCallInfo &&
                    !activeCallInfo.participants.some(
                      (pt) => pt.id === currentUser.id
                    )
                );
                return (
                  <div
                    key={conv.id}
                    className={`flex w-full items-center gap-2 rounded-xl p-2 transition ${
                      isIncomingCall
                        ? "bg-emerald-500/15 border border-emerald-400/50 animate-pulse"
                        : isSelected
                        ? "bg-indigo-600/20 border border-indigo-500/30"
                        : unreadCount > 0
                        ? "bg-rose-500/10 border border-rose-500/25 hover:bg-rose-500/15"
                        : "hover:bg-white/5"
                    }`}
                  >
                    <button
                      onClick={() => {
                        setActiveConversationId(conv.id);
                        setShowNewChatPicker(false);
                        setMobileTab("MESSAGES");
                      }}
                      className="flex flex-1 items-center gap-3 text-left min-w-0"
                    >
                      {isGroup ? (
                        conv.groupAvatarUrl ? (
                          <img
                            src={conv.groupAvatarUrl}
                            alt={displayTitle}
                            className="h-9 w-9 rounded-full object-cover shrink-0 border border-emerald-500/30"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                            <Users className="h-4 w-4" />
                          </div>
                        )
                      ) : (
                        <div className="relative shrink-0">
                          {p?.avatarUrl ? (
                            <img
                              src={p.avatarUrl}
                              alt={p.nickname}
                              className="h-9 w-9 rounded-full object-cover"
                            />
                          ) : (
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-300">
                              {p!.nickname.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          {p && onlineUserIds.includes(p.id) && (
                            <span
                              title="Çevrimiçi"
                              className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#151821]"
                            />
                          )}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-xs font-semibold text-white">
                            {displayTitle}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {isIncomingCall ? (
                              <span className="flex items-center gap-1 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold text-black shadow shrink-0">
                                <Phone className="h-2.5 w-2.5 animate-bounce" />
                                <span>Arıyor!</span>
                              </span>
                            ) : activeCallInfo ? (
                              <span className="flex items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300 shrink-0">
                                <Phone className="h-2.5 w-2.5" />
                                <span>Seste</span>
                              </span>
                            ) : null}
                            {isInThisRoom ? (
                              <span className="flex items-center gap-0.5 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300 shrink-0">
                                <Headphones className="h-2.5 w-2.5" />
                                <span>Odadasın</span>
                              </span>
                            ) : convRoomUsersCount > 0 ? (
                              <span className="flex items-center gap-0.5 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[9px] text-emerald-400 shrink-0">
                                <Headphones className="h-2.5 w-2.5" />
                                <span>{convRoomUsersCount}</span>
                              </span>
                            ) : null}
                            {unreadCount > 0 && (
                              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white shadow">
                                {unreadCount}
                              </span>
                            )}
                            {isGroup ? (
                              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] text-emerald-300 shrink-0">
                                {memberCount} üye
                              </span>
                            ) : (
                              conv.status === "PENDING" && (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] text-amber-300">
                                  İstek
                                </span>
                              )
                            )}
                          </div>
                        </div>
                        <div className="truncate text-[11px] text-gray-400">
                          {(() => {
                            const vis = getVisibleMessagesForMe(conv);
                            return vis[vis.length - 1]?.body || "Sohbet";
                          })()}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleMuteConversation(conv.id)}
                      title={
                        mutedConvIds.includes(conv.id)
                          ? "Sohbetin Sesini Aç"
                          : "Sohbeti Sessize Al"
                      }
                      className={`rounded-lg p-1.5 shrink-0 transition ${
                        mutedConvIds.includes(conv.id)
                          ? "text-amber-400 bg-amber-500/15 hover:bg-amber-500/25"
                          : "text-gray-500 hover:bg-white/10 hover:text-gray-300"
                      }`}
                    >
                      {mutedConvIds.includes(conv.id) ? (
                        <BellOff className="h-3.5 w-3.5" />
                      ) : (
                        <Bell className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePinConversation(conv.id)}
                      title={
                        pinnedConvIds.includes(conv.id)
                          ? "Sabitlemeyi Kaldır"
                          : "En Üste Sabitle"
                      }
                      className={`rounded-lg p-1.5 shrink-0 transition ${
                        pinnedConvIds.includes(conv.id)
                          ? "text-emerald-400 bg-emerald-500/15 hover:bg-emerald-500/25"
                          : "text-gray-500 hover:bg-white/10 hover:text-gray-300"
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() =>
                        requestConfirm({
                          title: "Sohbeti Sil",
                          message: "Bu sohbeti silmek istediğine emin misin?",
                          confirmLabel: "Sil",
                          onConfirm: () => deleteConversation(conv.id),
                        })
                      }
                      title="Sohbeti Sil"
                      className="rounded-lg p-1.5 text-gray-500 hover:bg-rose-500/15 hover:text-rose-400 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Orta: Aktif Sohbet */}
        <div
          className={`${
            mobileTab === "MESSAGES" ? "flex" : "hidden"
          } md:flex md:col-span-5 flex-col rounded-2xl border border-white/10 bg-[#151821]/90 overflow-hidden h-full min-h-0`}
        >
          {!showNewChatPicker && activeConv && (activeConv.isGroup || peer) ? (
            <>
              {/* Sohbet Üst Bar */}
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                {activeConv.isGroup ? (
                  <div className="flex items-center gap-2.5">
                    <label
                      title="Grup Fotoğrafını / GIF'ini Değiştir (Tıkla)"
                      className="relative cursor-pointer group"
                    >
                      {activeConv.groupAvatarUrl ? (
                        <img
                          src={activeConv.groupAvatarUrl}
                          alt={activeConv.groupName || "Grup"}
                          className="h-9 w-9 rounded-full object-cover border border-emerald-500/40 group-hover:opacity-80 transition"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300 group-hover:bg-emerald-500/30 transition">
                          <Users className="h-4 w-4" />
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*,.gif"
                        onChange={handleGroupAvatarUpload}
                        className="hidden"
                      />
                    </label>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white">
                          {activeConv.groupName || "Grup Sohbeti"}
                        </span>
                        <label
                          title="Fotoğraf veya GIF Yükle"
                          className="cursor-pointer rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-emerald-300 hover:bg-white/10"
                        >
                          Fotoğraf/GIF Seç
                          <input
                            type="file"
                            accept="image/*,.gif"
                            onChange={handleGroupAvatarUpload}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowAddGroupMembers((v) => !v)}
                          title="Gruba Arkadaş Ekle"
                          className="flex items-center gap-1 rounded bg-indigo-500/20 px-2 py-0.5 text-[10px] font-medium text-indigo-200 hover:bg-indigo-500/30 transition"
                        >
                          <UserPlus className="h-3 w-3" />
                          <span>Üye Ekle</span>
                        </button>
                      </div>
                      <div className="text-[11px] text-gray-400">
                        {(activeConv.memberIds || [])
                          .map(
                            (id) =>
                              users.find((u) => u.id === id)?.nickname || "Üye"
                          )
                          .join(", ")}
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => openProfile(peer!.id)}
                    className="flex items-center gap-2.5 text-left hover:opacity-80"
                  >
                    <div className="text-sm font-semibold text-white">
                      {peer!.nickname}
                    </div>
                    <span className="text-xs text-gray-400">
                      @{peer!.username}
                    </span>
                  </button>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowChatSearch((v) => !v);
                      setShowChatMedia(false);
                    }}
                    title="Mesajlarda Ara"
                    className={`rounded-xl border p-2 transition ${
                      showChatSearch
                        ? "border-indigo-500/40 bg-indigo-500/20 text-indigo-200"
                        : "border-white/10 bg-white/5 text-gray-300 hover:bg-white/10"
                    }`}
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                  {activeConv.isGroup && (
                    <button
                      type="button"
                      onClick={() => {
                        const url = `${window.location.origin}/chat/join/${activeConv.id}`;
                        navigator.clipboard?.writeText(url).catch(() => {});
                        showToast("Grup davet linki kopyalandı!");
                      }}
                      title="Grup Davet Linki Kopyala"
                      className="rounded-xl border border-white/10 bg-white/5 p-2 text-gray-300 hover:bg-white/10 hover:text-white transition"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowChatMedia((v) => !v);
                      setShowChatSearch(false);
                    }}
                    title="Paylaşılan Şarkılar & Medya"
                    className={`rounded-xl border p-2 transition ${
                      showChatMedia
                        ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-200"
                        : "border-white/10 bg-white/5 text-gray-300 hover:bg-white/10"
                    }`}
                  >
                    <Music className="h-3.5 w-3.5" />
                  </button>
                  {(activeConv.isGroup || (peer && friendIds.includes(peer.id))) && (
                    <button
                      type="button"
                      onClick={() =>
                        startVoiceCall(
                          activeConv.id,
                          activeConv.isGroup
                            ? activeConv.groupName || "Grup Sohbeti"
                            : peer?.nickname || "Kullanıcı",
                          activeConv.isGroup
                            ? (activeConv.memberIds || []).filter(
                                (id) => id !== currentUser.id
                              )
                            : peer
                            ? [peer.id]
                            : []
                        )
                      }
                      title="Sesli Arama Başlat"
                      className="flex items-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 transition"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>Ara</span>
                    </button>
                  )}
                  <button
                    onClick={() =>
                      isJoinedRoom
                        ? leaveListeningRoom()
                        : joinListeningRoom(activeConv.id)
                    }
                    className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                      isJoinedRoom
                        ? "bg-rose-500/20 text-rose-300 border border-rose-500/30 hover:bg-rose-500/30"
                        : "bg-emerald-500 text-black hover:bg-emerald-400"
                    }`}
                  >
                    <Headphones className="h-3.5 w-3.5" />
                    <span>
                      {isJoinedRoom ? "Odadan Ayrıl" : "Odaya Katıl"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Sohbet İçi Mesaj Arama Çubuğu */}
              {showChatSearch && (
                <div className="flex items-center gap-2 border-b border-white/10 bg-[#0F1115]/90 px-4 py-2">
                  <Search className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                  <input
                    type="text"
                    value={chatSearchQuery}
                    onChange={(e) => setChatSearchQuery(e.target.value)}
                    placeholder="Bu sohbette mesaj ara..."
                    autoFocus
                    className="flex-1 bg-transparent text-xs text-white placeholder-gray-500 focus:outline-none"
                  />
                  {chatSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setChatSearchQuery("")}
                      className="text-gray-400 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Paylaşılan Medya & Şarkılar Galerisi */}
              {showChatMedia && (() => {
                const visMsgs = getVisibleMessagesForMe(activeConv).filter(
                  (m) => !blockedUserIds.includes(m.senderId)
                );
                const sharedTracks = visMsgs.filter((m) => Boolean(m.track));
                const sharedFiles = visMsgs.filter((m) => Boolean(m.attachment));
                return (
                  <div className="max-h-52 overflow-y-auto border-b border-emerald-500/20 bg-[#0F1115]/95 px-4 py-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-emerald-300">
                        Paylaşılan Şarkılar ({sharedTracks.length}) &amp; Dosyalar ({sharedFiles.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowChatMedia(false)}
                        className="text-gray-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {sharedTracks.length === 0 && sharedFiles.length === 0 ? (
                      <p className="text-[11px] text-gray-500">
                        Bu sohbette henüz paylaşılan şarkı veya dosya yok.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {sharedTracks.slice(-10).reverse().map((m) => (
                          <button
                            key={`media_tr_${m.id}`}
                            type="button"
                            onClick={() => m.track && playGlobalTrack(m.track)}
                            className="flex w-full items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-left text-[11px] text-gray-200 hover:bg-emerald-500/15"
                          >
                            <span className="truncate">
                              🎵 {m.track?.title}
                              {m.track?.artist ? ` — ${m.track.artist}` : ""}
                            </span>
                            <Play className="h-3 w-3 shrink-0 text-emerald-400" />
                          </button>
                        ))}
                        {sharedFiles.slice(-8).reverse().map((m) => (
                          <div
                            key={`media_fl_${m.id}`}
                            className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px] text-gray-300"
                          >
                            <span className="truncate">📎 {m.attachment?.name}</span>
                            {m.attachment?.dataUrl && (
                              <a
                                href={m.attachment.dataUrl}
                                download={m.attachment.name}
                                className="shrink-0 text-indigo-300 hover:underline"
                              >
                                İndir
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Gruba Sonradan Arkadaş Ekleme & Üye Yönetimi Paneli */}
              {activeConv.isGroup && showAddGroupMembers && (
                <div className="border-b border-indigo-500/25 bg-indigo-950/25 px-4 py-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-indigo-200">
                      Grup Üyeleri &amp; Arkadaş Ekle
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          requestConfirm({
                            title: "Gruptan Ayrıl",
                            message: "Bu gruptan ayrılmak istediğine emin misin?",
                            confirmLabel: "Ayrıl",
                            onConfirm: () => {
                              leaveGroupConversation(activeConv.id);
                              setShowAddGroupMembers(false);
                            },
                          })
                        }
                        className="flex items-center gap-1 rounded-lg bg-rose-500/20 px-2 py-0.5 text-[10px] font-medium text-rose-300 hover:bg-rose-500/30"
                      >
                        <LogOut className="h-3 w-3" />
                        <span>Gruptan Ayrıl</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddGroupMembers(false)}
                        className="text-gray-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(activeConv.memberIds || []).map((mid) => {
                      const mu = users.find((u) => u.id === mid);
                      const isMe = mid === currentUser.id;
                      return (
                        <span
                          key={`gm_${mid}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-gray-200"
                        >
                          <span>{mu?.nickname || "Üye"}{isMe ? " (Sen)" : ""}</span>
                          {!isMe && (
                            <button
                              type="button"
                              title="Gruptan Çıkar"
                              onClick={() => removeMemberFromGroup(activeConv.id, mid)}
                              className="text-gray-400 hover:text-rose-300"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </span>
                      );
                    })}
                  </div>
                  {(() => {
                    const existingIds = new Set(activeConv.memberIds || []);
                    const addable = selectableFriends.filter(
                      (u) => !existingIds.has(u.id)
                    );
                    if (addable.length === 0) {
                      return (
                        <p className="text-[11px] text-gray-400">
                          Gruba eklenebilecek başka arkadaşın yok.
                        </p>
                      );
                    }
                    return (
                      <div className="flex flex-wrap gap-1.5">
                        {addable.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => {
                              addMembersToGroup(activeConv.id, [u.id]);
                            }}
                            className="flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-100 hover:bg-indigo-500 hover:text-white transition"
                          >
                            <Plus className="h-3 w-3" />
                            <span>{u.nickname}</span>
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Sabitlenen Mesaj Banner */}
              {activeConv.pinnedMessage && (
                <div className="flex items-center justify-between gap-2 border-b border-indigo-500/25 bg-indigo-500/10 px-4 py-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById(
                        `msg-${activeConv.pinnedMessage!.id}`
                      );
                      el?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left hover:opacity-85"
                  >
                    <Pin className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                    <span className="truncate text-indigo-100">
                      <span className="font-semibold text-indigo-300">
                        {activeConv.pinnedMessage.senderName}:{" "}
                      </span>
                      {activeConv.pinnedMessage.body}
                    </span>
                  </button>
                  <button
                    type="button"
                    title="Sabitlemeyi Kaldır"
                    onClick={() => pinChatMessage(activeConv.id, null)}
                    className="rounded p-1 text-gray-400 hover:bg-white/10 hover:text-white shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Mesaj İsteği Onay Çubuğu */}
              {activeConv.status === "PENDING" &&
                activeConv.initiatorId !== currentUser.id && (
                  <div className="flex items-center justify-between bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200 border-b border-amber-500/20">
                    <span>
                      {peer?.nickname || "Bir kullanıcı"} bir paylaşımın üzerinden sohbet başlatmak
                      istiyor.
                    </span>
                    <div className="flex gap-2">
                      <button
                        onClick={() => acceptConversation(activeConv.id)}
                        className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 font-semibold text-black"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Kabul Et</span>
                      </button>
                      <button
                        onClick={() => rejectConversation(activeConv.id)}
                        className="flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-1 text-rose-300"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Reddet</span>
                      </button>
                    </div>
                  </div>
                )}

              {/* Mesaj Akışı (WhatsApp tarzı ardışık birleştirme) */}
              <div className="relative flex-1 min-h-0 flex flex-col">
                <div
                  ref={messagesContainerRef}
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
                    setShowScrollToBottom(dist > 160);
                  }}
                  className="flex-1 min-h-0 overflow-y-auto p-4"
                >
                {getVisibleMessagesForMe(activeConv)
                  .filter((m) => !blockedUserIds.includes(m.senderId))
                  .filter((m) => {
                    if (!showChatSearch || !chatSearchQuery.trim()) return true;
                    const q = chatSearchQuery.trim().toLowerCase();
                    return (
                      m.body.toLowerCase().includes(q) ||
                      Boolean(m.track?.title?.toLowerCase().includes(q)) ||
                      Boolean(m.track?.artist?.toLowerCase().includes(q))
                    );
                  })
                  .map((m, idx, filteredMsgs) => {
                  const isMe = m.senderId === currentUser.id;
                  const prevMsg = idx > 0 ? filteredMsgs[idx - 1] : null;
                  const nextMsg =
                    idx < filteredMsgs.length - 1
                      ? filteredMsgs[idx + 1]
                      : null;
                  const isGroupedWithPrev = Boolean(
                    prevMsg &&
                      prevMsg.senderId === m.senderId &&
                      !m.replyTo &&
                      !m.refPostTitle &&
                      (!m.createdAtMs ||
                        !prevMsg.createdAtMs ||
                        m.createdAtMs - prevMsg.createdAtMs < 5 * 60 * 1000)
                  );
                  const isGroupedWithNext = Boolean(
                    nextMsg &&
                      nextMsg.senderId === m.senderId &&
                      !nextMsg.replyTo &&
                      !nextMsg.refPostTitle &&
                      (!nextMsg.createdAtMs ||
                        !m.createdAtMs ||
                        nextMsg.createdAtMs - m.createdAtMs < 5 * 60 * 1000)
                  );
                  const senderName = isMe
                    ? currentUser.nickname
                    : m.senderNickname ||
                      users.find((u) => u.id === m.senderId)?.nickname ||
                      peer?.nickname ||
                      "Üye";
                  const isEditing = editingMsgId === m.id;

                  return (
                    <div
                      key={m.id}
                      id={`msg-${m.id}`}
                      className={`group flex flex-col ${
                        isMe ? "items-end" : "items-start"
                      } ${isGroupedWithPrev ? "mt-0.5" : idx === 0 ? "" : "mt-3"}`}
                    >
                      {m.refPostTitle && (
                        <div className="mb-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[10px] text-indigo-300">
                          Referans: &ldquo;{m.refPostTitle}&rdquo;
                        </div>
                      )}

                      {activeConv.isGroup && !isMe && !isGroupedWithPrev && (
                        <span className="mb-0.5 px-1 text-[10px] font-medium text-indigo-300">
                          {senderName}
                        </span>
                      )}

                      <div
                        className={`flex items-center w-full ${
                          isMe ? "justify-end" : "justify-start"
                        }`}
                      >
                        <div
                          onClick={() =>
                            setSelectedMsgId((prev) =>
                              prev === m.id ? null : m.id
                            )
                          }
                          className={`relative max-w-[78%] sm:max-w-[62%] break-words rounded-2xl px-3.5 py-2 text-xs ${
                            isMe
                              ? "bg-indigo-600 text-white"
                              : "bg-[#0F1115] text-gray-200 border border-white/10"
                          }`}
                        >
                          {/* Mesaj Aksiyonları & Yan Emoji Seçici (masaüstünde hover, telefonda dokununca açılır) */}
                          {!isEditing && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className={`absolute max-md:-top-8 max-md:translate-y-0 md:top-1/2 md:-translate-y-1/2 z-20 transition flex items-center gap-1 ${
                                selectedMsgId === m.id
                                  ? "opacity-100 pointer-events-auto"
                                  : "opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto"
                              } ${
                                isMe
                                  ? "max-md:right-0 md:right-full md:pr-1.5 flex-row-reverse"
                                  : "max-md:left-0 md:left-full md:pl-1.5 flex-row"
                              }`}
                            >
                              <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#0F1115]/95 px-1 py-0.5 shadow-lg">
                                <button
                                  type="button"
                                  title="Yanıtla"
                                  onClick={() =>
                                    setReplyingTo({
                                      id: m.id,
                                      senderName,
                                      body: m.body || m.attachment?.name || "Medya",
                                    })
                                  }
                                  className="rounded p-1 text-gray-400 hover:bg-white/10 hover:text-white"
                                >
                                  <Reply className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title={
                                    activeConv.pinnedMessage?.id === m.id
                                      ? "Sabitlemeyi Kaldır"
                                      : "Mesajı Sabitle"
                                  }
                                  onClick={() =>
                                    pinChatMessage(
                                      activeConv.id,
                                      activeConv.pinnedMessage?.id === m.id
                                        ? null
                                        : {
                                            id: m.id,
                                            senderName,
                                            body:
                                              m.body ||
                                              m.attachment?.name ||
                                              "Medya",
                                          }
                                    )
                                  }
                                  className={`rounded p-1 transition ${
                                    activeConv.pinnedMessage?.id === m.id
                                      ? "text-indigo-400 bg-indigo-500/20"
                                      : "text-gray-400 hover:bg-white/10 hover:text-white"
                                  }`}
                                >
                                  <Pin className="h-3.5 w-3.5" />
                                </button>
                                {isMe && (
                                  <>
                                    <button
                                      type="button"
                                      title="Düzenle"
                                      onClick={() => {
                                        setEditingMsgId(m.id);
                                        setEditingBody(m.body);
                                      }}
                                      className="rounded p-1 text-gray-400 hover:bg-white/10 hover:text-white"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      title="Sil"
                                      onClick={() =>
                                        requestConfirm({
                                          title: "Mesajı Sil",
                                          message: "Bu mesajı silmek istediğine emin misin?",
                                          confirmLabel: "Sil",
                                          onConfirm: () =>
                                            deleteChatMessage(activeConv.id, m.id),
                                        })
                                      }
                                      className="rounded p-1 text-gray-400 hover:bg-rose-500/15 hover:text-rose-400"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                              <div className="relative">
                                <button
                                  type="button"
                                  title="İfade ekle"
                                  onClick={() =>
                                    setOpenEmojiMsgId((prev) =>
                                      prev === m.id ? null : m.id
                                    )
                                  }
                                  className="rounded-lg border border-white/10 bg-[#0F1115]/95 p-1.5 text-gray-300 hover:text-white hover:bg-white/10 shadow-lg"
                                >
                                  <Smile className="h-3.5 w-3.5" />
                                </button>
                                {openEmojiMsgId === m.id && (
                                  <div
                                    className={`absolute bottom-full mb-1 z-30 flex flex-wrap w-[144px] items-center gap-0.5 rounded-xl border border-white/10 bg-[#0F1115]/95 p-1.5 text-xs shadow-2xl ${
                                      isMe ? "right-0" : "left-0"
                                    }`}
                                  >
                                    {QUICK_EMOJIS.map((em) => (
                                      <button
                                        key={em}
                                        type="button"
                                        onClick={() => {
                                          toggleMessageReaction(activeConv.id, m.id, em);
                                          setOpenEmojiMsgId(null);
                                        }}
                                        className="hover:scale-125 transition p-1 rounded hover:bg-white/10"
                                      >
                                        {em}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                          {/* Yanıtlanan Mesaj Önizlemesi */}
                          {m.replyTo && (
                            <div className="mb-1.5 rounded-lg border-l-2 border-white/40 bg-black/25 px-2.5 py-1 text-[10px] text-gray-200/80">
                              <span className="font-semibold">
                                {m.replyTo.senderName}:{" "}
                              </span>
                              <span className="truncate">{m.replyTo.body}</span>
                            </div>
                          )}

                          {/* Düzenleme Modu veya Normal Metin */}
                          {isEditing ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                editChatMessage(
                                  activeConv.id,
                                  m.id,
                                  editingBody
                                );
                                setEditingMsgId(null);
                              }}
                              className="flex items-center gap-1.5"
                            >
                              <input
                                type="text"
                                value={editingBody}
                                onChange={(e) => setEditingBody(e.target.value)}
                                autoFocus
                                className="rounded-lg bg-black/40 px-2 py-1 text-xs text-white focus:outline-none"
                              />
                              <button
                                type="submit"
                                className="rounded bg-emerald-500 px-2 py-1 text-[10px] font-semibold text-black"
                              >
                                Kaydet
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingMsgId(null)}
                                className="rounded bg-white/10 px-2 py-1 text-[10px]"
                              >
                                İptal
                              </button>
                            </form>
                          ) : (
                            m.body && (
                              <p className="whitespace-pre-wrap">
                                {m.body}{" "}
                                {m.edited && (
                                  <span className="text-[9px] opacity-60">
                                    (düzenlendi)
                                  </span>
                                )}
                              </p>
                            )
                          )}

                          {/* Yüklenen Dosya / Fotoğraf */}
                          {m.attachment && (
                            <div className="mt-2">
                              {m.attachment.mimeType.startsWith("image/") ? (
                                <img
                                  src={m.attachment.dataUrl}
                                  alt={m.attachment.name}
                                  className="max-h-48 rounded-xl border border-white/15 object-cover"
                                />
                              ) : m.attachment.mimeType.startsWith("audio/") ? (
                                <audio
                                  controls
                                  src={m.attachment.dataUrl}
                                  className="h-9 max-w-[240px]"
                                />
                              ) : (
                                <a
                                  href={m.attachment.dataUrl}
                                  download={m.attachment.name}
                                  className="flex items-center gap-2 rounded-xl bg-black/30 px-3 py-2 text-[11px] hover:bg-black/45"
                                >
                                  <FileText className="h-4 w-4 text-indigo-300 shrink-0" />
                                  <div className="min-w-0 flex-1">
                                    <div className="truncate font-medium">
                                      {m.attachment.name}
                                    </div>
                                    <div className="text-[9px] opacity-70">
                                      {(m.attachment.sizeBytes / 1024).toFixed(
                                        1
                                      )}{" "}
                                      KB
                                    </div>
                                  </div>
                                  <Download className="h-3.5 w-3.5 shrink-0" />
                                </a>
                              )}
                            </div>
                          )}

                          {/* Paylaşılan Şarkı */}
                          {m.track && (
                            <div className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-black/30 p-2.5">
                              <div className="min-w-0">
                                <div className="truncate font-semibold text-emerald-300">
                                  ♪ {m.track.title}
                                </div>
                                {m.track.artist && (
                                  <div className="truncate text-[10px] text-gray-400">
                                    {m.track.artist}
                                  </div>
                                )}
                                {m.track.personalNote && (
                                  <div className="truncate text-[10px] italic text-gray-300">
                                    &ldquo;{m.track.personalNote}&rdquo;
                                  </div>
                                )}
                              </div>
                              <button
                                onClick={() => playGlobalTrack(m.track!)}
                                className="rounded-lg bg-emerald-500/20 p-1.5 text-emerald-300 hover:bg-emerald-500/30"
                              >
                                <Play className="h-3.5 w-3.5 fill-current" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Tepkiler & Saat */}
                      {((m.reactions || []).length > 0 || !isGroupedWithNext) && (
                        <div
                          className={`mt-0.5 flex flex-wrap items-center gap-1.5 ${
                            isMe ? "flex-row-reverse justify-start" : "justify-start"
                          }`}
                        >
                          {(() => {
                            const entries = m.reactionsByUser
                              ? (() => {
                                  const map = new Map<string, { count: number; mine: boolean }>();
                                  Object.entries(m.reactionsByUser).forEach(([uid, ems]) => {
                                    (ems || []).forEach((em) => {
                                      const cur = map.get(em) || { count: 0, mine: false };
                                      cur.count += 1;
                                      if (uid === currentUser?.id) cur.mine = true;
                                      map.set(em, cur);
                                    });
                                  });
                                  return Array.from(map.entries());
                                })()
                              : (m.reactions || []).map((em) => [em, { count: 1, mine: true }] as const);
                            if (entries.length === 0) return null;
                            return (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {entries.map(([e, info]) => (
                                  <button
                                    key={e}
                                    onClick={() => {
                                      if (info.mine || !m.reactionsByUser) {
                                        toggleMessageReaction(activeConv.id, m.id, e);
                                      }
                                    }}
                                    title={info.mine ? "Tepkini kaldır" : "Tepki eklemek için ifade butonunu kullan"}
                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] border transition ${
                                      info.mine
                                        ? "bg-indigo-500/25 border-indigo-400/50 text-white"
                                        : "bg-white/10 border-white/10 text-gray-300 cursor-default"
                                    }`}
                                  >
                                    <span>{e}</span>
                                    {info.count > 1 && <span className="text-[10px] opacity-80">{info.count}</span>}
                                  </button>
                                ))}
                              </div>
                            );
                          })()}
                          {!isGroupedWithNext && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-gray-500">
                              <span>
                                {(() => {
                                  void nowTick;
                                  return formatRelativeTime(m.createdAtMs, m.createdAt);
                                })()}
                              </span>
                              {m.senderId === currentUser.id && (() => {
                                const readEntries = Object.entries(
                                  activeConv.lastReadMsgIdByUser || {}
                                ).filter(([uid]) => uid !== currentUser.id);
                                const isReadByOther = readEntries.some(([, rid]) => {
                                  const rIdx = activeConv.messages.findIndex((x) => x.id === rid);
                                  return rIdx >= idx;
                                });
                                return (
                                  <span
                                    title={isReadByOther ? "Okundu" : "Gönderildi"}
                                    className={
                                      isReadByOther
                                        ? "font-bold text-emerald-400"
                                        : "text-gray-500"
                                    }
                                  >
                                    {isReadByOther ? "✓✓" : "✓"}
                                  </span>
                                );
                              })()}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {localCallNotices
                  .filter((n) => n.convId === activeConv.id)
                  .map((n) => (
                    <div
                      key={n.id}
                      className="my-2 flex items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold">Bilgi (Sadece sen görüyorsun): </span>
                        <span>{n.text}</span>
                        <span className="ml-2 text-[10px] text-amber-300/70">
                          {n.createdAt}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteLocalCallNotice(n.id)}
                        title="Mesajı Sil"
                        className="rounded p-1 text-amber-300/70 hover:bg-rose-500/20 hover:text-rose-300 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                <div ref={messagesEndRef} />
                </div>
                {showScrollToBottom && (
                  <button
                    type="button"
                    onClick={() =>
                      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
                    }
                    className="absolute bottom-3 right-3 z-20 flex items-center gap-1 rounded-full border border-indigo-500/40 bg-[#151821]/95 px-3 py-1.5 text-[11px] font-medium text-indigo-200 shadow-lg backdrop-blur-md hover:bg-indigo-600 hover:text-white transition"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                    <span>Aşağı İn</span>
                  </button>
                )}
              </div>

              {/* Yazıyor... Göstergesi */}
              {activeConv &&
                (typingByConv[activeConv.id] || []).length > 0 && (
                  <div className="px-4 py-1 text-[11px] italic text-emerald-300/90">
                    {(typingByConv[activeConv.id] || [])
                      .map((t) => t.nickname)
                      .join(", ")}{" "}
                    yazıyor...
                  </div>
                )}

              {/* Mesaj, Dosya & Şarkı Gönderme Kutusu */}
              <form
                onSubmit={handleSend}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer?.files?.[0];
                  if (f) attachChatFile(f);
                }}
                className="border-t border-white/10 p-3 space-y-2"
              >
                {/* Yanıtlanan Mesaj Çubuğu */}
                {replyingTo && (
                  <div className="flex items-center justify-between rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-1.5 text-xs">
                    <div className="truncate text-indigo-200">
                      <span className="font-semibold">
                        {replyingTo.senderName}
                      </span>{" "}
                      kişisine yanıt: &ldquo;{replyingTo.body}&rdquo;
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyingTo(null)}
                      className="text-gray-400 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Seçili Dosya Önizlemesi */}
                {pendingAttachment && (
                  <div className="flex items-center justify-between rounded-xl border border-white/15 bg-[#0F1115] px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 truncate">
                      <FileText className="h-4 w-4 text-indigo-300 shrink-0" />
                      <span className="truncate text-white">
                        {pendingAttachment.name}
                      </span>
                      <span className="text-[10px] text-gray-400">
                        ({(pendingAttachment.sizeBytes / 1024).toFixed(1)} KB)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingAttachment(null)}
                      className="text-gray-400 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {showTrackSender && (
                  <div className="rounded-xl border border-white/10 bg-[#0F1115] p-2.5 space-y-2">
                    <RealSongSearch
                      onSelect={(t) => {
                        setTrackTitle(t.title);
                        setTrackArtist(t.artist || "");
                        setTrackUrl(t.url || "");
                        setTrackPreviewUrl(t.previewUrl || "");
                        setTrackArtworkUrl(t.artworkUrl || "");
                      }}
                    />
                    <input
                      type="text"
                      value={trackTitle}
                      onChange={(e) => setTrackTitle(e.target.value)}
                      placeholder="Şarkı adı..."
                      className="w-full rounded-lg border border-white/10 bg-[#151821] px-3 py-1.5 text-xs text-white focus:outline-none"
                    />
                    <input
                      type="url"
                      value={trackUrl}
                      onChange={(e) => setTrackUrl(e.target.value)}
                      placeholder="YouTube veya Spotify şarkı linki (isteğe bağlı)..."
                      className="w-full rounded-lg border border-white/10 bg-[#151821] px-3 py-1.5 text-xs text-white focus:outline-none"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={trackArtist}
                        onChange={(e) => setTrackArtist(e.target.value)}
                        placeholder="Sanatçı (zorunlu değil)"
                        className="rounded-lg border border-white/10 bg-[#151821] px-3 py-1.5 text-xs text-white focus:outline-none"
                      />
                      <input
                        type="text"
                        value={trackNote}
                        onChange={(e) => setTrackNote(e.target.value)}
                        placeholder="Şarkıya not ekle (zorunlu değil)"
                        className="rounded-lg border border-white/10 bg-[#151821] px-3 py-1.5 text-xs text-white focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {showEmojiPicker && (
                  <div className="flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-[#0F1115] p-2">
                    {[
                      "❤️", "😂", "😊", "🔥", "✨", "🎵", "🎧", "🌙", "☕", "🌧️",
                      "👏", "🙏", "😍", "😮", "😢", "💯", "💫", "💖", "🥀", "🎶",
                    ].map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setMsgText((prev) => prev + em)}
                        className="rounded-lg p-1.5 text-base hover:bg-white/10 transition"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTrackSender((v) => !v)}
                    title="Şarkı Dinlet / Gönder"
                    className={`rounded-xl p-2.5 transition ${
                      showTrackSender
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-white/5 text-gray-400 hover:text-white"
                    }`}
                  >
                    <Music className="h-4 w-4" />
                  </button>

                  <label
                    title="Dosya / Fotoğraf Gönder (Maks 2 MB)"
                    className="cursor-pointer rounded-xl bg-white/5 p-2.5 text-gray-400 transition hover:text-white"
                  >
                    <Paperclip className="h-4 w-4" />
                    <input
                      type="file"
                      accept="image/*,audio/*,.pdf,.txt"
                      className="hidden"
                      onChange={handleFileSelect}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => setShowEmojiPicker((v) => !v)}
                    title="Emoji Ekle"
                    className={`rounded-xl border p-2.5 transition ${
                      showEmojiPicker
                        ? "border-amber-500/40 bg-amber-500/20 text-amber-300"
                        : "border-white/10 bg-[#0F1115] text-gray-300 hover:bg-white/10"
                    }`}
                  >
                    <Smile className="h-4 w-4" />
                  </button>

                  {isRecordingVoice ? (
                    <div className="flex flex-1 items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-1.5 text-xs">
                      <span className="flex items-center gap-1.5 font-semibold text-rose-300">
                        <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" />
                        <span>Kaydediliyor · {formatSec(voiceRecSeconds)}</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => stopVoiceNote(false)}
                          className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] text-gray-200 hover:bg-white/20"
                        >
                          İptal
                        </button>
                        <button
                          type="button"
                          onClick={() => stopVoiceNote(true)}
                          className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-emerald-400"
                        >
                          <Square className="h-3 w-3 fill-current" />
                          <span>Gönder</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={startVoiceNote}
                        title="Sesli Mesaj Kaydet"
                        className="rounded-xl border border-white/10 bg-[#0F1115] p-2.5 text-gray-300 hover:bg-white/10 hover:text-emerald-300 transition"
                      >
                        <Mic className="h-4 w-4" />
                      </button>
                      <input
                        type="text"
                        value={msgText}
                        onChange={(e) => {
                          setMsgText(e.target.value);
                          if (e.target.value.trim() && activeConv) {
                            notifyTyping(activeConv.id);
                          }
                        }}
                        onPaste={handleChatPaste}
                        placeholder="Bir mesaj yaz veya GIF/fotoğraf yapıştır..."
                        className="flex-1 rounded-xl border border-white/10 bg-[#0F1115] px-3.5 py-2 text-xs text-white placeholder-gray-500 focus:border-indigo-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-indigo-600 p-2.5 text-white hover:bg-indigo-500"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </form>
            </>
          ) : (
            <div className="flex flex-1 flex-col p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Yeni Sohbet Başlat
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    Arkadaşların veya kayıtlı kullanıcılarla hemen sohbet başlat.
                  </p>
                </div>
                {showNewChatPicker && activeConv && (
                  <button
                    type="button"
                    onClick={() => setShowNewChatPicker(false)}
                    className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-gray-300 hover:bg-white/5"
                  >
                    Sohbete Dön
                  </button>
                )}
              </div>

              <input
                type="text"
                value={newChatSearch}
                onChange={(e) => setNewChatSearch(e.target.value)}
                placeholder="İsim veya @kullanıcı adı ara..."
                className="w-full rounded-xl border border-white/10 bg-[#0F1115] px-3.5 py-2 text-xs text-white placeholder-gray-500 focus:border-emerald-500 focus:outline-none"
              />

              <div className="flex-1 overflow-y-auto space-y-2 max-h-[420px]">
                {(() => {
                  const q = newChatSearch.trim().toLowerCase();
                  const sorted = [...selectableFriends].sort((a, b) => {
                    const af = friendIds.includes(a.id) ? 0 : 1;
                    const bf = friendIds.includes(b.id) ? 0 : 1;
                    return af - bf;
                  });
                  const list = q
                    ? sorted.filter(
                        (u) =>
                          u.nickname.toLowerCase().includes(q) ||
                          u.username.toLowerCase().includes(q)
                      )
                    : sorted;
                  if (list.length === 0) {
                    return (
                      <p className="py-8 text-center text-xs text-gray-500">
                        Sohbet başlatabileceğin başka kullanıcı bulunamadı.
                      </p>
                    );
                  }
                  return list.map((u) => {
                    const isFriend = friendIds.includes(u.id);
                    return (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0F1115]/80 px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {u.avatarUrl ? (
                            <img
                              src={u.avatarUrl}
                              alt={u.nickname}
                              className="h-9 w-9 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-bold text-indigo-300">
                              {u.nickname.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-white">
                                {u.nickname}
                              </span>
                              {isFriend && (
                                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] text-emerald-300">
                                  Arkadaş
                                </span>
                              )}
                            </div>
                            <div className="truncate text-[11px] text-gray-400">
                              @{u.username}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            startDirectChatFromProfile(u.id);
                            setShowNewChatPicker(false);
                          }}
                          className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-black hover:bg-emerald-400 transition"
                        >
                          Sohbet Başlat
                        </button>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          )}
        </div>

        {/* Sağ: Her Zaman Açık Senkronize Dinleme Odası Paneli */}
        <div
          className={`${
            mobileTab === "ROOM" ? "flex" : "hidden"
          } md:flex md:col-span-4 relative flex-col rounded-2xl border border-emerald-500/25 bg-[#12191C]/95 p-4 space-y-3 h-full min-h-0 overflow-y-auto`}
        >
          {listeningRoom.currentTrack?.artworkUrl && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-32 opacity-20 blur-2xl"
              style={{
                backgroundImage: `url(${listeningRoom.currentTrack.artworkUrl})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
            />
          )}
          <div className="relative flex items-start justify-between gap-2 border-b border-emerald-500/20 pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {listeningRoom.currentTrack?.artworkUrl ? (
                <img
                  src={listeningRoom.currentTrack.artworkUrl}
                  alt={listeningRoom.currentTrack.title}
                  className="h-11 w-11 rounded-lg object-cover shrink-0 border border-white/10"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                  <Headphones className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-400 truncate">
                  {listeningRoom.isPlaying && listeningRoom.currentTrack && (
                    <span className="inline-flex h-3 items-end gap-0.5 shrink-0">
                      <span className="w-0.5 h-full origin-bottom rounded-full bg-emerald-400 animate-eq-1" />
                      <span className="w-0.5 h-full origin-bottom rounded-full bg-emerald-400 animate-eq-2" />
                      <span className="w-0.5 h-full origin-bottom rounded-full bg-emerald-400 animate-eq-3" />
                      <span className="w-0.5 h-full origin-bottom rounded-full bg-emerald-400 animate-eq-4" />
                    </span>
                  )}
                  <span className="truncate">
                    Dinleme Odası
                    {(() => {
                      const rcId = listeningRoom.conversationId || activeConv?.id;
                      const rc = conversations.find((c) => c.id === rcId);
                      if (!rc) return "";
                      const label = rc.isGroup
                        ? rc.groupName || "Grup"
                        : users.find((u) => u.id === getOtherPeerId(rc))?.nickname || "Sohbet";
                      return ` · ${label}`;
                    })()}{" "}
                    · {(listeningRoom.participantIds || []).length} kişi
                  </span>
                </div>
                <div className="truncate text-sm font-semibold text-white">
                  {listeningRoom.currentTrack?.title || "Şarkı seçilmedi"}
                </div>
                {listeningRoom.currentTrack?.artist && (
                  <div className="truncate text-xs text-gray-400">
                    {listeningRoom.currentTrack.artist}
                    {listeningRoom.currentTrack.addedByNickname && (
                      <span className="ml-1.5 text-[10px] text-emerald-300/80">
                        · Ekleyen: {listeningRoom.currentTrack.addedByNickname}
                      </span>
                    )}
                  </div>
                )}
                {isJoinedRoom && (
                  <div className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-medium text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    <span>Senkronize</span>
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {(joinedRoomConvId || activeConv?.id) && (
                <button
                  type="button"
                  onClick={() => {
                    const targetCid = joinedRoomConvId || activeConv?.id;
                    if (!targetCid || typeof window === "undefined") return;
                    const url = `${window.location.origin}/chat/room/${targetCid}`;
                    navigator.clipboard?.writeText(url).catch(() => {});
                    showToast("Dinleme odası davet linki kopyalandı!");
                  }}
                  title="Dinleme Odası Davet Linki Kopyala"
                  className="rounded-lg bg-white/5 p-1.5 text-gray-300 hover:bg-white/10 hover:text-white transition"
                >
                  <Link2 className="h-3.5 w-3.5" />
                </button>
              )}
              {listeningRoom.currentTrack && (
                <button
                  type="button"
                  onClick={() => toggleFavoriteTrack(listeningRoom.currentTrack!)}
                  title={
                    isTrackFavorite(listeningRoom.currentTrack)
                      ? "Favorilerden Çıkar"
                      : "Favori Şarkılarıma Ekle"
                  }
                  className={`rounded-lg p-1.5 transition ${
                    isTrackFavorite(listeningRoom.currentTrack)
                      ? "bg-rose-500/20 text-rose-400"
                      : "bg-white/5 text-gray-400 hover:bg-white/10 hover:text-rose-300"
                  }`}
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${
                      isTrackFavorite(listeningRoom.currentTrack) ? "fill-current" : ""
                    }`}
                  />
                </button>
              )}
              <AudioDeviceSelector compact />
              <button
                type="button"
                onClick={() =>
                  isJoinedRoom
                    ? leaveListeningRoom()
                    : joinListeningRoom(activeConv?.id)
                }
                className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  isJoinedRoom
                    ? "bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                    : "bg-emerald-500 text-black hover:bg-emerald-400"
                }`}
              >
                {isJoinedRoom ? "Ayrıl" : "Katıl"}
              </button>
            </div>
          </div>

          {activeConv &&
            isJoinedRoom &&
            listeningRoom.conversationId &&
            listeningRoom.conversationId !== activeConv.id && (() => {
              const joinedConv = conversations.find(
                (c) => c.id === listeningRoom.conversationId
              );
              const joinedLabel = joinedConv
                ? joinedConv.isGroup
                  ? joinedConv.groupName || "Grup"
                  : users.find((u) => u.id === getOtherPeerId(joinedConv))
                      ?.nickname || "Sohbet"
                : "Diğer Sohbet";
              const currentLabel = activeConv.isGroup
                ? activeConv.groupName || "Grup"
                : users.find((u) => u.id === getOtherPeerId(activeConv))
                    ?.nickname || "Sohbet";
              return (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 space-y-2">
                  <div className="text-[11px] text-amber-200">
                    Şu an <span className="font-semibold text-white">{joinedLabel}</span> odasındasın.
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => joinListeningRoom(activeConv.id)}
                      className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-emerald-400 transition"
                    >
                      {currentLabel} Odasına Geç
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveConversationId(listeningRoom.conversationId!)}
                      className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-medium text-gray-200 hover:bg-white/15 transition"
                    >
                      {joinedLabel} Sohbetine Git
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Kontroller */}
            {isJoinedRoom ? (
            <div className="flex items-center justify-between gap-2">
              <button
                onClick={toggleCollaborativeQueue}
                className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
                  listeningRoom.allowCollaborativeQueue
                    ? "bg-indigo-500/25 text-indigo-200 border border-indigo-500/30"
                    : "bg-white/10 text-gray-300"
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>
                  {listeningRoom.allowCollaborativeQueue
                    ? "Ortak Sıra Açık"
                    : "Sadece DJ"}
                </span>
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={restartRoomTrack}
                  title="Sıfırdan Başlat"
                  className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                {listeningRoom.currentTrack && (() => {
                  const votes = listeningRoom.skipVotes || [];
                  const needed =
                    Math.floor(
                      Math.max(1, (listeningRoom.participantIds || []).length) / 2
                    ) + 1;
                  const voted = votes.includes(currentUser.id);
                  return (
                    <button
                      type="button"
                      onClick={voteSkipRoomTrack}
                      title="Geçme Oyu Ver"
                      className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition ${
                        voted
                          ? "bg-amber-500/25 text-amber-200 border border-amber-500/40"
                          : "bg-white/10 text-gray-200 hover:bg-white/20"
                      }`}
                    >
                      <Vote className="h-3.5 w-3.5" />
                      <span>
                        {votes.length}/{needed}
                      </span>
                    </button>
                  );
                })()}
                <button
                  onClick={prevRoomTrack}
                  disabled={!(listeningRoom.history && listeningRoom.history.length > 0)}
                  title="Önceki Şarkı"
                  className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20 disabled:opacity-35"
                >
                  <SkipBack className="h-4 w-4" />
                </button>
                <button
                  onClick={() => toggleRoomPlay(roomTime)}
                  className="rounded-lg bg-emerald-500 p-2 text-black hover:bg-emerald-400"
                >
                  {listeningRoom.isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                </button>
                <button
                  onClick={() => skipRoomTrack(false)}
                  title="Sonraki Şarkı"
                  className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </div>
            </div>
            ) : (
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-[11px] text-emerald-200/80">
                Müzik eklemek ve odayı kontrol etmek için önce <span className="font-semibold text-emerald-300">Katıl</span> butonuna bas.
              </div>
            )}

            {/* Şarkı Süre Çubuğu + 5sn Geri / 5sn İleri */}
            {listeningRoom.currentTrack && (
              <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#0F1115]/60 px-2.5 py-2">
                <button
                  type="button"
                  onClick={() => seekRoomTrack(Math.max(0, roomTime - 5))}
                  title="5 sn Geri"
                  className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-gray-200 hover:bg-white/20 shrink-0"
                >
                  -5sn
                </button>
                <span className="w-8 text-[10px] text-gray-400 tabular-nums shrink-0">
                  {formatSec(roomTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={roomDuration > 0 ? roomDuration : 180}
                  value={Math.min(
                    roomTime,
                    roomDuration > 0 ? roomDuration : 180
                  )}
                  onChange={(e) => seekRoomTrack(Number(e.target.value))}
                  className="h-1.5 flex-1 accent-emerald-400 cursor-pointer"
                />
                <span className="w-8 text-right text-[10px] text-gray-400 tabular-nums shrink-0">
                  {formatSec(roomDuration > 0 ? roomDuration : 180)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    seekRoomTrack(
                      Math.min(
                        roomDuration > 0 ? roomDuration : 180,
                        roomTime + 5
                      )
                    )
                  }
                  title="5 sn İleri"
                  className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-gray-200 hover:bg-white/20 shrink-0"
                >
                  +5sn
                </button>
              </div>
            )}

            {/* Ses Seviyesi Ayarı */}
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0F1115]/60 px-3 py-2">
              <Volume2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span className="text-[11px] text-gray-300 shrink-0">Ses</span>
              <input
                type="range"
                min={0}
                max={100}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="h-1.5 flex-1 accent-emerald-400 cursor-pointer"
              />
              <span className="w-8 text-right text-[11px] text-gray-400">
                {volume}%
              </span>
            </div>

            {/* Tüm şarkılar (Spotify dahil) ListeningRoomAudioHost üzerinden kesintisiz çalar */}
            {listeningRoom.currentTrack && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowLyrics((prev) => !prev)}
                    className={`flex flex-1 min-w-[120px] items-center justify-between rounded-xl border px-3 py-2 text-[11px] font-medium transition ${
                      showLyrics
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                        : "border-white/10 bg-[#0F1115]/60 text-gray-300 hover:bg-white/5"
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <AlignLeft className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Sözler</span>
                    </span>
                    <span className="text-[10px] text-gray-400">
                      {showLyrics ? "Gizle" : "Aç"}
                    </span>
                  </button>

                  {playlists.some((p) => p.authorId === currentUser.id) && (
                    <button
                      type="button"
                      onClick={() => setShowAddToPlPicker((v) => !v)}
                      title="Çalan Şarkıyı Müzik Listeme Ekle"
                      className={`flex items-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-medium transition ${
                        showAddToPlPicker
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                          : "border-white/10 bg-[#0F1115]/60 text-gray-300 hover:bg-white/5"
                      }`}
                    >
                      <BookmarkPlus className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Listeme Ekle</span>
                    </button>
                  )}

                  {(listeningRoom.history || []).length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowRoomHistory((v) => !v)}
                      title="Son Çalınan Şarkılar"
                      className={`flex items-center gap-1 rounded-xl border px-2.5 py-2 text-[11px] font-medium transition ${
                        showRoomHistory
                          ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-200"
                          : "border-white/10 bg-[#0F1115]/60 text-gray-300 hover:bg-white/5"
                      }`}
                    >
                      <History className="h-3.5 w-3.5 text-indigo-300" />
                      <span>Geçmiş ({(listeningRoom.history || []).length})</span>
                    </button>
                  )}
                </div>

                {showAddToPlPicker && (
                  <div className="rounded-xl border border-emerald-500/30 bg-[#0F1115]/90 p-2.5 space-y-1.5">
                    <div className="text-[10px] font-semibold text-emerald-300">
                      Hangi listene eklensin?
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {playlists
                        .filter((p) => p.authorId === currentUser.id)
                        .map((pl) => (
                          <button
                            key={pl.id}
                            type="button"
                            onClick={() => {
                              if (listeningRoom.currentTrack) {
                                addTrackToPlaylist(pl.id, listeningRoom.currentTrack);
                                setShowAddToPlPicker(false);
                              }
                            }}
                            className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] text-white hover:bg-emerald-500 hover:text-black transition"
                          >
                            + {pl.title}
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                {showRoomHistory && (listeningRoom.history || []).length > 0 && (
                  <div className="max-h-36 overflow-y-auto rounded-xl border border-white/10 bg-[#0F1115]/85 p-2 space-y-1">
                    <div className="px-1 text-[10px] font-semibold text-gray-400">
                      Son Çalınanlar
                    </div>
                    {[...(listeningRoom.history || [])].reverse().map((h, i) => (
                      <button
                        key={`${h.id}_${i}`}
                        type="button"
                        onClick={() => playTrackInRoom(h)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-[11px] text-gray-300 hover:bg-white/10"
                      >
                        <span className="truncate">
                          {h.title} {h.artist ? `— ${h.artist}` : ""}
                        </span>
                        <Play className="h-3 w-3 shrink-0 text-emerald-400" />
                      </button>
                    ))}
                  </div>
                )}

                {showLyrics && (
                  <div className="max-h-48 overflow-y-auto rounded-xl border border-white/10 bg-[#0F1115]/85 p-3 space-y-1.5">
                    {lyricsLoading ? (
                      <div className="py-4 text-center text-[11px] text-gray-400">
                        Şarkı sözleri aranıyor...
                      </div>
                    ) : lyricsData &&
                      lyricsData.trackId === listeningRoom.currentTrack.id &&
                      lyricsData.synced.length > 0 ? (
                      lyricsData.synced.map((line, i) => {
                        const isActive = i === activeSyncedIdx;
                        return (
                          <button
                            key={`${i}_${line.timeSec}`}
                            ref={isActive ? activeLyricRef : undefined}
                            type="button"
                            onClick={() => seekRoomTrack(Math.floor(line.timeSec))}
                            title="Bu satıra sar"
                            className={`block w-full rounded-lg px-2 py-1 text-left text-xs transition ${
                              isActive
                                ? "bg-emerald-500/20 font-semibold text-emerald-300"
                                : "text-gray-400 hover:bg-white/5 hover:text-gray-200"
                            }`}
                          >
                            {line.text}
                          </button>
                        );
                      })
                    ) : lyricsData &&
                      lyricsData.trackId === listeningRoom.currentTrack.id &&
                      lyricsData.plain ? (
                      <div className="whitespace-pre-line text-xs leading-relaxed text-gray-300">
                        {lyricsData.plain}
                      </div>
                    ) : (
                      <div className="py-3 text-center text-[11px] text-gray-500">
                        Bu şarkı için söz bulunamadı.
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Gerçek Şarkı Sıraya Ekleme & Müzik Listesi Sıraya Ekleme */}
            {isJoinedRoom && listeningRoom.allowCollaborativeQueue && (
              <div className="rounded-xl border border-white/10 bg-[#0F1115]/80 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-gray-300">
                    Sıraya Şarkı Ekle
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowQueueAdder((v) => !v)}
                    className="text-[10px] font-medium text-emerald-300 hover:text-emerald-200"
                  >
                    {showQueueAdder ? "Gizle" : "Göster"}
                  </button>
                </div>
                {showQueueAdder && (
                  <>
                    <RealSongSearch
                      onSelect={(track) => addToRoomQueue(track)}
                      placeholder="Sıraya eklemek için şarkı ara veya link yapıştır..."
                    />
                    <div className="pt-2 border-t border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                      <ListMusic className="h-3.5 w-3.5" />
                      <span>Müzik Listesinden Sıraya Ekle</span>
                    </span>
                    {playlists.filter(
                      (p) =>
                        p.authorId === currentUser.id ||
                        (friendIds.includes(p.authorId) && Boolean(p.isShared))
                    ).length === 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveSection("PLAYLISTS")}
                        className="text-[10px] text-indigo-300 underline hover:text-indigo-200"
                      >
                        Liste Oluştur
                      </button>
                    )}
                  </div>
                  {(() => {
                    const accessiblePlaylists = playlists
                      .filter(
                        (p) =>
                          p.authorId === currentUser.id ||
                          (friendIds.includes(p.authorId) && Boolean(p.isShared))
                      )
                      .sort((a, b) =>
                        a.authorId === currentUser.id &&
                        b.authorId !== currentUser.id
                          ? -1
                          : b.authorId === currentUser.id &&
                            a.authorId !== currentUser.id
                          ? 1
                          : 0
                      );
                    if (accessiblePlaylists.length === 0) {
                      return (
                        <p className="text-[10px] text-gray-500">
                          Henüz eklenebilir müzik listen yok.
                        </p>
                      );
                    }
                    const activePl =
                      accessiblePlaylists.find(
                        (p) => p.id === selectedPlaylistId
                      ) || accessiblePlaylists[0];
                    return (
                      <div className="space-y-1.5">
                        <select
                          value={activePl?.id || ""}
                          onChange={(e) =>
                            setSelectedPlaylistId(e.target.value)
                          }
                          className="w-full rounded-lg border border-white/10 bg-[#151821] px-2.5 py-1.5 text-[11px] text-white focus:border-emerald-500 focus:outline-none"
                        >
                          {accessiblePlaylists.map((pl) => (
                            <option key={pl.id} value={pl.id}>
                              {pl.authorId === currentUser.id ? "★ " : ""}
                              {pl.title} ({pl.tracks.length} şarkı)
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!activePl || activePl.tracks.length === 0}
                          onClick={() => {
                            if (activePl) addPlaylistToRoomQueue(activePl.tracks);
                          }}
                          className="w-full rounded-lg bg-emerald-500 py-1.5 text-[11px] font-semibold text-black hover:bg-emerald-400 disabled:opacity-40 transition"
                        >
                          Listeyi Çal (Sırayı Değiştir)
                        </button>
                      </div>
                    );
                  })()}
                </div>
                  </>
                )}
              </div>
            )}

            {/* Çalma Modu: Sırayla / Karışık / Manuel + Oto-Radyo */}
            {isJoinedRoom && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-[#0F1115]/80 p-1">
                  <button
                    type="button"
                    onClick={() => setRoomPlayMode("SEQUENTIAL")}
                    className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition ${
                      roomPlayMode === "SEQUENTIAL"
                        ? "bg-emerald-500 text-black font-semibold"
                        : "text-gray-300 hover:bg-white/5"
                    }`}
                  >
                    <ListOrdered className="h-3.5 w-3.5" />
                    <span>Sırayla</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomPlayMode("SHUFFLE")}
                    className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition ${
                      roomPlayMode === "SHUFFLE"
                        ? "bg-emerald-500 text-black font-semibold"
                        : "text-gray-300 hover:bg-white/5"
                    }`}
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    <span>Karışık</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomPlayMode("MANUAL")}
                    className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition ${
                      roomPlayMode === "MANUAL"
                        ? "bg-emerald-500 text-black font-semibold"
                        : "text-gray-300 hover:bg-white/5"
                    }`}
                  >
                    <MousePointerClick className="h-3.5 w-3.5" />
                    <span>Manuel</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0F1115]/80 px-2.5 py-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Radio
                      className={`h-3.5 w-3.5 shrink-0 ${
                        roomAutoRadio ? "text-emerald-400" : "text-gray-500"
                      }`}
                    />
                    <span className="truncate text-[11px] text-gray-300">
                      Sıra bitince önerilen çalsın
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRoomAutoRadio(!roomAutoRadio)}
                    className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-semibold transition ${
                      roomAutoRadio
                        ? "bg-emerald-500 text-black"
                        : "bg-white/10 text-gray-300 hover:bg-white/20"
                    }`}
                  >
                    {roomAutoRadio ? "Açık" : "Kapalı"}
                  </button>
                </div>
                <div className="px-1 text-[10px] text-gray-500">
                  Kısayollar: <span className="text-gray-400">{mediaShortcuts.playPause}</span> Durdur/Başlat ·{" "}
                  <span className="text-gray-400">{mediaShortcuts.prevTrack} / {mediaShortcuts.nextTrack}</span> Önceki/Sonraki
                </div>
              </div>
            )}

            {/* Sıradakiler (Seçerek Çal + Sıra Değiştir + Kaldır) */}
            <div className="flex-1 min-h-[280px] flex flex-col space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-gray-400">
                  Sıradakiler ({listeningRoom.queue.length}) — Çalmak için tıkla
                </span>
                {isJoinedRoom && listeningRoom.queue.length > 0 && (
                  <button
                    type="button"
                    onClick={clearRoomQueue}
                    className="text-[10px] font-medium text-rose-300 hover:text-rose-200 hover:underline"
                  >
                    Sırayı Temizle
                  </button>
                )}
              </div>
              {listeningRoom.queue.length === 0 ? (
                <span className="text-[11px] text-gray-500">Sıra boş</span>
              ) : (
                <div className="flex-1 min-h-[230px] max-h-[440px] overflow-y-auto space-y-1.5 pr-0.5">
                  {listeningRoom.queue.map((q, idx) => (
                    <div
                      key={`${q.id}_${idx}`}
                      className="flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1.5 text-[11px] text-gray-200 hover:bg-emerald-500/15 transition"
                    >
                      <button
                        type="button"
                        onClick={() => playTrackInRoom(q)}
                        title="Bu şarkıyı çal"
                        className="flex flex-1 items-center gap-1.5 min-w-0 text-left hover:text-emerald-200"
                      >
                        <Play className="h-3 w-3 shrink-0 text-emerald-400" />
                        <span className="truncate">
                          {idx + 1}. {q.title}
                          {q.artist ? ` — ${q.artist}` : ""}
                          {q.addedByNickname ? ` (${q.addedByNickname})` : ""}
                        </span>
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveRoomQueueTrack(idx, -1)}
                          title="Yukarı Taşı"
                          className="rounded p-1 text-gray-400 hover:bg-white/10 hover:text-white disabled:opacity-25"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === listeningRoom.queue.length - 1}
                          onClick={() => moveRoomQueueTrack(idx, 1)}
                          title="Aşağı Taşı"
                          className="rounded p-1 text-gray-400 hover:bg-white/10 hover:text-white disabled:opacity-25"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRoomQueueTrack(idx)}
                          title="Sıradan Kaldır"
                          className="rounded p-1 text-gray-400 hover:bg-rose-500/20 hover:text-rose-300"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Şarkıya Göre Otomatik Önerilen Müzik Listesi */}
            {isJoinedRoom && listeningRoom.currentTrack && (
              <div className="rounded-xl border border-emerald-500/20 bg-[#0F1115]/85 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Önerilen Müzik Listesi ({roomRecommendedTracks.length})</span>
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => refreshRoomRecommendations()}
                      disabled={roomRecommendationsLoading}
                      title="Önerileri Yenile"
                      className="rounded-md bg-white/10 p-1 text-gray-300 hover:bg-white/20 hover:text-white disabled:opacity-40"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${
                          roomRecommendationsLoading ? "animate-spin" : ""
                        }`}
                      />
                    </button>
                    {roomRecommendedTracks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => saveRecommendedPlaylist()}
                        className="flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-1 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/30 transition"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                        <span>Listelerime Ekle</span>
                      </button>
                    )}
                  </div>
                </div>
                {roomRecommendationsLoading && roomRecommendedTracks.length === 0 ? (
                  <p className="text-[11px] text-gray-400">
                    Şarkıya göre öneriler hazırlanıyor...
                  </p>
                ) : roomRecommendedTracks.length === 0 ? (
                  <p className="text-[11px] text-gray-500">
                    Henüz önerilen şarkı bulunamadı.
                  </p>
                ) : (
                  <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
                    {roomRecommendedTracks.map((rt, rIdx) => (
                      <div
                        key={`rec_${rt.id}_${rIdx}`}
                        className="flex items-center gap-1.5 rounded-lg bg-white/5 px-2 py-1 text-[11px] text-gray-200 hover:bg-emerald-500/15 transition"
                      >
                        <button
                          type="button"
                          onClick={() => playTrackInRoom(rt)}
                          title="Hemen Çal"
                          className="flex flex-1 items-center gap-1.5 min-w-0 text-left hover:text-emerald-200"
                        >
                          <Play className="h-3 w-3 shrink-0 text-emerald-400" />
                          <span className="truncate">
                            {rt.title}
                            {rt.artist ? ` — ${rt.artist}` : ""}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => addToRoomQueue(rt)}
                          title="Sıraya Ekle"
                          className="shrink-0 rounded p-1 text-gray-400 hover:bg-white/10 hover:text-emerald-300"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
      </div>
    </div>
  );
}
