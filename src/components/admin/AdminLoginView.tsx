import React, { useState, useEffect, useCallback } from 'react';
import {
  Lock,
  ShieldCheck,
  AlertCircle,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  UserX,
  Mail,
  KeyRound,
  Eye,
  EyeOff
} from 'lucide-react';
import {
  auth,
  getStaffAuthorization,
  isFirebaseConfigured,
  missingFirebaseEnvVars,
  logOut,
  loginWithEmail,
  sendAdminPasswordReset
} from '../../services/firebase';
import { UserProfile, SiteSettings } from '../../types';

interface Props {
  settings: SiteSettings;
  onSuccess: (user: UserProfile) => void;
  onNavigateHome: () => void;
}

export const AdminLoginView: React.FC<Props> = ({ settings: _settings, onSuccess, onNavigateHome }) => {
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [hasUnauthorizedAttempt, setHasUnauthorizedAttempt] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  // Email & Password form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isEmailLoading, setIsEmailLoading] = useState(false);

  // Forgot password inline mode
  const [isResetMode, setIsResetMode] = useState(false);
  const [isResetLoading, setIsResetLoading] = useState(false);

  // Automatically enter dashboard if an authorized admin session is already active
  const checkActiveSession = useCallback(async () => {
    try {
      if (auth && auth.currentUser) {
        await auth.currentUser.reload().catch(() => {});
        const user = auth.currentUser;
        const staffAuth = await getStaffAuthorization(user);
        if (staffAuth.authorized) {
          setIsSuccess(true);
          onSuccess({
            uid: user.uid,
            email: user.email || '',
            displayName: staffAuth.displayName || user.displayName || 'Authorized Staff',
            role: staffAuth.role,
            isAdmin: staffAuth.role === 'owner' || staffAuth.role === 'admin'
          });
          return true;
        }
      }
    } catch {
      // Ignore silent session checks on initial mount
    }
    return false;
  }, [onSuccess]);

  useEffect(() => {
    document.title = 'Admin Login | MP Exam Update';
    let robots = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (!robots) {
      robots = document.createElement('meta');
      robots.name = 'robots';
      document.head.appendChild(robots);
    }
    robots.content = 'noindex, nofollow';
    checkActiveSession();
  }, [checkActiveSession]);

  // Handle Email / Password Login
  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isEmailLoading) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('कृपया एडमिन ईमेल (ID) और पासवर्ड दर्ज करें।');
      return;
    }

    setErrorMessage('');
    setInfoMessage('');
    setHasUnauthorizedAttempt(false);
    setIsSuccess(false);

    if (!isFirebaseConfigured) {
      setErrorMessage('Firebase कॉन्फ़िगरेशन अधूरा है। कृपया प्रोजेक्ट सेटिंग्स जांचें।');
      return;
    }

    setIsEmailLoading(true);

    try {
      const user = await loginWithEmail(trimmedEmail, password, rememberMe);
      await user.getIdToken(true).catch(() => {});
      const staffAuth = await getStaffAuthorization(user);

      if (!staffAuth.authorized) {
        await logOut();
        setHasUnauthorizedAttempt(true);
        setErrorMessage('यह खाता अधिकृत Admin/Editor सूची में सक्रिय नहीं है।');
        setIsEmailLoading(false);
        return;
      }

      setIsSuccess(true);
      onSuccess({
        uid: user.uid,
        email: user.email || '',
        displayName: staffAuth.displayName || user.displayName || 'Authorized Staff',
        role: staffAuth.role,
        isAdmin: staffAuth.role === 'owner' || staffAuth.role === 'admin'
      });
    } catch (err: any) {
      console.warn('Admin email login error:', err?.code || err?.message);
      const code = err?.code || '';
      if (
        code === 'auth/user-not-found' ||
        code === 'auth/wrong-password' ||
        code === 'auth/invalid-credential'
      ) {
        setErrorMessage('गलत ईमेल या पासवर्ड। कृपया पुनः जांचें।');
      } else if (code === 'auth/invalid-email') {
        setErrorMessage('कृपया सही ईमेल पता दर्ज करें।');
      } else if (code === 'auth/too-many-requests') {
        setErrorMessage('बहुत अधिक असफल लॉगिन प्रयास हुए हैं। कृपया कुछ समय बाद पुनः प्रयास करें।');
      } else if (code === 'auth/user-disabled') {
        setErrorMessage('यह एडमिन खाता निष्क्रिय कर दिया गया है।');
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMessage(
          'Firebase Console में Email/Password लॉगिन सक्षम नहीं है। कृपया Authentication → Sign-in method में Email/Password चालू करें।'
        );
      } else if (
        code === 'auth/network-request-failed' ||
        (err instanceof Error && err.message.toLowerCase().includes('network'))
      ) {
        setErrorMessage('नेटवर्क कनेक्शन विफल रहा। कृपया अपना इंटरनेट कनेक्शन जांचें।');
      } else {
        setErrorMessage(err?.message || 'लॉगिन विफल रहा। कृपया पुनः प्रयास करें।');
      }
    } finally {
      setIsEmailLoading(false);
    }
  };

  // Handle Password Reset Request
  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isResetLoading) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage('कृपया पासवर्ड रीसेट लिंक पाने के लिए अपना एडमिन ईमेल दर्ज करें।');
      return;
    }

    setErrorMessage('');
    setInfoMessage('');
    setHasUnauthorizedAttempt(false);
    setIsResetLoading(true);

    try {
      await sendAdminPasswordReset(trimmedEmail);
      setInfoMessage(
        'यदि यह ईमेल पंजीकृत है, तो पासवर्ड रीसेट लिंक आपके इनबॉक्स में भेज दिया गया है। कृपया अपना ईमेल जांचें।'
      );
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/invalid-email') {
        setErrorMessage('कृपया सही ईमेल पता दर्ज करें।');
      } else if (code === 'auth/too-many-requests') {
        setErrorMessage('कृपया कुछ मिनट बाद पुनः प्रयास करें।');
      } else if (code === 'auth/network-request-failed') {
        setErrorMessage('नेटवर्क कनेक्शन विफल रहा। कृपया अपना इंटरनेट कनेक्शन जांचें।');
      } else {
        setErrorMessage(err?.message || 'पासवर्ड रीसेट लिंक भेजने में समस्या आई। कृपया पुनः प्रयास करें।');
      }
    } finally {
      setIsResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-slate-950 text-slate-100 relative selection:bg-blue-600 selection:text-white">
      {/* Background ambient lighting */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[540px] h-[340px] bg-blue-600/10 blur-[130px] rounded-full" />
        <div className="absolute -bottom-32 left-1/2 -translate-x-1/2 w-[480px] h-[300px] bg-indigo-600/10 blur-[130px] rounded-full" />
      </div>

      <div className="w-full max-w-[440px] relative z-10">
        {/* Navigation back to main site */}
        <div className="mb-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/30 rounded-lg px-2 py-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>होमपेज पर वापस जाएं (Back to Website)</span>
          </button>

          <span className="text-[11px] font-mono text-slate-500">CMS v2.4</span>
        </div>

        {/* Main Card */}
        <div className="bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-2xl shadow-2xl shadow-black/80 ring-1 ring-white/5 p-6 sm:p-8">
          {/* Brand Header */}
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-amber-500 text-white shadow-xl shadow-blue-950/60 mb-3.5 ring-1 ring-white/20">
              <div className="relative flex items-center justify-center">
                <ShieldCheck className="w-7 h-7 text-white drop-shadow" />
                <span className="absolute -bottom-2 -right-2 px-1 py-0.2 bg-slate-950 text-amber-400 text-[9px] font-black rounded border border-amber-500/30 uppercase tracking-tighter">
                  MP
                </span>
              </div>
            </div>

            <h1 className="text-2xl font-bold text-white tracking-tight">
              MP Exam Update
            </h1>
            <p className="text-sm font-medium text-slate-400 mt-1">
              CMS Admin Panel
            </p>
            <div className="mt-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-800/90 text-amber-400 border border-slate-700/80">
                <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                <span>सुरक्षित प्रशासन पोर्टल</span>
              </span>
            </div>
          </div>

          {/* Missing Firebase Config Notice */}
          {!isFirebaseConfigured && (
            <div
              className="mb-6 bg-amber-950/40 border border-amber-500/30 rounded-xl p-3.5 text-xs text-amber-200 flex gap-2.5 items-start"
              role="alert"
            >
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <p className="font-semibold text-amber-300">Firebase Configuration Notice</p>
                <p className="mt-0.5 text-amber-200/90 text-[11px]">
                  Missing environment variables: {missingFirebaseEnvVars.join(', ')}. Please verify your Firebase project configuration.
                </p>
              </div>
            </div>
          )}

          {/* Unauthorized Attempt Alert */}
          {hasUnauthorizedAttempt && (
            <div
              className="mb-6 bg-red-950/50 border border-red-500/40 text-red-200 text-xs sm:text-sm p-4 rounded-xl shadow-sm space-y-2"
              role="alert"
            >
              <div className="flex items-start gap-2.5">
                <UserX className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">
                  <p className="font-semibold text-red-300">अनधिकृत खाता (Unauthorized Account)</p>
                  <p className="mt-1 text-xs text-red-200/90">
                    यह ईमेल और पासवर्ड प्रमाणित हुआ, लेकिन इस खाते को Admin Panel की अनुमति नहीं है। कृपया Firestore के <code className="px-1 py-0.5 rounded bg-red-950 text-red-100">admins</code> कलेक्शन में अपना UID सत्यापित करें।
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Generic Error Banner */}
          {errorMessage && !hasUnauthorizedAttempt && (
            <div
              className="mb-6 bg-red-950/50 border border-red-500/40 text-red-200 text-xs sm:text-sm p-4 rounded-xl shadow-sm"
              role="alert"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div className="flex-1 font-medium leading-relaxed">
                  {errorMessage}
                </div>
              </div>
            </div>
          )}

          {/* Info Banner (e.g. Password Reset Sent) */}
          {infoMessage && (
            <div
              className="mb-6 bg-blue-950/50 border border-blue-500/40 text-blue-100 text-xs sm:text-sm p-4 rounded-xl flex items-start gap-2.5 shadow-sm"
              role="status"
            >
              <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium leading-relaxed">
                {infoMessage}
              </div>
            </div>
          )}

          {/* Success Banner */}
          {isSuccess && (
            <div
              className="mb-6 bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 text-xs sm:text-sm p-3.5 rounded-xl flex items-start gap-2.5 shadow-sm"
              role="status"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="flex-1 font-medium leading-relaxed">
                प्रमाणीकरण सफल! एडमिन पैनल में प्रवेश हो रहा है...
              </div>
            </div>
          )}

          {/* EMAIL / PASSWORD LOGIN OR RESET FORM */}
          {!isResetMode ? (
            <form onSubmit={handleEmailSignIn} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  एडमिन ईमेल / आईडी (Admin Email ID)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@mpexamupdates.in"
                    required
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  पासवर्ड (Password)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    className="w-full pl-9 pr-10 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs text-slate-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-slate-700 bg-slate-950 text-blue-600 focus:ring-blue-500/40"
                  />
                  <span>लॉगिन याद रखें (Remember me)</span>
                </label>

                <button
                  type="button"
                  onClick={() => {
                    setIsResetMode(true);
                    setErrorMessage('');
                    setInfoMessage('');
                    setHasUnauthorizedAttempt(false);
                  }}
                  className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors cursor-pointer"
                >
                  पासवर्ड भूल गए?
                </button>
              </div>

              <button
                type="submit"
                disabled={isEmailLoading}
                className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm shadow-lg shadow-blue-900/40 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isEmailLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>लॉगिन हो रहा है...</span>
                  </>
                ) : (
                  <span>लॉगिन करें (Sign In)</span>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handlePasswordReset} className="space-y-4">
              <div className="text-xs text-slate-400 leading-relaxed">
                अपना पंजीकृत एडमिन ईमेल दर्ज करें। पासवर्ड रीसेट करने का लिंक आपके ईमेल पर भेजा जाएगा।
              </div>

              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  एडमिन ईमेल / आईडी (Admin Email ID)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@mpexamupdates.in"
                    required
                    className="w-full pl-9 pr-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isResetLoading}
                className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm shadow-lg shadow-blue-900/40 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isResetLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>लिंक भेजा जा रहा है...</span>
                  </>
                ) : (
                  <span>रीसेट लिंक भेजें (Send Reset Link)</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsResetMode(false);
                  setErrorMessage('');
                  setInfoMessage('');
                }}
                className="w-full py-2 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                ← लॉगिन पर वापस जाएं (Back to Sign In)
              </button>
            </form>
          )}

          {/* Security details footer */}
          <div className="mt-7 pt-5 border-t border-slate-800/80 text-center">
            <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
              <span>Firebase Cloud Authentication & Role-Based Access Control</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

