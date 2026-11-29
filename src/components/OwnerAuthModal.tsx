import React, { useState } from 'react';
import {
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { Lock, X, ShieldCheck, AlertCircle, Loader2, Mail } from 'lucide-react';
import {
  auth,
  classifyFirebaseError,
  isFirebaseConfigured,
} from '../lib/firebase';
import { verifyOwnerAccess } from '../lib/firebasePortfolio';

interface OwnerAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: () => void;
}

export const OwnerAuthModal: React.FC<OwnerAuthModalProps> = ({
  isOpen,
  onClose,
  onAuthenticated,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const finalizeOwnerCheck = async () => {
    if (!auth?.currentUser) {
      setError('Authentication did not complete. Please try again.');
      return;
    }
    const verdict = await verifyOwnerAccess(auth.currentUser);
    if (!verdict.isOwner) {
      await signOut(auth).catch(() => {});
      setError(
        verdict.reason ||
          'This account is not authorized as the portfolio owner.'
      );
      return;
    }
    setEmail('');
    setPassword('');
    setError(null);
    onAuthenticated();
  };

  const handleGoogleSignIn = async () => {
    if (!auth || !isFirebaseConfigured) {
      setError('Firebase Authentication is not configured for this build.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
      await finalizeOwnerCheck();
    } catch (err) {
      setError(classifyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || !isFirebaseConfigured) {
      setError('Firebase Authentication is not configured for this build.');
      return;
    }
    if (!email.trim() || !password) {
      setError('Enter your owner email and password.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      await finalizeOwnerCheck();
    } catch (err) {
      setError(classifyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm p-4 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-auth-title"
      onClick={() => !loading && onClose()}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[#D7E2EA]/25 bg-[#121212] text-[#D7E2EA] p-6 sm:p-7 flex flex-col gap-5 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl border border-[#BBCCD7]/30 bg-[#0C0C0C] flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4 text-[#BBCCD7]" />
            </div>
            <div>
              <h2
                id="owner-auth-title"
                className="text-base font-bold uppercase tracking-tight text-white"
              >
                Owner Sign-In
              </h2>
              <p className="text-[11px] uppercase tracking-wider text-[#D7E2EA]/55">
                Firebase Authentication · Single Owner
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            aria-label="Close owner sign-in dialog"
            className="p-1.5 rounded-full border border-[#D7E2EA]/20 hover:border-[#D7E2EA]/50 cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl border border-[#D7E2EA]/12 bg-[#0C0C0C] px-4 py-3 text-xs text-[#D7E2EA]/75 leading-relaxed flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#BBCCD7] shrink-0 mt-0.5" />
          <span>
            Verified by <strong className="text-white">Firebase Authentication</strong>{' '}
            and enforced by server-side Firestore &amp; Storage security rules.
            Public registration is disabled.
          </span>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-400/40 bg-red-950/35 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          disabled={loading || !isFirebaseConfigured}
          onClick={handleGoogleSignIn}
          className="w-full py-2.5 px-4 rounded-full bg-white text-[#0C0C0C] text-xs font-semibold uppercase tracking-widest hover:bg-[#EDF2F7] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.57.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
              />
              <path
                fill="#EA4335"
                d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"
              />
            </svg>
          )}
          <span>Sign in with Google (Owner)</span>
        </button>

        <div className="flex items-center gap-3 text-[10px] uppercase tracking-widest text-[#D7E2EA]/40">
          <span className="h-px flex-1 bg-[#D7E2EA]/15" />
          <span>or owner email &amp; password</span>
          <span className="h-px flex-1 bg-[#D7E2EA]/15" />
        </div>

        <form onSubmit={handleEmailSignIn} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
            <span>Owner Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="owner@yourdomain.com"
              className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-3.5 py-2.5 text-sm text-[#D7E2EA] focus:outline-none focus:border-[#D7E2EA]"
            />
          </label>

          <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-[#D7E2EA]/70">
            <span>Owner Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Firebase account password"
              className="rounded-xl border border-[#D7E2EA]/20 bg-[#0C0C0C] px-3.5 py-2.5 text-sm text-[#D7E2EA] focus:outline-none focus:border-[#D7E2EA]"
            />
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={loading}
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-[#D7E2EA]/25 text-xs uppercase tracking-wider cursor-pointer disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !isFirebaseConfigured}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-medium uppercase tracking-widest text-white cursor-pointer disabled:opacity-50"
              style={{
                background:
                  'linear-gradient(123deg, #18011F 7%, #B600A8 37%, #7621B0 72%, #BE4C00 100%)',
                outline: '1.5px solid white',
                outlineOffset: '-2px',
              }}
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Mail className="w-3.5 h-3.5" />
              )}
              <span>Sign In</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
