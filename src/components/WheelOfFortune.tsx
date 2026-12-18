import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { motion } from 'framer-motion';
import { Loader2, RefreshCw, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import type { DrawRecord, GameSettings, PoolSlot } from '../types.ts';
import { soundEngine } from '../lib/sound.ts';

interface WheelOfFortuneProps {
  participantId: string;
  participantName: string;
  availableSlots: PoolSlot[];
  loadingSlots: boolean;
  settings: GameSettings;
  soundEnabled: boolean;
  isAdmin: boolean;
  onToggleSound: () => void;
  onRefreshSlots: () => Promise<void>;
  onExecuteDraw: () => Promise<DrawRecord>;
  onSpinFinished: (draw: DrawRecord) => void;
  onOpenAdmin: () => void;
  onSwitchTestServant?: () => Promise<void>;
}

const WHEEL_COLORS = [
  '#a81c22', // Christmas Crimson
  '#0f4d36', // Deep Pine Green
  '#c6922b', // Warm Holiday Gold
  '#7e1723', // Velvet Burgundy
  '#155e43', // Emerald Pine
  '#a6741e', // Burnished Amber Gold
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildSlicePath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export const WheelOfFortune: React.FC<WheelOfFortuneProps> = ({
  participantId,
  participantName,
  availableSlots,
  loadingSlots,
  settings,
  soundEnabled,
  isAdmin,
  onToggleSound,
  onRefreshSlots,
  onExecuteDraw,
  onSpinFinished,
  onOpenAdmin,
  onSwitchTestServant,
}) => {
  const [rotation, setRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [isLockingDraw, setIsLockingDraw] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [frozenSlots, setFrozenSlots] = useState<PoolSlot[] | null>(null);

  const rafRef = useRef<number | null>(null);
  const lastSegmentRef = useRef<number>(-1);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  // Exclude self from wheel display so participants clearly see eligible recipients
  const eligibleSlots = useMemo(() => {
    const source = frozenSlots ?? availableSlots;
    return source.filter((slot) => slot.servantId !== participantId);
  }, [frozenSlots, availableSlots, participantId]);

  const rimBulbs = useMemo(() => {
    return Array.from({ length: 24 }, (_, i) => {
      const pos = polarToCartesian(220, 220, 206, (360 / 24) * i);
      return { id: i, x: pos.x, y: pos.y, isGold: i % 2 === 0 };
    });
  }, []);

  const handleSpin = async () => {
    if (isSpinning || isLockingDraw) return;
    // Unlock iOS/mobile audio synchronously inside the tap gesture before any await
    soundEngine.unlock();
    soundEngine.stopBackgroundMusic();
    setErrorMsg(null);

    if (!settings.gameEnabled || settings.drawsPaused) {
      setErrorMsg('عمليات السحب متوقفة مؤقتًا من قِبل الأدمن.');
      return;
    }

    if (eligibleSlots.length === 0) {
      setErrorMsg('تم اختيار جميع الأسماء المتاحة في هذه الجولة.');
      return;
    }

    setIsLockingDraw(true);
    const snapshotSlots = [...eligibleSlots];

    let drawResult: DrawRecord;
    try {
      // Atomic server-enforced transaction runs BEFORE visual reveal!
      drawResult = await onExecuteDraw();
    } catch (err) {
      setIsLockingDraw(false);
      if (err instanceof Error && err.message === 'ALL_TAKEN') {
        setErrorMsg('تم اختيار جميع الأسماء المتاحة في هذه الجولة 🎄');
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'تعذر إتمام السحب بسبب مشكلة في الاتصال. حاول مرة أخرى.',
        );
      }
      await onRefreshSlots();
      return;
    }

    // Ensure winning recipient is represented on the frozen wheel snapshot
    let displaySlots = snapshotSlots;
    let targetIndex = displaySlots.findIndex(
      (s) => s.servantId === drawResult.recipientId,
    );
    if (targetIndex === -1) {
      displaySlots = [
        ...displaySlots,
        {
          id: drawResult.recipientId,
          roundId: drawResult.roundId,
          servantId: drawResult.recipientId,
          servantName: drawResult.recipientName,
          servantPhotoUrl: drawResult.recipientPhotoUrl,
          status: 'available',
          hasCompletedDraw: false,
        },
      ];
      targetIndex = displaySlots.length - 1;
    }

    setFrozenSlots(displaySlots);
    setIsLockingDraw(false);
    setIsSpinning(true);

    // Calculate exact stop angle so the top pointer (0 deg) lands centered on targetIndex
    const sliceAngle = 360 / displaySlots.length;
    const segmentCenter = targetIndex * sliceAngle + sliceAngle / 2;
    const desiredFinalMod = (360 - (segmentCenter % 360)) % 360;

    const startRotation = rotation;
    const currentMod = ((startRotation % 360) + 360) % 360;
    const deltaMod = (desiredFinalMod - currentMod + 360) % 360;
    const extraSpins = 7 * 360; // 7 full realistic rotations
    const targetRotation = startRotation + extraSpins + deltaMod;

    const durationMs = 5200;
    const startTime = performance.now();
    lastSegmentRef.current = -1;

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(elapsed / durationMs, 1);
      // Quintic ease-out for authentic gradual deceleration
      const eased = 1 - Math.pow(1 - t, 4.2);
      const currentDeg = startRotation + (targetRotation - startRotation) * eased;
      setRotation(currentDeg);

      // Play crisp tick sound whenever a segment crosses the top pointer
      const normalized = (360 - (((currentDeg % 360) + 360) % 360)) % 360;
      const currentSegment = Math.floor(normalized / sliceAngle);
      if (currentSegment !== lastSegmentRef.current && t < 0.995) {
        lastSegmentRef.current = currentSegment;
        soundEngine.playTick(0.95 + (1 - t) * 0.25);
      }

      if (t < 1) {
        rafRef.current = requestAnimationFrame(animate);
      } else {
        setIsSpinning(false);
        soundEngine.playRevealFanfare();
        void confetti({
          particleCount: 95,
          spread: 75,
          origin: { y: 0.58 },
          colors: ['#b91c1c', '#d4a537', '#15803d', '#fffaf0'],
        });
        window.setTimeout(() => {
          onSpinFinished(drawResult);
        }, 700);
      }
    };

    rafRef.current = requestAnimationFrame(animate);
  };

  const sliceAngle = eligibleSlots.length > 0 ? 360 / eligibleSlots.length : 360;
  const labelFontSize =
    eligibleSlots.length > 14 ? 11 : eligibleSlots.length > 9 ? 13 : 15;

  return (
    <div className="relative z-10 min-h-screen flex flex-col px-4 sm:px-6 lg:px-10 py-5 max-w-6xl mx-auto">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-4 pt-3">
        <div className="font-display text-base sm:text-lg font-extrabold text-[#f3d27a] whitespace-nowrap shrink-0">
          🎄 سيكريت سانتا
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-[#0f3023]/90 hover:bg-[#15402f] border border-[#d4a537]/25 px-3 text-[#f7eedc] transition-colors cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#f3d27a]" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#f7eedc]/60" />
            )}
          </button>

          {onSwitchTestServant && !isSpinning && (
            <button
              type="button"
              disabled={isLockingDraw}
              onClick={onSwitchTestServant}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#0f3023]/90 hover:bg-[#174634] border border-[#d4a537]/30 px-3 text-xs font-semibold text-[#f3d27a] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تغيير الاسم</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAdmin}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#0d271d]/90 hover:bg-[#133829] border border-[#d4a537]/25 px-3 text-xs font-semibold text-[#f3d27a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span className="hidden sm:inline">لوحة الأدمن</span>
          </button>
        </div>
      </header>

      {/* Main Arena */}
      <main className="my-auto py-6 flex flex-col items-center text-center">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-2 mb-6 max-w-xl"
        >
          <h1 className="font-display text-3xl sm:text-4xl font-black text-[#fffaf0]">
            🎄 عجلة الحظ 🎄
          </h1>
          <p className="text-base sm:text-lg text-[#e9e3d7]/90">
            اللينك ده بتاعك أنت لوحدك! لف العجلة واعرف هديتك لمين ❤️
          </p>
          <p className="pt-1 font-display text-xl sm:text-2xl font-extrabold text-[#f3d27a]">
            أنت: {participantName}
          </p>
          <div className="flex items-center justify-center gap-3 text-xs sm:text-sm text-[#dfd7c8]/75">
            <span className="tabular-nums">
              الأسماء المتاحة على العجلة: {eligibleSlots.length}
            </span>
            <span aria-hidden="true">·</span>
            <span>السحب مرة واحدة فقط</span>
          </div>
        </motion.div>

        {/* Status Warnings */}
        {(settings.drawsPaused || !settings.gameEnabled) && (
          <div className="mb-5 w-full max-w-md rounded-2xl bg-[#3d1715]/90 border border-[#f87171]/40 px-5 py-3.5 text-sm text-[#fecaca]">
            عمليات السحب متوقفة مؤقتًا حاليًا من قِبل الأدمن.
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mb-5 w-full max-w-md rounded-2xl bg-[#451317] border border-[#f87171]/45 px-5 py-3.5 text-sm text-[#fecaca]"
          >
            {errorMsg}
          </div>
        )}

        {/* Wheel Stage */}
        {loadingSlots ? (
          <div className="h-[340px] sm:h-[420px] flex flex-col items-center justify-center gap-3 text-[#dfd7c8]/80">
            <Loader2 className="w-9 h-9 animate-spin text-[#f3d27a]" />
            <p className="text-sm">جاري تجهيز عجلة الحظ بالأسماء المتاحة…</p>
          </div>
        ) : eligibleSlots.length === 0 ? (
          <div className="w-full max-w-md rounded-3xl bg-[#0c261c] border border-[#d4a537]/35 p-8 text-center space-y-4">
            <p className="font-display text-2xl font-extrabold text-[#f3d27a]">
              تم اختيار جميع الأسماء 🎄
            </p>
            <p className="text-sm text-[#e6dfd3]/85 leading-relaxed">
              لا توجد أسماء متاحة للسحب حاليًا في هذه الجولة. يرجى مراجعة الأدمن.
            </p>
            <button
              type="button"
              onClick={() => void onRefreshSlots()}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#143d2d] hover:bg-[#194e39] text-[#fffaf0] text-sm font-bold px-5 py-2.5 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>تحديث القائمة</span>
            </button>
          </div>
        ) : (
          <div className="relative flex flex-col items-center">
            {/* Fixed Golden Pointer at Top */}
            <div
              aria-hidden="true"
              className="relative z-20 -mb-5 flex flex-col items-center drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)]"
            >
              <svg width="46" height="48" viewBox="0 0 46 48" fill="none">
                <path
                  d="M23 46L6 14C4.2 10.6 6.7 6 10.5 6H35.5C39.3 6 41.8 10.6 40 14L23 46Z"
                  fill="url(#pointerGold)"
                  stroke="#fff5d1"
                  strokeWidth="2.5"
                />
                <circle cx="23" cy="15" r="5" fill="#991b1b" stroke="#fff5d1" strokeWidth="1.5" />
                <defs>
                  <linearGradient id="pointerGold" x1="23" y1="6" x2="23" y2="46" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#fde68a" />
                    <stop offset="1" stopColor="#b8841f" />
                  </linearGradient>
                </defs>
              </svg>
            </div>

            {/* Golden Outer Rim Halo */}
            <div className="relative w-[318px] h-[318px] sm:w-[410px] sm:h-[410px] md:w-[440px] md:h-[440px] flex items-center justify-center">
              <div
                aria-hidden="true"
                className="absolute -inset-3 rounded-full opacity-55 blur-xl"
                style={{
                  background:
                    'radial-gradient(circle, rgba(232, 190, 89, 0.35) 0%, rgba(185, 28, 28, 0.15) 60%, transparent 75%)',
                }}
              />

              {/* Rotating Wheel SVG */}
              <svg
                viewBox="0 0 440 440"
                className="relative z-10 w-full h-full drop-shadow-[0_20px_50px_rgba(0,0,0,0.6)]"
                role="img"
                aria-label="عجلة حظ سيكريت سانتا"
              >
                {/* Static outer metallic gold casing & twinkling bulbs */}
                <circle
                  cx="220"
                  cy="220"
                  r="215"
                  fill="#0b241a"
                  stroke="#d4a537"
                  strokeWidth="6"
                />
                {rimBulbs.map((bulb) => (
                  <circle
                    key={bulb.id}
                    cx={bulb.x}
                    cy={bulb.y}
                    r={isSpinning ? 4.2 : 3.5}
                    fill={bulb.isGold ? '#fde68a' : '#f87171'}
                    opacity={isSpinning ? 1 : 0.85}
                  />
                ))}

                {/* Spinning Group */}
                <g
                  style={{
                    transform: `rotate(${rotation}deg)`,
                    transformOrigin: '220px 220px',
                    willChange: 'transform',
                  }}
                >
                  {eligibleSlots.length === 1 ? (
                    <g>
                      <circle
                        cx="220"
                        cy="220"
                        r="192"
                        fill={WHEEL_COLORS[0]}
                        stroke="#f3d27a"
                        strokeWidth="3"
                      />
                      <text
                        x="220"
                        y="135"
                        fill="#fffaf0"
                        fontSize="20"
                        fontWeight="800"
                        fontFamily="Cairo, sans-serif"
                        textAnchor="middle"
                      >
                        {eligibleSlots[0].servantName.slice(0, 18)}
                      </text>
                    </g>
                  ) : (
                    eligibleSlots.map((slot, index) => {
                      const startAngle = index * sliceAngle;
                      const endAngle = startAngle + sliceAngle;
                      const midAngle = startAngle + sliceAngle / 2;
                      const fill = WHEEL_COLORS[index % WHEEL_COLORS.length];
                      const textRadius = eligibleSlots.length > 10 ? 128 : 118;
                      const textPos = polarToCartesian(220, 220, textRadius, midAngle);
                      const shortName =
                        slot.servantName.length > 14
                          ? `${slot.servantName.slice(0, 13)}…`
                          : slot.servantName;

                      return (
                        <g key={slot.servantId}>
                          <path
                            d={buildSlicePath(220, 220, 192, startAngle, endAngle)}
                            fill={fill}
                            stroke="#f3d27a"
                            strokeWidth="2"
                          />
                          <text
                            x={textPos.x}
                            y={textPos.y}
                            fill="#fffaf0"
                            fontSize={labelFontSize}
                            fontWeight="800"
                            fontFamily="Cairo, sans-serif"
                            textAnchor="middle"
                            dominantBaseline="central"
                            transform={`rotate(${midAngle - 90}, ${textPos.x}, ${textPos.y})`}
                          >
                            {shortName}
                          </text>
                        </g>
                      );
                    })
                  )}
                </g>

                {/* Center Medallion Hub */}
                <circle
                  cx="220"
                  cy="220"
                  r="40"
                  fill="#0b2319"
                  stroke="#f3d27a"
                  strokeWidth="5"
                />
                <circle
                  cx="220"
                  cy="220"
                  r="29"
                  fill="#b91c1c"
                  stroke="#fde68a"
                  strokeWidth="2"
                />
                <text
                  x="220"
                  y="222"
                  fill="#fffaf0"
                  fontSize="24"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  🎁
                </text>
              </svg>
            </div>

            {/* Big Spin Button */}
            <div className="mt-7 w-full max-w-sm">
              <motion.button
                type="button"
                whileHover={!isSpinning && !isLockingDraw ? { scale: 1.02 } : undefined}
                whileTap={!isSpinning && !isLockingDraw ? { scale: 0.97 } : undefined}
                disabled={
                  isSpinning ||
                  isLockingDraw ||
                  !settings.gameEnabled ||
                  settings.drawsPaused
                }
                onClick={handleSpin}
                className="w-full min-h-[60px] inline-flex items-center justify-center gap-3 rounded-2xl bg-gradient-to-l from-[#b91c1c] via-[#cc2222] to-[#991b1b] hover:from-[#d12424] hover:to-[#a81d1d] text-[#fffaf0] font-display text-xl sm:text-2xl font-black px-8 py-4 shadow-[0_14px_38px_rgba(185,28,28,0.5)] border-2 border-[#f3d27a]/55 transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {isLockingDraw ? (
                  <>
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span>جاري تأمين السحب…</span>
                  </>
                ) : isSpinning ? (
                  <span>العجلة تدور… ✨</span>
                ) : (
                  <span>🎁 دوّر العجلة</span>
                )}
              </motion.button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
