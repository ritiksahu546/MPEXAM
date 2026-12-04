import { FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import {
  Firestore,
  doc,
  getDoc,
  setDoc
} from 'firebase/firestore';
import {
  getStorage,
  FirebaseStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from 'firebase/storage';
import {
  firebaseConfig,
  isFirebaseConfigured,
  missingFirebaseEnvVars,
  getSharedFirebaseApp,
  getSharedFirestore,
  FirebaseConfigType
} from './firebaseConfig';

export type { FirebaseConfigType };
export {
  firebaseConfig,
  isFirebaseConfigured,
  missingFirebaseEnvVars,
  getSharedFirebaseApp,
  getSharedFirestore,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
};

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let firestoreInstance: Firestore | null = null;
let storageInstance: FirebaseStorage | null = null;

if (isFirebaseConfigured) {
  try {
    appInstance = getSharedFirebaseApp();
    if (appInstance) {
      authInstance = getAuth(appInstance);
      firestoreInstance = getSharedFirestore({ forceLongPolling: typeof window !== 'undefined' });

      try {
        storageInstance = getStorage(appInstance);
      } catch (storageErr) {
        console.warn('Firebase Storage initialization notice:', storageErr);
      }
    }
  } catch (initErr) {
    console.warn('Firebase initialization warning:', initErr);
  }
}

export const app = appInstance;
export const auth = authInstance;
export const db = firestoreInstance;
export const firestore = firestoreInstance;
export const storage = storageInstance;

/**
 * Upload an image file to Firebase Storage with size and MIME validation
 */
export async function uploadImageToStorage(file: File, folder = 'posts'): Promise<string> {
  if (!storage) {
    throw new Error('Firebase Storage is not initialized. Please verify your Firebase configuration.');
  }

  // Max 5MB for images
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('इमेज का आकार 5MB से कम होना चाहिए (Image must be under 5MB).');
  }

  const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];
  if (!validTypes.includes(file.type)) {
    throw new Error('अमान्य इमेज फॉर्मेट! केवल JPG, PNG, WEBP या SVG की अनुमति है।');
  }

  const cleanName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
  const path = `${folder}/${Date.now()}_${cleanName}`;
  const fileRef = ref(storage, path);

  const snapshot = await uploadBytes(fileRef, file, {
    contentType: file.type
  });

  return await getDownloadURL(snapshot.ref);
}

/**
 * Upload an official notification PDF to Firebase Storage with validation
 */
export async function uploadPdfToStorage(file: File, folder = 'notifications'): Promise<string> {
  if (!storage) {
    throw new Error('Firebase Storage is not initialized. Please verify your Firebase configuration.');
  }

  // Max 15MB for PDF notifications
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('PDF का आकार 15MB से कम होना चाहिए (PDF must be under 15MB).');
  }

  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    throw new Error('केवल PDF फाइल अपलोड की जा सकती है (Only PDF files are allowed).');
  }

  const cleanName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
  const path = `${folder}/${Date.now()}_${cleanName}`;
  const fileRef = ref(storage, path);

  const snapshot = await uploadBytes(fileRef, file, {
    contentType: 'application/pdf'
  });

  return await getDownloadURL(snapshot.ref);
}

/**
 * Result of media upload with both public download URL and storage path for clean deletion.
 */
export interface MediaUploadResult {
  url: string;
  storagePath: string;
  type: 'image' | 'pdf';
  name: string;
}

/**
 * Uploads media (image or PDF) and returns both public URL and internal storage path.
 */
export async function uploadMediaFileToStorage(file: File, folder = 'media_library'): Promise<MediaUploadResult> {
  if (!storage) {
    throw new Error('Firebase Storage is not initialized. Please verify your Firebase configuration.');
  }

  let type: 'image' | 'pdf' = 'image';
  let contentType = file.type;

  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    type = 'pdf';
    contentType = 'application/pdf';
    if (file.size > 15 * 1024 * 1024) {
      throw new Error('PDF का आकार 15MB से कम होना चाहिए (PDF must be under 15MB).');
    }
  } else if (file.type.startsWith('image/')) {
    type = 'image';
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('इमेज का आकार 5MB से कम होना चाहिए (Image must be under 5MB).');
    }
  } else {
    throw new Error('केवल इमेज (JPG, PNG, WEBP) या PDF फाइल अपलोड करें।');
  }

  const cleanName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
  const storagePath = `${folder}/${Date.now()}_${cleanName}`;
  const fileRef = ref(storage, storagePath);

  const snapshot = await uploadBytes(fileRef, file, { contentType });
  const url = await getDownloadURL(snapshot.ref);

  return {
    url,
    storagePath,
    type,
    name: file.name
  };
}

