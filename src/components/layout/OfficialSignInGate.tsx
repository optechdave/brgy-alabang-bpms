import React, { useEffect, useState } from 'react';
import { Lock, Mail, LogIn, Loader2, Eye, EyeOff, Building2, ShieldCheck, User } from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';

interface OfficialSignInGateProps {
  lockedByInactivity?: boolean;
}

export const OfficialSignInGate: React.FC<OfficialSignInGateProps> = ({
  lockedByInactivity = false,
}) => {
  const {
    hasTenantProfile,
    currentTenant,
    signInWithEmail,
    needsInitialAdminSetup,
    bootstrapInitialAdmin,
  } = useBPMS();

  const [mode, setMode] = useState<'signin' | 'setup'>(needsInitialAdminSetup ? 'setup' : 'signin');
  const [adminNameInput, setAdminNameInput] = useState(currentTenant.captainName || '');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setMode(needsInitialAdminSetup ? 'setup' : 'signin');
  }, [needsInitialAdminSetup]);

  useEffect(() => {
    if (!adminNameInput && currentTenant.captainName) {
      setAdminNameInput(currentTenant.captainName);
    }
  }, [currentTenant.captainName, adminNameInput]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (mode === 'setup') {
      if (passwordInput.length < 8) {
        setAuthError('Password must be at least 8 characters long.');
        return;
      }
      if (passwordInput !== confirmPasswordInput) {
        setAuthError('Passwords do not match. Please re-enter to confirm.');
        return;
      }
      setIsSubmitting(true);
      try {
        const result = await bootstrapInitialAdmin({
          name: adminNameInput,
          email: emailInput,
          password: passwordInput,
        });
        if (result.error) {
          setAuthError(result.error);
        } else {
          setEmailInput('');
          setPasswordInput('');
          setConfirmPasswordInput('');
        }
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await signInWithEmail(emailInput, passwordInput);
      if (result.error) {
        setAuthError(result.error);
      } else {
        setEmailInput('');
        setPasswordInput('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const barangayName =
    hasTenantProfile && currentTenant.name
      ? currentTenant.name
      : 'Barangay Portal';

  const locationLine = [currentTenant.municipalityOrCity, currentTenant.province]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="relative isolate min-h-screen bg-[#F4F7FB] bg-[radial-gradient(ellipse_at_top,_rgba(35,59,99,0.09),_transparent_62%)] flex items-center justify-center p-4 sm:p-6 lg:p-8 antialiased selection:bg-blue-100 selection:text-blue-900">
      {currentTenant.logoUrl && (
        <div
          aria-hidden="true"
          className="fixed inset-0 -z-10 pointer-events-none select-none flex items-center justify-center overflow-hidden no-print"
        >
          <img
            src={currentTenant.logoUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="w-[340px] h-[340px] sm:w-[500px] sm:h-[500px] lg:w-[600px] lg:h-[600px] object-contain opacity-[0.07]"
          />
        </div>
      )}
      <div className="w-full max-w-md sm:max-w-lg bg-white/92 backdrop-blur-[2px] rounded-2xl border border-slate-200/90 shadow-xl overflow-hidden">
        {/* Prominent Civic Seal, Barangay Name & Location */}
        <div className="px-6 sm:px-8 pt-8 sm:pt-10 pb-6 sm:pb-7 bg-gradient-to-b from-[#E8F1FC] via-[#F5F9FF] to-white border-b border-slate-100 text-center">
          <div className="w-[134px] h-[134px] sm:w-[174px] sm:h-[174px] mx-auto rounded-full bg-white border-2 border-[#C7DCF8] ring-4 ring-white/90 shadow-md p-2 flex items-center justify-center overflow-hidden">
            {currentTenant.logoUrl ? (
              <img
                src={currentTenant.logoUrl}
                alt={`${barangayName} Official Seal`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            ) : (
              <Building2 className="w-16 h-16 sm:w-20 sm:h-20 text-[#233B63]" />
            )}
          </div>

          <h1 className="mt-5 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1B3156] leading-tight text-balance">
            {barangayName}
          </h1>

          {locationLine && (
            <p className="mt-1.5 text-sm sm:text-base font-semibold text-[#3B5170] tracking-tight">
              {locationLine}
            </p>
          )}

          <p className="mt-1 text-xs font-medium text-slate-500">
            Official Barangay Management Portal
          </p>
        </div>

        {/* Official Sign-In or First-Run Admin Setup Form */}
        <form onSubmit={handleSubmit} className="px-6 sm:px-8 pt-5 pb-7 space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-sm font-bold text-[#233B63]">
              {mode === 'setup' ? 'First-Time Administrator Setup' : 'Official Sign In'}
            </h2>
            {mode === 'setup' && (
              <p className="text-xs text-slate-500 leading-relaxed">
                No administrator credentials are configured yet. Create the initial Punong Barangay login to secure this portal.
              </p>
            )}
          </div>

          {lockedByInactivity && mode === 'signin' && !authError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs font-medium text-amber-900 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
              <span>Session locked due to inactivity. Please sign in to continue.</span>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 leading-relaxed"
            >
              {authError}
            </div>
          )}

          {mode === 'setup' && (
            <div>
              <label
                htmlFor="official-setup-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Punong Barangay / Administrator Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  id="official-setup-name"
                  type="text"
                  required
                  autoFocus
                  value={adminNameInput}
                  onChange={(e) => setAdminNameInput(e.target.value)}
                  placeholder="Hon. Juan Dela Cruz"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 text-slate-800"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="official-signin-email"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Official Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
              <input
                id="official-signin-email"
                type="email"
                required
                autoFocus={mode === 'signin'}
                autoComplete="username"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="official@barangay.gov.ph"
                className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 text-slate-800"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="official-signin-password"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {mode === 'setup' ? 'Create Password (min. 8 characters)' : 'Password'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
              <input
                id="official-signin-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={mode === 'setup' ? 8 : undefined}
                autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder={mode === 'setup' ? 'Minimum 8 characters' : 'Enter your password'}
                className="w-full pl-9 pr-10 py-2.5 text-sm bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 text-slate-800"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-2 p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mode === 'setup' && (
            <div>
              <label
                htmlFor="official-setup-confirm-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  id="official-setup-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#F4F7FB] border border-slate-200 rounded-xl focus:bg-white focus:outline-blue-500 text-slate-800"
                />
              </div>
            </div>
          )}

          <div className="pt-1 space-y-2.5">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] py-2.5 px-4 bg-[#233B63] hover:bg-[#1a2d4c] disabled:opacity-50 text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer whitespace-nowrap"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{mode === 'setup' ? 'Configuring Administrator...' : 'Signing In...'}</span>
                </>
              ) : mode === 'setup' ? (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Create Admin Account &amp; Sign In</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>Sign In</span>
                </>
              )}
            </button>

            {needsInitialAdminSetup && (
              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setMode((prev) => (prev === 'setup' ? 'signin' : 'setup'));
                }}
                className="w-full text-center text-xs font-medium text-slate-500 hover:text-[#233B63] transition-colors cursor-pointer py-1"
              >
                {mode === 'setup'
                  ? 'Already have an account? Switch to Sign In'
                  : 'First-time setup? Create initial administrator account'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
