import React, { useState, useEffect, useRef } from 'react';
import {
    FaDownload,
    FaPlus,
    FaSignInAlt,
    FaHistory,
    FaBars,
    FaTimes,
    FaCode,
    FaShareAlt,
    FaTrash,
    FaLock
} from 'react-icons/fa';

import { useEditor } from '../context/EditorContext';
import { useRoom } from '../context/RoomContext';
import { useToast } from '../context/ToastContext';
import ShareModal from './ShareModal';
import JoinModal from './JoinModal';
import { BASE_URL } from '../api/config';

const LANG_BADGE_COLORS = {
    python: 'text-[#FFD43B] bg-[#FFD43B]/10 border-[#FFD43B]/30',
    c: 'text-[#659AD2] bg-[#659AD2]/10 border-[#659AD2]/30',
    cpp: 'text-[#38BDF8] bg-[#38BDF8]/10 border-[#38BDF8]/30',
    java: 'text-[#F89820] bg-[#F89820]/10 border-[#F89820]/30',
    javascript: 'text-[#F7DF1E] bg-[#F7DF1E]/10 border-[#F7DF1E]/30',
    web: 'text-[#E34F26] bg-[#E34F26]/10 border-[#E34F26]/30'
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

    const { joinRoom, createRoom, user, setIsAuthModalOpen } = useRoom();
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

    const menuRef = useRef(null);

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

    const generateRoomId = () => Math.random().toString(36).substring(2, 11);

    const handleCreateRoom = async () => {
        if (!user) {
            setMobileMenuOpen(false);
            setIsAuthModalOpen(true);
            return;
        }
        const newRoomId = generateRoomId();
        const result = await createRoom(newRoomId);
        if (result.success) {
            const shareUrl = `${window.location.origin}${window.location.pathname}?room=${newRoomId}`;
            setCurrentShareUrl(shareUrl);
            setIsModalOpen(true);
            setMobileMenuOpen(false);
        }
    };

    const handleJoinRoom = () => {
        if (!user) {
            setMobileMenuOpen(false);
            setIsAuthModalOpen(true);
            return;
        }
        setIsJoinModalOpen(true);
        setMobileMenuOpen(false);
    };

    const handlePerformJoin = async (id) => {
        const result = await joinRoom(id);
        if (result.success) {
            setIsJoinModalOpen(false);
            setMobileMenuOpen(false);
        }
    };

    const handleLoadSnippet = (snippet) => {
        loadSnippet(snippet);
        const url = new URL(window.location);
        url.searchParams.set('snippet', snippet.snippetId);
        window.history.pushState({}, '', url);
        addToast(`Loaded "${snippet.title}"`, 'success');
        setMobileMenuOpen(false);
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
        element.href = URL.createObjectURL(file);
        element.download = filename;
        document.body.appendChild(element);
        element.click();
        document.body.removeChild(element);
    };

    const handleDownload = () => {
        if (!user) {
            setMobileMenuOpen(false);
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
        setMobileMenuOpen(false);
    };

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setMobileMenuOpen(false);
            }
        };
        if (mobileMenuOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [mobileMenuOpen]);

    return (
        <div ref={menuRef} className="relative">
            {/* Hamburger Trigger Button */}
            <button
                onClick={() => setMobileMenuOpen(prev => !prev)}
                className="w-8 h-8 rounded-lg border border-[#34344a] bg-[#262638] text-white hover:border-[#A100FF] flex items-center justify-center transition cursor-pointer"
                title="Menu"
            >
                {mobileMenuOpen ? <FaTimes size={13} /> : <FaBars size={13} />}
            </button>

            {/* Slide-Over Sidebar Drawer */}
            {mobileMenuOpen && (
                <div className="fixed top-14 right-0 w-80 max-w-[90vw] h-[calc(100vh-3.5rem)] bg-[#181824] border-l border-[#34344a] p-4 z-50 flex flex-col gap-2.5 shadow-2xl">
                    <button
                        onClick={handleDownload}
                        disabled={isDownloading}
                        className={`w-full py-2.5 px-3.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                            isDownloading
                                ? 'bg-[#A100FF] text-white border-[#A100FF]'
                                : 'bg-[#262638] text-white border-[#34344a] hover:border-[#A100FF] hover:text-[#e2b0ff]'
                        }`}
                    >
                        <FaDownload size={12} />
                        <span>{isDownloading ? 'Downloaded!' : `Download ${languages[activeLanguage]?.fileName || 'Code'}`}</span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                        <button
                            onClick={handleCreateRoom}
                            className="py-2.5 px-2.5 rounded-lg border border-[#34344a] bg-[#262638] text-white hover:border-[#A100FF] hover:text-[#e2b0ff] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                            <FaPlus size={11} />
                            <span>New Room</span>
                        </button>

                        <button
                            onClick={handleJoinRoom}
                            className="py-2.5 px-2.5 rounded-lg border border-[#34344a] bg-[#262638] text-white hover:border-[#A100FF] hover:text-[#e2b0ff] text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                            <FaSignInAlt size={11} />
                            <span>Join Room</span>
                        </button>
                    </div>

                    {/* Tabbed Section: My Saved Programs | My Active Rooms */}
                    <div className="mt-2 pt-3 border-t border-[#34344a] flex-1 flex flex-col min-h-0">
                        <div className="flex bg-[#12121c] p-1 rounded-lg border border-[#34344a] mb-3 shrink-0">
                            <button
                                onClick={() => setActiveDrawerTab('snippets')}
                                className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                    activeDrawerTab === 'snippets'
                                        ? 'bg-[#A100FF] text-white'
                                        : 'text-[#b4b4c7] hover:text-white'
                                }`}
                            >
                                <FaCode size={11} />
                                <span>Saved ({user ? mySnippets.length : 0})</span>
                            </button>
                            <button
                                onClick={() => setActiveDrawerTab('rooms')}
                                className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                    activeDrawerTab === 'rooms'
                                        ? 'bg-[#A100FF] text-white'
                                        : 'text-[#b4b4c7] hover:text-white'
                                }`}
                            >
                                <FaHistory size={11} />
                                <span>Rooms ({user ? myRooms.length : 0})</span>
                            </button>
                        </div>

                        {activeDrawerTab === 'snippets' ? (
                            isLoadingSnippets ? (
                                <div className="text-xs text-[#8e8ea6] text-center py-4 bg-[#262638] rounded-lg italic">
                                    Loading saved programs...
                                </div>
                            ) : !user ? (
                                <div className="text-xs text-[#8e8ea6] text-center py-5 px-3 bg-[#262638] rounded-lg">
                                    <p className="mb-2.5">Sign in to save, load, and share your code snippets.</p>
                                    <button
                                        onClick={() => {
                                            setMobileMenuOpen(false);
                                            setIsAuthModalOpen(true);
                                        }}
                                        className="px-3.5 py-1.5 rounded-lg bg-[#A100FF] hover:bg-[#7500C0] text-white font-semibold cursor-pointer"
                                    >
                                        Sign In
                                    </button>
                                </div>
                            ) : mySnippets.length > 0 ? (
                                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                                    {mySnippets.map(snippet => {
                                        const isCurrent = activeSnippet?.snippetId === snippet.snippetId;
                                        const badgeColor = LANG_BADGE_COLORS[snippet.language] || 'text-[#e2b0ff] bg-[#A100FF]/15 border-[#A100FF]/40';
                                        return (
                                            <div
                                                key={snippet.snippetId}
                                                onClick={() => handleLoadSnippet(snippet)}
                                                className={`p-2.5 rounded-lg border transition cursor-pointer ${
                                                    isCurrent
                                                        ? 'bg-[#A100FF]/15 border-[#A100FF]'
                                                        : 'bg-[#262638] border-[#34344a] hover:border-[#A100FF]'
                                                }`}
                                            >
                                                <div className="flex items-start justify-between gap-2 mb-1.5">
                                                    <span className="text-xs font-semibold text-white truncate flex-1" title={snippet.title}>
                                                        {snippet.title}
                                                    </span>
                                                    <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border shrink-0 ${badgeColor}`}>
                                                        {snippet.language}
                                                    </span>
                                                </div>

                                                <div className="flex items-center justify-between">
                                                    <span className="text-[10px] text-[#8e8ea6]">
                                                        {new Date(snippet.updatedAt || snippet.createdAt).toLocaleDateString()}
                                                    </span>

                                                    <div className="flex items-center gap-1.5">
                                                        <button
                                                            onClick={(e) => handleShareSnippet(e, snippet)}
                                                            className="p-1.5 rounded bg-[#181824] border border-[#34344a] text-[#b4b4c7] hover:text-[#e2b0ff] hover:border-[#A100FF] transition cursor-pointer"
                                                            title="Copy Shareable Link"
                                                        >
                                                            <FaShareAlt size={10} />
                                                        </button>
                                                        <button
                                                            onClick={(e) => handleDeleteSnippet(e, snippet.snippetId)}
                                                            className="p-1.5 rounded bg-[#181824] border border-[#34344a] text-[#b4b4c7] hover:text-red-400 hover:border-red-500/40 transition cursor-pointer"
                                                            title="Delete Program"
                                                        >
                                                            <FaTrash size={10} />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="text-xs text-[#8e8ea6] text-center py-5 px-3 bg-[#262638] rounded-lg italic">
                                    No saved programs yet. Click the Save button in the editor to store your code!
                                </div>
                            )
                        ) : (
                            isLoadingRooms ? (
                                <div className="text-xs text-[#8e8ea6] text-center py-4 bg-[#262638] rounded-lg italic">
                                    Loading your rooms...
                                </div>
                            ) : user && myRooms.length > 0 ? (
                                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                                    {myRooms.map(room => (
                                        <div
                                            key={room.roomId}
                                            className="flex items-center justify-between bg-[#262638] p-2.5 rounded-lg border border-[#34344a] hover:border-[#A100FF] transition"
                                        >
                                            <div className="flex flex-col">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-mono text-xs font-bold text-white">
                                                        #{room.roomId}
                                                    </span>
                                                    {room.isLocked && (
                                                        <FaLock size={9} className="text-amber-300" title="Locked (View-Only)" />
                                                    )}
                                                </div>
                                                <span className="text-[10px] text-[#b4b4c7]">
                                                    {new Date(room.updatedAt || room.createdAt).toLocaleDateString()}
                                                </span>
                                            </div>

                                            <button
                                                onClick={() => handlePerformJoin(room.roomId)}
                                                className="px-2.5 py-1 rounded bg-[#A100FF] hover:bg-[#7500C0] text-white text-[11px] font-semibold transition cursor-pointer"
                                                title="Re-join Room"
                                            >
                                                Re-Join
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-xs text-[#8e8ea6] text-center py-4 bg-[#262638] rounded-lg italic">
                                    No rooms created yet.
                                </div>
                            )
                        )}
                    </div>
                </div>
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
