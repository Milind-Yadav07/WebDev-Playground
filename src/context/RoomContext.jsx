import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { BASE_URL } from '../api/config';
import { useEditor } from './EditorContext';
import { useToast } from './ToastContext';

const RoomContext = createContext();

export const useRoom = () => {
    return useContext(RoomContext);
};

export const RoomProvider = ({ children }) => {
    const {
        html, setHtml,
        css, setCss,
        js, setJs,
        codeByLang,
        setLanguageCode,
        activeLanguage,
        setActiveLanguage,
        runCode,
        submitTerminalInput,
        setCompileResult,
        setIsRunning,
        setWebPreviewSnapshot,
        setLastRunBy
    } = useEditor();


    const { addToast } = useToast();
    const navigate = useNavigate();

    const [roomId, setRoomId] = useState(null);
    const [connectedUsers, setConnectedUsers] = useState([]);
    const [isServerReady, setIsServerReady] = useState(false);
    const [isRoomLocked, setIsRoomLocked] = useState(false);
    const [isTogglingLock, setIsTogglingLock] = useState(false);

    const roomIdRef = useRef(roomId);
    const socketRef = useRef(null);
    const isRemoteChange = useRef(false);

    // Track last emitted/received values so joining a room never echoes default code back
    const lastSyncedRef = useRef({
        html,
        css,
        js,
        python: codeByLang.python,
        c: codeByLang.c,
        cpp: codeByLang.cpp,
        java: codeByLang.java,
        javascript: codeByLang.javascript,
        activeLanguage
    });

    // User Authentication State
    const [user, setUser] = useState(() => {
        try {
            const storedUser = localStorage.getItem('webdev_playground_user');
            return storedUser ? JSON.parse(storedUser) : null;
        } catch {
            localStorage.removeItem('webdev_playground_user');
            return null;
        }
    });
    const setIsAuthModalOpen = useCallback((open) => {
        if (open) {
            navigate('/login');
        } else {
            navigate('/');
        }
    }, [navigate]);
    const [isAdmin, setIsAdmin] = useState(false);
    const isAdminRef = useRef(isAdmin);
    const isRoomLockedRef = useRef(isRoomLocked);

    const isReadOnly = Boolean(roomId && isRoomLocked && !isAdmin);

    const logout = () => {
        localStorage.removeItem('webdev_playground_user');
        setUser(null);
        setIsAdmin(false);
        if (roomIdRef.current) {
            leaveRoom();
        }
        addToast('Logged out successfully', 'info');
    };

    // Verify stored JWT token on startup
    useEffect(() => {
        if (!user?.token) return;
        let cancelled = false;
        fetch(`${BASE_URL}/api/auth/me`, {
            headers: { 'Authorization': `Bearer ${user.token}` }
        })
            .then((res) => {
                if ((res.status === 401 || res.status === 403 || res.status === 404) && !cancelled) {
                    localStorage.removeItem('webdev_playground_user');
                    setUser(null);
                    setIsAdmin(false);
                }
            })
            .catch(() => {
                // Network offline / server waking up - keep local state until reachable
            });
        return () => { cancelled = true; };
    }, []);

    // Refs to keep track of latest values for socket listeners
    const htmlRef = useRef(html);
    const cssRef = useRef(css);
    const jsRef = useRef(js);
    const codeByLangRef = useRef(codeByLang);
    const activeLanguageRef = useRef(activeLanguage);

    useEffect(() => { htmlRef.current = html; }, [html]);
    useEffect(() => { cssRef.current = css; }, [css]);
    useEffect(() => { jsRef.current = js; }, [js]);
    useEffect(() => { codeByLangRef.current = codeByLang; }, [codeByLang]);
    useEffect(() => { activeLanguageRef.current = activeLanguage; }, [activeLanguage]);
    useEffect(() => { roomIdRef.current = roomId; }, [roomId]);
    useEffect(() => { isAdminRef.current = isAdmin; }, [isAdmin]);
    useEffect(() => { isRoomLockedRef.current = isRoomLocked; }, [isRoomLocked]);

    const applyRemoteCode = (type, code) => {
        isRemoteChange.current = true;
        lastSyncedRef.current[type] = code;
        if (type === 'html') setHtml(code);
        else if (type === 'css') setCss(code);
        else if (type === 'js') setJs(code);
        else if (['python', 'c', 'cpp', 'java', 'javascript'].includes(type)) {
            setLanguageCode(type, code);
        }
        setTimeout(() => { isRemoteChange.current = false; }, 0);
    };

    const leaveRoom = () => {
        const currentRoomId = roomIdRef.current;
        if (!currentRoomId) return;

        if (socketRef.current) {
            socketRef.current.emit('leave', { roomId: currentRoomId });
        }
        setRoomId(null);
        setConnectedUsers([]);
        setIsAdmin(false);
        setIsRoomLocked(false);
        setLastRunBy(null);

        const newUrl = new URL(window.location);
        newUrl.searchParams.delete('room');
        window.history.pushState({}, '', newUrl);
        addToast('Left collaboration room', 'info');
    };

    const joinRoom = async (id) => {
        try {
            const response = await fetch(`${BASE_URL}/api/rooms/${id}`);
            const data = await response.json();

            if (data.exists) {
                // Restore persisted code and language from DB before activating room sync
                isRemoteChange.current = true;

                if (data.codeState && typeof data.codeState === 'object') {
                    const cs = data.codeState;
                    ['python', 'c', 'cpp', 'java', 'javascript'].forEach((lang) => {
                        if (typeof cs[lang] === 'string' && cs[lang].length > 0) {
                            lastSyncedRef.current[lang] = cs[lang];
                            setLanguageCode(lang, cs[lang]);
                        } else {
                            lastSyncedRef.current[lang] = codeByLangRef.current[lang];
                        }
                    });
                    if (typeof cs.html === 'string' && cs.html.length > 0) {
                        lastSyncedRef.current.html = cs.html;
                        setHtml(cs.html);
                    } else {
                        lastSyncedRef.current.html = htmlRef.current;
                    }
                    if (typeof cs.css === 'string' && cs.css.length > 0) {
                        lastSyncedRef.current.css = cs.css;
                        setCss(cs.css);
                    } else {
                        lastSyncedRef.current.css = cssRef.current;
                    }
                    if (typeof cs.js === 'string' && cs.js.length > 0) {
                        lastSyncedRef.current.js = cs.js;
                        setJs(cs.js);
                    } else {
                        lastSyncedRef.current.js = jsRef.current;
                    }
                } else {
                    lastSyncedRef.current = {
                        html: htmlRef.current,
                        css: cssRef.current,
                        js: jsRef.current,
                        ...codeByLangRef.current,
                        activeLanguage: activeLanguageRef.current
                    };
                }

                if (data.activeLanguage) {
                    lastSyncedRef.current.activeLanguage = data.activeLanguage;
                    setActiveLanguage(data.activeLanguage);
                }

                const userIsAdmin = Boolean(user && user.id === data.adminId);
                setIsAdmin(userIsAdmin);
                setIsRoomLocked(Boolean(data.isLocked));
                setRoomId(id);

                setTimeout(() => { isRemoteChange.current = false; }, 50);

                const usernameToUse = user ? user.username : `Guest-${Math.floor(Math.random() * 1000)}`;
                socketRef.current.emit('join', { roomId: id, username: usernameToUse });

                const newUrl = new URL(window.location);
                newUrl.searchParams.set('room', id);
                window.history.pushState({}, '', newUrl);
                addToast(
                    data.isLocked && !userIsAdmin
                        ? `Joined room #${id} (View-Only mode)`
                        : `Successfully joined room #${id}`,
                    'success'
                );
                return { success: true };
            } else {
                addToast(data.message || 'Room not found', 'error');
                return { success: false, message: data.message };
            }
        } catch (err) {
            console.error("Failed to join room:", err);
            addToast('Connection server error', 'error');
            return { success: false, message: "Server error" };
        }
    };

    const createRoom = async (id) => {
        if (!user) {
            setIsAuthModalOpen(true);
            return { success: false, message: "Authentication required" };
        }
        try {
            const response = await fetch(`${BASE_URL}/api/rooms`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${user.token}`
                },
                body: JSON.stringify({
                    roomId: id,
                    activeLanguage: activeLanguageRef.current,
                    codeState: {
                        ...codeByLangRef.current,
                        html: htmlRef.current,
                        css: cssRef.current,
                        js: jsRef.current
                    }
                })
            });
            if (response.ok) {
                await joinRoom(id);
                setIsAdmin(true);
                addToast('Collaboration room created successfully!', 'success');
                return { success: true };
            }
            const errData = await response.json();
            addToast(errData.error || "Failed to create room", 'error');
            return { success: false };
        } catch (err) {
            console.error("Failed to create room:", err);
            addToast('Failed to create room', 'error');
            return { success: false };
        }
    };

    const toggleRoomLock = async () => {
        if (!roomId || !isAdmin || !user || isTogglingLock) return;
        setIsTogglingLock(true);
        const nextLocked = !isRoomLocked;
        try {
            const response = await fetch(`${BASE_URL}/api/rooms/${roomId}/lock`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${user.token}`
                },
                body: JSON.stringify({ isLocked: nextLocked })
            });
            const data = await response.json();
            if (response.ok) {
                setIsRoomLocked(Boolean(data.isLocked));
                addToast(
                    data.isLocked
                        ? 'Room locked: Guests are now in View-Only mode'
                        : 'Room unlocked: Guests can now edit collaboratively',
                    'info'
                );
            } else {
                addToast(data.error || 'Failed to toggle room lock', 'error');
            }
        } catch {
            addToast('Server connection error', 'error');
        } finally {
            setIsTogglingLock(false);
        }
    };

    const deleteRoom = async () => {
        if (!roomId || !isAdmin || !user) return;

        try {
            const response = await fetch(`${BASE_URL}/api/rooms/${roomId}`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${user.token}`
                }
            });
            if (response.ok) {
                leaveRoom();
                addToast("Room deleted successfully", 'success');
            } else {
                const errData = await response.json();
                addToast(errData.error || "Failed to delete room", 'error');
            }
        } catch (err) {
            console.error("Failed to delete room:", err);
            addToast("Server connection error", 'error');
        }
    };

    useEffect(() => {
        // Initialize socket with JWT auth token so backend can enforce Room Admin RBAC
        socketRef.current = io(BASE_URL, {
            auth: { token: user?.token || '' },
            reconnection: true,
            reconnectionAttempts: 10,
            reconnectionDelay: 1000,
        });

        socketRef.current.on('reconnect', () => {
            if (roomIdRef.current) {
                const usernameToUse = user ? user.username : `Guest-${Math.floor(Math.random() * 1000)}`;
                socketRef.current.emit('join', { roomId: roomIdRef.current, username: usernameToUse });
            }
        });

        socketRef.current.on('connect', () => {
            setIsServerReady(true);
        });

        socketRef.current.on('disconnect', () => {
            setIsServerReady(false);
        });

        socketRef.current.on('code-change', ({ code, type }) => {
            applyRemoteCode(type, code);
        });

        socketRef.current.on('language-change', ({ language }) => {
            isRemoteChange.current = true;
            lastSyncedRef.current.activeLanguage = language;
            setActiveLanguage(language);
            setTimeout(() => { isRemoteChange.current = false; }, 0);
        });

        socketRef.current.on('room-lock-changed', ({ isLocked }) => {
            setIsRoomLocked(Boolean(isLocked));
            if (!isAdminRef.current) {
                addToast(
                    isLocked
                        ? 'Room admin enabled View-Only mode'
                        : 'Room admin unlocked collaborative editing',
                    'info'
                );
            }
        });

        socketRef.current.on('room-locked-reject', ({ message }) => {
            setIsRoomLocked(true);
            addToast(message || 'Room is locked by admin (View-Only mode)', 'error');
        });

        socketRef.current.on('run-started', ({ language, triggeredBy }) => {
            setIsRunning(true, language);
            setLastRunBy(triggeredBy || 'Collaborator', language);
        });

        socketRef.current.on('output-sync', ({ language, result, webSnapshot, triggeredBy }) => {
            setIsRunning(false, language);
            setLastRunBy(triggeredBy || 'Collaborator', language);
            if (language === 'web' && webSnapshot) {
                setWebPreviewSnapshot({
                    html: webSnapshot.html ?? '',
                    css: webSnapshot.css ?? '',
                    js: webSnapshot.js ?? '',
                    runId: Date.now()
                });
            } else if (result) {
                setCompileResult(result, language);
            }
        });


        socketRef.current.on('joined', ({ clients, username, socketId, isLocked }) => {
            if (Array.isArray(clients)) {
                setConnectedUsers(clients);
            }
            if (typeof isLocked === 'boolean') {
                setIsRoomLocked(isLocked);
            }
            if (socketId !== socketRef.current.id) {
                addToast(`${username || 'Collaborator'} joined the room`, 'info');
                // Admin (or existing editors when unlocked) syncs live in-memory code to newcomer
                if (isAdminRef.current || !isRoomLockedRef.current) {
                    socketRef.current.emit('sync-code', {
                        socketId,
                        code: htmlRef.current,
                        type: 'html'
                    });
                    socketRef.current.emit('sync-code', {
                        socketId,
                        code: cssRef.current,
                        type: 'css'
                    });
                    socketRef.current.emit('sync-code', {
                        socketId,
                        code: jsRef.current,
                        type: 'js'
                    });
                    Object.entries(codeByLangRef.current || {}).forEach(([lang, langCode]) => {
                        socketRef.current.emit('sync-code', {
                            socketId,
                            code: langCode,
                            type: lang
                        });
                    });
                }
            }
        });

        socketRef.current.on('disconnected', ({ socketId, username }) => {
            setConnectedUsers((prev) => prev.filter((c) => c.socketId !== socketId));
            if (username) {
                addToast(`${username} left the room`, 'info');
            }
        });

        socketRef.current.on('error', ({ message }) => {
            addToast(message, 'error');
            const newUrl = new URL(window.location);
            newUrl.searchParams.delete('room');
            window.history.pushState({}, '', newUrl);
            setRoomId(null);
            setIsAdmin(false);
            setIsRoomLocked(false);
        });

        socketRef.current.on('room-deleted', ({ message }) => {
            if (!isAdminRef.current) {
                addToast(message, 'info');
            }
            leaveRoom();
        });

        const params = new URLSearchParams(window.location.search);
        const urlRoomId = params.get('room');
        if (urlRoomId) {
            Promise.resolve().then(() => joinRoom(urlRoomId));
        }

        return () => {
            if (socketRef.current) {
                socketRef.current.disconnect();
            }
        };
    }, [user]); // Reconnect with updated JWT auth if user signs in/out

    // Helper: emit local code changes only when value genuinely changed locally & user is allowed to edit
    const emitIfLocallyChanged = (type, value) => {
        if (!roomId || isRemoteChange.current || isReadOnly) return;
        if (lastSyncedRef.current[type] === value) return;
        lastSyncedRef.current[type] = value;
        socketRef.current?.emit('code-change', { roomId, code: value, type });
    };

    useEffect(() => { emitIfLocallyChanged('html', html); }, [html]);
    useEffect(() => { emitIfLocallyChanged('css', css); }, [css]);
    useEffect(() => { emitIfLocallyChanged('js', js); }, [js]);
    useEffect(() => { emitIfLocallyChanged('python', codeByLang.python); }, [codeByLang.python]);
    useEffect(() => { emitIfLocallyChanged('c', codeByLang.c); }, [codeByLang.c]);
    useEffect(() => { emitIfLocallyChanged('cpp', codeByLang.cpp); }, [codeByLang.cpp]);
    useEffect(() => { emitIfLocallyChanged('java', codeByLang.java); }, [codeByLang.java]);
    useEffect(() => { emitIfLocallyChanged('javascript', codeByLang.javascript); }, [codeByLang.javascript]);

    // Sync active language across room participants when admin/editor switches languages
    useEffect(() => {
        if (!roomId || isRemoteChange.current || isReadOnly) return;
        if (lastSyncedRef.current.activeLanguage === activeLanguage) return;
        lastSyncedRef.current.activeLanguage = activeLanguage;
        socketRef.current?.emit('language-change', { roomId, language: activeLanguage });
    }, [activeLanguage]);

    const broadcastExecution = (currentRoomId, execution) => {
        if (!execution) return;
        if (currentRoomId) {
            setLastRunBy(user ? user.username : 'You', execution.language);
            socketRef.current?.emit('output-sync', {
                roomId: currentRoomId,
                language: execution.language,
                result: execution.result,
                webSnapshot: execution.webSnapshot
            });
        } else {
            setLastRunBy(null, execution.language);
        }
    };

    // Run code and broadcast Terminal / Web Output to all room members via Socket.IO
    const runCodeWithSync = async () => {
        const currentRoomId = roomIdRef.current;
        if (currentRoomId && activeLanguageRef.current !== 'web') {
            socketRef.current?.emit('run-started', {
                roomId: currentRoomId,
                language: activeLanguageRef.current
            });
        }

        const execution = await runCode();
        broadcastExecution(currentRoomId, execution);
    };

    const submitTerminalInputWithSync = async (inputValue) => {
        const currentRoomId = roomIdRef.current;
        if (currentRoomId && activeLanguageRef.current !== 'web') {
            socketRef.current?.emit('run-started', {
                roomId: currentRoomId,
                language: activeLanguageRef.current
            });
        }

        const execution = await submitTerminalInput(inputValue);
        broadcastExecution(currentRoomId, execution);
    };

    const value = {
        roomId,
        joinRoom,
        leaveRoom,
        createRoom,
        deleteRoom,
        isAdmin,
        isRoomLocked,
        isReadOnly,
        isTogglingLock,
        toggleRoomLock,
        runCodeWithSync,
        submitTerminalInputWithSync,
        user,
        setUser,
        logout,
        setIsAuthModalOpen,
        connectedUsers,
        isServerReady
    };


    return (
        <RoomContext.Provider value={value}>
            {children}
        </RoomContext.Provider>
    );
};
