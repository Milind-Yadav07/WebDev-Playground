import React, { useState, useEffect } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { FaSpinner, FaEye, FaEyeSlash } from 'react-icons/fa';
import AuthLayout from './AuthLayout';
import SocialAuthButtons from '../components/SocialAuthButtons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { BASE_URL } from '../api/config';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_EMAIL_LENGTH = 254;

const LoginPage = () => {
    const { user, setUser } = useAuth();
    const { addToast } = useToast();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(() => searchParams.get('oauth_error') || '');

    useEffect(() => {
        if (searchParams.has('oauth_error')) {
            const next = new URLSearchParams(searchParams);
            next.delete('oauth_error');
            setSearchParams(next, { replace: true });
        }
    }, [searchParams, setSearchParams]);

    if (user) {
        return <Navigate to="/" replace />;
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        const normalizedEmail = email.trim().toLowerCase();

        if (!normalizedEmail || !password) {
            setError('Please fill in all fields');
            return;
        }

        if (normalizedEmail.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(normalizedEmail)) {
            setError('Please enter a valid email address');
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            const response = await fetch(`${BASE_URL}/api/auth/login`, {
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
                    : 'Invalid email or password';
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
            addToast('Logged in successfully!', 'success');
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

    return (
        <AuthLayout>
            <h1 className="text-2xl font-semibold text-white tracking-tight mb-6">
                Sign in to WebDev Playground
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
                        htmlFor="login-email"
                        className="block text-sm font-medium text-[#d4d4e6] mb-1.5"
                    >
                        Email<span className="text-red-400 ml-0.5">*</span>
                    </label>
                    <input
                        id="login-email"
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
                        htmlFor="login-password"
                        className="block text-sm font-medium text-[#d4d4e6] mb-1.5"
                    >
                        Password<span className="text-red-400 ml-0.5">*</span>
                    </label>
                    <div className="flex items-center rounded-lg bg-[#222233] border border-[#34344a] focus-within:border-[#A100FF] focus-within:ring-2 focus-within:ring-[#A100FF]/25 transition">
                        <input
                            id="login-password"
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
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
                    <div className="mt-1.5 flex justify-end">
                        <Link
                            to="/forgot-password"
                            className="text-xs font-medium text-[#c86bff] hover:text-[#e2b0ff] hover:underline underline-offset-2 transition"
                        >
                            Forgot password?
                        </Link>
                    </div>
                </div>

                <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full mt-2 py-2.5 px-4 rounded-lg bg-[#A100FF] hover:bg-[#7500C0] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-[0_4px_16px_rgba(161,0,255,0.35)] transition cursor-pointer"
                >
                    {isLoading && <FaSpinner className="animate-spin" />}
                    <span>{isLoading ? 'Signing in...' : 'Sign in'}</span>
                </button>
            </form>

            <SocialAuthButtons disabled={isLoading} onError={setError} />

            <div className="mt-6 pt-4 border-t border-[#2d2d42] text-center text-[13px] text-[#9e9eb3]">
                New here?{' '}
                <Link
                    to="/signup"
                    className="text-[#c86bff] font-semibold hover:text-[#e2b0ff] hover:underline underline-offset-2 transition"
                >
                    Create an account
                </Link>
            </div>

            <p className="mt-4 text-center text-[11px] text-[#7e7e98] leading-relaxed">
                Your saved programs sync automatically across devices.
            </p>
        </AuthLayout>
    );
};

export default LoginPage;