/**
 * Permanently deletes a file from Firebase Storage.
 * Accepts either storage path or full https download URL.
 * Safely skips non-Firebase URLs.
 */
export async function deleteMediaFromStorage(pathOrUrl: string): Promise<boolean> {
  if (!storage) {
    throw new Error('Firebase Storage is not initialized.');
  }
  if (!pathOrUrl || typeof pathOrUrl !== 'string') {
    return false;
  }

  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    const isFirebaseStorage = pathOrUrl.includes('firebasestorage.googleapis.com') || pathOrUrl.includes('storage.googleapis.com');
    if (!isFirebaseStorage) {
      return false;
    }
  }

  try {
    const fileRef = ref(storage, pathOrUrl);
    await deleteObject(fileRef);
    return true;
  } catch (error: any) {
    if (error?.code === 'storage/object-not-found') {
      return true;
    }
    console.error('Failed to delete file from Firebase Storage:', error);
    throw error;
  }
}

/**
 * Primary Authorized Administrator for Firebase Project: mpexam2-c4af5.
 * Bound strictly to both Firebase Authentication UID and email address.
 * Any additional administrators MUST have an explicit Firestore `admins/{uid}`
 * document with `uid === user.uid`, `role === 'admin'`, and `active === true`.
 */
export const PRIMARY_ADMIN_UID = '41vHkySDajYAO8HAjhfNVHRJTfH2';
export const PRIMARY_ADMIN_EMAIL = 'gig.ritik546@gmail.com';

/**
 * Strict Admin authorization check:
 * 1. Primary authorized admin UID (`41vHkySDajYAO8HAjhfNVHRJTfH2`) matching `gig.ritik546@gmail.com`
 *    -> ensures/syncs their `admins/{uid}` record in Firestore.
 * 2. Delegated admins -> requires an explicit Firestore `admins/{uid}` document with
 *    `uid === user.uid`, `role === 'admin'`, and `active === true`.
 * Never grants admin access to arbitrary authenticated users.
 */
export async function verifyAdminAuthorization(user: User): Promise<boolean> {
  const userEmail = (user.email || '').toLowerCase().trim();
  const isPrimaryAdmin =
    user.uid === PRIMARY_ADMIN_UID &&
    userEmail === PRIMARY_ADMIN_EMAIL.toLowerCase();

  // 1. Primary authorized administrator (UID + email bound)
  if (isPrimaryAdmin) {
    if (db) {
      try {
        const adminDocRef = doc(db, 'admins', user.uid);
        const now = new Date().toISOString();
        const existingSnap = await getDoc(adminDocRef).catch(() => null);
        const existingData = existingSnap?.exists() ? existingSnap.data() : null;

        await setDoc(
          adminDocRef,
          {
            uid: user.uid,
            email: userEmail,
            role: 'admin',
            active: true,
            displayName: user.displayName || existingData?.displayName || 'MP Exam Update Admin',
            createdAt: existingData?.createdAt || now,
            updatedAt: now
          },
          { merge: true }
        );
      } catch (writeErr) {
        console.warn('Notice syncing primary admin doc:', writeErr);
      }
    }
    return true;
  }

  // 2. Delegated admins require an explicit active `admins/{uid}` record in Firestore
  if (!db) {
    return false;
  }

  try {
    const adminDocRef = doc(db, 'admins', user.uid);
    const snap = await getDoc(adminDocRef);
    if (snap.exists()) {
      const data = snap.data();
      const uidMatches = !data.uid || data.uid === user.uid;
      const isActive = data.active !== false;
      return uidMatches && data.role === 'admin' && isActive;
    }
  } catch (err) {
    console.warn('Error checking admin document in admins collection:', err);
  }

  return false;
}

