import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
    FaSignOutAlt,
    FaTrash,
    FaUser,
    FaCopy,
    FaCheck,
    FaUsers,
    FaLock,
    FaUnlock
} from 'react-icons/fa';
import { useEditor } from '../context/EditorContext';
import { useRoom } from '../context/RoomContext';
import { useToast } from '../context/ToastContext';
import HamburgerMenu from './HamburgerMenu';

const Navbar = () => {
    const { activeLanguage, languages } = useEditor();
    const {
        roomId,
        leaveRoom,
        deleteRoom,
        isAdmin,
        isRoomLocked,
        isTogglingLock,
        toggleRoomLock,
        user,
        logout,
        connectedUsers
    } = useRoom();

    const { addToast } = useToast();
    const [roomCopied, setRoomCopied] = useState(false);
    const [confirmDeleteRoom, setConfirmDeleteRoom] = useState(false);
    const confirmDeleteTimerRef = useRef(null);

    useEffect(() => {
        return () => {
            if (confirmDeleteTimerRef.current) clearTimeout(confirmDeleteTimerRef.current);
        };
    }, []);

    const handleDeleteRoomClick = () => {
        if (!confirmDeleteRoom) {
            setConfirmDeleteRoom(true);
            if (confirmDeleteTimerRef.current) clearTimeout(confirmDeleteTimerRef.current);
            confirmDeleteTimerRef.current = setTimeout(() => setConfirmDeleteRoom(false), 3000);
            return;
        }
        if (confirmDeleteTimerRef.current) clearTimeout(confirmDeleteTimerRef.current);
        setConfirmDeleteRoom(false);
        deleteRoom();
    };

    const handleCopyRoomLink = () => {
        if (!roomId) return;
        const shareUrl = `${window.location.origin}${window.location.pathname}?room=${roomId}`;
        navigator.clipboard.writeText(shareUrl);
        setRoomCopied(true);
        addToast('Room invite link copied to clipboard!', 'success');
        setTimeout(() => setRoomCopied(false), 2000);
    };

    const currentLangName = languages[activeLanguage]?.name || 'Python';


    return (
        <nav className="h-14 shrink-0 px-3 sm:px-5 bg-[#181824] border-b border-[#34344a] flex items-center justify-between z-50">
            {/* Brand Title with Accenture '>' Chevron Accent */}
            <div className="flex items-center gap-2.5 shrink-0">
                <div className="w-8 h-8 rounded-lg bg-[#A100FF] text-white font-mono font-bold text-xs flex items-center justify-center shadow-[0_0_14px_rgba(161,0,255,0.45)]">
                    &lt;/&gt;
                </div>
                <div className="flex items-baseline gap-2.5">

                    <h1 className="text-lg sm:text-xl font-normal tracking-wide text-white font-['Pacifico',cursive]">
                        WebDev <span className="text-[#c86bff]">Playground</span>
                    </h1>
                    <span className="hidden md:inline-block text-xs font-semibold text-[#b4b4c7] border-l border-[#34344a] pl-2.5">

                        {currentLangName} Online Compiler
                    </span>
                </div>
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-2 sm:gap-2.5">
                {/* Active Collaboration Room Pill */}
                {roomId && (
                    <div className="flex items-center gap-1.5 bg-[#262638] border border-[#34344a] px-2.5 py-1 rounded-lg">
                        <div
                            className="inline-flex items-center gap-1 bg-[#A100FF]/20 text-[#e2b0ff] border border-[#A100FF]/40 px-2 py-0.5 rounded-full text-xs font-bold"
                            title={connectedUsers.map(u => u.username).join(', ') || 'Connected'}
                        >
                            <span className="w-1.5 h-1.5 rounded-full bg-[#c86bff] animate-pulse" />
                            <FaUsers size={11} />
                            <span>{Math.max(connectedUsers.length, 1)}</span>
                        </div>

                        <span className="hidden sm:inline font-mono text-xs font-semibold text-white px-1">
                            #{roomId}
                        </span>

                        <button
                            onClick={handleCopyRoomLink}
                            className="inline-flex items-center gap-1 bg-[#A100FF]/20 hover:bg-[#A100FF] text-[#e2b0ff] hover:text-white border border-[#A100FF]/40 px-2 py-1 rounded text-xs font-semibold transition cursor-pointer"
                            title="Copy Room Invite Link"
                        >
                            {roomCopied ? <FaCheck size={10} /> : <FaCopy size={10} />}
                            <span className="hidden sm:inline">{roomCopied ? 'Copied' : 'Invite'}</span>
                        </button>

                        {/* Admin RBAC Toggle: Collaborative Edit vs View-Only Lock */}
                        {isAdmin ? (
                            <button
                                onClick={toggleRoomLock}
                                disabled={isTogglingLock}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold border transition cursor-pointer ${
                                    isRoomLocked
                                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500 hover:text-black'
                                        : 'bg-[#181824] text-[#b4b4c7] border-[#34344a] hover:border-[#A100FF] hover:text-white'
                                }`}
                                title={
                                    isRoomLocked
                                        ? 'Room is Locked (View-Only for guests). Click to unlock editing.'
                                        : 'Guests can edit. Click to lock room to View-Only mode.'
                                }
                            >
                                {isRoomLocked ? <FaLock size={10} /> : <FaUnlock size={10} />}
                                <span className="hidden md:inline">
                                    {isRoomLocked ? 'View Only' : 'Can Edit'}
                                </span>
                            </button>
                        ) : (
                            isRoomLocked && (
                                <span
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/35"
                                    title="This room is locked by the admin (View-Only mode)"
                                >
                                    <FaLock size={10} />
                                    <span className="hidden md:inline">View Only</span>
                                </span>
                            )
                        )}

                        {isAdmin && (

                            <button
                                onClick={handleDeleteRoomClick}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold transition cursor-pointer ${
                                    confirmDeleteRoom
                                        ? 'bg-red-700 ring-1 ring-red-400 text-white'
                                        : 'bg-red-600 hover:bg-red-700 text-white'
                                }`}
                                title={
                                    confirmDeleteRoom
                                        ? 'Click again to permanently delete this room'
                                        : 'Delete Room and End Collaboration'
                                }
                            >
                                <FaTrash size={10} />
                                <span className={confirmDeleteRoom ? 'inline' : 'hidden lg:inline'}>
                                    {confirmDeleteRoom ? 'Confirm?' : 'Delete'}
                                </span>
                            </button>
                        )}

                        <button
                            onClick={leaveRoom}
                            className="inline-flex items-center gap-1 bg-red-500/15 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/25 px-2 py-1 rounded text-xs font-semibold transition cursor-pointer"
                            title="Leave Collaboration Room"
                        >
                            <FaSignOutAlt size={10} />
                            <span className="hidden sm:inline">Leave</span>
                        </button>
                    </div>
                )}

                {/* User Authentication Status */}

                {user ? (
                    <div
                        className="flex items-center gap-1.5 bg-[#262638] border border-[#34344a] pl-1.5 pr-2 py-1 rounded-full text-xs font-semibold"
                        title={user.email || user.username}
                    >
                        <div className="w-5 h-5 rounded-full bg-[#A100FF] text-white flex items-center justify-center text-[11px] font-bold">
                            {(user.username || user.email)?.charAt(0)?.toUpperCase() || <FaUser size={9} />}
                        </div>
                        <span className="max-w-[110px] truncate text-white hidden sm:inline">
                            {user.username || user.email}
                        </span>
                        <button
                            onClick={logout}
                            className="text-[#b4b4c7] hover:text-red-400 p-0.5 transition cursor-pointer"
                            title="Log Out"
                        >
                            <FaSignOutAlt size={12} />
                        </button>
                    </div>
                ) : (
                    <Link
                        to="/login"
                        className="px-3.5 py-1.5 rounded-lg bg-[#A100FF] hover:bg-[#7500C0] text-white text-xs font-semibold shadow-[0_0_12px_rgba(161,0,255,0.35)] transition"
                        title="Sign In"
                    >
                        Sign In
                    </Link>
                )}

                {/* Hamburger Menu */}
                <HamburgerMenu />
            </div>
        </nav>
    );
};

export default Navbar;
