import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CHRISTMAS_ASSETS,
  type DrawRecord,
  type GameRound,
  type GameSettings,
  type LocalServantSession,
  type ParticipantRecord,
  type PoolSlot,
  type Servant,
} from '../types.ts';
import {
  generateReceiptKey,
  generateSafeId,
  secureRandomInt,
  sha256Hex,
} from './crypto.ts';
import {
  db,
  handleFirestoreError,
  OperationType,
} from './firebase.ts';

const SETTINGS_DOC = doc(db, 'game_settings', 'main');
const SESSION_STORAGE_KEY = 'secret_santa_fifth_grade_session_v2';

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  gameEnabled: true,
  drawsPaused: false,
  activeRoundId: 'round_christmas_2026',
  gameTitle: 'سيكريت سانتا – عجلة الحظ',
  welcomeMessage: 'استعد لمغامرة الكريسماس واكتشف هديتك لمين!',
};

// -----------------------------------------------------------------------------
// Local Session Storage Helpers (Participant Session Persistence)
// -----------------------------------------------------------------------------

export function readStoredSession(): LocalServantSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalServantSession>;
    if (
      typeof parsed.roundId === 'string' &&
      typeof parsed.servantId === 'string' &&
      typeof parsed.servantName === 'string' &&
      typeof parsed.receiptKey === 'string' &&
      /^[a-f0-9]{64}$/.test(parsed.receiptKey)
    ) {
      return parsed as LocalServantSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: LocalServantSession): void {
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function clearStoredSession(): void {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

// -----------------------------------------------------------------------------
// Game Settings & Admin Management
// -----------------------------------------------------------------------------

export async function fetchGameSettings(): Promise<GameSettings | null> {
  try {
    const snap = await getDoc(SETTINGS_DOC);
    if (!snap.exists()) return null;
    return snap.data() as GameSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'game_settings/main');
  }
}

export async function ensureGameInitialized(): Promise<GameSettings> {
  const existing = await fetchGameSettings();
  if (existing) return existing;

  const roundId = 'round_christmas_2026';
  const roundRef = doc(db, 'game_rounds', roundId);
  try {
    return await runTransaction(db, async (tx) => {
      const [settingsSnap, roundSnap] = await Promise.all([
        tx.get(SETTINGS_DOC),
        tx.get(roundRef),
      ]);

      if (settingsSnap.exists()) {
        return settingsSnap.data() as GameSettings;
      }

      const nextSettings: GameSettings = {
        ...DEFAULT_GAME_SETTINGS,
        activeRoundId: roundId,
      };

      tx.set(SETTINGS_DOC, {
        ...nextSettings,
        updatedAt: serverTimestamp(),
      });

      if (!roundSnap.exists()) {
        tx.set(roundRef, {
          roundName: 'جولة عيد الميلاد المجيد',
          status: 'active',
          totalServants: 0,
          drawsCount: 0,
          createdAt: serverTimestamp(),
          completedAt: null,
        });
      }

      return nextSettings;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'game_settings/main');
  }
}

export async function updateGameSettings(
  current: GameSettings,
  patch: Partial<Pick<GameSettings, 'gameEnabled' | 'drawsPaused' | 'gameTitle' | 'welcomeMessage'>>,
): Promise<void> {
  try {
    await updateDoc(SETTINGS_DOC, {
      gameEnabled: patch.gameEnabled ?? current.gameEnabled,
      drawsPaused: patch.drawsPaused ?? current.drawsPaused,
      gameTitle: (patch.gameTitle ?? current.gameTitle).trim().slice(0, 120),
      welcomeMessage: (patch.welcomeMessage ?? current.welcomeMessage).trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });

    if (typeof patch.drawsPaused === 'boolean' && current.activeRoundId) {
      await updateDoc(doc(db, 'game_rounds', current.activeRoundId), {
        status: patch.drawsPaused ? 'paused' : 'active',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'game_settings/main');
  }
}

export async function fetchActiveServants(): Promise<Servant[]> {
  try {
    const q = query(
      collection(db, 'servants'),
      where('isActive', '==', true),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Servant, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'servants');
  }
}

export async function fetchAllServantsAdmin(): Promise<Servant[]> {
  try {
    const snap = await getDocs(query(collection(db, 'servants'), limit(300)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Servant, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'servants');
  }
}

const FS_PHOTO_PREFIX = 'fs-photo://';
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const photoDataCache = new Map<string, string>();
const inFlightPhotoReads = new Map<string, Promise<string | null>>();

export function getCachedServantPhoto(photoUrl?: string): string | null {
  if (!photoUrl || !photoUrl.startsWith(FS_PHOTO_PREFIX)) return null;
  const photoId = photoUrl.slice(FS_PHOTO_PREFIX.length);
  return photoDataCache.get(photoId) ?? null;
}

export async function resolveServantPhotoUrl(photoUrl: string): Promise<string | null> {
  if (!photoUrl.startsWith(FS_PHOTO_PREFIX)) {
    return photoUrl;
  }
  const photoId = photoUrl.slice(FS_PHOTO_PREFIX.length);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(photoId)) {
    return null;
  }

  const cached = photoDataCache.get(photoId);
  if (cached) return cached;

  const pending = inFlightPhotoReads.get(photoId);
  if (pending) return pending;

  const loadPromise = (async () => {
    try {
      const snap = await getDoc(doc(db, 'servant_photos', photoId));
      if (!snap.exists()) return null;
      const raw = snap.data()?.dataUrl;
      if (typeof raw === 'string' && SAFE_DATA_IMAGE_RE.test(raw)) {
        photoDataCache.set(photoId, raw);
        return raw;
      }
      return null;
    } catch {
      return null;
    } finally {
      inFlightPhotoReads.delete(photoId);
    }
  })();

  inFlightPhotoReads.set(photoId, loadPromise);
  return loadPromise;
}

export async function uploadServantPhoto(dataUrl: string): Promise<string> {
  if (!SAFE_DATA_IMAGE_RE.test(dataUrl)) {
    throw new Error('صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP.');
  }
  if (dataUrl.length > 180000) {
    throw new Error('حجم الصورة كبير جدًا بعد الضغط. جرّب اختيار صورة أخرى.');
  }

  const photoId = generateSafeId('pho');
  try {
    await setDoc(doc(db, 'servant_photos', photoId), {
      dataUrl,
      createdAt: serverTimestamp(),
    });
    photoDataCache.set(photoId, dataUrl);
    return `${FS_PHOTO_PREFIX}${photoId}`;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `servant_photos/${photoId}`);
  }
}

export async function addServantAdmin(
  name: string,
  photoUrl: string,
  activeRoundId: string,
): Promise<Servant> {
  const cleanName = name.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('يجب أن يتكون اسم الخادم من حرفين على الأقل.');
  }

  const cleanPhoto = (photoUrl.trim() || CHRISTMAS_ASSETS.avatarMale).slice(0, 500);
  const servantId = generateSafeId('srv');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'servants', servantId), {
      name: cleanName,
      photoUrl: cleanPhoto,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (activeRoundId) {
      batch.set(doc(db, 'round_pool', activeRoundId, 'slots', servantId), {
        roundId: activeRoundId,
        servantId,
        servantName: cleanName,
        servantPhotoUrl: cleanPhoto,
        status: 'available',
        claimedByDrawId: '',
        hasCompletedDraw: false,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'game_rounds', activeRoundId), {
        totalServants: increment(1),
      });
    }

    await batch.commit();
    return { id: servantId, name: cleanName, photoUrl: cleanPhoto, isActive: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `servants/${servantId}`);
  }
}

export async function updateServantAdmin(
  servantId: string,
  name: string,
  photoUrl: string,
  activeRoundId: string,
): Promise<void> {
  const cleanName = name.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('يجب أن يتكون اسم الخادم من حرفين على الأقل.');
  }
  const cleanPhoto = photoUrl.trim().slice(0, 500);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'servants', servantId), {
      name: cleanName,
      photoUrl: cleanPhoto,
      updatedAt: serverTimestamp(),
    });

    if (activeRoundId) {
      const slotRef = doc(db, 'round_pool', activeRoundId, 'slots', servantId);
      const slotSnap = await getDoc(slotRef);
      if (slotSnap.exists()) {
        batch.update(slotRef, {
          servantName: cleanName,
          servantPhotoUrl: cleanPhoto,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `servants/${servantId}`);
  }
}

export async function deleteServantAdmin(
  servantId: string,
  activeRoundId: string,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'servants', servantId));
    if (activeRoundId) {
      const slotRef = doc(db, 'round_pool', activeRoundId, 'slots', servantId);
      const partRef = doc(db, 'participants', `${activeRoundId}_${servantId}`);
      const drawRef = doc(db, 'draws', `${activeRoundId}_${servantId}`);

      const [slotSnap, partSnap, drawSnap] = await Promise.all([
        getDoc(slotRef),
        getDoc(partRef),
        getDoc(drawRef),
      ]);

      if (slotSnap.exists()) batch.delete(slotRef);
      if (partSnap.exists()) batch.delete(partRef);
      if (drawSnap.exists()) {
        const drawData = drawSnap.data() as DrawRecord;
        if (drawData.receiptKey) {
          batch.delete(doc(db, 'my_receipts', drawData.receiptKey));
        }
        batch.delete(drawRef);
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `servants/${servantId}`);
  }
}

