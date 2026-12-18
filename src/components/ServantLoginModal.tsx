import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Loader2, Search, X } from 'lucide-react';
import { CHRISTMAS_ASSETS, type Servant } from '../types.ts';
import { SafeImage } from './SafeImage.tsx';

interface ServantLoginModalProps {
  isOpen: boolean;
  servants: Servant[];
  loadingServants: boolean;
  onClose: () => void;
  onSubmitServant: (servant: Servant) => Promise<void>;
}

export const ServantLoginModal: React.FC<ServantLoginModalProps> = ({
  isOpen,
  servants,
  loadingServants,
  onClose,
  onSubmitServant,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedServant, setSelectedServant] = useState<Servant | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filteredServants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return servants;
    return servants.filter((s) => s.name.toLowerCase().includes(q));
  }, [servants, searchQuery]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    let targetServant = selectedServant;
    if (!targetServant && searchQuery.trim().length > 0) {
      const exactMatch = servants.find(
        (s) => s.name.trim() === searchQuery.trim(),
      );
      if (!exactMatch) {
        setErrorMsg(
          'هذا الاسم غير مسجل في قائمة خدام فصل خامسة. يرجى اختيار اسمك من القائمة المسجلة.',
        );
        return;
      }
      targetServant = exactMatch;
    }

    if (!targetServant) {
      setErrorMsg('يرجى اختيار اسمك من قائمة الخدام المسجلين أولاً.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitServant(targetServant);
      setSearchQuery('');
      setSelectedServant(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر الدخول حاليًا. حاول مرة أخرى.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="servant-login-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.97 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#0c261c] border border-[#d4a537]/40 shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden"
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق النافذة"
              className="absolute top-4 left-4 z-10 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-[#071a13]/75 hover:bg-[#133829] text-[#f7eedc] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header with Santa Mascot */}
            <div className="px-6 pt-6 pb-4 text-center border-b border-[#d4a537]/20">
              <div className="mx-auto mb-3 h-20 w-20 overflow-hidden rounded-full border-2 border-[#d4a537]/70 shadow-lg">
                <SafeImage
                  src={CHRISTMAS_ASSETS.santaMascot}
                  alt="سانتا يحمل هدية الكريسماس"
                  className="w-full h-full"
                />
              </div>
              <h2
                id="servant-login-title"
                className="font-display text-2xl font-extrabold text-[#fffaf0]"
              >
                🎅 مين معانا النهارده؟
              </h2>
              <p className="mt-1 text-sm text-[#e6dfd3]/80">
                اختر اسمك من القائمة علشان نبدأ مغامرة السيكريت سانتا!
              </p>
            </div>

            {/* Direct Name Selection Form — No Google Login, No Access Code */}
            <div className="p-6 overflow-y-auto">
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Search / Name Input */}
                <div className="space-y-2">
                  <label
                    htmlFor="servant-search"
                    className="block text-sm font-bold text-[#f3d27a]"
                  >
                    اسم الخادم
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#d4a537]/75 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="servant-search"
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        if (
                          selectedServant &&
                          selectedServant.name !== e.target.value
                        ) {
                          setSelectedServant(null);
                        }
                        setErrorMsg(null);
                      }}
                      placeholder="اكتب اسمك هنا…"
                      autoComplete="off"
                      className="w-full min-h-[48px] rounded-xl bg-[#071a13] border border-[#d4a537]/30 focus:border-[#f3d27a] focus:outline-none pr-11 pl-4 text-base text-[#fffaf0] placeholder:text-[#dfd7c8]/45"
                    />
                  </div>
                </div>

                {/* Registered Servants Selection List */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#dfd7c8]/75">
                    <span>اختر اسمك من قائمة الخدام المسجلين</span>
                    <span className="tabular-nums">
                      {filteredServants.length} خادم
                    </span>
                  </div>

                  {loadingServants ? (
                    <div className="flex items-center justify-center gap-2 py-8 text-sm text-[#dfd7c8]/75">
                      <Loader2 className="w-5 h-5 animate-spin text-[#f3d27a]" />
                      <span>جاري تحميل قائمة الخدام…</span>
                    </div>
                  ) : servants.length === 0 ? (
                    <div className="rounded-xl bg-[#071a13] border border-[#d4a537]/20 p-5 text-center text-sm text-[#dfd7c8]/80">
                      لم يقم الأدمن بإضافة أسماء الخدام بعد. يرجى التواصل مع الأدمن.
                    </div>
                  ) : filteredServants.length === 0 ? (
                    <div className="rounded-xl bg-[#451317]/60 border border-[#f87171]/30 p-4 text-center text-sm text-[#fecaca]">
                      لا يوجد خادم بهذا الاسم في القائمة المسجلة.
                    </div>
                  ) : (
                    <div className="max-h-64 overflow-y-auto rounded-xl border border-[#d4a537]/20 bg-[#071a13]/75 divide-y divide-[#d4a537]/10">
                      {filteredServants.map((servant) => {
                        const isChosen = selectedServant?.id === servant.id;
                        return (
                          <button
                            key={servant.id}
                            type="button"
                            onClick={() => {
                              setSelectedServant(servant);
                              setSearchQuery(servant.name);
                              setErrorMsg(null);
                            }}
                            className={`w-full min-h-[58px] flex items-center justify-between gap-3 px-4 py-2.5 text-right transition-colors cursor-pointer ${
                              isChosen
                                ? 'bg-[#174634] text-[#fffaf0]'
                                : 'hover:bg-[#103023] text-[#ece5d8]'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <SafeImage
                                src={servant.photoUrl}
                                alt={servant.name}
                                fallbackLabel={servant.name}
                                className="w-11 h-11 rounded-full border border-[#d4a537]/45 shrink-0"
                              />
                              <span className="font-semibold text-base truncate">
                                {servant.name}
                              </span>
                            </div>
                            {isChosen && (
                              <Check className="w-5 h-5 text-[#f3d27a] shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {errorMsg && (
                  <p
                    role="alert"
                    className="rounded-xl bg-[#451317] border border-[#f87171]/40 px-4 py-3 text-sm text-[#fecaca] leading-relaxed"
                  >
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || servants.length === 0}
                  className="w-full min-h-[54px] inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#b91c1c] to-[#991b1b] hover:from-[#c92020] hover:to-[#aa1e1e] text-[#fffaf0] font-display text-lg font-extrabold px-6 py-3 shadow-lg border border-[#f3d27a]/40 transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>جاري الدخول…</span>
                    </>
                  ) : (
                    <span>يلا نبدأ 🎁</span>
                  )}
                </button>
              </form>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
