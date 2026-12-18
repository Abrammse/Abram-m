import React from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { CHRISTMAS_ASSETS, type GameSettings } from '../types.ts';
import { SafeImage } from './SafeImage.tsx';

interface SplashScreenProps {
  settings: GameSettings;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onStartAdventure: () => void;
  onOpenAdmin: () => void;
  hasRestoredSession: boolean;
  restoredName?: string;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  settings,
  soundEnabled,
  onToggleSound,
  onStartAdventure,
  onOpenAdmin,
  hasRestoredSession,
  restoredName,
}) => {
  const isClosed = !settings.gameEnabled;

  return (
    <div className="relative z-10 min-h-screen flex flex-col justify-between px-4 sm:px-6 lg:px-10 py-6 max-w-6xl mx-auto">
      {/* Compact top bar */}
      <header className="flex items-center justify-between gap-4 pt-3">
        <div className="font-display text-base sm:text-lg font-extrabold text-[#f3d27a] whitespace-nowrap shrink-0">
          سيكريت سانتا – فصل خامسة
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f3023]/90 hover:bg-[#15402f] border border-[#d4a537]/25 px-3 text-xs font-semibold text-[#f7eedc] transition-colors whitespace-nowrap shrink-0"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#f3d27a]" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#f7eedc]/60" />
            )}
            <span className="hidden sm:inline">
              {soundEnabled ? 'الصوت مُفعّل' : 'الصوت صامت'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenAdmin}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#0d271d]/85 hover:bg-[#133829] border border-[#d4a537]/25 px-4 text-xs sm:text-sm font-semibold text-[#f3d27a] transition-colors whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>لوحة الأدمن</span>
          </button>
        </div>
      </header>

      {/* Main Hero Content: Balanced 2-column on desktop, centered tree-first on mobile */}
      <main className="my-auto py-8 lg:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Illuminated Christmas Tree Centerpiece */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 flex justify-center order-1 lg:order-2"
          >
            <div className="relative w-full max-w-[300px] sm:max-w-[340px] lg:max-w-[390px]">
              {/* Soft golden halo behind tree */}
              <div
                aria-hidden="true"
                className="absolute -inset-4 rounded-[2.5rem] opacity-60 blur-2xl"
                style={{
                  background:
                    'radial-gradient(circle, rgba(232, 190, 89, 0.38) 0%, rgba(185, 28, 28, 0.16) 55%, transparent 75%)',
                }}
              />
              <div className="relative overflow-hidden rounded-[2rem] border-2 border-[#d4a537]/50 bg-[#0b2319] shadow-[0_24px_70px_rgba(0,0,0,0.55)] aspect-[3/4]">
                <SafeImage
                  src={CHRISTMAS_ASSETS.treeHero}
                  alt="شجرة عيد الميلاد المضيئة مع الهدايا والثلوج"
                  className="w-full h-full"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#061610]/70 via-transparent to-transparent"
                />
              </div>
            </div>
          </motion.div>

          {/* Festive Headline & Primary CTA */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 text-center lg:text-right order-2 lg:order-1 space-y-6"
          >
            <p className="font-display text-lg sm:text-xl font-bold text-[#f3d27a]">
              🎄 عيد ميلاد مجيد 🎄
            </p>

            <div className="space-y-3">
              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-black text-[#fffaf0] leading-[1.2] tracking-tight">
                {settings.gameTitle || 'سيكريت سانتا'}
              </h1>
              <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#f3d27a]">
                خدام فصل خامسة ❤️
              </p>
            </div>

            <p className="text-base sm:text-lg text-[#e9e3d7]/90 leading-relaxed max-w-xl mx-auto lg:mx-0">
              {settings.welcomeMessage ||
                'استعد لمغامرة الكريسماس واكتشف هديتك لمين!'}
            </p>

            {/* Primary CTA or Closed Notice */}
            <div className="pt-2 flex flex-col items-center lg:items-start gap-4">
              {isClosed ? (
                <div className="w-full max-w-md rounded-2xl bg-[#3b1216]/90 border border-[#f87171]/35 p-5 text-center lg:text-right">
                  <p className="font-display font-bold text-lg text-[#fecaca] mb-1">
                    اللعبة مغلقة حاليًا
                  </p>
                  <p className="text-sm text-[#fde8e8]/85">
                    يرجى الانتظار حتى يقوم الأدمن بفتح جولة السيكريت سانتا الجديدة.
                  </p>
                </div>
              ) : (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={onStartAdventure}
                  className="w-full sm:w-auto min-w-[260px] min-h-[58px] inline-flex items-center justify-center gap-3 rounded-2xl bg-gradient-to-l from-[#b91c1c] via-[#c81e1e] to-[#991b1b] hover:from-[#cc2020] hover:to-[#a81d1d] text-[#fffaf0] font-display text-xl font-extrabold px-10 py-4 shadow-[0_14px_36px_rgba(185,28,28,0.45)] border border-[#f3d27a]/45 transition-all cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-5 h-5 text-[#fde68a]" />
                  <span>
                    {hasRestoredSession && restoredName
                      ? `متابعة باسم ${restoredName} 🎅`
                      : 'ابدأ المغامرة 🎅'}
                  </span>
                </motion.button>
              )}

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-3 gap-y-1 text-xs sm:text-sm text-[#dfd7c8]/75">
                <span>سحب عشوائي عادل وآمن</span>
                <span aria-hidden="true">·</span>
                <span>سرية تامة لكل خادم</span>
                <span aria-hidden="true">·</span>
                <span>اختيار واحد لا يتكرر</span>
              </div>
            </div>
          </motion.div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="text-center text-xs text-[#dfd7c8]/55 py-3">
        خدمة فصل خامسة – احتفالية عيد الميلاد المجيد
      </footer>
    </div>
  );
};
