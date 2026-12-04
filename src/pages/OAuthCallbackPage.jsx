import React, { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FaSpinner } from 'react-icons/fa';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { BASE_URL } from '../api/config';

const OAUTH_CHANNEL_NAME = 'webdev_playground_oauth_channel';
const OAUTH_MESSAGE_TYPE = 'webdev-oauth-result';

const OAuthCallbackPage = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const { setUser } = useAuth();
    const { addToast } = useToast();
    const hasProcessedRef = useRef(false);

    const isPopup = searchParams.get('popup') === '1' || Boolean(window.opener);

    useEffect(() => {
        if (hasProcessedRef.current) return;
        hasProcessedRef.current = true;

        const code = searchParams.get('code');
        const error = searchParams.get('error');

        // Popup mode: send result back to main window via both postMessage and BroadcastChannel, then close
        if (isPopup) {
            const payload = {
                type: OAUTH_MESSAGE_TYPE,
                code: code || null,
                error: error || (!code ? 'Sign-in failed. Please try again.' : null)
            };

            try {
                if (window.opener && !window.opener.closed) {
                    window.opener.postMessage(payload, window.location.origin);
                }
            } catch {
                // Ignore COOP opener access restrictions; BroadcastChannel handles delivery
            }

            try {
                if (typeof BroadcastChannel !== 'undefined') {
                    const channel = new BroadcastChannel(OAUTH_CHANNEL_NAME);
                    channel.postMessage(payload);
                    channel.close();
                }
            } catch {
                // Ignore if BroadcastChannel is unavailable
            }

            window.close();
            return;
        }

        // Full-page fallback mode (when browser blocks popups)
        if (error) {
            navigate(`/login?oauth_error=${encodeURIComponent(error)}`, { replace: true });
            return;
        }

        if (!code) {
            navigate('/login?oauth_error=' + encodeURIComponent('Missing authorization code. Please try again.'), {
                replace: true
            });
            return;
        }

        const completeSignIn = async () => {
            try {
                const response = await fetch(`${BASE_URL}/api/auth/oauth/exchange`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code })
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
                const msg = err instanceof TypeError
                    ? 'Unable to reach the server. Please try again.'
                    : (err.message || 'Sign-in failed. Please try again.');
                navigate(`/login?oauth_error=${encodeURIComponent(msg)}`, { replace: true });
            }
        };

        completeSignIn();
    }, [isPopup, searchParams, navigate, setUser, addToast]);

    return (
        <div className="h-screen w-screen bg-[#181824] text-white flex flex-col items-center justify-center gap-3 px-4 text-center">
            <FaSpinner className="animate-spin text-[#c86bff]" size={26} />
            <p className="text-sm font-medium text-[#b4b4c7]">
                {isPopup ? 'Finishing sign-in... This window will close automatically.' : 'Completing sign-in...'}
            </p>
        </div>
    );
};

export default OAuthCallbackPage;
