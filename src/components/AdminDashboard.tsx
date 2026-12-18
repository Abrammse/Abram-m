import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  CHRISTMAS_ASSETS,
  type DrawRecord,
  type GameRound,
  type GameSettings,
  type ParticipantRecord,
  type PoolSlot,
  type Servant,
} from '../types.ts';
import { resizeImageToDataUrl } from '../lib/crypto.ts';
import {
  addServantAdmin,
  deleteServantAdmin,
  ensureGameInitialized,
  fetchAllServantsAdmin,
  fetchRoundDashboardAdmin,
  resetGameRoundAdmin,
  seedStarterServantsAdmin,
  updateGameSettings,
  updateServantAdmin,
  uploadServantPhoto,
} from '../lib/gameService.ts';
import {
  fetchConfiguredPasswordAdmins,
  provisionAdminPasswordAccount,
} from '../lib/firebase.ts';
import { SafeImage } from './SafeImage.tsx';

interface AdminDashboardProps {
  isSignedIn: boolean;
  isAdmin: boolean;
  isPrimaryGoogleAdmin: boolean;
  userEmail?: string | null;
  onPasswordSignIn: (username: string, password: string) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onBackToGame: () => void;
  onSettingsUpdated: (settings: GameSettings) => void;
}

type AdminTab = 'overview' | 'servants' | 'results' | 'controls';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  isSignedIn,
  isAdmin,
  isPrimaryGoogleAdmin,
  userEmail,
  onPasswordSignIn,
  onGoogleSignIn,
  onSignOut,
  onBackToGame,
  onSettingsUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Primary owner password-admin setup state
  const [setupUsername, setSetupUsername] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [configuredAdmins, setConfiguredAdmins] = useState<Array<{ uid: string; email: string }>>([]);

  const [settings, setSettings] = useState<GameSettings | null>(null);
  const [round, setRound] = useState<GameRound | null>(null);
  const [servants, setServants] = useState<Servant[]>([]);
  const [draws, setDraws] = useState<DrawRecord[]>([]);
  const [participants, setParticipants] = useState<ParticipantRecord[]>([]);
  const [slots, setSlots] = useState<PoolSlot[]>([]);

  // Search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [participationFilter, setParticipationFilter] = useState<'all' | 'done' | 'pending'>('all');
  const [revealPairs, setRevealPairs] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Add/Edit Servant Modal
  const [servantModalOpen, setServantModalOpen] = useState(false);
  const [editingServant, setEditingServant] = useState<Servant | null>(null);
  const [formName, setFormName] = useState('');
  const [formPhotoUrl, setFormPhotoUrl] = useState<string>(CHRISTMAS_ASSETS.avatarMale);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Confirmation Modals (No window.confirm / window.alert)
  const [deleteTarget, setDeleteTarget] = useState<Servant | null>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [newRoundName, setNewRoundName] = useState('جولة عيد الميلاد الجديدة');

  const appShareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/`;
  }, []);

  const whatsappGeneralUrl = useMemo(() => {
    const text = [
      '🎄 عيد ميلاد مجيد!',
      'مستنيك تشارك معانا في لعبة السيكريت سانتا لخدام فصل خامسة ❤️',
      'افتح الرابط واكتشف هديتك لمين!',
      appShareUrl,
    ].join('\n');
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [appShareUrl]);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const currentSettings = await ensureGameInitialized();
      setSettings(currentSettings);
      onSettingsUpdated(currentSettings);

      const [allServants, roundData, passwordAdmins] = await Promise.all([
        fetchAllServantsAdmin(),
        fetchRoundDashboardAdmin(currentSettings.activeRoundId),
        fetchConfiguredPasswordAdmins(),
      ]);

      setServants(allServants);
      setRound(roundData.round);
      setDraws(roundData.draws);
      setParticipants(roundData.participants);
      setSlots(roundData.slots);
      setConfiguredAdmins(passwordAdmins);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'تعذر تحميل بيانات لوحة التحكم.',
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin, onSettingsUpdated, showToast]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const drawnSet = useMemo(() => {
    return new Set(draws.map((d) => d.participantId));
  }, [draws]);

  const stats = useMemo(() => {
    const total = servants.length;
    const completed = draws.length;
    const remaining = Math.max(0, total - completed);
    const availableInPool = slots.filter((s) => s.status === 'available').length;
    return { total, completed, remaining, availableInPool };
  }, [servants.length, draws.length, slots]);

  const filteredServants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return servants.filter((s) => {
      const matchesName = !q || s.name.toLowerCase().includes(q);
      const hasDrawn = drawnSet.has(s.id);
      if (participationFilter === 'done' && !hasDrawn) return false;
      if (participationFilter === 'pending' && hasDrawn) return false;
      return matchesName;
    });
  }, [servants, searchQuery, participationFilter, drawnSet]);

  const handleCopyText = async (key: string, text: string, successText: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast('success', successText);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      showToast('error', 'تعذر النسخ التلقائي. يمكنك تحديد النص ونسخه يدويًا.');
    }
  };

  const openAddModal = () => {
    setEditingServant(null);
    setFormName('');
    setFormPhotoUrl(CHRISTMAS_ASSETS.avatarMale);
    setServantModalOpen(true);
  };

  const openEditModal = (servant: Servant) => {
    setEditingServant(servant);
    setFormName(servant.name);
    setFormPhotoUrl(servant.photoUrl || CHRISTMAS_ASSETS.avatarMale);
    setServantModalOpen(true);
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const dataUrl = await resizeImageToDataUrl(file, 420);
      const uploadedUrl = await uploadServantPhoto(dataUrl);
      setFormPhotoUrl(uploadedUrl);
      showToast('success', 'تم رفع الصورة الشخصية بنجاح.');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'تعذر رفع الصورة. حاول مرة أخرى.',
      );
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveServant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const cleanName = formName.trim();
    if (cleanName.length < 2) {
      showToast('error', 'يرجى إدخال اسم خادم صحيح (حرفان على الأقل).');
      return;
    }

    setBusyAction('save-servant');
    try {
      if (editingServant) {
        await updateServantAdmin(
          editingServant.id,
          cleanName,
          formPhotoUrl,
          settings.activeRoundId,
        );
        showToast('success', `تم تحديث بيانات الخادم (${cleanName}) بنجاح.`);
      } else {
        await addServantAdmin(
          cleanName,
          formPhotoUrl,
          settings.activeRoundId,
        );
        showToast('success', `تمت إضافة الخادم (${cleanName}) بنجاح.`);
      }
      setServantModalOpen(false);
      await loadAdminData();
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'حدث خطأ أثناء حفظ بيانات الخادم.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !settings) return;
    setBusyAction('delete-servant');
    try {
      await deleteServantAdmin(deleteTarget.id, settings.activeRoundId);
      showToast('success', `تم حذف الخادم (${deleteTarget.name}) من القائمة.`);
      setDeleteTarget(null);
      await loadAdminData();
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'تعذر حذف الخادم.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleGameEnabled = async () => {
    if (!settings) return;
    setBusyAction('toggle-enabled');
    try {
      const next = !settings.gameEnabled;
      await updateGameSettings(settings, { gameEnabled: next });
      const updated = { ...settings, gameEnabled: next };
      setSettings(updated);
      onSettingsUpdated(updated);
      showToast('success', next ? 'تم فتح اللعبة لجميع الخدام.' : 'تم إغلاق اللعبة بنجاح.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر تحديث حالة اللعبة.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleDrawsPaused = async () => {
    if (!settings) return;
    setBusyAction('toggle-paused');
    try {
      const next = !settings.drawsPaused;
      await updateGameSettings(settings, { drawsPaused: next });
      const updated = { ...settings, drawsPaused: next };
      setSettings(updated);
      onSettingsUpdated(updated);
      showToast(
        'success',
        next ? 'تم إيقاف عمليات السحب مؤقتًا.' : 'تم استئناف عمليات السحب.',
      );
      await loadAdminData();
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر تحديث حالة السحب.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetRound = async () => {
    if (!settings) return;
    setBusyAction('reset-round');
    try {
      await resetGameRoundAdmin(settings, servants, newRoundName);
      setResetModalOpen(false);
      showToast('success', 'تم إعادة ضبط اللعبة وبدء جولة جديدة بنجاح! 🎄');
      await loadAdminData();
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'تعذر إعادة ضبط الجولة.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSeedTenServants = async () => {
    if (!settings) return;
    setBusyAction('seed-servants');
    try {
      const count = await seedStarterServantsAdmin(settings.activeRoundId);
      showToast('success', `تمت إضافة ${count} خدام بنجاح.`);
      await loadAdminData();
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'تعذر إضافة القائمة المبدئية.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  // Unauthorized / Login Gate
  if (!isSignedIn || !isAdmin) {
    return (
      <div className="relative z-10 min-h-screen flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md rounded-3xl bg-[#0c261c]/95 border border-[#d4a537]/40 p-7 sm:p-9 text-center shadow-2xl space-y-6">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#143d2d] border border-[#d4a537]/40 text-[#f3d27a]">
            <ShieldCheck className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl sm:text-3xl font-black text-[#fffaf0]">
              لوحة تحكم الأدمن
            </h1>
            <p className="text-sm text-[#e6dfd3]/80 leading-relaxed">
              هذه الصفحة مخصصة لأدمن لعبة السيكريت سانتا فقط لإدارة الخدام ومراقبة السحب.
            </p>
          </div>

          {isSignedIn && !isAdmin ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#451317] border border-[#f87171]/40 p-4 text-sm text-[#fecaca]">
                الحساب الحالي ({userEmail}) لا يملك صلاحية الأدمن. يرجى تسجيل الدخول بحساب الأدمن المعتمد.
              </div>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#143d2d] hover:bg-[#1a4e3a] text-[#fffaf0] font-bold px-5 py-3 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>تسجيل الخروج وتبديل الحساب</span>
              </button>
            </div>
          ) : (
            <div className="space-y-5 text-right">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setLoginError(null);
                  setSigningIn(true);
                  try {
                    await onPasswordSignIn(loginUsername, loginPassword);
                  } catch (err) {
                    setLoginError(
                      err instanceof Error
                        ? err.message
                        : 'تعذر تسجيل الدخول. تأكد من اسم المستخدم وكلمة المرور.',
                    );
                  } finally {
                    setSigningIn(false);
                  }
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-login-username"
                    className="block text-xs font-bold text-[#f3d27a]"
                  >
                    اسم المستخدم
                  </label>
                  <input
                    id="admin-login-username"
                    type="text"
                    dir="ltr"
                    autoComplete="username"
                    required
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="admin"
                    className="w-full min-h-[48px] rounded-xl bg-[#071a13] border border-[#d4a537]/30 focus:border-[#f3d27a] focus:outline-none px-4 text-base text-[#fffaf0] text-left placeholder:text-[#dfd7c8]/35"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-login-password"
                    className="block text-xs font-bold text-[#f3d27a]"
                  >
                    كلمة المرور
                  </label>
                  <div className="relative">
                    <input
                      id="admin-login-password"
                      type={showLoginPassword ? 'text' : 'password'}
                      dir="ltr"
                      autoComplete="current-password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full min-h-[48px] rounded-xl bg-[#071a13] border border-[#d4a537]/30 focus:border-[#f3d27a] focus:outline-none pl-4 pr-11 text-base text-[#fffaf0] text-left placeholder:text-[#dfd7c8]/35"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((v) => !v)}
                      aria-label={showLoginPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-[#dfd7c8]/70 hover:text-[#f3d27a] cursor-pointer"
                    >
                      {showLoginPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {loginError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#451317] border border-[#f87171]/40 px-4 py-3 text-xs sm:text-sm text-[#fecaca] leading-relaxed"
                  >
                    {loginError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={signingIn || signingInGoogle}
                  className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#b91c1c] to-[#991b1b] hover:from-[#cc2323] hover:to-[#a81d1d] text-[#fffaf0] font-display font-extrabold text-base px-6 py-3 shadow-lg border border-[#f3d27a]/40 transition-all cursor-pointer disabled:opacity-60"
                >
                  {signingIn ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <KeyRound className="w-5 h-5 text-[#f3d27a]" />
                  )}
                  <span>{signingIn ? 'جاري التحقق…' : 'دخول لوحة التحكم'}</span>
                </button>
              </form>

              <div className="flex items-center gap-3 text-xs text-[#dfd7c8]/55">
                <div className="h-px flex-1 bg-[#d4a537]/20" />
                <span>أو</span>
                <div className="h-px flex-1 bg-[#d4a537]/20" />
              </div>

              <button
                type="button"
                disabled={signingIn || signingInGoogle}
                onClick={async () => {
                  setLoginError(null);
                  setSigningInGoogle(true);
                  try {
                    await onGoogleSignIn();
                  } catch (err) {
                    setLoginError(
                      err instanceof Error
                        ? err.message
                        : 'تعذر تسجيل الدخول بحساب جوجل.',
                    );
                  } finally {
                    setSigningInGoogle(false);
                  }
                }}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#fbf9f4] hover:bg-white text-[#0b2319] font-display font-bold text-sm px-5 py-3 shadow transition-all cursor-pointer disabled:opacity-60"
              >
                {signingInGoogle ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4 text-[#b91c1c]" />
                )}
                <span>
                  {signingInGoogle ? 'جاري تسجيل الدخول…' : 'الدخول بحساب جوجل المعتمد'}
                </span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onBackToGame}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 text-sm font-semibold text-[#f3d27a] hover:text-[#fde68a] cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة إلى صفحة اللعبة</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-10 min-h-screen flex flex-col max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-6">
      {/* Admin Top Bar (3-zone contract) */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#d4a537]/20 pb-4 pt-2">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onBackToGame}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-[#0f3023] hover:bg-[#174634] border border-[#d4a537]/25 text-[#f3d27a] transition-colors cursor-pointer"
            aria-label="العودة للعبة"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          <span className="font-display text-lg sm:text-xl font-black text-[#fffaf0] whitespace-nowrap">
            لوحة تحكم الأدمن
          </span>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1 p-1 rounded-xl bg-[#0b2319] border border-[#d4a537]/20 overflow-x-auto max-w-full">
          {(
            [
              { id: 'overview', label: 'الرئيسية' },
              { id: 'servants', label: 'الخدام' },
              { id: 'results', label: 'نتائج السحب' },
              { id: 'controls', label: 'إدارة اللعبة' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#b91c1c] text-[#fffaf0]'
                  : 'text-[#dfd7c8]/80 hover:text-[#fffaf0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#d4a537] hover:bg-[#e3b549] text-[#071a13] font-display font-extrabold text-sm px-4 py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة خادم</span>
          </button>
          <button
            type="button"
            onClick={() => void onSignOut()}
            aria-label="تسجيل الخروج"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-[#0f3023] hover:bg-[#3f1417] border border-[#d4a537]/20 text-[#dfd7c8] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Feedback Toast */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            role="status"
            className={`rounded-2xl px-5 py-3.5 text-sm font-bold flex items-center justify-between gap-3 border ${
              feedback.type === 'success'
                ? 'bg-[#103824] border-[#34d399]/40 text-[#d1fae5]'
                : 'bg-[#451317] border-[#f87171]/45 text-[#fecaca]'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="p-1 opacity-75 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3 text-[#dfd7c8]/80">
          <Loader2 className="w-9 h-9 animate-spin text-[#f3d27a]" />
          <p className="text-sm">جاري تحميل بيانات الجولة والخدام…</p>
        </div>
      ) : (
        <main className="flex-1 space-y-6 pb-10">
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* KPI Strip */}
              <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="rounded-2xl bg-[#0c261c] border border-[#d4a537]/25 p-5 space-y-2">
                  <p className="text-xs font-semibold text-[#dfd7c8]/75">إجمالي عدد الخدام</p>
                  <p className="font-display text-3xl font-black text-[#fffaf0] tabular-nums">
                    {stats.total}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#0c261c] border border-[#d4a537]/25 p-5 space-y-2">
                  <p className="text-xs font-semibold text-[#dfd7c8]/75">الذين أتموا السحب</p>
                  <p className="font-display text-3xl font-black text-[#6ee7b7] tabular-nums">
                    {stats.completed}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#0c261c] border border-[#d4a537]/25 p-5 space-y-2">
                  <p className="text-xs font-semibold text-[#dfd7c8]/75">الخدام المتبقون</p>
                  <p className="font-display text-3xl font-black text-[#fde68a] tabular-nums">
                    {stats.remaining}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#0c261c] border border-[#d4a537]/25 p-5 space-y-2">
                  <p className="text-xs font-semibold text-[#dfd7c8]/75">عمليات السحب الناجحة</p>
                  <p className="font-display text-3xl font-black text-[#fffaf0] tabular-nums">
                    {stats.completed}
                  </p>
                </div>

                <div className="col-span-2 lg:col-span-1 rounded-2xl bg-[#0c261c] border border-[#d4a537]/25 p-5 space-y-2">
                  <p className="text-xs font-semibold text-[#dfd7c8]/75">حالة اللعبة</p>
                  <p
                    className={`font-display text-xl font-extrabold ${
                      !settings?.gameEnabled
                        ? 'text-[#fca5a5]'
                        : settings.drawsPaused
                          ? 'text-[#fde68a]'
                          : 'text-[#6ee7b7]'
                    }`}
                  >
                    {!settings?.gameEnabled
                      ? 'مغلقة'
                      : settings.drawsPaused
                        ? 'متوقفة مؤقتًا'
                        : 'مفتوحة الآن'}
                  </p>
                </div>
              </section>

              {/* Share Link Card + Quick Controls */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7 rounded-2xl bg-[#0c261c] border border-[#d4a537]/25 p-6 flex flex-col justify-between gap-5">
                  <div className="space-y-2">
                    <h2 className="font-display text-xl font-extrabold text-[#fffaf0]">
                      رابط مشاركة اللعبة مع الخدام
                    </h2>
                    <p className="text-sm text-[#dfd7c8]/80 leading-relaxed">
                      شارك هذا الرابط مع جميع خدام فصل خامسة. يختار كل خادم اسمه فقط ويدور العجلة مرة واحدة، دون أن يرى أي شخص نتائج الآخرين.
                    </p>
                  </div>

                  <div
                    dir="ltr"
                    className="rounded-xl bg-[#071a13] border border-[#d4a537]/20 px-4 py-3 text-xs sm:text-sm font-mono text-[#f3d27a] break-all text-left"
                  >
                    {appShareUrl}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(
                          'share-link',
                          appShareUrl,
                          'تم نسخ رابط اللعبة بنجاح! 🔗',
                        )
                      }
                      className="min-h-[46px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-[#143d2d] hover:bg-[#1b4e3a] border border-[#d4a537]/30 px-5 py-2.5 text-sm font-bold text-[#fffaf0] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {copiedKey === 'share-link' ? (
                        <Check className="w-4 h-4 text-[#6ee7b7]" />
                      ) : (
                        <Link2 className="w-4 h-4 text-[#f3d27a]" />
                      )}
                      <span>نسخ رابط اللعبة 🔗</span>
                    </button>

                    <a
                      href={whatsappGeneralUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[46px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-[#15803d] hover:bg-[#166534] px-5 py-2.5 text-sm font-bold text-white transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>مشاركة عبر واتساب</span>
                    </a>
                  </div>
                </div>

                {/* Quick Status & Refresh */}
                <div className="lg:col-span-5 rounded-2xl bg-[#0c261c] border border-[#d4a537]/25 p-6 flex flex-col justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-xl font-extrabold text-[#fffaf0]">
                      ملخص الجولة الحالية
                    </h2>
                    <p className="text-sm text-[#f3d27a] font-semibold">
                      {round?.roundName || 'جولة عيد الميلاد المجيد'}
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-sm text-[#e6dfd3]">
                      <span>نسبة الإنجاز</span>
                      <span className="font-bold tabular-nums">
                        {stats.total > 0
                          ? Math.round((stats.completed / stats.total) * 100)
                          : 0}
                        %
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#071a13] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-l from-[#d4a537] to-[#b91c1c] transition-all duration-500"
                        style={{
                          width: `${
                            stats.total > 0
                              ? Math.min(100, (stats.completed / stats.total) * 100)
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                    <p className="text-xs text-[#dfd7c8]/75 tabular-nums">
                      متاح في العجلة: {stats.availableInPool} · أتموا الدخول: {participants.length}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => void loadAdminData()}
                      className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#103023] hover:bg-[#174634] border border-[#d4a537]/25 px-4 text-sm font-bold text-[#f3d27a] transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>تحديث البيانات</span>
                    </button>
                    {servants.length === 0 && (
                      <button
                        type="button"
                        disabled={busyAction === 'seed-servants'}
                        onClick={() => void handleSeedTenServants()}
                        className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#b91c1c] hover:bg-[#991b1b] px-4 text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {busyAction === 'seed-servants' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Users className="w-4 h-4" />
                        )}
                        <span>إضافة 10 خدام سريعًا</span>
                      </button>
                    )}
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* SERVANTS MANAGEMENT TAB */}
          {activeTab === 'servants' && (
            <section className="space-y-5">
              {/* Search + Filters */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#d4a537]/75 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث عن خادم بالاسم…"
                    className="w-full min-h-[46px] rounded-xl bg-[#0c261c] border border-[#d4a537]/25 focus:border-[#f3d27a] focus:outline-none pr-11 pl-4 text-sm text-[#fffaf0] placeholder:text-[#dfd7c8]/45"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0b2319] border border-[#d4a537]/20">
                    {(
                      [
                        { id: 'all', label: `الكل (${servants.length})` },
                        { id: 'done', label: `أتموا السحب (${stats.completed})` },
                        { id: 'pending', label: `لم يشاركوا (${stats.remaining})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setParticipationFilter(f.id)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                          participationFilter === f.id
                            ? 'bg-[#174634] text-[#fffaf0]'
                            : 'text-[#dfd7c8]/75 hover:text-[#fffaf0]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {servants.length === 0 && (
                    <button
                      type="button"
                      disabled={busyAction === 'seed-servants'}
                      onClick={() => void handleSeedTenServants()}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#143d2d] hover:bg-[#1b4e3a] border border-[#d4a537]/30 px-4 text-xs font-bold text-[#f3d27a] cursor-pointer disabled:opacity-60"
                    >
                      {busyAction === 'seed-servants' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Users className="w-4 h-4" />
                      )}
                      <span>إضافة 10 خدام مبدئيين</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Servants List */}
              {filteredServants.length === 0 ? (
                <div className="rounded-3xl bg-[#0c261c] border border-[#d4a537]/25 p-10 text-center space-y-4">
                  <p className="font-display text-xl font-bold text-[#f3d27a]">
                    {servants.length === 0
                      ? 'لا يوجد خدام مسجلون بعد'
                      : 'لا توجد نتائج مطابقة للبحث'}
                  </p>
                  <p className="text-sm text-[#dfd7c8]/75">
                    {servants.length === 0
                      ? 'أضف أسماء وصور خدام فصل خامسة ليتمكنوا من الدخول وتدوير عجلة الحظ.'
                      : 'جرّب تغيير كلمة البحث أو الفلتر المختار.'}
                  </p>
                  {servants.length === 0 && (
                    <button
                      type="button"
                      onClick={openAddModal}
                      className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#d4a537] hover:bg-[#e3b549] text-[#071a13] font-display font-extrabold text-sm px-6 py-2.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إضافة أول خادم</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredServants.map((servant) => {
                    const hasDrawn = drawnSet.has(servant.id);

                    return (
                      <article
                        key={servant.id}
                        className="rounded-2xl bg-[#0c261c] border border-[#d4a537]/25 p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="flex items-center gap-4">
                          <SafeImage
                            src={servant.photoUrl}
                            alt={servant.name}
                            fallbackLabel={servant.name}
                            className="w-16 h-16 rounded-full border-2 border-[#d4a537]/50 shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <h3 className="font-display text-lg font-extrabold text-[#fffaf0] truncate">
                              {servant.name}
                            </h3>
                            <p
                              className={`text-xs font-bold ${
                                hasDrawn ? 'text-[#6ee7b7]' : 'text-[#fde68a]'
                              }`}
                            >
                              {hasDrawn ? 'أتمّ السحب بنجاح' : 'لم يقم بالسحب بعد'}
                            </p>
                          </div>
                        </div>

                        {/* Actions Row */}
                        <div className="flex items-center gap-2 pt-3 border-t border-[#d4a537]/15">
                          <button
                            type="button"
                            onClick={() => openEditModal(servant)}
                            className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#103023] hover:bg-[#174634] px-3 text-xs font-bold text-[#f3d27a] transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>تعديل</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteTarget(servant)}
                            className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#3d1418] hover:bg-[#5c1c22] px-3 text-xs font-bold text-[#fca5a5] transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* SECRET RESULTS TAB (ADMIN ONLY) */}
          {activeTab === 'results' && (
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#fffaf0]">
                    جدول نتائج السحب الكامل (للأدمن فقط)
                  </h2>
                  <p className="text-sm text-[#dfd7c8]/75">
                    هذه النتائج سرية بالكامل ولا تظهر لأي مشارك في اللعبة.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRevealPairs((v) => !v)}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0c261c] hover:bg-[#143d2d] border border-[#d4a537]/30 px-4 text-sm font-bold text-[#f3d27a] transition-colors cursor-pointer"
                  >
                    {revealPairs ? (
                      <>
                        <EyeOff className="w-4 h-4" />
                        <span>إخفاء الأسماء مؤقتًا</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-4 h-4" />
                        <span>إظهار النتائج</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {draws.length === 0 ? (
                <div className="rounded-3xl bg-[#0c261c] border border-[#d4a537]/25 p-10 text-center space-y-2">
                  <Gift className="w-10 h-10 text-[#f3d27a] mx-auto opacity-80" />
                  <p className="font-display text-xl font-bold text-[#fffaf0]">
                    لم تتم أي عمليات سحب بعد
                  </p>
                  <p className="text-sm text-[#dfd7c8]/75">
                    بمجرد أن يقوم الخدام بتدوير العجلة، ستظهر نتائج السحب هنا فورًا وبشكل دائم.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl bg-[#0c261c] border border-[#d4a537]/25">
                  <table className="w-full text-right border-collapse">
                    <thead>
                      <tr className="border-b border-[#d4a537]/20 text-xs font-bold text-[#f3d27a]">
                        <th className="py-3.5 px-4">#</th>
                        <th className="py-3.5 px-4">الخادم (صاحب الهدية)</th>
                        <th className="py-3.5 px-4">يقدم الهدية إلى</th>
                        <th className="py-3.5 px-4">التأكيد</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#d4a537]/10 text-sm">
                      {draws.map((draw, idx) => (
                        <tr
                          key={draw.id}
                          className="hover:bg-[#103023]/60 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-bold text-[#dfd7c8]/70 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-[#fffaf0]">
                            {draw.participantName}
                          </td>
                          <td className="py-3.5 px-4">
                            {revealPairs ? (
                              <div className="flex items-center gap-3">
                                <SafeImage
                                  src={draw.recipientPhotoUrl}
                                  alt={draw.recipientName}
                                  fallbackLabel={draw.recipientName}
                                  className="w-9 h-9 rounded-full border border-[#d4a537]/50 shrink-0"
                                />
                                <span className="font-extrabold text-[#f3d27a]">
                                  {draw.recipientName}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[#dfd7c8]/50 select-none">
                                •••••••• (مخفي)
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs font-bold">
                            <span
                              className={
                                draw.confirmed ? 'text-[#6ee7b7]' : 'text-[#fde68a]'
                              }
                            >
                              {draw.confirmed ? 'تم التأكيد' : 'شاهد النتيجة'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pending servants list */}
              {stats.remaining > 0 && (
                <div className="rounded-2xl bg-[#0c261c] border border-[#d4a537]/25 p-6 space-y-3">
                  <h3 className="font-display text-lg font-extrabold text-[#fde68a] tabular-nums">
                    الخدام الذين لم يشاركوا بعد ({stats.remaining})
                  </h3>
                  <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-[#e6dfd3]">
                    {servants
                      .filter((s) => !drawnSet.has(s.id))
                      .map((s) => (
                        <span key={s.id} className="font-semibold">
                          • {s.name}
                        </span>
                      ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* GAME CONTROLS TAB */}
          {activeTab === 'controls' && settings && (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Open / Close Game */}
              <div className="rounded-2xl bg-[#0c261c] border border-[#d4a537]/25 p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <h3 className="font-display text-xl font-extrabold text-[#fffaf0]">
                    فتح أو إغلاق اللعبة
                  </h3>
                  <p className="text-sm text-[#dfd7c8]/80 leading-relaxed">
                    عند إغلاق اللعبة، لن يتمكن أي خادم جديد من الدخول أو بدء السحب حتى تقوم بإعادة فتحها.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAction === 'toggle-enabled'}
                  onClick={() => void handleToggleGameEnabled()}
                  className={`min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl font-display font-bold text-base px-5 py-3 transition-colors cursor-pointer disabled:opacity-60 ${
                    settings.gameEnabled
                      ? 'bg-[#4a171b] hover:bg-[#641f25] text-[#fecaca] border border-[#f87171]/35'
                      : 'bg-[#14532d] hover:bg-[#166534] text-[#d1fae5] border border-[#34d399]/35'
                  }`}
                >
                  {settings.gameEnabled ? (
                    <>
                      <Lock className="w-5 h-5" />
                      <span>إغلاق اللعبة الآن</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="w-5 h-5" />
                      <span>فتح اللعبة للخدام</span>
                    </>
                  )}
                </button>
              </div>

              {/* Pause / Resume Draws */}
              <div className="rounded-2xl bg-[#0c261c] border border-[#d4a537]/25 p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <h3 className="font-display text-xl font-extrabold text-[#fffaf0]">
                    إيقاف السحب مؤقتًا
                  </h3>
                  <p className="text-sm text-[#dfd7c8]/80 leading-relaxed">
                    أوقف زر تدوير العجلة مؤقتًا أثناء إضافة أو تعديل أسماء الخدام، ثم استأنف السحب فورًا.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAction === 'toggle-paused'}
                  onClick={() => void handleToggleDrawsPaused()}
                  className="min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#143d2d] hover:bg-[#1c513c] border border-[#d4a537]/35 text-[#f3d27a] font-display font-bold text-base px-5 py-3 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {settings.drawsPaused ? (
                    <>
                      <PlayCircle className="w-5 h-5" />
                      <span>استئناف عمليات السحب</span>
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-5 h-5" />
                      <span>إيقاف السحب مؤقتًا</span>
                    </>
                  )}
                </button>
              </div>

              {/* Password-based Admin Account Setup (Owner only) */}
              {isPrimaryGoogleAdmin && (
                <div className="md:col-span-2 rounded-2xl bg-[#0c261c] border border-[#d4a537]/35 p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h3 className="font-display text-xl font-extrabold text-[#f3d27a] flex items-center gap-2">
                        <KeyRound className="w-5 h-5" />
                        <span>إعداد الدخول باسم المستخدم وكلمة المرور</span>
                      </h3>
                      <p className="text-sm text-[#dfd7c8]/80 leading-relaxed max-w-2xl">
                        فعّل الدخول للأدمن باسم مستخدم وكلمة مرور من أي جهاز دون الحاجة لحساب جوجل (بعد تفعيل خيار البريد وكلمة المرور في إعدادات Firebase Authentication).
                      </p>
                    </div>
                    {configuredAdmins.length > 0 && (
                      <span className="text-xs font-bold text-[#6ee7b7]">
                        مفعّل ({configuredAdmins.map((a) => a.email.split('@')[0]).join('، ')})
                      </span>
                    )}
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setBusyAction('setup-admin-password');
                      try {
                        const created = await provisionAdminPasswordAccount(
                          setupUsername,
                          setupPassword,
                        );
                        setSetupUsername('');
                        setSetupPassword('');
                        showToast(
                          'success',
                          `تم تفعيل حساب الأدمن (${created.email.split('@')[0]}) بنجاح! يمكنك الآن الدخول باسم المستخدم وكلمة المرور من أي جهاز.`,
                        );
                        await loadAdminData();
                      } catch (err) {
                        showToast(
                          'error',
                          err instanceof Error
                            ? err.message
                            : 'تعذر تفعيل حساب الأدمن بكلمة مرور.',
                        );
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                  >
                    <div className="space-y-1.5">
                      <label
                        htmlFor="setup-admin-user"
                        className="block text-xs font-bold text-[#f3d27a]"
                      >
                        اسم المستخدم
                      </label>
                      <input
                        id="setup-admin-user"
                        type="text"
                        dir="ltr"
                        required
                        minLength={3}
                        maxLength={40}
                        value={setupUsername}
                        onChange={(e) => setSetupUsername(e.target.value)}
                        placeholder="admin"
                        className="w-full min-h-[46px] rounded-xl bg-[#071a13] border border-[#d4a537]/30 px-4 text-sm text-[#fffaf0] text-left"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="setup-admin-pass"
                        className="block text-xs font-bold text-[#f3d27a]"
                      >
                        كلمة المرور (6 أحرف فأكثر)
                      </label>
                      <input
                        id="setup-admin-pass"
                        type="password"
                        dir="ltr"
                        required
                        minLength={6}
                        maxLength={64}
                        value={setupPassword}
                        onChange={(e) => setSetupPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full min-h-[46px] rounded-xl bg-[#071a13] border border-[#d4a537]/30 px-4 text-sm text-[#fffaf0] text-left"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busyAction === 'setup-admin-password'}
                      className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#d4a537] hover:bg-[#e3b549] text-[#071a13] font-display font-extrabold text-sm px-5 py-2.5 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {busyAction === 'setup-admin-password' && (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      )}
                      <span>تفعيل الدخول بكلمة مرور</span>
                    </button>
                  </form>
                </div>
              )}

              {/* Reset Round */}
              <div className="md:col-span-2 rounded-2xl bg-[#271014] border border-[#f87171]/35 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <h3 className="font-display text-xl font-extrabold text-[#fecaca]">
                    إعادة ضبط اللعبة وبدء جولة جديدة
                  </h3>
                  <p className="text-sm text-[#fde8e8]/80 leading-relaxed max-w-2xl">
                    سيؤدي هذا الإجراء إلى حذف نتائج السحب الخاصة بالجولة الحالية وإعادة جميع الخدام المسجلين إلى عجلة الحظ لبدء جولة سيكريت سانتا جديدة بالكامل.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setResetModalOpen(true)}
                  className="min-h-[50px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#b91c1c] hover:bg-[#991b1b] text-white font-display font-extrabold text-sm px-6 py-3 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>إعادة ضبط اللعبة</span>
                </button>
              </div>
            </section>
          )}
        </main>
      )}

      {/* ADD / EDIT SERVANT MODAL */}
      <AnimatePresence>
        {servantModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-3xl bg-[#0c261c] border border-[#d4a537]/40 p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-black text-[#fffaf0]">
                  {editingServant ? 'تعديل بيانات الخادم' : 'إضافة خادم جديد'}
                </h2>
                <button
                  type="button"
                  onClick={() => setServantModalOpen(false)}
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#071a13] text-[#dfd7c8] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveServant} className="space-y-5">
                {/* Live Photo Preview & Upload */}
                <div className="flex flex-col items-center gap-3">
                  <div className="relative w-28 h-28 rounded-full p-1 bg-gradient-to-tr from-[#b8841f] to-[#fde68a]">
                    <div className="w-full h-full rounded-full overflow-hidden border-2 border-[#0c261c]">
                      <SafeImage
                        src={formPhotoUrl}
                        alt={formName || 'معاينة الصورة الشخصية'}
                        fallbackLabel={formName || 'خادم'}
                        className="w-full h-full"
                      />
                    </div>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoFileChange}
                    className="hidden"
                  />

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#143d2d] hover:bg-[#1a4e3a] border border-[#d4a537]/35 px-4 text-xs font-bold text-[#f3d27a] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Upload className="w-4 h-4" />
                      )}
                      <span>{uploadingPhoto ? 'جاري الرفع…' : 'رفع صورة شخصية'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFormPhotoUrl(CHRISTMAS_ASSETS.avatarFemale)}
                      className="min-h-[42px] rounded-xl bg-[#071a13] hover:bg-[#103023] border border-[#d4a537]/20 px-3 text-xs font-semibold text-[#dfd7c8] cursor-pointer"
                    >
                      صورة خادمة
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormPhotoUrl(CHRISTMAS_ASSETS.avatarMale)}
                      className="min-h-[42px] rounded-xl bg-[#071a13] hover:bg-[#103023] border border-[#d4a537]/20 px-3 text-xs font-semibold text-[#dfd7c8] cursor-pointer"
                    >
                      صورة خادم
                    </button>
                  </div>
                </div>

                {/* Servant Name Field */}
                <div className="space-y-2">
                  <label
                    htmlFor="admin-servant-name"
                    className="block text-sm font-bold text-[#f3d27a]"
                  >
                    اسم الخادم
                  </label>
                  <input
                    id="admin-servant-name"
                    type="text"
                    required
                    maxLength={80}
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="مثال: مريم بخيت"
                    className="w-full min-h-[48px] rounded-xl bg-[#071a13] border border-[#d4a537]/30 focus:border-[#f3d27a] focus:outline-none px-4 text-base text-[#fffaf0]"
                  />
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={busyAction === 'save-servant' || uploadingPhoto}
                    className="flex-1 min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#b91c1c] hover:bg-[#991b1b] text-white font-display font-extrabold text-base px-5 py-2.5 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === 'save-servant' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : null}
                    <span>{editingServant ? 'حفظ التعديلات' : 'حفظ الخادم'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setServantModalOpen(false)}
                    className="min-h-[50px] rounded-xl bg-[#103023] hover:bg-[#174634] text-[#dfd7c8] font-bold text-sm px-5 py-2.5 cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DELETE SERVANT CONFIRMATION MODAL */}
      <AnimatePresence>
        {deleteTarget && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-3xl bg-[#0c261c] border border-[#f87171]/40 p-6 space-y-5 shadow-2xl"
            >
              <h2 className="font-display text-xl font-black text-[#fecaca]">
                تأكيد حذف الخادم
              </h2>
              <p className="text-sm text-[#e6dfd3]/90 leading-relaxed">
                هل أنت متأكد من حذف <strong className="text-white">{deleteTarget.name}</strong> من قائمة الخدام؟ سيتم إزالته من العجلة ولن يتمكن من الدخول بهذا الاسم.
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={busyAction === 'delete-servant'}
                  onClick={() => void handleConfirmDelete()}
                  className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#b91c1c] hover:bg-[#991b1b] text-white font-display font-bold px-5 cursor-pointer disabled:opacity-60"
                >
                  {busyAction === 'delete-servant' && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  )}
                  <span>نعم، احذف الخادم</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="min-h-[48px] rounded-xl bg-[#103023] hover:bg-[#174634] text-[#dfd7c8] font-bold px-5 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* RESET ROUND CONFIRMATION MODAL */}
      <AnimatePresence>
        {resetModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-3xl bg-[#0c261c] border border-[#f87171]/45 p-6 space-y-5 shadow-2xl"
            >
              <h2 className="font-display text-xl font-black text-[#fecaca]">
                تأكيد إعادة ضبط اللعبة
              </h2>
              <p className="text-sm text-[#e6dfd3]/90 leading-relaxed">
                تنبيه مهم: سيتم حذف جميع نتائج السحب الخاصة بالجولة السابقة نهائيًا، وإعادة تجهيز عجلة الحظ لجميع الخدام لبدء جولة جديدة.
              </p>
              <div className="space-y-2">
                <label
                  htmlFor="new-round-name"
                  className="block text-xs font-bold text-[#f3d27a]"
                >
                  اسم الجولة الجديدة
                </label>
                <input
                  id="new-round-name"
                  type="text"
                  maxLength={100}
                  value={newRoundName}
                  onChange={(e) => setNewRoundName(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl bg-[#071a13] border border-[#d4a537]/30 px-4 text-sm text-[#fffaf0]"
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={busyAction === 'reset-round'}
                  onClick={() => void handleResetRound()}
                  className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#b91c1c] hover:bg-[#991b1b] text-white font-display font-extrabold px-5 cursor-pointer disabled:opacity-60"
                >
                  {busyAction === 'reset-round' && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  )}
                  <span>تأكيد وبدء جولة جديدة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setResetModalOpen(false)}
                  className="min-h-[48px] rounded-xl bg-[#103023] hover:bg-[#174634] text-[#dfd7c8] font-bold px-5 cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
