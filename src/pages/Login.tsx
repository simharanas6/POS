import { useState, type FormEvent } from 'react';
import { Lock, Mail, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { isSupabaseMock, supabase } from '@/lib/supabase';

function friendlyError(message: string): string {
  if (/invalid login credentials/i.test(message)) {
    return 'Wrong email/user ID or password. Check for typos — the password is case-sensitive.';
  }
  if (/email not confirmed/i.test(message)) {
    return 'This account has not been confirmed yet. Contact the super administrator.';
  }
  if (/Failed to fetch|NetworkError|Load failed/i.test(message)) {
    return 'Could not reach the server. Check your internet connection and try again.';
  }
  return message;
}

export default function Login() {
  const { signIn, signInFallback } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      let identifier = email.trim();
      if (!identifier.includes('@')) {
        const { data: resolved, error: lookupErr } = await supabase.rpc('lookup_login', { identifier });
        if (lookupErr) {
          setError(`Connection problem: ${lookupErr.message}`);
          setBusy(false);
          return;
        }
        if (resolved) {
          identifier = resolved;
        } else {
          setError('No active staff account matches that user ID or email.');
          setBusy(false);
          return;
        }
      }
      const { error: err } = await signIn(identifier, password);
      if (err) {
        // Try the server-side fallback path before giving up.
        const fb = await signInFallback(identifier, password);
        if (fb.error) setError(friendlyError(fb.error));
      }
    } catch (e2) {
      setError(friendlyError(e2 instanceof Error ? e2.message : 'Unexpected error.'));
    } finally {
      setBusy(false);
    }
  };

  const handleMasterLogin = async () => {
    setBusy(true);
    setError(null);
    const { error: err } = await signIn('simharana@kkfood.in', 'password123');
    if (err) setError(friendlyError(err));
    setBusy(false);
  };

  return (
    <div className="min-h-screen bg-cream flex flex-col md:flex-row">
      <div className="md:w-1/2 bg-brand text-white flex flex-col justify-center px-8 py-14 md:px-16 relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-gold/20 blur-2xl" />
        <div className="absolute bottom-10 -left-20 w-64 h-64 rounded-full bg-black/10 blur-xl" />
        <div className="relative max-w-md">
          <img
            src="/assets/aistudio/KK_Web_Logo_3d7ef3fe.png"
            alt="Kashyap's Kairuchi"
            className="w-24 h-24 rounded-2xl object-contain bg-cream p-1 mb-6 shadow-lift"
          />
          <h1 className="font-display text-4xl md:text-5xl font-bold leading-tight">
            Kashyap's Kairuchi
          </h1>
          <p className="mt-2 text-gold font-semibold tracking-widest text-xs uppercase">
            KK Food Commerce · Point of Sale
          </p>
          <p className="mt-6 text-white/80 leading-relaxed text-[15px]">
            Home-made ground spices, blended with care. Manage your shop floor sales,
            online orders, inventory and your team — all from one place.
          </p>
          <div className="mt-10 grid grid-cols-2 gap-4 text-sm">
            {['Counter billing', 'Online order tracking', 'Pre-order book', 'Staff & licences'].map((f) => (
              <div key={f} className="flex items-center gap-2 text-white/90">
                <span className="w-1.5 h-1.5 rounded-full bg-gold" />
                {f}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="md:w-1/2 flex items-center justify-center px-6 py-14">
        <div className="w-full max-w-sm">
          <div className="md:hidden flex items-center gap-3 mb-8">
            <img
              src="/assets/aistudio/KK_Web_Logo_3d7ef3fe.png"
              alt="Kashyap's Kairuchi"
              className="w-12 h-12 rounded-xl object-contain bg-cream border border-gold-pale p-0.5 shrink-0"
            />
            <div>
              <p className="font-display font-bold text-brand text-lg leading-none">Kashyap's Kairuchi</p>
              <p className="text-ink-faint text-xs mt-0.5">Staff sign in</p>
            </div>
          </div>

          <h2 className="font-display text-2xl font-bold text-ink">Welcome back</h2>
          <p className="text-ink-soft text-sm mt-1 mb-7">Sign in with your staff account to continue.</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label" htmlFor="email">Email or user ID</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  type="text"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="simharana or you@kkfood.in"
                  className="input pl-9"
                />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your password"
                  className="input pl-9 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-faint hover:text-ink"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg bg-brand-pale/60 border border-brand-pale px-3 py-2.5 text-sm text-brand">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" disabled={busy} className="btn-primary w-full py-3 text-[15px]">
              {busy ? 'Signing in…' : 'Sign in'}
            </button>

            {isSupabaseMock && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleMasterLogin()}
                className="btn-secondary w-full py-2.5 text-sm"
              >
                Master Login (Super Admin)
              </button>
            )}
          </form>

          <p className="text-xs text-ink-faint mt-8 text-center leading-relaxed">
            Sign in with your user ID (e.g. simharana) or email.<br />
            Accounts are created by the super administrator.
            {isSupabaseMock && (
              <>
                <br />
                <span className="text-ink-soft font-medium">
                  Demo credentials: simharana / password123
                </span>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
