import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useEditor } from '../context/EditorContext';
import { useAuth } from '../context/AuthContext';
import HamburgerMenu from './HamburgerMenu';

const Navbar = () => {
    const { activeLanguage, languages } = useEditor();
    const { user } = useAuth();
    const location = useLocation();
    const isEditorPage = location.pathname === '/';

    const currentLangName = languages[activeLanguage]?.name || 'Python';

    return (
        <nav className="h-14 shrink-0 px-3 sm:px-5 bg-[#181824] border-b border-[#34344a] flex items-center justify-between z-50">
            {/* Brand Title */}
            <div className="flex items-center gap-2.5 shrink-0">
                <Link to="/" className="flex items-center gap-2.5 group">
                    <div className="w-8 h-8 rounded-lg bg-[#A100FF] text-white font-mono font-bold text-xs flex items-center justify-center shadow-[0_0_14px_rgba(161,0,255,0.45)]">
                        &lt;/&gt;
                    </div>
                    <h1 className="text-lg sm:text-xl font-normal tracking-wide text-white font-['Pacifico',cursive] group-hover:opacity-90 transition">
                        WebDev <span className="text-[#c86bff]">Playground</span>
                    </h1>
                </Link>
                {isEditorPage && (
                    <span className="hidden md:inline-block text-xs font-semibold text-[#b4b4c7] border-l border-[#34344a] pl-2.5">
                        {currentLangName} Online Compiler
                    </span>
                )}
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-2 sm:gap-2.5">
                {/* Sign In button when logged out; once signed in, profile & sign out live in the hamburger drawer */}
                {!user && (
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
