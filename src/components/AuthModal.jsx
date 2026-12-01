import React, { useState } from 'react';
import { FaTimes, FaUser, FaLock, FaSignInAlt, FaUserPlus, FaSpinner } from 'react-icons/fa';
import { useRoom } from '../context/RoomContext';
import { useToast } from '../context/ToastContext';
import { BASE_URL } from '../api/config';

const AuthModal = () => {
    const { isAuthModalOpen, setIsAuthModalOpen, setUser } = useRoom();
    const { addToast } = useToast();
    const [isLoginTab, setIsLoginTab] = useState(true);
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    if (!isAuthModalOpen) return null;

    const handleClose = () => {
        setIsAuthModalOpen(false);
        setUsername('');
        setPassword('');
        setError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!username.trim() || !password.trim()) {
            setError('Please fill in all fields');
            return;
        }

        setIsLoading(true);
        setError('');

        const endpoint = isLoginTab ? '/api/auth/login' : '/api/auth/register';

        try {
            const response = await fetch(`${BASE_URL}${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: username.trim(), password: password.trim() })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Authentication failed');
            }

            const userData = {
                id: data.user.id,
                username: data.user.username,
                token: data.token
            };

            localStorage.setItem('webdev_playground_user', JSON.stringify(userData));
            setUser(userData);
            addToast(isLoginTab ? 'Logged in successfully!' : 'Account registered successfully!', 'success');
            handleClose();
        } catch (err) {
            setError(err.message || 'An error occurred. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[2000] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-[#1e1e2e] border border-[#34344a] rounded-2xl p-6 shadow-2xl">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-bold text-white">WebDev Account</h2>
                    <button
                        onClick={handleClose}
                        className="p-1.5 text-[#b4b4c7] hover:text-white transition cursor-pointer"
                    >
                        <FaTimes />
                    </button>
                </div>

                {/* Tabs */}
                <div className="flex bg-[#181824] p-1 rounded-xl mb-5 border border-[#34344a]">
                    <button
                        type="button"
                        onClick={() => { setIsLoginTab(true); setError(''); }}
                        className={`flex-1 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            isLoginTab
                                ? 'bg-[#A100FF] text-white shadow-xs'
                                : 'text-[#b4b4c7]'
                        }`}
                    >
                        Sign In
                    </button>
                    <button
                        type="button"
                        onClick={() => { setIsLoginTab(false); setError(''); }}
                        className={`flex-1 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            !isLoginTab
                                ? 'bg-[#A100FF] text-white shadow-xs'
                                : 'text-[#b4b4c7]'
                        }`}
                    >
                        Register
                    </button>
                </div>

                {error && (
                    <div className="p-2.5 mb-4 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-medium text-center">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-xs font-semibold text-[#b4b4c7] mb-1.5">
                            Username
                        </label>
                        <div className="flex items-center gap-2.5 bg-[#262638] px-3 py-2 rounded-xl border border-[#34344a] focus-within:border-[#A100FF]">
                            <FaUser className="text-[#b4b4c7] text-xs" />
                            <input
                                type="text"
                                placeholder="Enter username..."
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                disabled={isLoading}
                                className="flex-1 bg-transparent border-0 outline-none text-sm text-white"
                                autoFocus
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-[#b4b4c7] mb-1.5">
                            Password
                        </label>
                        <div className="flex items-center gap-2.5 bg-[#262638] px-3 py-2 rounded-xl border border-[#34344a] focus-within:border-[#A100FF]">
                            <FaLock className="text-[#b4b4c7] text-xs" />
                            <input
                                type="password"
                                placeholder="Enter password..."
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                disabled={isLoading}
                                className="flex-1 bg-transparent border-0 outline-none text-sm text-white"
                            />
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={isLoading}
                        className="w-full py-2.5 rounded-xl bg-[#A100FF] hover:bg-[#7500C0] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-[0_0_14px_rgba(161,0,255,0.4)] transition cursor-pointer"
                    >
                        {isLoading ? (
                            <FaSpinner className="animate-spin" />
                        ) : isLoginTab ? (
                            <FaSignInAlt />
                        ) : (
                            <FaUserPlus />
                        )}
                        <span>
                            {isLoading
                                ? (isLoginTab ? 'Signing In...' : 'Registering...')
                                : (isLoginTab ? 'Sign In' : 'Create Account')}
                        </span>
                    </button>
                </form>
            </div>
        </div>
    );
};

export default AuthModal;
