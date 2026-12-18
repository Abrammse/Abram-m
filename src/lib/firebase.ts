import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { ADMIN_EMAIL } from '../types.ts';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function adminUsernameToEmail(username: string): string {
  const clean = username.trim().toLowerCase();
  if (clean.includes('@')) {
    return clean;
  }
  const slug = clean.replace(/[^a-z0-9._-]/g, '');
  return `${slug || 'admin'}@secretsanta-admin.app`;
}

export function isPrimaryGoogleAdminUser(user: User | null): boolean {
  return Boolean(user && user.emailVerified && user.email === ADMIN_EMAIL);
}

export async function checkUserIsAuthorizedAdmin(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (isPrimaryGoogleAdminUser(user)) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleAuthProvider);
}

export async function signInAdminWithCredentials(username: string, password: string) {
  const cleanUser = username.trim();
  if (!cleanUser || !password) {
    throw new Error('يرجى إدخال اسم المستخدم وكلمة المرور.');
  }

  const email = adminUsernameToEmail(cleanUser);
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const authorized = await checkUserIsAuthorizedAdmin(cred.user);
    if (!authorized) {
      await signOut(auth);
      throw new Error(
        'هذا الحساب غير مفعل كأدمن بعد. سجّل الدخول بحساب جوجل مرة واحدة وفعّل حساب الأدمن من داخل لوحة التحكم.',
      );
    }
    return cred;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'ميزة الدخول بكلمة مرور غير مفعّلة بعد في إعدادات Firebase Authentication. فعّل خيار Email/Password من لوحة Firebase أو استخدم زر الدخول بحساب جوجل الآن.',
      );
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/user-not-found' ||
      code === 'auth/wrong-password'
    ) {
      throw new Error(
        'اسم المستخدم أو كلمة المرور غير صحيحة، أو لم يتم تفعيل حساب الأدمن بكلمة مرور بعد.',
      );
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('محاولات كثيرة متتالية. يرجى الانتظار دقيقة ثم المحاولة مجددًا.');
    }
    if (err instanceof Error) {
      throw err;
    }
    throw new Error('تعذر تسجيل الدخول. يرجى المحاولة مرة أخرى.');
  }
}

export async function provisionAdminPasswordAccount(
  username: string,
  password: string,
): Promise<{ uid: string; email: string }> {
  const cleanUser = username.trim();
  if (cleanUser.length < 3) {
    throw new Error('اسم المستخدم يجب أن يكون 3 أحرف على الأقل.');
  }
  if (password.length < 6) {
    throw new Error('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
  }

  const email = adminUsernameToEmail(cleanUser);
  const secondaryApp = initializeApp(
    firebaseConfig,
    `admin-setup-${Date.now()}`,
  );
  const secondaryAuth = getAuth(secondaryApp);

  let targetUid: string;
  try {
    try {
      const created = await createUserWithEmailAndPassword(
        secondaryAuth,
        email,
        password,
      );
      targetUid = created.user.uid;
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/email-already-in-use') {
        const signedIn = await signInWithEmailAndPassword(
          secondaryAuth,
          email,
          password,
        );
        targetUid = signedIn.user.uid;
      } else if (code === 'auth/operation-not-allowed') {
        throw new Error(
          'يرجى أولاً تفعيل خيار Email/Password في Firebase Console (Authentication → Sign-in method) ثم الضغط هنا مرة أخرى.',
        );
      } else if (code === 'auth/weak-password') {
        throw new Error('كلمة المرور ضعيفة جدًا. يرجى اختيار 6 أحرف أو أرقام على الأقل.');
      } else {
        throw err;
      }
    } finally {
      await signOut(secondaryAuth).catch(() => undefined);
    }
  } finally {
    await deleteApp(secondaryApp).catch(() => undefined);
  }

  const adminRef = doc(db, 'admins', targetUid);
  try {
    const existingSnap = await getDoc(adminRef);
    if (!existingSnap.exists()) {
      await setDoc(adminRef, {
        uid: targetUid,
        email,
        createdAt: serverTimestamp(),
      });
    } else if (existingSnap.data()?.email !== email) {
      await updateDoc(adminRef, { email });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${targetUid}`);
  }

  return { uid: targetUid, email };
}

export async function fetchConfiguredPasswordAdmins(): Promise<
  Array<{ uid: string; email: string }>
> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(20)));
    return snap.docs.map((d) => ({
      uid: d.id,
      email: String(d.data().email || ''),
    }));
  } catch {
    return [];
  }
}

export async function logOutUser() {
  return signOut(auth);
}

export async function getFreshIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل الدخول أولاً.');
  }
  return user.getIdToken();
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
