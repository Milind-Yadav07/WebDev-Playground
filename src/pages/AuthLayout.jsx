import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FaArrowLeft, FaCheck, FaChevronUp, FaChevronDown } from 'react-icons/fa';

const FEATURE_HIGHLIGHTS = [
    {
        title: '6-Language Online Compiler',
        description: 'Write and execute Python, C, C++, Java, JavaScript, and HTML/CSS/JS directly in your browser.'
    },
    {
        title: 'Interactive Live Terminal',
        description: 'Run programs with inline terminal input prompts—type values and press Enter with zero setup.'
    },
    {
        title: 'Cloud Code Snippets',
        description: 'Save and organize your programs securely in PostgreSQL and reopen them anytime.'
    },
    {
        title: 'Instant Zero-Setup Workspace',
        description: 'Download your files or switch across 6 compilers with persistent output per language.'
    }
];

const AuthLayout = ({ children }) => {
    const [showFeatures, setShowFeatures] = useState(true);

    return (
        <div className="h-screen w-screen flex bg-[#05050b] overflow-hidden">
            {/* Left 50%: Dark Space Artwork + WebDev Playground Feature Highlights */}
            <div
                data-keep-dark="true"
                className="hidden lg:flex lg:w-1/2 relative flex-col justify-start bg-[#05050b] overflow-hidden select-none"
            >
                <img
                    src="/auth-space-panel.jpg"
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover object-bottom pointer-events-none"
                />
                <div
                    aria-hidden="true"
                    className="absolute inset-x-0 top-0 h-[62%] bg-gradient-to-b from-[#05050b]/95 via-[#05050b]/75 to-transparent pointer-events-none"
                />

                <div className="relative z-10 w-full max-w-[460px] mx-auto px-8 pt-10 xl:pt-12">
                    <Link to="/" className="inline-flex items-center gap-2.5 mb-4 group">
                        <div className="w-7 h-7 rounded-lg bg-[#A100FF] text-white font-mono font-bold text-[11px] flex items-center justify-center shadow-[0_0_14px_rgba(161,0,255,0.55)]">
                            &lt;/&gt;
                        </div>
                        <span className="text-xl font-normal tracking-wide text-white font-['Pacifico',cursive] group-hover:opacity-90 transition">
                            WebDev <span className="text-[#c86bff]">Playground</span>
                        </span>
                    </Link>

                    <p className="text-sm text-[#c4c4d8] leading-relaxed">
                        Explore WebDev Playground&apos;s core features for students and developers.
                    </p>

                    <button
                        type="button"
                        onClick={() => setShowFeatures((prev) => !prev)}
                        className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-white hover:text-[#e2b0ff] transition cursor-pointer"
                    >
                        <span>See what&apos;s included</span>
                        {showFeatures ? <FaChevronUp size={10} /> : <FaChevronDown size={10} />}
                    </button>

                    {showFeatures && (
                        <ul className="mt-4 space-y-3.5">
                            {FEATURE_HIGHLIGHTS.map((item) => (
                                <li key={item.title} className="flex items-start gap-2.5">
                                    <FaCheck size={11} className="text-[#c86bff] mt-1 shrink-0" />
                                    <div>
                                        <p className="text-[13px] font-semibold text-white leading-snug">
                                            {item.title}
                                        </p>
                                        <p className="text-xs text-[#a9a9c2] leading-relaxed mt-0.5">
                                            {item.description}
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>

            {/* Right 50%: Cohesive Dark-Charcoal Form Page */}
            <div className="flex-1 bg-[#181824] text-white lg:border-l lg:border-[#2d2d42] flex flex-col h-full overflow-y-auto">
                <header className="flex items-center justify-between px-6 sm:px-8 pt-5 pb-2 shrink-0">
                    <Link to="/" className="inline-flex items-center gap-2 lg:hidden">
                        <div className="w-7 h-7 rounded-lg bg-[#A100FF] text-white font-mono font-bold text-[11px] flex items-center justify-center shadow-[0_0_12px_rgba(161,0,255,0.45)]">
                            &lt;/&gt;
                        </div>
                        <span className="text-base font-normal text-white font-['Pacifico',cursive]">
                            WebDev <span className="text-[#c86bff]">Playground</span>
                        </span>
                    </Link>

                    <Link
                        to="/"
                        className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#34344a] bg-[#222233] text-xs font-medium text-[#b4b4c7] hover:text-white hover:border-[#A100FF] transition"
                    >
                        <FaArrowLeft size={10} />
                        <span>Back to Editor</span>
                    </Link>
                </header>

                <main className="flex-1 flex items-center justify-center px-6 sm:px-10 py-8">
                    <div className="modal-enter w-full max-w-[400px]">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
};

export default AuthLayout;
