import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { ArrowRight, CheckCircle2, Lock, Mail, ShieldCheck, User as UserIcon } from 'lucide-react';
import { toast } from 'sonner';
import { auth, googleProvider } from '../../lib/firebase';
import { DriveLogo } from '../layout/DriveLogo';

type AuthMode = 'login' | 'signup' | 'forgot';

interface AuthPageProps {
  initialMode?: AuthMode;
  onModeChange?: (mode: AuthMode) => void;
}

export function AuthPage({ initialMode = 'login', onModeChange }: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg(null);
    setResetSent(false);
    onModeChange?.(next);
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
      toast.success('Signed in to CloudDrive.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign-in was cancelled or failed.';
      if (!message.includes('popup-closed-by-user')) {
        setErrorMsg(message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      if (mode === 'forgot') {
        await sendPasswordResetEmail(auth, email.trim());
        setResetSent(true);
        toast.success('Password reset email sent.');
      } else if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
        await sendEmailVerification(cred.user).catch(() => {});
        toast.success('Account created! Please verify your email address.');
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        toast.success('Welcome back to CloudDrive.');
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Email/Password sign-in is not yet enabled in Firebase Console. Use "Continue with Google" above, or enable Email/Password under Authentication → Sign-in method.'
        );
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        setErrorMsg('Incorrect email or password.');
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg('An account with this email already exists.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 bg-[#F8FAFD] dark:bg-[#131314] lg:grid-cols-12">
      {/* Left editorial showcase */}
      <div className="relative hidden overflow-hidden lg:col-span-6 lg:flex lg:flex-col lg:justify-between xl:col-span-7">
        {!imageError ? (
          <img
            src="/src/assets/images/drive_auth_workspace_1798614372203.jpg"
            alt="Bright minimalist studio workspace"
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0B57D0] via-[#1A73E8] to-[#004A77]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1628]/85 via-[#0B1628]/40 to-[#0B1628]/25" />

        <div className="relative z-10 flex items-center p-10">
          <DriveLogo className="[&_span]:text-white" />
        </div>

        <div className="relative z-10 max-w-xl p-10 pb-14 text-white">
          <h1
            className="font-display text-4xl font-semibold leading-tight tracking-tight xl:text-[44px]"
            style={{ textWrap: 'balance' }}
          >
            All your files, neatly organized and securely shared.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-white/85">
            Upload documents, preview media instantly, manage granular viewer or editor permissions,
            and monitor storage usage in one fast, distraction-free workspace.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-6 text-sm text-white/80">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#A8C7FA]" />
              Short-lived signed file links
            </span>
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#A8C7FA]" />
              Real-time folder organization
            </span>
          </div>
        </div>
      </div>

      {/* Right auth card */}
      <div className="flex flex-col items-center justify-center p-6 sm:p-10 lg:col-span-6 xl:col-span-5">
        <div className="w-full max-w-[420px]">
          <div className="mb-8 lg:hidden">
            <DriveLogo />
          </div>

          <div className="rounded-3xl border border-[#E0E3E7] bg-white p-8 shadow-sm dark:border-[#3C4043] dark:bg-[#1E1F20]">
            <h2 className="font-display text-2xl font-semibold text-[#1F1F1F] dark:text-[#E3E3E3]">
              {mode === 'login'
                ? 'Sign in to CloudDrive'
                : mode === 'signup'
                  ? 'Create your account'
                  : 'Reset your password'}
            </h2>
            <p className="mt-1.5 text-sm text-[#5F6368] dark:text-[#A8ACB3]">
              {mode === 'login'
                ? 'Access your personal files and shared workspaces.'
                : mode === 'signup'
                  ? 'Get 15 GB of organized cloud storage.'
                  : 'Enter your email to receive a reset link.'}
            </p>

            {/* Primary Google OAuth button */}
            {mode !== 'forgot' && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="mt-6 flex w-full items-center justify-center gap-3 rounded-full border border-[#DADCE0] bg-white px-5 py-3 text-sm font-medium text-[#1F1F1F] transition-colors hover:bg-[#F8FAFD] disabled:opacity-60 dark:border-[#4A4D51] dark:bg-[#282A2C] dark:text-[#E3E3E3] dark:hover:bg-[#323437]"
                >
                  <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  {loading ? 'Signing in…' : 'Continue with Google'}
                </button>

                <div className="my-5 flex items-center gap-3 text-xs text-[#5F6368] dark:text-[#9AA0A6]">
                  <span className="h-px flex-1 bg-[#E0E3E7] dark:bg-[#3C4043]" />
                  <span>or with email</span>
                  <span className="h-px flex-1 bg-[#E0E3E7] dark:bg-[#3C4043]" />
                </div>
              </>
            )}

            {errorMsg && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            {resetSent && (
              <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                Check your inbox for a password reset link.
              </div>
            )}

            <form onSubmit={handleEmailSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[#444746] dark:text-[#C4C7C5]">
                    Full name
                  </span>
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5F6368]" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Jordan Rivera"
                      className="w-full rounded-xl border border-[#DADCE0] bg-white py-2.5 pr-3.5 pl-10 text-sm text-[#1F1F1F] outline-none transition-colors focus:border-[#0B57D0] focus:ring-2 focus:ring-[#0B57D0]/15 dark:border-[#4A4D51] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#A8C7FA]"
                    />
                  </div>
                </label>
              )}

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#444746] dark:text-[#C4C7C5]">
                  Email address
                </span>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5F6368]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full rounded-xl border border-[#DADCE0] bg-white py-2.5 pr-3.5 pl-10 text-sm text-[#1F1F1F] outline-none transition-colors focus:border-[#0B57D0] focus:ring-2 focus:ring-[#0B57D0]/15 dark:border-[#4A4D51] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#A8C7FA]"
                  />
                </div>
              </label>

              {mode !== 'forgot' && (
                <label className="block">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-xs font-medium text-[#444746] dark:text-[#C4C7C5]">
                      Password
                    </span>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-xs font-medium text-[#0B57D0] hover:underline dark:text-[#A8C7FA]"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5F6368]" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full rounded-xl border border-[#DADCE0] bg-white py-2.5 pr-3.5 pl-10 text-sm text-[#1F1F1F] outline-none transition-colors focus:border-[#0B57D0] focus:ring-2 focus:ring-[#0B57D0]/15 dark:border-[#4A4D51] dark:bg-[#131314] dark:text-[#E3E3E3] dark:focus:border-[#A8C7FA]"
                    />
                  </div>
                </label>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#0B57D0] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0842A0] disabled:opacity-60"
              >
                {mode === 'login'
                  ? 'Sign in'
                  : mode === 'signup'
                    ? 'Create account'
                    : 'Send reset link'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-5 text-center text-xs text-[#5F6368] dark:text-[#A8ACB3]">
              {mode === 'login' ? (
                <>
                  New to CloudDrive?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="font-medium text-[#0B57D0] hover:underline dark:text-[#A8C7FA]"
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-medium text-[#0B57D0] hover:underline dark:text-[#A8C7FA]"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
