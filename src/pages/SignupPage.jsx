import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
    FaSpinner,
    FaEye,
    FaEyeSlash,
    FaCheckCircle,
    FaExclamationCircle
} from 'react-icons/fa';
import AuthLayout from './AuthLayout';
import SocialAuthButtons from '../components/SocialAuthButtons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { BASE_URL } from '../api/config';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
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

const SignupPage = () => {
    const { user, setUser } = useAuth();
    const { addToast } = useToast();
    const navigate = useNavigate();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    if (user) {
        return <Navigate to="/" replace />;
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        const normalizedEmail = email.trim().toLowerCase();

        if (!normalizedEmail || !password || !confirmPassword) {
            setError('Please fill in all fields');
            return;
        }

        if (normalizedEmail.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(normalizedEmail)) {
            setError('Please enter a valid email address');
            return;
        }

        if (password.trim().length === 0) {
            setError('Password cannot be blank');
            return;
        }
        if (password.length < 6) {
            setError('Password must be at least 6 characters long');
            return;
        }
        if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
            setError('Password must be at most 72 bytes long');
            return;
        }
        if (password !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            const response = await fetch(`${BASE_URL}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: normalizedEmail, password })
            });

            const contentType = response.headers.get('content-type') || '';
            let data = null;
            if (contentType.includes('application/json')) {
                try {
                    data = await response.json();
                } catch {
                    data = null;
                }
            }

            if (!response.ok) {
                const fallbackMessage = response.status >= 500
                    ? 'Server is waking up or temporarily unavailable. Please try again in a moment.'
                    : 'Registration failed';
                throw new Error(data?.error || fallbackMessage);
            }

            if (!data?.token || !data?.user?.id || (!data?.user?.email && !data?.user?.username)) {
                throw new Error('Unexpected response from server. Please try again.');
            }

            const userData = {
                id: data.user.id,
                email: data.user.email || normalizedEmail,
                username: data.user.username || normalizedEmail.split('@')[0],
                hasPassword: data.user.hasPassword ?? true,
                createdAt: data.user.createdAt || null,
                token: data.token
            };

            localStorage.setItem('webdev_playground_user', JSON.stringify(userData));
            setUser(userData);
            addToast('Account registered successfully!', 'success');
            navigate('/', { replace: true });
        } catch (err) {
            if (err instanceof TypeError) {
                setError('Unable to reach the server. Please check your connection and try again.');
            } else {
                setError(err.message || 'An error occurred. Please try again.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    const strength = getPasswordStrength(password);
    const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;
    const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

    return (
        <AuthLayout>
            <h1 className="text-2xl font-semibold text-white tracking-tight mb-6">
                Sign up for WebDev Playground
            </h1>

            {error && (
                <div
                    role="alert"
                    className="p-3 mb-5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-medium"
                >
                    {error}
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label
                        htmlFor="signup-email"
                        className="block text-sm font-medium text-[#d4d4e6] mb-1.5"
                    >
                        Email<span className="text-red-400 ml-0.5">*</span>
                    </label>
                    <input
                        id="signup-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        maxLength={254}
                        placeholder="Email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        disabled={isLoading}
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#222233] border border-[#34344a] text-sm text-white placeholder:text-[#767690] outline-none focus:border-[#A100FF] focus:ring-2 focus:ring-[#A100FF]/25 transition"
                        autoFocus
                    />
                </div>

                <div>
                    <label
                        htmlFor="signup-password"
                        className="block text-sm font-medium text-[#d4d4e6] mb-1.5"
                    >
                        Password<span className="text-red-400 ml-0.5">*</span>
                    </label>
                    <div className="flex items-center rounded-lg bg-[#222233] border border-[#34344a] focus-within:border-[#A100FF] focus-within:ring-2 focus-within:ring-[#A100FF]/25 transition">
                        <input
                            id="signup-password"
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            maxLength={72}
                            placeholder="Password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            disabled={isLoading}
                            className="flex-1 px-3.5 py-2.5 bg-transparent border-0 outline-none text-sm text-white placeholder:text-[#767690]"
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            disabled={isLoading}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="px-3 text-[#9e9eb3] hover:text-white text-xs transition cursor-pointer shrink-0"
                        >
                            {showPassword ? <FaEyeSlash /> : <FaEye />}
                        </button>
                    </div>

                    <p className="mt-1.5 text-xs text-[#8e8ea6]">
                        Password should be at least 6 characters long.
                    </p>

                    {password.length > 0 && (
                        <div className="mt-2">
                            <div className="flex gap-1.5 mb-1">
                                {[1, 2, 3, 4].map((level) => (
                                    <div
                                        key={level}
                                        className={`h-1 flex-1 rounded-full transition-all ${
                                            strength.score >= level ? strength.barColor : 'bg-[#34344a]'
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
                        htmlFor="signup-confirm-password"
                        className="block text-sm font-medium text-[#d4d4e6] mb-1.5"
                    >
                        Confirm Password<span className="text-red-400 ml-0.5">*</span>
                    </label>
                    <div
                        className={`flex items-center rounded-lg bg-[#222233] border transition focus-within:ring-2 ${
                            passwordsMismatch
                                ? 'border-red-500/60 focus-within:border-red-400 focus-within:ring-red-500/20'
                                : passwordsMatch
                                    ? 'border-emerald-500/60 focus-within:border-emerald-400 focus-within:ring-emerald-500/20'
                                    : 'border-[#34344a] focus-within:border-[#A100FF] focus-within:ring-[#A100FF]/25'
                        }`}
                    >
                        <input
                            id="signup-confirm-password"
                            name="confirmPassword"
                            type={showConfirmPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            maxLength={72}
                            placeholder="Re-enter password"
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
                    <span>{isLoading ? 'Creating account...' : 'Create account'}</span>
                </button>
            </form>

            <SocialAuthButtons disabled={isLoading} onError={setError} />

            <div className="mt-6 pt-4 border-t border-[#2d2d42] text-center text-[13px] text-[#9e9eb3]">
                Already have an account?{' '}
                <Link
                    to="/login"
                    className="text-[#c86bff] font-semibold hover:text-[#e2b0ff] hover:underline underline-offset-2 transition"
                >
                    Sign in
                </Link>
            </div>

            <p className="mt-4 text-center text-[11px] text-[#7e7e98] leading-relaxed">
                Create a free account to save and manage your programs in the cloud.
            </p>
        </AuthLayout>
    );
};

export default SignupPage;
