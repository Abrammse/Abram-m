import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import type {
  AppView,
  DrawRecord,
  GameSettings,
  LocalServantSession,
  PoolSlot,
  Servant,
} from './types.ts';
import {
  auth,
  checkUserIsAuthorizedAdmin,
  isPrimaryGoogleAdminUser,
  logOutUser,
  signInAdminWithCredentials,
  signInWithGoogle,
} from './lib/firebase.ts';
import {
  clearStoredSession,
  confirmDrawResult,
  DEFAULT_GAME_SETTINGS,
  enterAsServantDirect,
  executeAtomicDraw,
  fetchActiveServants,
  fetchAvailableWheelSlots,
  fetchGameSettings,
  restoreParticipantState,
} from './lib/gameService.ts';
import { soundEngine } from './lib/sound.ts';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { RevealScreen } from './components/RevealScreen.tsx';
import { ServantLoginModal } from './components/ServantLoginModal.tsx';
import { SnowfallBackdrop } from './components/SnowfallBackdrop.tsx';
import { SplashScreen } from './components/SplashScreen.tsx';
import { WheelOfFortune } from './components/WheelOfFortune.tsx';

function isAdminLocation(): boolean {
  return (
    window.location.hash === '#admin' ||
    window.location.pathname.replace(/\/+$/, '') === '/admin'
  );
}

function SecretSantaApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [view, setView] = useState<AppView>('splash');
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [settings, setSettings] = useState<GameSettings>(DEFAULT_GAME_SETTINGS);
  const [loadingInitial, setLoadingInitial] = useState(true);

  const [servants, setServants] = useState<Servant[]>([]);
  const [loadingServants, setLoadingServants] = useState(false);

  const [session, setSession] = useState<LocalServantSession | null>(null);
  const [draw, setDraw] = useState<DrawRecord | null>(null);
  const [availableSlots, setAvailableSlots] = useState<PoolSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const isPrimaryGoogleAdmin = isPrimaryGoogleAdminUser(user);

  // Sync URL hash (#admin) or clean /admin path
  useEffect(() => {
    if (isAdminLocation()) {
      setView('admin');
    }
    const onNavChange = () => {
      if (isAdminLocation()) {
        setView('admin');
      }
    };
    window.addEventListener('hashchange', onNavChange);
    window.addEventListener('popstate', onNavChange);
    return () => {
      window.removeEventListener('hashchange', onNavChange);
      window.removeEventListener('popstate', onNavChange);
    };
  }, []);

  // Subscribe to Firebase Auth state (used strictly for Admin access)
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      setUser(firebaseUser);
      if (!firebaseUser) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }
      const authorized = await checkUserIsAuthorizedAdmin(firebaseUser);
      if (!active) return;
      setIsAdmin(authorized);
      setAuthReady(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Load public game settings on mount
  useEffect(() => {
    let active = true;
    const loadSettings = async () => {
      try {
        const fetched = await fetchGameSettings();
        if (active && fetched) {
          setSettings(fetched);
        }
      } catch (err) {
        console.error('Could not fetch game settings:', err);
      } finally {
        if (active) setLoadingInitial(false);
      }
    };
    void loadSettings();
    return () => {
      active = false;
    };
  }, []);

  const refreshSlots = useCallback(async (roundId: string) => {
    setLoadingSlots(true);
    try {
      const slots = await fetchAvailableWheelSlots(roundId);
      setAvailableSlots(slots);
    } finally {
      setLoadingSlots(false);
    }
  }, []);

  const loadServantsDirectory = useCallback(async () => {
    setLoadingServants(true);
    try {
      const list = await fetchActiveServants();
      setServants(list);
    } catch (err) {
      console.error('Could not load servants directory:', err);
    } finally {
      setLoadingServants(false);
    }
  }, []);

  // Restore local servant session & saved draw result on mount / round change
  useEffect(() => {
    if (loadingInitial) return;

    let cancelled = false;
    const syncLocal = async () => {
      try {
        const [restored] = await Promise.all([
          restoreParticipantState(settings.activeRoundId),
          loadServantsDirectory(),
        ]);
        if (cancelled) return;

        setSession(restored.session);
        setDraw(restored.draw);

        if (restored.session && !restored.draw) {
          await refreshSlots(settings.activeRoundId);
        }

        if (restored.draw && !isAdminLocation()) {
          setView(restored.draw.confirmed ? 'confirmed' : 'reveal');
        }
      } catch (err) {
        console.error('Session restoration error:', err);
      }
    };

    void syncLocal();
    return () => {
      cancelled = true;
    };
  }, [loadingInitial, settings.activeRoundId, loadServantsDirectory, refreshSlots]);

  const handleToggleSound = () => {
    if (soundEnabled && !soundEngine.isUnlocked()) {
      soundEngine.unlock();
      soundEngine.playJingle();
      return;
    }
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEngine.setEnabled(next);
    if (next) {
      soundEngine.unlock();
      soundEngine.playJingle();
    }
  };

  const handleStartAdventure = async () => {
    if (soundEnabled) {
      soundEngine.unlock();
      soundEngine.playJingle();
    }

    if (session) {
      if (draw) {
        setView(draw.confirmed ? 'confirmed' : 'reveal');
      } else {
        await refreshSlots(settings.activeRoundId);
        setView('wheel');
      }
      return;
    }

    void loadServantsDirectory();
    setLoginModalOpen(true);
  };

  const handleServantSubmit = async (servant: Servant) => {
    const entered = await enterAsServantDirect(settings.activeRoundId, servant);
    setSession(entered.session);
    setDraw(entered.draw);
    setLoginModalOpen(false);

    if (entered.draw) {
      setView(entered.draw.confirmed ? 'confirmed' : 'reveal');
    } else {
      await refreshSlots(settings.activeRoundId);
      setView('wheel');
    }
  };

  const handleExecuteDraw = async (): Promise<DrawRecord> => {
    if (!session) {
      throw new Error('لم يتم العثور على اسم الخادم الحالي.');
    }
    const result = await executeAtomicDraw(session);
    setDraw(result);
    return result;
  };

  const handleSpinFinished = (completedDraw: DrawRecord) => {
    setDraw(completedDraw);
    setView('reveal');
  };

  const handleConfirmResult = async () => {
    if (!draw) return;
    if (!draw.confirmed) {
      await confirmDrawResult(draw.id, session?.receiptKey ?? draw.receiptKey);
    }
    setDraw({ ...draw, confirmed: true });
    setView('confirmed');
  };

  const handleOpenAdmin = () => {
    window.history.replaceState(null, '', '/#admin');
    setView('admin');
  };

  const handleBackToGame = () => {
    window.history.replaceState(null, '', '/');
    void loadServantsDirectory();
    if (draw) {
      setView(draw.confirmed ? 'confirmed' : 'reveal');
    } else if (session) {
      void refreshSlots(settings.activeRoundId);
      setView('wheel');
    } else {
      setView('splash');
    }
  };

  const handleChangeNameBeforeSpin = async () => {
    clearStoredSession();
    setSession(null);
    setDraw(null);
    setView('splash');
    await loadServantsDirectory();
    setLoginModalOpen(true);
  };

  if (!authReady || loadingInitial) {
    return (
      <div className="relative min-h-screen bg-[#071a13] text-[#fffaf0] flex flex-col items-center justify-center gap-4">
        <SnowfallBackdrop />
        <div className="relative z-10 flex flex-col items-center gap-3">
          <Loader2 className="w-10 h-10 animate-spin text-[#f3d27a]" />
          <p className="font-display text-lg font-bold text-[#f3d27a]">
            جاري تجهيز أجواء الكريسماس… 🎄
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#071a13] text-[#f8f5ef] overflow-x-hidden">
      <SnowfallBackdrop />

      {view === 'admin' ? (
        <AdminDashboard
          isSignedIn={Boolean(user)}
          isAdmin={isAdmin}
          isPrimaryGoogleAdmin={isPrimaryGoogleAdmin}
          userEmail={user?.email}
          onPasswordSignIn={async (username, password) => {
            await signInAdminWithCredentials(username, password);
          }}
          onGoogleSignIn={async () => {
            await signInWithGoogle();
          }}
          onSignOut={async () => {
            await logOutUser();
          }}
          onBackToGame={handleBackToGame}
          onSettingsUpdated={setSettings}
        />
      ) : view === 'wheel' && session ? (
        <WheelOfFortune
          participantId={session.servantId}
          participantName={session.servantName}
          availableSlots={availableSlots}
          loadingSlots={loadingSlots}
          settings={settings}
          soundEnabled={soundEnabled}
          isAdmin={isAdmin}
          onToggleSound={handleToggleSound}
          onRefreshSlots={() => refreshSlots(settings.activeRoundId)}
          onExecuteDraw={handleExecuteDraw}
          onSpinFinished={handleSpinFinished}
          onOpenAdmin={handleOpenAdmin}
          onSwitchTestServant={handleChangeNameBeforeSpin}
        />
      ) : (view === 'reveal' || view === 'confirmed') && draw ? (
        <RevealScreen
          draw={draw}
          mode={view === 'confirmed' ? 'confirmed' : 'reveal'}
          isAdmin={isAdmin}
          onConfirm={handleConfirmResult}
          onOpenAdmin={handleOpenAdmin}
          onSwitchTestServant={isAdmin ? handleChangeNameBeforeSpin : undefined}
        />
      ) : (
        <SplashScreen
          settings={settings}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onStartAdventure={() => void handleStartAdventure()}
          onOpenAdmin={handleOpenAdmin}
          hasRestoredSession={Boolean(session)}
          restoredName={session?.servantName}
        />
      )}

      <ServantLoginModal
        isOpen={loginModalOpen}
        servants={servants}
        loadingServants={loadingServants}
        onClose={() => setLoginModalOpen(false)}
        onSubmitServant={handleServantSubmit}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SecretSantaApp />
    </ErrorBoundary>
  );
}
