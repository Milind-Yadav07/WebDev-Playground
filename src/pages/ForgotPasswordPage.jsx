import React, { useState, useEffect } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
    FaSpinner,
    FaEye,
    FaEyeSlash,
    FaCheckCircle,
    FaExclamationCircle
} from 'react-icons/fa';
import AuthLayout from './AuthLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { BASE_URL } from '../api/config';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_REGEX = /^\d{6}$/;
const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_BYTES = 72;

function getPasswordStrength(pw) {
    if (!pw) return { score: 0, label: '', barColor: '', textColor: '' };
    let score = 0;
    if (pw.length >= 6) score += 1;
    if (pw.length >= 10) score += 1;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
    if (/\d/.test(pw) || /[^a-zA-Z0-9]/.test(pw)) score += 1;

    if (score <= 1) return { score: 1, label: 'Weak', barColor: 'bg-red-500', textColor: 'text-red-400' };
    if (score === 2) return { score: 2, label: 'Fair', barColor: 'bg-amber-400', textColor: 'text-amber-300' };
    if (score === 3) return { score: 3, label: 'Good', barColor: 'bg-sky-400', textColor: 'text-sky-300' };
    return { score: 4, label: 'Strong', barColor: 'bg-emerald-400', textColor: 'text-emerald-400' };
}