export async function fetchRoundDashboardAdmin(roundId: string): Promise<{
  round: GameRound | null;
  draws: DrawRecord[];
  participants: ParticipantRecord[];
  slots: PoolSlot[];
}> {
  try {
    const [roundSnap, drawsSnap, participantsSnap, slotsSnap] = await Promise.all([
      getDoc(doc(db, 'game_rounds', roundId)),
      getDocs(query(collection(db, 'draws'), where('roundId', '==', roundId), limit(300))),
      getDocs(query(collection(db, 'participants'), where('roundId', '==', roundId), limit(300))),
      getDocs(query(collection(db, 'round_pool', roundId, 'slots'), limit(300))),
    ]);

    return {
      round: roundSnap.exists()
        ? ({ id: roundSnap.id, ...(roundSnap.data() as Omit<GameRound, 'id'>) })
        : null,
      draws: drawsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DrawRecord, 'id'>) })),
      participants: participantsSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ParticipantRecord, 'id'>),
      })),
      slots: slotsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PoolSlot, 'id'>) })),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `game_rounds/${roundId}`);
  }
}

export async function resetGameRoundAdmin(
  settings: GameSettings,
  servants: Servant[],
  newRoundName: string,
): Promise<string> {
  const activeServants = servants.filter((s) => s.isActive);
  const newRoundId = generateSafeId('round');
  const oldRoundId = settings.activeRoundId;

  try {
    if (oldRoundId) {
      const [oldDraws, oldParticipants, oldSlots] = await Promise.all([
        getDocs(query(collection(db, 'draws'), where('roundId', '==', oldRoundId), limit(300))),
        getDocs(query(collection(db, 'participants'), where('roundId', '==', oldRoundId), limit(300))),
        getDocs(query(collection(db, 'round_pool', oldRoundId, 'slots'), limit(300))),
      ]);

      const receiptRefs = oldDraws.docs
        .map((d) => (d.data() as DrawRecord).receiptKey)
        .filter((k): k is string => Boolean(k))
        .map((k) => doc(db, 'my_receipts', k));

      const deleteRefs = [
        ...oldDraws.docs.map((d) => d.ref),
        ...receiptRefs,
        ...oldParticipants.docs.map((d) => d.ref),
        ...oldSlots.docs.map((d) => d.ref),
      ];

      for (let i = 0; i < deleteRefs.length; i += 400) {
        const chunkBatch = writeBatch(db);
        deleteRefs.slice(i, i + 400).forEach((ref) => chunkBatch.delete(ref));
        await chunkBatch.commit();
      }

      const oldRoundRef = doc(db, 'game_rounds', oldRoundId);
      const oldRoundSnap = await getDoc(oldRoundRef);
      if (oldRoundSnap.exists()) {
        await updateDoc(oldRoundRef, {
          status: 'completed',
          completedAt: serverTimestamp(),
        });
      }
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'game_rounds', newRoundId), {
      roundName: newRoundName.trim().slice(0, 100) || 'جولة جديدة – عيد الميلاد',
      status: 'active',
      totalServants: activeServants.length,
      drawsCount: 0,
      createdAt: serverTimestamp(),
      completedAt: null,
    });

    activeServants.forEach((servant) => {
      batch.set(doc(db, 'round_pool', newRoundId, 'slots', servant.id), {
        roundId: newRoundId,
        servantId: servant.id,
        servantName: servant.name,
        servantPhotoUrl: servant.photoUrl,
        status: 'available',
        claimedByDrawId: '',
        hasCompletedDraw: false,
        updatedAt: serverTimestamp(),
      });
    });

    batch.set(SETTINGS_DOC, {
      ...settings,
      activeRoundId: newRoundId,
      gameEnabled: true,
      drawsPaused: false,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    clearStoredSession();
    return newRoundId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `game_rounds/${newRoundId}`);
  }
}

