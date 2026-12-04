import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    FaArrowLeft,
    FaUser,
    FaSpinner,
    FaEye,
    FaEyeSlash,
    FaCheckCircle,
    FaExclamationCircle
} from 'react-icons/fa';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { useEditor } from '../context/EditorContext';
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

function formatMemberSince(dateStr) {
    if (!dateStr) return null;
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

const AccountPage = () => {
    const { user, updateUser, logout } = useAuth();
    const { clearActiveSnippet } = useEditor();
    const { addToast } = useToast();
    const navigate = useNavigate();

    // Profile form state
    const [displayName, setDisplayName] = useState(() => user?.username || '');
    const [email, setEmail] = useState(() => user?.email || '');
    const [memberSince, setMemberSince] = useState(() => user?.createdAt || null);
    const [isSavingProfile, setIsSavingProfile] = useState(false);
    const [profileError, setProfileError] = useState('');

    // Password form state
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [isSavingPassword, setIsSavingPassword] = useState(false);
    const [passwordError, setPasswordError] = useState('');

    // Delete account warning popup state
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [isDeletingAccount, setIsDeletingAccount] = useState(false);
    const [deleteError, setDeleteError] = useState('');

    const closeDeleteModal = useCallback(() => {
        if (isDeletingAccount) return;
        setShowDeleteModal(false);
        setDeleteError('');
    }, [isDeletingAccount]);

    useEffect(() => {
        if (!showDeleteModal) return;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') closeDeleteModal();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [showDeleteModal, closeDeleteModal]);

    // Fetch latest profile details when visiting /account
    useEffect(() => {
        if (!user?.token) return;
        let cancelled = false;

        const fetchProfile = async () => {
            try {
                const res = await fetch(`${BASE_URL}/api/auth/me`, {
                    headers: { 'Authorization': `Bearer ${user.token}` }
                });
                if ((res.status === 401 || res.status === 403 || res.status === 404) && !cancelled) {
                    logout(false);
                    navigate('/login', { replace: true });
                    return;
                }
                if (!res.ok) return;
                const data = await res.json().catch(() => null);
                if (!cancelled && data?.id) {
                    setDisplayName(data.username || '');
                    setEmail(data.email || '');
                    if (data.createdAt) setMemberSince(data.createdAt);
                    updateUser({
                        username: data.username || user.username,
                        email: data.email || user.email,
                        hasPassword: typeof data.hasPassword === 'boolean' ? data.hasPassword : user.hasPassword,
                        createdAt: data.createdAt || user.createdAt
                    });
                }
            } catch {
                // Keep cached local user values if server is unreachable
            }
        };

        fetchProfile();
        return () => { cancelled = true; };
    }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const hasProfileChanges = Boolean(
        user && (
            displayName.trim() !== (user.username || '').trim() ||
            email.trim().toLowerCase() !== (user.email || '').trim().toLowerCase()
        )
    );

    const handleProfileSubmit = async (e) => {
        e.preventDefault();
        if (!user?.token) return;

        const trimmedName = displayName.trim();
        const normalizedEmail = email.trim().toLowerCase();

        if (!trimmedName || !normalizedEmail) {
            setProfileError('Display name and email are required.');
            return;
        }
        if (trimmedName.length < 2 || trimmedName.length > 60) {
            setProfileError('Display name must be between 2 and 60 characters.');
            return;
        }
        if (normalizedEmail.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(normalizedEmail)) {
            setProfileError('Please enter a valid email address.');
            return;
        }

        setIsSavingProfile(true);
        setProfileError('');

        try {
            const res = await fetch(`${BASE_URL}/api/auth/profile`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${user.token}`
                },
                body: JSON.stringify({ username: trimmedName, email: normalizedEmail })
            });

            if (res.status === 401 || res.status === 403) {
                logout(false);
                addToast('Session expired. Please sign in again.', 'error');
                navigate('/login', { replace: true });
                return;
            }

            const data = await res.json().catch(() => null);
            if (!res.ok) {
                const fallback = res.status >= 500
                    ? 'Server is temporarily unavailable. Please try again.'
                    : 'Failed to update profile.';
                throw new Error(data?.error || fallback);
            }

            updateUser({
                id: data.user?.id || user.id,
                username: data.user?.username || trimmedName,
                email: data.user?.email || normalizedEmail,
                createdAt: data.user?.createdAt || memberSince,
                token: data.token || user.token
            });
            setDisplayName(data.user?.username || trimmedName);
            setEmail(data.user?.email || normalizedEmail);
            addToast('Profile updated successfully!', 'success');
        } catch (err) {
            if (err instanceof TypeError) {
                setProfileError('Unable to reach server. Please check your connection and try again.');
            } else {
                setProfileError(err.message || 'Could not update profile.');
            }
        } finally {
            setIsSavingProfile(false);
        }
    };

    const hasPassword = user?.hasPassword !== false;

    const handlePasswordSubmit = async (e) => {
        e.preventDefault();
        if (!user?.token) return;

        if ((hasPassword && !currentPassword) || !newPassword || !confirmPassword) {
            setPasswordError('Please fill in all password fields.');
            return;
        }
        if (newPassword.trim().length === 0) {
            setPasswordError('New password cannot be blank.');
            return;
        }
        if (newPassword.length < 6) {
            setPasswordError('New password must be at least 6 characters long.');
            return;
        }
        if (new TextEncoder().encode(newPassword).length > MAX_PASSWORD_BYTES) {
            setPasswordError('New password must be at most 72 bytes long.');
            return;
        }
        if (newPassword !== confirmPassword) {
            setPasswordError('New passwords do not match.');
            return;
        }
        if (hasPassword && currentPassword === newPassword) {
            setPasswordError('New password must be different from your current password.');
            return;
        }

        setIsSavingPassword(true);
        setPasswordError('');

        try {
            const payload = hasPassword
                ? { currentPassword, newPassword }
                : { newPassword };

            const res = await fetch(`${BASE_URL}/api/auth/password`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${user.token}`
                },
                body: JSON.stringify(payload)
            });

            if (res.status === 403) {
                logout(false);
                addToast('Session expired. Please sign in again.', 'error');
                navigate('/login', { replace: true });
                return;
            }

            const data = await res.json().catch(() => null);
            if (!res.ok) {
                const fallback = res.status >= 500
                    ? 'Server is temporarily unavailable. Please try again.'
                    : 'Failed to update password.';
                throw new Error(data?.error || fallback);
            }

            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            if (!hasPassword) {
                updateUser({ hasPassword: true });
            }
            addToast(hasPassword ? 'Password updated successfully!' : 'Password set successfully!', 'success');
        } catch (err) {
            if (err instanceof TypeError) {
                setPasswordError('Unable to reach server. Please check your connection and try again.');
            } else {
                setPasswordError(err.message || 'Could not update password.');
            }
        } finally {
            setIsSavingPassword(false);
        }
    };

    const handleDeleteAccount = async () => {
        if (!user?.token) return;

        setIsDeletingAccount(true);
        setDeleteError('');

        try {
            const res = await fetch(`${BASE_URL}/api/auth/account`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${user.token}`
                }
            });

            if (res.status === 401 || res.status === 403) {
                logout(false);
                addToast('Session expired. Please sign in again.', 'error');
                navigate('/login', { replace: true });
                return;
            }

            const data = await res.json().catch(() => null);
            if (!res.ok) {
                const fallback = res.status >= 500
                    ? 'Server is temporarily unavailable. Please try again.'
                    : 'Failed to delete account.';
                throw new Error(data?.error || fallback);
            }

            clearActiveSnippet();
            logout(false);
            addToast('Your account has been permanently deleted.', 'info');
            navigate('/', { replace: true });
        } catch (err) {
            if (err instanceof TypeError) {
                setDeleteError('Unable to reach server. Please check your connection and try again.');
            } else {
                setDeleteError(err.message || 'Could not delete account.');
            }
        } finally {
            setIsDeletingAccount(false);
        }
    };

    const strength = getPasswordStrength(newPassword);
    const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
    const passwordsMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;
    const joinedLabel = formatMemberSince(memberSince);

    return (
        <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#181824] text-white">
            <Navbar />

            <main className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 sm:py-8">
                <div className="max-w-3xl mx-auto">
                    {/* Header Row */}
                    <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#2d2d42]">
                        <div>
                            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                                Account
                            </h1>
                            <p className="text-xs sm:text-sm text-[#9e9eb3] mt-1">
                                Manage your profile details, password, and account settings.
                            </p>
                        </div>

                        <Link
                            to="/"
                            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#34344a] bg-[#222233] hover:border-[#A100FF] text-xs font-semibold text-[#e2e2f0] hover:text-white transition"
                        >
                            <FaArrowLeft size={10} />
                            <span>Back to Editor</span>
                        </Link>
                    </div>

                    {!user ? (
                        <div className="mt-12 max-w-md mx-auto bg-[#1e1e2e] border border-[#34344a] rounded-2xl p-8 text-center shadow-xl">
                            <div className="w-12 h-12 rounded-xl bg-[#A100FF]/15 border border-[#A100FF]/35 text-[#c86bff] flex items-center justify-center mx-auto mb-4">
                                <FaUser size={18} />
                            </div>
                            <h2 className="text-lg font-bold text-white mb-1.5">Sign in to manage your account</h2>
                            <p className="text-xs text-[#9e9eb3] leading-relaxed mb-5">
                                Sign in to update your profile, change your password, and manage your cloud-saved programs.
                            </p>
                            <Link
                                to="/login"
                                className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#A100FF] hover:bg-[#7500C0] text-white text-xs font-semibold shadow-[0_4px_16px_rgba(161,0,255,0.35)] transition"
                            >
                                Sign in
                            </Link>
                        </div>
                    ) : (
                        <div className="mt-6 space-y-6 pb-8">
                            {/* Profile Overview Card */}
                            <section className="bg-[#1e1e2e] border border-[#32324a] rounded-2xl p-5 sm:p-6 flex items-center gap-4">
                                <div className="w-14 h-14 rounded-full bg-[#A100FF] text-white flex items-center justify-center text-xl font-bold shrink-0 shadow-[0_0_18px_rgba(161,0,255,0.45)]">
                                    {(user.username || user.email)?.charAt(0)?.toUpperCase() || <FaUser size={18} />}
                                </div>
                                <div className="min-w-0">
                                    <h2 className="text-base sm:text-lg font-bold text-white truncate">
                                        {user.username || 'Developer'}
                                    </h2>
                                    <p className="text-xs sm:text-sm text-[#9e9eb3] truncate mt-0.5">
                                        {user.email}
                                    </p>
                                    {joinedLabel && (
                                        <p className="text-[11px] text-[#7e7e98] mt-1">
                                            Member since {joinedLabel}
                                        </p>
                                    )}
                                </div>
                            </section>

                            {/* Profile Details Form */}
                            <section className="bg-[#1e1e2e] border border-[#32324a] rounded-2xl p-5 sm:p-6">
                                <div className="mb-4">
                                    <h3 className="text-base font-semibold text-white">Profile Details</h3>
                                    <p className="text-xs text-[#9e9eb3] mt-0.5">
                                        Update your display name and account email address.
                                    </p>
                                </div>

                                {profileError && (
                                    <div
                                        role="alert"
                                        className="p-3 mb-4 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-medium"
                                    >
                                        {profileError}
                                    </div>
                                )}

                                <form onSubmit={handleProfileSubmit} className="space-y-4">
                                    <div className="space-y-4">
                                        <div>
                                            <label
                                                htmlFor="account-display-name"
                                                className="block text-xs font-medium text-[#d4d4e6] mb-1.5"
                                            >
                                                Display Name
                                            </label>
                                            <input
                                                id="account-display-name"
                                                type="text"
                                                maxLength={60}
                                                value={displayName}
                                                onChange={(e) => setDisplayName(e.target.value)}
                                                disabled={isSavingProfile}
                                                placeholder="Your display name"
                                                className="w-full px-3.5 py-2.5 rounded-lg bg-[#222233] border border-[#34344a] text-sm text-white placeholder:text-[#767690] outline-none focus:border-[#A100FF] focus:ring-2 focus:ring-[#A100FF]/25 transition"
                                            />
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="account-email"
                                                className="block text-xs font-medium text-[#d4d4e6] mb-1.5"
                                            >
                                                Email Address
                                            </label>
                                            <input
                                                id="account-email"
                                                type="email"
                                                maxLength={254}
                                                value={email}
                                                onChange={(e) => setEmail(e.target.value)}
                                                disabled={isSavingProfile}
                                                placeholder="you@example.com"
                                                className="w-full px-3.5 py-2.5 rounded-lg bg-[#222233] border border-[#34344a] text-sm text-white placeholder:text-[#767690] outline-none focus:border-[#A100FF] focus:ring-2 focus:ring-[#A100FF]/25 transition"
                                            />
                                        </div>
                                    </div>

                                    <div className="flex justify-end pt-1">
                                        <button
                                            type="submit"
                                            disabled={isSavingProfile || !hasProfileChanges}
                                            className="px-4 py-2 rounded-lg bg-[#A100FF] hover:bg-[#7500C0] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-[0_0_12px_rgba(161,0,255,0.3)] transition cursor-pointer"
                                        >
                                            {isSavingProfile && <FaSpinner className="animate-spin" />}
                                            <span>{isSavingProfile ? 'Saving...' : 'Save changes'}</span>
                                        </button>
                                    </div>
                                </form>
                            </section>

                            {/* Security / Change or Set Password Form */}
                            <section className="bg-[#1e1e2e] border border-[#32324a] rounded-2xl p-5 sm:p-6">
                                <div className="mb-4">
                                    <h3 className="text-base font-semibold text-white">
                                        {hasPassword ? 'Change Password' : 'Set Password'}
                                    </h3>
                                    <p className="text-xs text-[#9e9eb3] mt-0.5">
                                        {hasPassword
                                            ? 'Use a strong password with at least 6 characters to keep your account secure.'
                                            : 'Add a password so you can also sign in using your email address.'}
                                    </p>
                                </div>

                                {passwordError && (
                                    <div
                                        role="alert"
                                        className="p-3 mb-4 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-medium"
                                    >
                                        {passwordError}
                                    </div>
                                )}

                                <form onSubmit={handlePasswordSubmit} className="space-y-4">
                                    {hasPassword && (
                                        <div>
                                            <label
                                                htmlFor="account-current-password"
                                                className="block text-xs font-medium text-[#d4d4e6] mb-1.5"
                                            >
                                                Current Password
                                            </label>
                                            <div className="flex items-center rounded-lg bg-[#222233] border border-[#34344a] focus-within:border-[#A100FF] focus-within:ring-2 focus-within:ring-[#A100FF]/25 transition">
                                                <input
                                                    id="account-current-password"
                                                    type={showCurrentPassword ? 'text' : 'password'}
                                                    autoComplete="current-password"
                                                    maxLength={72}
                                                    value={currentPassword}
                                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                                    disabled={isSavingPassword}
                                                    placeholder="Enter current password"
                                                    className="flex-1 px-3.5 py-2.5 bg-transparent border-0 outline-none text-sm text-white placeholder:text-[#767690]"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowCurrentPassword((prev) => !prev)}
                                                    disabled={isSavingPassword}
                                                    aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                                                    className="px-3 text-[#9e9eb3] hover:text-white text-xs transition cursor-pointer shrink-0"
                                                >
                                                    {showCurrentPassword ? <FaEyeSlash /> : <FaEye />}
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    <div className="space-y-4">
                                        <div>
                                            <label
                                                htmlFor="account-new-password"
                                                className="block text-xs font-medium text-[#d4d4e6] mb-1.5"
                                            >
                                                New Password
                                            </label>
                                            <div className="flex items-center rounded-lg bg-[#222233] border border-[#34344a] focus-within:border-[#A100FF] focus-within:ring-2 focus-within:ring-[#A100FF]/25 transition">
                                                <input
                                                    id="account-new-password"
                                                    type={showNewPassword ? 'text' : 'password'}
                                                    autoComplete="new-password"
                                                    maxLength={72}
                                                    value={newPassword}
                                                    onChange={(e) => setNewPassword(e.target.value)}
                                                    disabled={isSavingPassword}
                                                    placeholder="At least 6 characters"
                                                    className="flex-1 px-3.5 py-2.5 bg-transparent border-0 outline-none text-sm text-white placeholder:text-[#767690]"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowNewPassword((prev) => !prev)}
                                                    disabled={isSavingPassword}
                                                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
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
                                                htmlFor="account-confirm-password"
                                                className="block text-xs font-medium text-[#d4d4e6] mb-1.5"
                                            >
                                                Confirm New Password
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
                                                    id="account-confirm-password"
                                                    type={showConfirmPassword ? 'text' : 'password'}
                                                    autoComplete="new-password"
                                                    maxLength={72}
                                                    value={confirmPassword}
                                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                                    disabled={isSavingPassword}
                                                    placeholder="Re-enter new password"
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
                                                    disabled={isSavingPassword}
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
                                    </div>

                                    <div className="flex justify-end pt-1">
                                        <button
                                            type="submit"
                                            disabled={
                                                isSavingPassword ||
                                                (hasPassword && !currentPassword) ||
                                                !newPassword ||
                                                !confirmPassword
                                            }
                                            className="px-4 py-2 rounded-lg bg-[#A100FF] hover:bg-[#7500C0] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-[0_0_12px_rgba(161,0,255,0.3)] transition cursor-pointer"
                                        >
                                            {isSavingPassword && <FaSpinner className="animate-spin" />}
                                            <span>
                                                {isSavingPassword
                                                    ? (hasPassword ? 'Updating...' : 'Saving...')
                                                    : (hasPassword ? 'Update password' : 'Set password')}
                                            </span>
                                        </button>
                                    </div>
                                </form>
                            </section>

                            {/* Danger Zone */}
                            <section className="bg-[#1e1e2e] border border-red-500/30 rounded-2xl p-5 sm:p-6">
                                <div className="flex flex-wrap items-center justify-between gap-4">
                                    <div>
                                        <h3 className="text-base font-semibold text-red-400">Delete Account</h3>
                                        <p className="text-xs text-[#9e9eb3] mt-0.5 leading-relaxed">
                                            Permanently delete your account and all saved programs. This action cannot be undone.
                                        </p>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowDeleteModal(true);
                                            setDeleteError('');
                                        }}
                                        className="px-3.5 py-2 rounded-lg border border-red-500/40 bg-red-500/10 hover:bg-red-600 text-red-300 hover:text-white text-xs font-semibold transition cursor-pointer shrink-0"
                                    >
                                        Delete account
                                    </button>
                                </div>
                            </section>
                        </div>
                    )}
                </div>
            </main>

            {/* Simple Delete Account Warning Popup */}
            {showDeleteModal && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="delete-account-modal-title"
                    onClick={(e) => {
                        if (e.target === e.currentTarget) closeDeleteModal();
                    }}
                    className="backdrop-enter fixed inset-0 z-[1900] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
                >
                    <div className="modal-enter w-full max-w-sm bg-[#1e1e2e] border border-[#34344a] rounded-2xl p-6 shadow-2xl text-center">
                        <h2 id="delete-account-modal-title" className="text-base font-bold text-white mb-2">
                            Delete account?
                        </h2>

                        <p className="text-xs text-[#9e9eb3] leading-relaxed mb-5">
                            Are you sure you want to delete your account? All your saved programs will be permanently removed and cannot be recovered.
                        </p>

                        {deleteError && (
                            <div
                                role="alert"
                                className="p-2.5 mb-4 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-medium"
                            >
                                {deleteError}
                            </div>
                        )}

                        <div className="flex items-center justify-center gap-2.5">
                            <button
                                type="button"
                                onClick={closeDeleteModal}
                                disabled={isDeletingAccount}
                                className="flex-1 px-4 py-2 rounded-lg border border-[#34344a] bg-[#262638] hover:border-[#A100FF] text-xs font-semibold text-[#e2e2f0] hover:text-white transition cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleDeleteAccount}
                                disabled={isDeletingAccount}
                                className="flex-1 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                            >
                                {isDeletingAccount && <FaSpinner className="animate-spin" />}
                                <span>{isDeletingAccount ? 'Deleting...' : 'Delete'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AccountPage;
