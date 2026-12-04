import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { BASE_URL } from '../api/config';
import { useToast } from './ToastContext';

const AuthContext = createContext();

export const useAuth = () => {
    return useContext(AuthContext);
};

export const AuthProvider = ({ children }) => {
    const { addToast } = useToast();
    const navigate = useNavigate();

    const [user, setUser] = useState(() => {
        try {
            const storedUser = localStorage.getItem('webdev_playground_user');
            return storedUser ? JSON.parse(storedUser) : null;
        } catch {
            localStorage.removeItem('webdev_playground_user');
            return null;
        }
    });

    const updateUser = useCallback((updates) => {
        setUser((prev) => {
            if (!prev && !updates) return null;
            const next = updates ? { ...(prev || {}), ...updates } : null;
            if (next) {
                localStorage.setItem('webdev_playground_user', JSON.stringify(next));
            } else {
                localStorage.removeItem('webdev_playground_user');
            }
            return next;
        });
    }, []);

    const openLogin = useCallback(() => {
        navigate('/login');
    }, [navigate]);

    const logout = useCallback((showToast = true) => {
        localStorage.removeItem('webdev_playground_user');
        setUser(null);
        if (showToast) {
            addToast('Logged out successfully', 'info');
        }
    }, [addToast]);

    // Verify stored JWT token and refresh profile metadata on startup
    useEffect(() => {
        if (!user?.token) return;
        let cancelled = false;
        fetch(`${BASE_URL}/api/auth/me`, {
            headers: { 'Authorization': `Bearer ${user.token}` }
        })
            .then(async (res) => {
                if ((res.status === 401 || res.status === 403 || res.status === 404) && !cancelled) {
                    localStorage.removeItem('webdev_playground_user');
                    setUser(null);
                    return;
                }
                if (res.ok && !cancelled) {
                    const data = await res.json().catch(() => null);
                    if (data?.id && !cancelled) {
                        updateUser({
                            id: data.id,
                            email: data.email || user.email,
                            username: data.username || user.username,
                            hasPassword: typeof data.hasPassword === 'boolean' ? data.hasPassword : user.hasPassword,
                            createdAt: data.createdAt || user.createdAt
                        });
                    }
                }
            })
            .catch(() => {
                // Network offline / server waking up - keep local state until reachable
            });
        return () => { cancelled = true; };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <AuthContext.Provider value={{ user, setUser, updateUser, logout, openLogin }}>
            {children}
        </AuthContext.Provider>
    );
};