// -----------------------------------------------------------------------------
// Participant Flow: Direct Name Selection, Session Restoration, Atomic Draw
// -----------------------------------------------------------------------------

export async function restoreParticipantState(roundId: string): Promise<{
  session: LocalServantSession | null;
  draw: DrawRecord | null;
}> {
  const stored = readStoredSession();
  if (!stored || stored.roundId !== roundId) {
    return { session: null, draw: null };
  }

  try {
    const [receiptSnap, partSnap] = await Promise.all([
      getDoc(doc(db, 'my_receipts', stored.receiptKey)),
      getDoc(doc(db, 'participants', `${roundId}_${stored.servantId}`)),
    ]);

    if (receiptSnap.exists()) {
      const data = receiptSnap.data() as Omit<DrawRecord, 'id'> & { drawId: string };
      return {
        session: stored,
        draw: {
          id: data.drawId,
          roundId: data.roundId,
          participantId: data.participantId,
          participantName: data.participantName,
          receiptKey: stored.receiptKey,
          recipientId: data.recipientId,
          recipientName: data.recipientName,
          recipientPhotoUrl: data.recipientPhotoUrl,
          confirmed: data.confirmed,
          createdAt: data.createdAt,
        },
      };
    }

    // If someone else completed this name while this device hadn't spun yet
    if (partSnap.exists()) {
      clearStoredSession();
      return { session: null, draw: null };
    }

    return { session: stored, draw: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `my_receipts/${stored.receiptKey}`);
  }
}

