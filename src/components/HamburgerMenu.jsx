import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    FaBars,
    FaTimes,
    FaUser,
    FaMoon,
    FaSun
} from 'react-icons/fa';

import { useEditor } from '../context/EditorContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const HamburgerMenu = () => {
    const {
        html, css, js,
        activeLanguage,
        languages,
        currentCode
    } = useEditor();

    const { user, logout, openLogin } = useAuth();
    const { theme, setTheme } = useTheme();
    const navigate = useNavigate();

    const [isDownloading, setIsDownloading] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const menuRef = useRef(null);

    const closeDrawer = () => {
        setMobileMenuOpen(false);
    };

    const handleOpenSavedPrograms = () => {
        closeDrawer();
        if (!user) {
            openLogin();
            return;
        }
        navigate('/saved');
    };

    const handleOpenAccount = () => {
        closeDrawer();
        if (!user) {
            openLogin();
            return;
        }
        navigate('/account');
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
            openLogin();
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
            }
        };
        if (mobileMenuOpen) {
            window.addEventListener('keydown', handleKeyDown);
        }
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [mobileMenuOpen]);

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
                        {/* Top Profile Row */}
                        <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3 border-b border-[#2d2d42] shrink-0">
                            <button
                                type="button"
                                onClick={handleOpenAccount}
                                className="flex items-center gap-2.5 min-w-0 text-left group cursor-pointer"
                            >
                                <div className="w-9 h-9 rounded-full bg-[#A100FF] text-white flex items-center justify-center text-sm font-bold shrink-0 shadow-[0_0_12px_rgba(161,0,255,0.4)]">
                                    {user
                                        ? (user.username || user.email)?.charAt(0)?.toUpperCase() || <FaUser size={13} />
                                        : <span className="font-mono text-xs">&lt;/&gt;</span>}
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-white group-hover:text-[#e2b0ff] truncate leading-tight transition">
                                        {user ? (user.username || 'Developer') : 'WebDev Playground'}
                                    </p>
                                    <p className="text-xs text-[#8e8ea6] truncate mt-0.5" title={user?.email || ''}>
                                        {user ? (user.email || 'Signed in') : 'Guest session'}
                                    </p>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={closeDrawer}
                                aria-label="Close sidebar"
                                className="w-7 h-7 rounded-md text-[#8e8ea6] hover:text-white hover:bg-[#262638] flex items-center justify-center transition cursor-pointer shrink-0"
                            >
                                <FaTimes size={13} />
                            </button>
                        </div>

                        {/* Navigation Action Rows */}
                        <nav className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-0.5">
                            <button
                                type="button"
                                onClick={handleOpenAccount}
                                className="w-full px-3 py-2 rounded-lg text-[13px] font-medium text-[#e2e2f0] hover:bg-[#262638] hover:text-white flex items-center transition cursor-pointer"
                            >
                                <span>Account</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleOpenSavedPrograms}
                                className="w-full px-3 py-2 rounded-lg text-[13px] font-medium text-[#e2e2f0] hover:bg-[#262638] hover:text-white flex items-center transition cursor-pointer"
                            >
                                <span>Saved programs</span>
                            </button>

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
                        </nav>

                        {/* Light / Dark Mode Row */}
                        <div className="px-2.5 py-2.5 border-t border-[#2d2d42] shrink-0">
                            <div
                                role="group"
                                aria-label="Theme mode"
                                className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#1e1e2e] border border-[#2d2d42]"
                            >
                                <button
                                    type="button"
                                    onClick={() => setTheme('light')}
                                    aria-pressed={theme === 'light'}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                        theme === 'light'
                                            ? 'bg-[#A100FF] text-white shadow-[0_0_12px_rgba(161,0,255,0.35)]'
                                            : 'text-[#b4b4c7] hover:text-white hover:bg-[#262638]'
                                    }`}
                                >
                                    <FaSun size={12} />
                                    <span>Light</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setTheme('dark')}
                                    aria-pressed={theme === 'dark'}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                        theme === 'dark'
                                            ? 'bg-[#A100FF] text-white shadow-[0_0_12px_rgba(161,0,255,0.35)]'
                                            : 'text-[#b4b4c7] hover:text-white hover:bg-[#262638]'
                                    }`}
                                >
                                    <FaMoon size={11} />
                                    <span>Dark</span>
                                </button>
                            </div>
                        </div>

                        {/* Bottom Footer Row */}
                        <div className="px-2.5 py-2.5 border-t border-[#2d2d42] shrink-0">
                            {user ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        closeDrawer();
                                        logout();
                                    }}
                                    className="w-full px-3 py-2 rounded-lg text-[13px] font-medium text-[#b4b4c7] hover:bg-red-500/10 hover:text-red-400 flex items-center justify-center transition cursor-pointer"
                                >
                                    <span>Sign out</span>
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => {
                                        closeDrawer();
                                        openLogin();
                                    }}
                                    className="w-full px-3 py-2 rounded-lg text-[13px] font-medium text-[#e2b0ff] hover:bg-[#A100FF]/15 hover:text-white flex items-center justify-center transition cursor-pointer"
                                >
                                    <span>Sign in</span>
                                </button>
                            )}
                        </div>
                    </aside>
                </>
            )}
        </div>
    );
};

export default HamburgerMenu;