const ForgotPasswordPage = () => {
    const { user } = useAuth();
    const { addToast } = useToast();
    const navigate = useNavigate();

    // step: 'email' | 'otp' | 'reset'
    const [step, setStep] = useState('email');
    const [email, setEmail] = useState('');
    const [otp, setOtp] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const [isLoading, setIsLoading] = useState(false);
    const [isResending, setIsResending] = useState(false);
    const [resendCooldown, setResendCooldown] = useState(0);
    const [error, setError] = useState('');
    const [accountNotFound, setAccountNotFound] = useState(false);

    useEffect(() => {
        if (resendCooldown <= 0) return;
        const timer = setTimeout(() => {
            setResendCooldown((prev) => Math.max(0, prev - 1));
        }, 1000);
        return () => clearTimeout(timer);
    }, [resendCooldown]);

    if (user) {
        return <Navigate to="/" replace />;
    }

    const requestOtp = async (normalizedEmail, { isResend = false } = {}) => {
        if (isResend) {
            setIsResending(true);
        } else {
            setIsLoading(true);
        }
        setError('');
        setAccountNotFound(false);

        try {
            const res = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: normalizedEmail })
            });

            const data = await res.json().catch(() => null);

            if (!res.ok) {
                if (data?.accountNotFound) {
                    setAccountNotFound(true);
                }
                if (typeof data?.retryAfterSec === 'number') {
                    setResendCooldown(data.retryAfterSec);
                }
                const fallback = res.status >= 500
                    ? 'Unable to send OTP right now. Please try again in a moment.'
                    : 'Could not send OTP.';
                throw new Error(data?.error || fallback);
            }

            setEmail(normalizedEmail);
            setOtp('');
            setResendCooldown(data?.cooldownSeconds || 60);
            setStep('otp');
            addToast(isResend ? 'A new OTP has been sent to your email.' : 'OTP sent to your email!', 'success');
        } catch (err) {
            if (err instanceof TypeError) {
                setError('Unable to reach the server. Please check your connection and try again.');
            } else {
                setError(err.message || 'Could not send OTP. Please try again.');
            }
        } finally {
            setIsLoading(false);
            setIsResending(false);
        }
    };

    const handleEmailSubmit = async (e) => {
        e.preventDefault();
        const normalizedEmail = email.trim().toLowerCase();

        if (!normalizedEmail) {
            setError('Please enter your email address');
            setAccountNotFound(false);
            return;
        }
        if (normalizedEmail.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(normalizedEmail)) {
            setError('Please enter a valid email address');
            setAccountNotFound(false);
            return;
        }

        await requestOtp(normalizedEmail);
    };

    const handleVerifyOtpSubmit = async (e) => {
        e.preventDefault();
        const cleanOtp = otp.trim();

        if (!OTP_REGEX.test(cleanOtp)) {
            setError('Please enter the OTP sent to your email');
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            const res = await fetch(`${BASE_URL}/api/auth/verify-reset-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, otp: cleanOtp })
            });

            const data = await res.json().catch(() => null);
            if (!res.ok) {
                const fallback = res.status >= 500
                    ? 'Server is temporarily unavailable. Please try again.'
                    : 'Invalid or expired OTP code.';
                throw new Error(data?.error || fallback);
            }

            setStep('reset');
            addToast('OTP verified! Please set your new password.', 'success');
        } catch (err) {
            if (err instanceof TypeError) {
                setError('Unable to reach the server. Please check your connection and try again.');
            } else {
                setError(err.message || 'Could not verify OTP.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    const handleResetPasswordSubmit = async (e) => {
        e.preventDefault();

        if (!newPassword || !confirmPassword) {
            setError('Please fill in both password fields');
            return;
        }
        if (newPassword.trim().length === 0) {
            setError('Password cannot be blank');
            return;
        }
        if (newPassword.length < 6) {
            setError('Password must be at least 6 characters long');
            return;
        }
        if (new TextEncoder().encode(newPassword).length > MAX_PASSWORD_BYTES) {
            setError('Password must be at most 72 bytes long');
            return;
        }
        if (newPassword !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            const res = await fetch(`${BASE_URL}/api/auth/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, otp: otp.trim(), newPassword })
            });

            const data = await res.json().catch(() => null);
            if (!res.ok) {
                const fallback = res.status >= 500
                    ? 'Server is temporarily unavailable. Please try again.'
                    : 'Failed to reset password.';
                throw new Error(data?.error || fallback);
            }

            addToast('Password reset successfully! Please sign in.', 'success');
            navigate('/login', { replace: true });
        } catch (err) {
            if (err instanceof TypeError) {
                setError('Unable to reach the server. Please check your connection and try again.');
            } else {
                setError(err.message || 'Could not reset password.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    const strength = getPasswordStrength(newPassword);
    const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
    const passwordsMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

    return (
        <AuthLayout>
            {step === 'email' && (
                <div>
                    <h1 className="text-2xl font-semibold text-white tracking-tight mb-2">
                        Forgot your password?
                    </h1>
                    <p className="text-sm text-[#9e9eb3] leading-relaxed mb-6">
                        Enter your registered email address and we'll send you OTP to reset your password.
                    </p>

                    {error && (
                        <div
                            role="alert"
                            className="p-3 mb-5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-medium space-y-1.5"
                        >
                            <p>{error}</p>
                            {accountNotFound && (
                                <p>
                                    Don&apos;t have an account yet?{' '}
                                    <Link
                                        to="/signup"
                                        className="font-semibold underline underline-offset-2 hover:opacity-80"
                                    >
                                        Create an account
                                    </Link>
                                </p>
                            )}
                        </div>
                    )}

                    <form onSubmit={handleEmailSubmit} className="space-y-4">
                        <div>
                            <label
                                htmlFor="forgot-email"
                                className="block text-sm font-medium text-[#d4d4e6] mb-1.5"
                            >
                                Email<span className="text-red-400 ml-0.5">*</span>
                            </label>
                            <input
                                id="forgot-email"
                                name="email"
                                type="email"
                                autoComplete="email"
                                maxLength={254}
                                placeholder="Email"
                                value={email}
                                onChange={(e) => {
                                    setEmail(e.target.value);
                                    if (accountNotFound) setAccountNotFound(false);
                                }}
                                disabled={isLoading}
                                className="w-full px-3.5 py-2.5 rounded-lg bg-[#222233] border border-[#34344a] text-sm text-white placeholder:text-[#767690] outline-none focus:border-[#A100FF] focus:ring-2 focus:ring-[#A100FF]/25 transition"
                                autoFocus
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={isLoading}
                            className="w-full mt-2 py-2.5 px-4 rounded-lg bg-[#A100FF] hover:bg-[#7500C0] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-[0_4px_16px_rgba(161,0,255,0.35)] transition cursor-pointer"
                        >
                            {isLoading && <FaSpinner className="animate-spin" />}
                            <span>{isLoading ? 'Sending OTP...' : 'Send OTP'}</span>
                        </button>
                    </form>

                    <div className="mt-6 pt-4 border-t border-[#2d2d42] text-center text-[13px] text-[#9e9eb3]">
                        Remember your password?{' '}
                        <Link
                            to="/login"
                            className="text-[#c86bff] font-semibold hover:text-[#e2b0ff] hover:underline underline-offset-2 transition"
                        >
                            Sign in
                        </Link>
                    </div>
                </div>
            )}

            {step === 'otp' && (
                <div>
                    <h1 className="text-2xl font-semibold text-white tracking-tight mb-2">
                        Enter verification code
                    </h1>
                    <p className="text-sm text-[#9e9eb3] leading-relaxed mb-6">
                        We sent a 6-digit OTP to{' '}
                        <span className="font-medium text-white">{email}</span>. Enter it below to reset your password.
                    </p>

                    {error && (
                        <div
                            role="alert"
                            className="p-3 mb-5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-medium"
                        >
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleVerifyOtpSubmit} className="space-y-4">
                        <div>
                            <label
                                htmlFor="forgot-otp"
                                className="block text-sm font-medium text-[#d4d4e6] mb-1.5"
                            >
                                6-Digit OTP<span className="text-red-400 ml-0.5">*</span>
                            </label>
                            <input
                                id="forgot-otp"
                                name="otp"
                                type="text"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={6}
                                placeholder="000000"
                                value={otp}
                                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                disabled={isLoading}
                                className="w-full px-4 py-3 rounded-lg bg-[#222233] border border-[#34344a] text-center font-mono text-xl tracking-[0.5em] text-white placeholder:text-[#767690] outline-none focus:border-[#A100FF] focus:ring-2 focus:ring-[#A100FF]/25 transition"
                                autoFocus
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={isLoading || otp.length !== 6}
                            className="w-full mt-2 py-2.5 px-4 rounded-lg bg-[#A100FF] hover:bg-[#7500C0] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-[0_4px_16px_rgba(161,0,255,0.35)] transition cursor-pointer"
                        >
                            {isLoading && <FaSpinner className="animate-spin" />}
                            <span>{isLoading ? 'Verifying...' : 'Verify OTP'}</span>
                        </button>
                    </form>

                    <div className="mt-5 flex items-center justify-between text-xs text-[#9e9eb3]">
                        <button
                            type="button"
                            onClick={() => {
                                setStep('email');
                                setOtp('');
                                setError('');
                            }}
                            disabled={isLoading || isResending}
                            className="hover:text-white hover:underline underline-offset-2 transition cursor-pointer"
                        >
                            Change email
                        </button>

                        <button
                            type="button"
                            onClick={() => requestOtp(email, { isResend: true })}
                            disabled={isResending || isLoading || resendCooldown > 0}
                            className="text-[#c86bff] font-semibold hover:text-[#e2b0ff] disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
                        >
                            {isResending
                                ? 'Resending...'
                                : resendCooldown > 0
                                    ? `Resend OTP in ${resendCooldown}s`
                                    : 'Resend OTP'}
                        </button>
                    </div>
                </div>
            )}

            {step === 'reset' && (
                <div>
                    <h1 className="text-2xl font-semibold text-white tracking-tight mb-2">
                        Set a new password
                    </h1>
                    <p className="text-sm text-[#9e9eb3] leading-relaxed mb-6">
                        Choose a strong new password for{' '}
                        <span className="font-medium text-white">{email}</span>.
                    </p>

                    {error && (
                        <div
                            role="alert"
                            className="p-3 mb-5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-medium"
                        >
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
                        <div>
                            <label
                                htmlFor="reset-new-password"
                                className="block text-sm font-medium text-[#d4d4e6] mb-1.5"
                            >
                                New Password<span className="text-red-400 ml-0.5">*</span>
                            </label>
                            <div className="flex items-center rounded-lg bg-[#222233] border border-[#34344a] focus-within:border-[#A100FF] focus-within:ring-2 focus-within:ring-[#A100FF]/25 transition">
                                <input
                                    id="reset-new-password"
                                    name="newPassword"
                                    type={showNewPassword ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    maxLength={72}
                                    placeholder="At least 6 characters"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    disabled={isLoading}
                                    className="flex-1 px-3.5 py-2.5 bg-transparent border-0 outline-none text-sm text-white placeholder:text-[#767690]"
                                    autoFocus
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowNewPassword((prev) => !prev)}
                                    disabled={isLoading}
                                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                                    className="px-3 text-[#9e9eb3] hover:text-white text-xs transition cursor-pointer shrink-0"
                                >
                                    {showNewPassword ? <FaEyeSlash /> : <FaEye />}
                                </button>
                            </div>

                            {newPassword.length > 0 && (
                                <div className="mt-2">
                                    <div className="flex gap-1.5 mb-1">
                                        {[1, 2, 3, 4].map((level) => (
                                            <div
                                                key={level}
                                                className={`h-1 flex-1 rounded-full transition-all ${strength.score >= level ? strength.barColor : 'bg-[#34344a]'
                                                    }`}
                                            />
                                        ))}
                                    </div>
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="text-[#8e8ea6]">Password strength</span>
                                        <span className={`font-semibold ${strength.textColor}`}>
                                            {strength.label}
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div>
                            <label
                                htmlFor="reset-confirm-password"
                                className="block text-sm font-medium text-[#d4d4e6] mb-1.5"
                            >
                                Confirm New Password<span className="text-red-400 ml-0.5">*</span>
                            </label>
                            <div
                                className={`flex items-center rounded-lg bg-[#222233] border transition focus-within:ring-2 ${passwordsMismatch
                                    ? 'border-red-500/60 focus-within:border-red-400 focus-within:ring-red-500/20'
                                    : passwordsMatch
                                        ? 'border-emerald-500/60 focus-within:border-emerald-400 focus-within:ring-emerald-500/20'
                                        : 'border-[#34344a] focus-within:border-[#A100FF] focus-within:ring-[#A100FF]/25'
                                    }`}
                            >
                                <input
                                    id="reset-confirm-password"
                                    name="confirmPassword"
                                    type={showConfirmPassword ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    maxLength={72}
                                    placeholder="Re-enter new password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    disabled={isLoading}
                                    className="flex-1 px-3.5 py-2.5 bg-transparent border-0 outline-none text-sm text-white placeholder:text-[#767690]"
                                />
                                {passwordsMatch && (
                                    <FaCheckCircle className="text-emerald-400 text-xs shrink-0" />
                                )}
                                {passwordsMismatch && (
                                    <FaExclamationCircle className="text-red-400 text-xs shrink-0" />
                                )}
                                <button
                                    type="button"
                                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                                    disabled={isLoading}
                                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                                    className="px-3 text-[#9e9eb3] hover:text-white text-xs transition cursor-pointer shrink-0"
                                >
                                    {showConfirmPassword ? <FaEyeSlash /> : <FaEye />}
                                </button>
                            </div>
                            {passwordsMismatch && (
                                <p className="mt-1 text-xs text-red-400">Passwords do not match</p>
                            )}
                            {passwordsMatch && (
                                <p className="mt-1 text-xs text-emerald-400">Passwords match</p>
                            )}
                        </div>

                        <button
                            type="submit"
                            disabled={isLoading}
                            className="w-full mt-2 py-2.5 px-4 rounded-lg bg-[#A100FF] hover:bg-[#7500C0] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-[0_4px_16px_rgba(161,0,255,0.35)] transition cursor-pointer"
                        >
                            {isLoading && <FaSpinner className="animate-spin" />}
                            <span>{isLoading ? 'Resetting password...' : 'Reset password'}</span>
                        </button>
                    </form>
                </div>
            )}
        </AuthLayout>
    );
};

export default ForgotPasswordPage;