export async function enterAsServantDirect(
  roundId: string,
  servant: Servant,
): Promise<{
  session: LocalServantSession;
  draw: DrawRecord | null;
}> {
  const participantDocId = `${roundId}_${servant.id}`;
  const stored = readStoredSession();

  // Check if this browser ALREADY completed a draw under a DIFFERENT servant name in this round
  if (stored && stored.roundId === roundId && stored.servantId !== servant.id) {
    const prevReceipt = await getDoc(doc(db, 'my_receipts', stored.receiptKey));
    if (prevReceipt.exists()) {
      throw new Error(
        `لقد أتممت السحب بالفعل في هذه الجولة باسم (${stored.servantName})! لا يمكن السحب باسم خادم آخر.`,
      );
    }
  }

  // Check if this servant name already completed a draw in this round
  let partSnap;
  try {
    partSnap = await getDoc(doc(db, 'participants', participantDocId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `participants/${participantDocId}`);
  }

  if (partSnap.exists()) {
    const partData = partSnap.data() as ParticipantRecord;
    // Allow restoring ONLY if this exact device holds the original secret receiptKey
    if (stored && stored.roundId === roundId && stored.servantId === servant.id) {
      const myHash = await sha256Hex(stored.receiptKey);
      if (myHash === partData.deviceHash) {
        const restored = await restoreParticipantState(roundId);
        if (restored.session) {
          return { session: restored.session, draw: restored.draw };
        }
      }
    }
    throw new Error(
      `الخادم (${servant.name}) أتمّ السحب بالفعل! لا يمكن استخدام اسم خادم آخر بعد إتمامه للسحب.`,
    );
  }

  // Create or reuse a 256-bit local receipt key for this servant's upcoming draw
  const receiptKey =
    stored && stored.roundId === roundId && stored.servantId === servant.id
      ? stored.receiptKey
      : generateReceiptKey();

  const nextSession: LocalServantSession = {
    roundId,
    servantId: servant.id,
    servantName: servant.name,
    receiptKey,
  };
  saveStoredSession(nextSession);

  return { session: nextSession, draw: null };
}

export async function fetchAvailableWheelSlots(roundId: string): Promise<PoolSlot[]> {
  try {
    const q = query(
      collection(db, 'round_pool', roundId, 'slots'),
      where('status', '==', 'available'),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<PoolSlot, 'id'>) }))
      .sort((a, b) => a.servantName.localeCompare(b.servantName, 'ar'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `round_pool/${roundId}/slots`);
  }
}

/**
 * Atomic, Concurrency-Safe, Deadlock-Free Secret Santa Draw
 */
