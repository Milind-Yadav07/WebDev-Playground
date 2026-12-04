import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaGithub, FaSpinner } from 'react-icons/fa';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { BASE_URL } from '../api/config';

const OAUTH_CHANNEL_NAME = 'webdev_playground_oauth_channel';
const OAUTH_MESSAGE_TYPE = 'webdev-oauth-result';

const GoogleIcon = () => (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
        <path
            fill="#4285F4"
            d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
        />
        <path
            fill="#34A853"
            d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
        />
        <path
            fill="#FBBC05"
            d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
        />
        <path
            fill="#EA4335"
            d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
        />
    </svg>
);

const SocialAuthButtons = ({ disabled = false, onError }) => {
    const { setUser } = useAuth();
    const { addToast } = useToast();
    const navigate = useNavigate();

    const [activeProvider, setActiveProvider] = useState(null);
    const popupRef = useRef(null);
    const pollTimerRef = useRef(null);
    const channelRef = useRef(null);
    const handledRef = useRef(false);

    const cleanupPopupListeners = useCallback(() => {
        if (pollTimerRef.current) {
            clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
        }
        if (channelRef.current) {
            channelRef.current.close();
            channelRef.current = null;
        }
        popupRef.current = null;
    }, []);

    useEffect(() => {
        return () => {
            cleanupPopupListeners();
        };
    }, [cleanupPopupListeners]);

    const handleAuthPayload = useCallback(async (payload) => {
        if (!payload || payload.type !== OAUTH_MESSAGE_TYPE) return;
        if (handledRef.current) return;
        handledRef.current = true;

        cleanupPopupListeners();

        if (payload.error) {
            setActiveProvider(null);
            if (onError) onError(payload.error);
            return;
        }

        if (!payload.code) {
            setActiveProvider(null);
            if (onError) onError('Sign-in failed. Please try again.');
            return;
        }

        try {
            const response = await fetch(`${BASE_URL}/api/auth/oauth/exchange`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: payload.code })
            });

            const data = await response.json().catch(() => null);
            if (!response.ok || !data?.token || !data?.user?.id) {
                throw new Error(data?.error || 'Could not complete sign-in. Please try again.');
            }

            const userData = {
                id: data.user.id,
                email: data.user.email,
                username: data.user.username || data.user.email?.split('@')[0] || 'Developer',
                hasPassword: Boolean(data.user.hasPassword),
                createdAt: data.user.createdAt || null,
                token: data.token
            };

            localStorage.setItem('webdev_playground_user', JSON.stringify(userData));
            setUser(userData);
            addToast('Signed in successfully!', 'success');
            navigate('/', { replace: true });
        } catch (err) {
            setActiveProvider(null);
            const msg = err instanceof TypeError
                ? 'Unable to reach the server. Please try again.'
                : (err.message || 'Sign-in failed. Please try again.');
            if (onError) onError(msg);
        }
    }, [cleanupPopupListeners, onError, setUser, addToast, navigate]);

    useEffect(() => {
        const onWindowMessage = (event) => {
            if (event.origin !== window.location.origin) return;
            handleAuthPayload(event.data);
        };
        window.addEventListener('message', onWindowMessage);
        return () => window.removeEventListener('message', onWindowMessage);
    }, [handleAuthPayload]);

    const handleOAuthPopup = (provider) => {
        if (disabled || activeProvider) return;
        if (onError) onError('');

        cleanupPopupListeners();
        handledRef.current = false;

        const origin = encodeURIComponent(window.location.origin);
        const popupUrl = `${BASE_URL}/api/auth/${provider}?origin=${origin}&popup=1`;

        const width = 500;
        const height = 640;
        const dualScreenLeft = window.screenLeft ?? window.screenX ?? 0;
        const dualScreenTop = window.screenTop ?? window.screenY ?? 0;
        const outerWidth = window.outerWidth || document.documentElement.clientWidth || screen.width;
        const outerHeight = window.outerHeight || document.documentElement.clientHeight || screen.height;
        const left = Math.max(0, Math.round(dualScreenLeft + (outerWidth - width) / 2));
        const top = Math.max(0, Math.round(dualScreenTop + (outerHeight - height) / 2));

        const features = [
            `width=${width}`,
            `height=${height}`,
            `left=${left}`,
            `top=${top}`,
            'menubar=no',
            'toolbar=no',
            'location=yes',
            'status=no',
            'resizable=yes',
            'scrollbars=yes'
        ].join(',');

        const popup = window.open(popupUrl, `webdev_oauth_${provider}`, features);

        // Automatic fallback to full-page redirect if popup blocker prevented window.open
        if (!popup || popup.closed || typeof popup.closed === 'undefined') {
            window.location.assign(`${BASE_URL}/api/auth/${provider}?origin=${origin}`);
            return;
        }

        popup.focus?.();
        popupRef.current = popup;
        setActiveProvider(provider);

        // BroadcastChannel ensures delivery even when provider COOP headers sever window.opener
        if (typeof BroadcastChannel !== 'undefined') {
            const channel = new BroadcastChannel(OAUTH_CHANNEL_NAME);
            channel.onmessage = (event) => {
                handleAuthPayload(event.data);
            };
            channelRef.current = channel;
        }

        // Detect if user closes the popup manually without completing sign-in
        pollTimerRef.current = setInterval(() => {
            if (popupRef.current && popupRef.current.closed) {
                if (!handledRef.current) {
                    cleanupPopupListeners();
                    setActiveProvider(null);
                }
            }
        }, 400);
    };

    const isBusy = disabled || Boolean(activeProvider);

    return (
        <div className="mt-5">
            <div className="relative mb-5 flex items-center justify-center">
                <div className="w-full border-t border-[#2d2d42]" />
                <span className="px-3 text-xs text-[#8e8ea6] bg-[#181824] shrink-0">
                    or
                </span>
                <div className="w-full border-t border-[#2d2d42]" />
            </div>

            <div className="space-y-2.5">
                <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleOAuthPopup('google')}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#222233] hover:bg-[#262638] border border-[#34344a] hover:border-[#A100FF] disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-2.5 transition cursor-pointer"
                >
                    {activeProvider === 'google' ? (
                        <FaSpinner className="animate-spin shrink-0" size={14} />
                    ) : (
                        <GoogleIcon />
                    )}
                    <span>{activeProvider === 'google' ? 'Connecting to Google...' : 'Continue with Google'}</span>
                </button>

                <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleOAuthPopup('github')}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#222233] hover:bg-[#262638] border border-[#34344a] hover:border-[#A100FF] disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-2.5 transition cursor-pointer"
                >
                    {activeProvider === 'github' ? (
                        <FaSpinner className="animate-spin shrink-0" size={14} />
                    ) : (
                        <FaGithub size={16} className="shrink-0" />
                    )}
                    <span>{activeProvider === 'github' ? 'Connecting to GitHub...' : 'Continue with GitHub'}</span>
                </button>
            </div>
        </div>
    );
};

export default SocialAuthButtons;
