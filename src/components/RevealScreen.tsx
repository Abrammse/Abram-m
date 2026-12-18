import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { motion } from 'framer-motion';
import { CheckCircle2, Eye, Gift, Loader2, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { CHRISTMAS_ASSETS, type DrawRecord } from '../types.ts';
import { SafeImage } from './SafeImage.tsx';

interface RevealScreenProps {
  draw: DrawRecord;
  mode: 'reveal' | 'confirmed';
  isAdmin: boolean;
  onConfirm: () => Promise<void>;
  onOpenAdmin: () => void;
  onSwitchTestServant?: () => Promise<void>;
}

export const RevealScreen: React.FC<RevealScreenProps> = ({
  draw,
  mode,
  isAdmin,
  onConfirm,
  onOpenAdmin,
  onSwitchTestServant,
}) => {
  const [confirming, setConfirming] = useState(false);
  const [showSecretReminder, setShowSecretReminder] = useState(false);

  useEffect(() => {
    if (mode === 'reveal') {
      void confetti({
        particleCount: 70,
        spread: 68,
        origin: { y: 0.45 },
        colors: ['#d4a537', '#b91c1c', '#15803d', '#fffaf0'],
      });
    }
  }, [mode]);

  const handleConfirmClick = async () => {
    setConfirming(true);
    try {
      await onConfirm();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="relative z-10 min-h-screen flex flex-col px-4 sm:px-6 lg:px-10 py-6 max-w-4xl mx-auto">
      {/* Compact Top Bar */}
      <header className="flex items-center justify-between gap-3 pt-3">
        <span className="font-display text-base sm:text-lg font-extrabold text-[#f3d27a] whitespace-nowrap">
          🎄 سيكريت سانتا
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {isAdmin && onSwitchTestServant && (
            <button
              type="button"
              onClick={onSwitchTestServant}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#0f3023]/90 hover:bg-[#174634] border border-[#d4a537]/30 px-3 text-xs font-semibold text-[#f3d27a] transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تبديل خادم (للتجربة)</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#0d271d]/90 hover:bg-[#133829] border border-[#d4a537]/25 px-3 text-xs font-semibold text-[#f3d27a] transition-colors whitespace-nowrap cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>لوحة الأدمن</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="my-auto py-8 flex items-center justify-center">
        {mode === 'reveal' ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-lg rounded-[2rem] bg-[#0c261c]/95 border-2 border-[#d4a537]/55 p-7 sm:p-10 text-center shadow-[0_28px_80px_rgba(0,0,0,0.65)] space-y-6"
          >
            <div className="space-y-2">
              <h1 className="font-display text-4xl sm:text-5xl font-black text-[#f3d27a]">
                🎅 مبروك!
              </h1>
              <p className="text-base sm:text-lg font-bold text-[#fffaf0]">
                أنت: {draw.participantName}
              </p>
              <p className="text-lg sm:text-xl font-bold text-[#e9e3d7]">
                هديتك لـ… 🎁
              </p>
            </div>

            {/* Golden Framed Portrait of Recipient */}
            <motion.div
              initial={{ scale: 0.82, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.18, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="relative mx-auto w-48 h-48 sm:w-56 sm:h-56"
            >
              <div
                aria-hidden="true"
                className="absolute -inset-3 rounded-full opacity-70 blur-xl"
                style={{
                  background:
                    'radial-gradient(circle, rgba(243, 210, 122, 0.55) 0%, rgba(185, 28, 28, 0.22) 65%, transparent 80%)',
                }}
              />
              <div className="relative w-full h-full rounded-full p-2 bg-gradient-to-tr from-[#9e6e18] via-[#fde68a] to-[#c9952c] shadow-2xl">
                <div className="w-full h-full rounded-full overflow-hidden border-4 border-[#0c261c]">
                  <SafeImage
                    src={draw.recipientPhotoUrl}
                    alt={draw.recipientName}
                    fallbackLabel={draw.recipientName}
                    className="w-full h-full"
                  />
                </div>
              </div>
            </motion.div>

            {/* Big Recipient Name */}
            <div className="space-y-3">
              <h2 className="font-display text-3xl sm:text-4xl font-black text-[#fffaf0]">
                {draw.recipientName} ❤️
              </h2>
              <div className="pt-2 space-y-1.5 text-sm sm:text-base text-[#e6dfd3]/90 leading-relaxed">
                <p className="font-bold text-[#f3d27a]">
                  🎁 خليها سر بينا ومتقولش لحد!
                </p>
                <p>أنت المسؤول عن تحضير هدية للشخص ده.</p>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                disabled={confirming}
                onClick={handleConfirmClick}
                className="w-full min-h-[56px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#b91c1c] to-[#991b1b] hover:from-[#cd2020] hover:to-[#a81d1d] text-[#fffaf0] font-display text-xl font-extrabold px-8 py-3.5 shadow-[0_12px_32px_rgba(185,28,28,0.45)] border border-[#f3d27a]/50 transition-all cursor-pointer disabled:opacity-60"
              >
                {confirming ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>جاري الحفظ…</span>
                  </>
                ) : (
                  <span>تمام ❤️</span>
                )}
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-lg rounded-[2rem] bg-[#0c261c]/95 border border-[#d4a537]/40 overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.55)] text-center"
          >
            <div className="relative h-44 w-full overflow-hidden">
              <SafeImage
                src={CHRISTMAS_ASSETS.giftsBanner}
                alt="هدايا عيد الميلاد"
                className="w-full h-full"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0c261c] via-[#0c261c]/40 to-transparent"
              />
              <div className="absolute bottom-3 inset-x-0 flex justify-center">
                <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#14532d] border-2 border-[#f3d27a] text-[#fde68a] shadow-lg">
                  <CheckCircle2 className="w-8 h-8" />
                </span>
              </div>
            </div>

            <div className="p-7 sm:p-9 space-y-5">
              <div className="space-y-2">
                <h1 className="font-display text-3xl font-black text-[#fffaf0]">
                  تم تسجيل اختيارك بنجاح!
                </h1>
                <p className="font-display text-xl font-bold text-[#f3d27a]">
                  استعد للكريسماس 🎄
                </p>
              </div>

              <p className="text-sm sm:text-base text-[#e6dfd3]/85 leading-relaxed">
                أهلاً يا <strong className="text-[#fffaf0]">{draw.participantName}</strong>، اختيارك محفوظ بأمان في قاعدة البيانات ولا يمكن تغييره أو كشفه لأي مشارك آخر.
              </p>

              {/* Private reminder toggle in case they revisit later */}
              <div className="pt-2 border-t border-[#d4a537]/15">
                {!showSecretReminder ? (
                  <button
                    type="button"
                    onClick={() => setShowSecretReminder(true)}
                    className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#113526] hover:bg-[#174634] border border-[#d4a537]/30 px-5 py-2.5 text-sm font-bold text-[#f3d27a] transition-colors cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    <span>تذكير بنتيجتي السرية</span>
                  </button>
                ) : (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4 pt-2"
                  >
                    <div className="flex items-center justify-center gap-4">
                      <SafeImage
                        src={draw.recipientPhotoUrl}
                        alt={draw.recipientName}
                        fallbackLabel={draw.recipientName}
                        className="w-16 h-16 rounded-full border-2 border-[#f3d27a]"
                      />
                      <div className="text-right">
                        <p className="text-xs text-[#dfd7c8]/75 flex items-center gap-1.5">
                          <Gift className="w-3.5 h-3.5 text-[#f3d27a]" />
                          <span>هديتك لـ</span>
                        </p>
                        <p className="font-display text-2xl font-extrabold text-[#fffaf0]">
                          {draw.recipientName} ❤️
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowSecretReminder(false)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-[#dfd7c8]/75 hover:text-[#fffaf0] cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>إخفاء الاسم حفاظًا على السرية</span>
                    </button>
                  </motion.div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </main>
    </div>
  );
};