export async function executeAtomicDraw(
  session: LocalServantSession,
): Promise<DrawRecord> {
  const { roundId, servantId: myServantId, servantName: myServantName, receiptKey } = session;
  const drawDocId = `${roundId}_${myServantId}`;
  const drawRef = doc(db, 'draws', drawDocId);
  const participantRef = doc(db, 'participants', drawDocId);
  const receiptRef = doc(db, 'my_receipts', receiptKey);
  const roundRef = doc(db, 'game_rounds', roundId);
  const mySlotRef = doc(db, 'round_pool', roundId, 'slots', myServantId);
  const deviceHash = await sha256Hex(receiptKey);

  // 1. Network-drop recovery: check if this device's receipt was already saved
  try {
    const existingReceipt = await getDoc(receiptRef);
    if (existingReceipt.exists()) {
      const data = existingReceipt.data() as Omit<DrawRecord, 'id'> & { drawId: string };
      return {
        id: data.drawId,
        roundId: data.roundId,
        participantId: data.participantId,
        participantName: data.participantName,
        receiptKey,
        recipientId: data.recipientId,
        recipientName: data.recipientName,
        recipientPhotoUrl: data.recipientPhotoUrl,
        confirmed: data.confirmed,
        createdAt: data.createdAt,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `my_receipts/${receiptKey}`);
  }

  const MAX_CONCURRENCY_ATTEMPTS = 5;

  for (let attempt = 1; attempt <= MAX_CONCURRENCY_ATTEMPTS; attempt++) {
    const allAvailable = await fetchAvailableWheelSlots(roundId);
    const eligible = allAvailable.filter((slot) => slot.servantId !== myServantId);
    const mySlotStillAvailable = allAvailable.some((slot) => slot.servantId === myServantId);

    if (eligible.length === 0) {
      throw new Error('ALL_TAKEN');
    }

    // Deadlock-Prevention Guard for final 2 unclaimed recipients
    let chosenCandidate: PoolSlot;
    if (allAvailable.length === 2 && eligible.length === 2) {
      const undrawnCandidate = eligible.find((slot) => slot.hasCompletedDraw === false);
      chosenCandidate = undrawnCandidate ?? eligible[secureRandomInt(eligible.length)];
    } else {
      chosenCandidate = eligible[secureRandomInt(eligible.length)];
    }

    const candidateSlotRef = doc(db, 'round_pool', roundId, 'slots', chosenCandidate.servantId);

    try {
      const committedDraw = await runTransaction(db, async (tx) => {
        const reads = [
          tx.get(participantRef),
          tx.get(receiptRef),
          tx.get(candidateSlotRef),
          tx.get(roundRef),
        ];
        if (mySlotStillAvailable) {
          reads.push(tx.get(mySlotRef));
        }

        const results = await Promise.all(reads);
        const [partSnap, receiptSnap, candidateSnap, roundSnap] = results;
        const mySlotSnap = mySlotStillAvailable ? results[4] : null;

        if (receiptSnap.exists()) {
          const data = receiptSnap.data() as Omit<DrawRecord, 'id'> & { drawId: string };
          return {
            id: data.drawId,
            roundId: data.roundId,
            participantId: data.participantId,
            participantName: data.participantName,
            receiptKey,
            recipientId: data.recipientId,
            recipientName: data.recipientName,
            recipientPhotoUrl: data.recipientPhotoUrl,
            confirmed: data.confirmed,
          } satisfies DrawRecord;
        }

        if (partSnap.exists()) {
          throw new Error('لقد أتممت السحب بالفعل بهذا الاسم في هذه الجولة.');
        }

        if (!roundSnap.exists() || roundSnap.data().status !== 'active') {
          throw new Error('عمليات السحب متوقفة حاليًا من قِبل الأدمن.');
        }

        if (!candidateSnap.exists() || candidateSnap.data().status !== 'available') {
          throw new Error('SLOT_CONFLICT');
        }

        const freshCandidate = candidateSnap.data() as PoolSlot;

        // Atomic Writes
        tx.update(candidateSlotRef, {
          status: 'claimed',
          claimedByDrawId: drawDocId,
          updatedAt: serverTimestamp(),
        });

        if (
          mySlotSnap &&
          mySlotSnap.exists() &&
          mySlotSnap.data().status === 'available' &&
          mySlotSnap.data().hasCompletedDraw === false
        ) {
          tx.update(mySlotRef, {
            hasCompletedDraw: true,
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(participantRef, {
          roundId,
          servantId: myServantId,
          servantName: myServantName,
          deviceHash,
          hasDrawn: true,
          completedAt: serverTimestamp(),
        });

        tx.set(drawRef, {
          roundId,
          participantId: myServantId,
          participantName: myServantName,
          receiptKey,
          recipientId: freshCandidate.servantId,
          recipientName: freshCandidate.servantName,
          recipientPhotoUrl: freshCandidate.servantPhotoUrl,
          confirmed: false,
          createdAt: serverTimestamp(),
        });

        tx.set(receiptRef, {
          drawId: drawDocId,
          roundId,
          participantId: myServantId,
          participantName: myServantName,
          recipientId: freshCandidate.servantId,
          recipientName: freshCandidate.servantName,
          recipientPhotoUrl: freshCandidate.servantPhotoUrl,
          confirmed: false,
          createdAt: serverTimestamp(),
        });

        tx.update(roundRef, {
          drawsCount: increment(1),
        });

        return {
          id: drawDocId,
          roundId,
          participantId: myServantId,
          participantName: myServantName,
          receiptKey,
          recipientId: freshCandidate.servantId,
          recipientName: freshCandidate.servantName,
          recipientPhotoUrl: freshCandidate.servantPhotoUrl,
          confirmed: false,
        } satisfies DrawRecord;
      });

      return committedDraw;
    } catch (error) {
      if (error instanceof Error && error.message === 'SLOT_CONFLICT') {
        continue;
      }
      if (
        error instanceof Error &&
        (error.message.includes('failed-precondition') ||
          error.message.includes('aborted') ||
          error.message.includes('contention') ||
          error.message.includes('permission'))
      ) {
        // Check if receipt already saved or if another player grabbed the same slot
        try {
          const recovered = await getDoc(receiptRef);
          if (recovered.exists()) {
            const data = recovered.data() as Omit<DrawRecord, 'id'> & { drawId: string };
            return {
              id: data.drawId,
              roundId: data.roundId,
              participantId: data.participantId,
              participantName: data.participantName,
              receiptKey,
              recipientId: data.recipientId,
              recipientName: data.recipientName,
              recipientPhotoUrl: data.recipientPhotoUrl,
              confirmed: data.confirmed,
            };
          }
          const alreadyDrawn = await getDoc(participantRef);
          if (alreadyDrawn.exists()) {
            throw new Error('لقد أتمّ هذا الخادم السحب بالفعل في هذه الجولة.');
          }
        } catch (innerErr) {
          if (innerErr instanceof Error && innerErr.message.includes('أتمّ')) {
            throw innerErr;
          }
        }
        if (attempt < MAX_CONCURRENCY_ATTEMPTS) {
          continue;
        }
      }
      throw error;
    }
  }

  throw new Error('حدث تزامن كبير أثناء السحب. يرجى الضغط على "دوّر العجلة" مرة أخرى.');
}

export async function confirmDrawResult(
  drawId: string,
  receiptKey?: string,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'draws', drawId), { confirmed: true });
    if (receiptKey) {
      batch.update(doc(db, 'my_receipts', receiptKey), { confirmed: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `draws/${drawId}`);
  }
}

export async function seedStarterServantsAdmin(activeRoundId: string): Promise<number> {
  const starterList = [
    { name: 'مريم بخيت', photoUrl: CHRISTMAS_ASSETS.avatarFemale },
    { name: 'ديڤيد مجدي', photoUrl: CHRISTMAS_ASSETS.avatarMale },
    { name: 'مارينا عادل', photoUrl: CHRISTMAS_ASSETS.avatarFemale },
    { name: 'بيشوي سامي', photoUrl: CHRISTMAS_ASSETS.avatarMale },
    { name: 'جرجس نبيل', photoUrl: CHRISTMAS_ASSETS.avatarMale },
    { name: 'مينا عاطف', photoUrl: CHRISTMAS_ASSETS.avatarMale },
    { name: 'سارة يوسف', photoUrl: CHRISTMAS_ASSETS.avatarFemale },
    { name: 'كيرلس هاني', photoUrl: CHRISTMAS_ASSETS.avatarMale },
    { name: 'إيريني ماجد', photoUrl: CHRISTMAS_ASSETS.avatarFemale },
    { name: 'أبانوب روماني', photoUrl: CHRISTMAS_ASSETS.avatarMale },
  ];

  let added = 0;
  for (const item of starterList) {
    await addServantAdmin(item.name, item.photoUrl, activeRoundId);
    added++;
  }
  return added;
}
