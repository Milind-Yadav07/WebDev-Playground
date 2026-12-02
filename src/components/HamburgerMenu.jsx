import React, { useState, useEffect, useRef } from 'react';
import {
    FaSignOutAlt,
    FaHistory,
    FaBars,
    FaTimes,
    FaCode,
    FaShareAlt,
    FaTrash,
    FaLock,
    FaUser
} from 'react-icons/fa';

import { useEditor } from '../context/EditorContext';
import { useRoom } from '../context/RoomContext';
import { useToast } from '../context/ToastContext';
import ShareModal from './ShareModal';
import JoinModal from './JoinModal';
import { BASE_URL } from '../api/config';

const LANG_DOT_COLORS = {
    python: 'bg-[#FFD43B]',
    c: 'bg-[#659AD2]',
    cpp: 'bg-[#38BDF8]',
    java: 'bg-[#F89820]',
    javascript: 'bg-[#F7DF1E]',
    web: 'bg-[#E34F26]'
};

const HamburgerMenu = () => {
    const {
        html, css, js,
        activeLanguage,
        languages,
        currentCode,
        activeSnippet,
        loadSnippet,
        clearActiveSnippet
    } = useEditor();

    const { joinRoom, createRoom, user, logout, setIsAuthModalOpen } = useRoom();
    const { addToast } = useToast();

    const [isDownloading, setIsDownloading] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [activeDrawerTab, setActiveDrawerTab] = useState('snippets'); // 'snippets' | 'rooms'
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
    const [currentShareUrl, setCurrentShareUrl] = useState('');

    const [myRooms, setMyRooms] = useState([]);
    const [isLoadingRooms, setIsLoadingRooms] = useState(false);

    const [mySnippets, setMySnippets] = useState([]);
    const [isLoadingSnippets, setIsLoadingSnippets] = useState(false);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);

    const menuRef = useRef(null);
    const confirmTimeoutRef = useRef(null);

    // Load user's saved programs & active rooms when drawer opens
    useEffect(() => {
        if (!mobileMenuOpen || !user) return;
        let cancelled = false;

        const loadUserData = async () => {
            setIsLoadingSnippets(true);
            setIsLoadingRooms(true);
            try {
                const [snippetsRes, roomsRes] = await Promise.all([
                    fetch(`${BASE_URL}/api/snippets`, {
                        headers: { 'Authorization': `Bearer ${user.token}` }
                    }),
                    fetch(`${BASE_URL}/api/rooms/my-rooms/${user.id}`, {
                        headers: { 'Authorization': `Bearer ${user.token}` }
                    })
                ]);

                const snippetsData = snippetsRes.ok ? await snippetsRes.json() : [];
                const roomsData = roomsRes.ok ? await roomsRes.json() : [];

                if (!cancelled) {
                    setMySnippets(Array.isArray(snippetsData) ? snippetsData : []);
                    setMyRooms(Array.isArray(roomsData) ? roomsData : []);
                }
            } catch (err) {
                console.error("Failed to fetch drawer data:", err);
            } finally {
                if (!cancelled) {
                    setIsLoadingSnippets(false);
                    setIsLoadingRooms(false);
                }
            }
        };

        loadUserData();
        return () => { cancelled = true; };
    }, [mobileMenuOpen, user]);

    const closeDrawer = () => {
        setMobileMenuOpen(false);
        setConfirmDeleteId(null);
    };

    const generateRoomId = () => Math.random().toString(36).substring(2, 11);

    const handleCreateRoom = async () => {
        if (!user) {
            closeDrawer();
            setIsAuthModalOpen(true);
            return;
        }
        const newRoomId = generateRoomId();
        const result = await createRoom(newRoomId);
        if (result.success) {
            const shareUrl = `${window.location.origin}${window.location.pathname}?room=${newRoomId}`;
            setCurrentShareUrl(shareUrl);
            setIsModalOpen(true);
            closeDrawer();
        }
    };

    const handleJoinRoom = () => {
        if (!user) {
            closeDrawer();
            setIsAuthModalOpen(true);
            return;
        }
        setIsJoinModalOpen(true);
        closeDrawer();
    };

    const handlePerformJoin = async (id) => {
        const result = await joinRoom(id);
        if (result.success) {
            setIsJoinModalOpen(false);
            closeDrawer();
        }
    };

    const handleLoadSnippet = (snippet) => {
        loadSnippet(snippet);
        const url = new URL(window.location);
        url.searchParams.set('snippet', snippet.snippetId);
        window.history.pushState({}, '', url);
        addToast(`Loaded "${snippet.title}"`, 'success');
        closeDrawer();
    };

    const handleShareSnippet = (e, snippet) => {
        e.stopPropagation();
        const shareUrl = `${window.location.origin}${window.location.pathname}?snippet=${snippet.snippetId}`;
        navigator.clipboard.writeText(shareUrl);
        addToast('Shareable program link copied!', 'success');
    };

    const handleDeleteSnippet = async (e, snippetId) => {
        e.stopPropagation();
        if (!user?.token) return;

        if (confirmDeleteId !== snippetId) {
            setConfirmDeleteId(snippetId);
            if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
            confirmTimeoutRef.current = setTimeout(() => setConfirmDeleteId(null), 3000);
            return;
        }

        if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
        setConfirmDeleteId(null);

        try {
            const res = await fetch(`${BASE_URL}/api/snippets/${snippetId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${user.token}` }
            });
            if (res.ok) {
                setMySnippets(prev => prev.filter(s => s.snippetId !== snippetId));
                if (activeSnippet?.snippetId === snippetId) {
                    clearActiveSnippet();
                }
                addToast('Program deleted', 'info');
            } else {
                const err = await res.json().catch(() => ({}));
                addToast(err.error || 'Failed to delete program', 'error');
            }
        } catch {
            addToast('Server error deleting program', 'error');
        }
    };

    const downloadFile = (filename, content, type) => {
        const element = document.createElement('a');
        const file = new Blob([content], { type });
        const objectUrl = URL.createObjectURL(file);
        element.href = objectUrl;
        element.download = filename;
        document.body.appendChild(element);
        element.click();
        document.body.removeChild(element);
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    };

    const handleDownload = () => {
        if (!user) {
            closeDrawer();
            setIsAuthModalOpen(true);
            return;
        }
        setIsDownloading(true);

        if (activeLanguage !== 'web') {
            const fileName = languages[activeLanguage]?.fileName || 'main.txt';
            downloadFile(fileName, currentCode, 'text/plain');
        } else {
            const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>WebDev Playground Export</title>
    <style>
${css}
    </style>
</head>
<body>
${html}
    <script>
${js}
    </script>
</body>
</html>`;
            downloadFile('index.html', fullHtml, 'text/html');
        }

        setTimeout(() => setIsDownloading(false), 2000);
        closeDrawer();
    };

    useEffect(() => {
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                setMobileMenuOpen(false);
                setConfirmDeleteId(null);
            }
        };
        if (mobileMenuOpen) {
            window.addEventListener('keydown', handleKeyDown);
        }
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [mobileMenuOpen]);

    useEffect(() => {
        return () => {
            if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
        };
    }, []);

    return (
        <div ref={menuRef} className="relative">
            {/* Hamburger Trigger Button */}
            <button
                type="button"
                onClick={() => setMobileMenuOpen(prev => !prev)}
                aria-label="Open menu"
                className="w-8 h-8 rounded-lg border border-[#34344a] bg-[#262638] text-white hover:border-[#A100FF] flex items-center justify-center transition cursor-pointer"
                title="Menu"
            >
                <FaBars size={13} />
            </button>

            {/* GitHub-Style Full-Height Slide-Over Sidebar */}
            {mobileMenuOpen && (
                <>
                    <div
                        onClick={closeDrawer}
                        className="backdrop-enter fixed inset-0 bg-black/55 backdrop-blur-[1px] z-[1100]"
                    />
                    <aside
                        aria-label="Navigation menu"
                        className="drawer-enter fixed top-0 right-0 w-[320px] max-w-[90vw] h-screen bg-[#161622] border-l border-[#2d2d42] rounded-l-2xl z-[1200] flex flex-col shadow-[0_16px_48px_rgba(0,0,0,0.65)] overflow-hidden"
                    >
                        {/* Top Profile Row (GitHub User Drawer Style) */}
                        <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3 border-b border-[#2d2d42] shrink-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-full bg-[#A100FF] text-white flex items-center justify-center text-sm font-bold shrink-0 shadow-[0_0_12px_rgba(161,0,255,0.4)]">
                                    {user
                                        ? (user.username || user.email)?.charAt(0)?.toUpperCase() || <FaUser size={13} />
                                        : <span className="font-mono text-xs">&lt;/&gt;</span>}
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-white truncate leading-tight">
                                        {user ? (user.username || 'Developer') : 'WebDev Playground'}
                                    </p>
                                    <p className="text-xs text-[#8e8ea6] truncate mt-0.5" title={user?.email || ''}>
                                        {user ? (user.email || 'Signed in') : 'Guest session'}
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={closeDrawer}
                                aria-label="Close sidebar"
                                className="w-7 h-7 rounded-md text-[#8e8ea6] hover:text-white hover:bg-[#262638] flex items-center justify-center transition cursor-pointer shrink-0"
                            >
                                <FaTimes size={13} />
                            </button>
                        </div>

                        {/* Navigation Action Rows (Clean GitHub List Style) */}
                        <nav className="px-2.5 py-2.5 space-y-0.5 border-b border-[#2d2d42] shrink-0">
                            <button
                                type="button"
                                onClick={handleDownload}
                                disabled={isDownloading}
                                className="w-full px-3 py-2 rounded-lg text-[13px] font-medium text-[#e2e2f0] hover:bg-[#262638] hover:text-white flex items-center justify-between gap-2 transition cursor-pointer"
                            >
                                <span className="truncate">
                                    {isDownloading ? 'Downloaded!' : 'Download file'}
                                </span>
                                <span className="text-[11px] font-mono text-[#8e8ea6] bg-[#1e1e2e] border border-[#2d2d42] px-1.5 py-0.5 rounded shrink-0">
                                    {languages[activeLanguage]?.fileName || 'code'}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={handleCreateRoom}
                                className="w-full px-3 py-2 rounded-lg text-[13px] font-medium text-[#e2e2f0] hover:bg-[#262638] hover:text-white flex items-center transition cursor-pointer"
                            >
                                <span>New collaboration room</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleJoinRoom}
                                className="w-full px-3 py-2 rounded-lg text-[13px] font-medium text-[#e2e2f0] hover:bg-[#262638] hover:text-white flex items-center transition cursor-pointer"
                            >
                                <span>Join room by ID</span>
                            </button>
                        </nav>

                        {/* Underline Tabs (GitHub Repositories / Activity Style) */}
                        <div className="flex items-center px-4 border-b border-[#2d2d42] shrink-0">
                            <button
                                type="button"
                                onClick={() => setActiveDrawerTab('snippets')}
                                className={`flex-1 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition cursor-pointer ${
                                    activeDrawerTab === 'snippets'
                                        ? 'border-[#A100FF] text-white'
                                        : 'border-transparent text-[#8e8ea6] hover:text-white'
                                }`}
                            >
                                <FaCode size={11} />
                                <span>Saved</span>
                                <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-full bg-[#262638] text-[#b4b4c7]">
                                    {user ? mySnippets.length : 0}
                                </span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setActiveDrawerTab('rooms')}
                                className={`flex-1 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition cursor-pointer ${
                                    activeDrawerTab === 'rooms'
                                        ? 'border-[#A100FF] text-white'
                                        : 'border-transparent text-[#8e8ea6] hover:text-white'
                                }`}
                            >
                                <FaHistory size={11} />
                                <span>Rooms</span>
                                <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-full bg-[#262638] text-[#b4b4c7]">
                                    {user ? myRooms.length : 0}
                                </span>
                            </button>
                        </div>

                        {/* Scrollable List Content */}
                        <div className="flex-1 overflow-y-auto px-2.5 py-2.5 min-h-0">
                            {activeDrawerTab === 'snippets' ? (
                                isLoadingSnippets ? (
                                    <div className="text-xs text-[#8e8ea6] text-center py-8">
                                        Loading saved programs...
                                    </div>
                                ) : !user ? (
                                    <div className="text-xs text-[#8e8ea6] text-center py-8 px-4">
                                        <p className="leading-relaxed">
                                            Sign in to save, manage, and share your cloud code snippets.
                                        </p>
                                    </div>
                                ) : mySnippets.length > 0 ? (
                                    <div className="space-y-0.5">
                                        {mySnippets.map(snippet => {
                                            const isCurrent = activeSnippet?.snippetId === snippet.snippetId;
                                            const dotColor = LANG_DOT_COLORS[snippet.language] || 'bg-[#c86bff]';
                                            return (
                                                <div
                                                    key={snippet.snippetId}
                                                    onClick={() => handleLoadSnippet(snippet)}
                                                    className={`group px-3 py-2 rounded-lg transition cursor-pointer flex items-center justify-between gap-2 ${
                                                        isCurrent
                                                            ? 'bg-[#A100FF]/15 text-white'
                                                            : 'hover:bg-[#262638] text-[#e2e2f0]'
                                                    }`}
                                                >
                                                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                                        <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                                                        <div className="min-w-0 flex-1">
                                                            <p className="text-[13px] font-medium text-white truncate leading-snug" title={snippet.title}>
                                                                {snippet.title}
                                                            </p>
                                                            <p className="text-[11px] text-[#8e8ea6] truncate">
                                                                {languages[snippet.language]?.name || snippet.language} · {new Date(snippet.updatedAt || snippet.createdAt).toLocaleDateString()}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={(e) => handleShareSnippet(e, snippet)}
                                                            className="p-1.5 rounded-md text-[#8e8ea6] hover:text-[#e2b0ff] hover:bg-[#1e1e2e] transition cursor-pointer"
                                                            title="Copy shareable link"
                                                        >
                                                            <FaShareAlt size={11} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={(e) => handleDeleteSnippet(e, snippet.snippetId)}
                                                            className={`rounded-md transition cursor-pointer ${
                                                                confirmDeleteId === snippet.snippetId
                                                                    ? 'px-2 py-1 text-[10px] font-bold bg-red-600 text-white'
                                                                    : 'p-1.5 text-[#8e8ea6] hover:text-red-400 hover:bg-[#1e1e2e]'
                                                            }`}
                                                            title={
                                                                confirmDeleteId === snippet.snippetId
                                                                    ? 'Click again to confirm deletion'
                                                                    : 'Delete program'
                                                            }
                                                        >
                                                            {confirmDeleteId === snippet.snippetId ? 'Sure?' : <FaTrash size={11} />}
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="text-xs text-[#8e8ea6] text-center py-8 px-4 leading-relaxed">
                                        No saved programs yet. Click <span className="text-white font-medium">Save</span> in the editor to store your code.
                                    </div>
                                )
                            ) : (
                                isLoadingRooms ? (
                                    <div className="text-xs text-[#8e8ea6] text-center py-8">
                                        Loading your rooms...
                                    </div>
                                ) : !user ? (
                                    <div className="text-xs text-[#8e8ea6] text-center py-8 px-4">
                                        <p className="leading-relaxed">
                                            Sign in to create or rejoin live collaboration rooms.
                                        </p>
                                    </div>
                                ) : myRooms.length > 0 ? (
                                    <div className="space-y-0.5">
                                        {myRooms.map(room => (
                                            <div
                                                key={room.roomId}
                                                onClick={() => handlePerformJoin(room.roomId)}
                                                className="px-3 py-2 rounded-lg hover:bg-[#262638] transition cursor-pointer flex items-center justify-between gap-2"
                                            >
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="font-mono text-[13px] font-medium text-white truncate">
                                                            #{room.roomId}
                                                        </span>
                                                        {room.isLocked && (
                                                            <FaLock size={9} className="text-amber-300 shrink-0" title="Locked (View-Only)" />
                                                        )}
                                                    </div>
                                                    <p className="text-[11px] text-[#8e8ea6]">
                                                        {new Date(room.updatedAt || room.createdAt).toLocaleDateString()}
                                                    </p>
                                                </div>

                                                <span className="text-xs font-semibold text-[#c86bff] hover:text-[#e2b0ff] shrink-0">
                                                    Re-Join
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="text-xs text-[#8e8ea6] text-center py-8 px-4 leading-relaxed">
                                        No rooms created yet. Start one from <span className="text-white font-medium">New collaboration room</span> above.
                                    </div>
                                )
                            )}
                        </div>

                        {/* Bottom Footer Row (GitHub Sign In / Sign Out Style) */}
                        <div className="px-2.5 py-2.5 border-t border-[#2d2d42] shrink-0">
                            {user ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        closeDrawer();
                                        logout();
                                    }}
                                    className="w-full px-3 py-2 rounded-lg text-[13px] font-medium text-[#b4b4c7] hover:bg-red-500/10 hover:text-red-400 flex items-center gap-3 transition cursor-pointer"
                                >
                                    <FaSignOutAlt size={13} />
                                    <span>Sign out</span>
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => {
                                        closeDrawer();
                                        setIsAuthModalOpen(true);
                                    }}
                                    className="w-full px-3 py-2 rounded-lg text-[13px] font-medium text-[#e2b0ff] hover:bg-[#A100FF]/15 hover:text-white flex items-center transition cursor-pointer"
                                >
                                    <span>Sign in</span>
                                </button>
                            )}
                        </div>
                    </aside>
                </>
            )}

            {/* Share Modal Popup */}
            <ShareModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                shareUrl={currentShareUrl}
            />

            {/* Join Modal Popup */}
            <JoinModal
                isOpen={isJoinModalOpen}
                onClose={() => setIsJoinModalOpen(false)}
                onJoin={handlePerformJoin}
            />
        </div>
    );
};

export default HamburgerMenu;
