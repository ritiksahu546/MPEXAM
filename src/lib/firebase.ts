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

export const SAFE_RASTER_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;

/**
 * Upload an image file to Firebase Storage with strict size and safe raster MIME validation
 * (blocks image/svg+xml to prevent stored XSS).
 */
export async function uploadImageToStorage(file: File, folder = 'posts'): Promise<string> {
  if (!storage) {
    throw new Error('Firebase Storage is not initialized. Please verify your Firebase configuration.');
  }

  // Max 5MB for images
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('इमेज का आकार 5MB से कम होना चाहिए (Image must be under 5MB).');
  }

  if (!SAFE_RASTER_IMAGE_TYPES.includes(file.type as (typeof SAFE_RASTER_IMAGE_TYPES)[number])) {
    throw new Error('अमान्य इमेज फॉर्मेट! सुरक्षा के कारण केवल JPG, PNG, WEBP या GIF की अनुमति है (SVG अवरुद्ध है)।');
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
 * Uploads media (safe raster image or PDF) and returns both public URL and internal storage path.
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
  } else if (SAFE_RASTER_IMAGE_TYPES.includes(file.type as (typeof SAFE_RASTER_IMAGE_TYPES)[number])) {
    type = 'image';
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('इमेज का आकार 5MB से कम होना चाहिए (Image must be under 5MB).');
    }
  } else {
    throw new Error('केवल सुरक्षित इमेज (JPG, PNG, WEBP, GIF) या PDF फाइल अपलोड करें (SVG अवरुद्ध है)।');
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
 * Primary Authorized Owner for Firebase Project: mpexam2-c4af5.
 * Revocable: if `admins/{PRIMARY_ADMIN_UID}` exists with `active: false`, access is denied.
 * All delegated staff MUST have an explicit Firestore `admins/{uid}` document with
 * `uid === user.uid`, `role in ['owner', 'admin', 'editor']`, and `active === true`.
 */
export const PRIMARY_ADMIN_UID = '41vHkySDajYAO8HAjhfNVHRJTfH2';
export const PRIMARY_ADMIN_EMAIL = 'gig.ritik546@gmail.com';

export interface StaffAuthorizationResult {
  authorized: boolean;
  role: 'owner' | 'admin' | 'editor' | 'user';
  active: boolean;
  displayName: string;
}

/**
 * Resolves exact RBAC role (`owner` | `admin` | `editor`) and active status from Firestore `admins/{uid}`.
 * Enforces explicit `active === true` (missing `active` is rejected for non-bootstrap records)
 * and respects revocation even for the primary owner UID.
 */
export async function getStaffAuthorization(user: User): Promise<StaffAuthorizationResult> {
  const userEmail = (user.email || '').toLowerCase().trim();
  const isPrimaryOwnerIdentity =
    user.uid === PRIMARY_ADMIN_UID &&
    userEmail === PRIMARY_ADMIN_EMAIL.toLowerCase();

  if (!db) {
    return {
      authorized: isPrimaryOwnerIdentity,
      role: isPrimaryOwnerIdentity ? 'owner' : 'user',
      active: isPrimaryOwnerIdentity,
      displayName: user.displayName || 'Authorized Owner'
    };
  }

  try {
    const adminDocRef = doc(db, 'admins', user.uid);
    const snap = await getDoc(adminDocRef);

    if (snap.exists()) {
      const data = snap.data();
      const uidMatches = data.uid === user.uid;
      const isExplicitlyActive = data.active === true;
      const rawRole = data.role;

      if (!uidMatches || !isExplicitlyActive) {
        return {
          authorized: false,
          role: 'user',
          active: false,
          displayName: user.displayName || ''
        };
      }

      if (rawRole === 'owner' || (isPrimaryOwnerIdentity && rawRole === 'admin')) {
        return {
          authorized: true,
          role: 'owner',
          active: true,
          displayName: data.displayName || user.displayName || 'Portal Owner'
        };
      }

      if (rawRole === 'admin' || rawRole === 'editor') {
        return {
          authorized: true,
          role: rawRole,
          active: true,
          displayName: data.displayName || user.displayName || (rawRole === 'editor' ? 'Content Editor' : 'Portal Admin')
        };
      }

      return {
        authorized: false,
        role: 'user',
        active: false,
        displayName: user.displayName || ''
      };
    }

    // Bootstrap primary owner record only if admins/{PRIMARY_ADMIN_UID} does not exist yet
    if (isPrimaryOwnerIdentity) {
      const now = new Date().toISOString();
      try {
        await setDoc(
          adminDocRef,
          {
            uid: user.uid,
            email: userEmail,
            role: 'owner',
            active: true,
            displayName: user.displayName || 'MP Exam Update Owner',
            createdAt: now,
            updatedAt: now
          },
          { merge: true }
        );
      } catch (writeErr) {
        console.warn('Notice bootstrapping owner doc:', writeErr);
      }
      return {
        authorized: true,
        role: 'owner',
        active: true,
        displayName: user.displayName || 'MP Exam Update Owner'
      };
    }
  } catch (err) {
    console.warn('Error checking staff document in admins collection:', err);
  }

  return {
    authorized: false,
    role: 'user',
    active: false,
    displayName: user.displayName || ''
  };
}

/**
 * Backward-compatible boolean helper that returns true for any active staff role (`owner` | `admin` | `editor`).
 */
export async function verifyAdminAuthorization(user: User): Promise<boolean> {
  const result = await getStaffAuthorization(user);
  return result.authorized;
}

