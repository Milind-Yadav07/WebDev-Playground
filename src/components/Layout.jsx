import React, { useState, useEffect } from 'react';
import CodeEditor from './CodeEditor';
import Preview from './Preview';
import ErrorBoundary from './ErrorBoundary';
import SaveSnippetModal from './SaveSnippetModal';
import { useEditor } from '../context/EditorContext';
import { useRoom } from '../context/RoomContext';
import { useToast } from '../context/ToastContext';
import { BASE_URL } from '../api/config';
import {
    FaPython,
    FaJava,
    FaJs,
    FaHtml5,
    FaPlay,
    FaSpinner,
    FaCopy,
    FaCheck,
    FaCode,
    FaTerminal,
    FaSave,
    FaShareAlt,
    FaTimes,
    FaLock
} from 'react-icons/fa';


const SIDEBAR_LANGUAGES = [
    {
        id: 'python',
        label: 'Python',
        badge: <FaPython size={19} className="text-[#FFD43B] drop-shadow-[0_1px_2px_rgba(55,118,171,0.8)]" />
    },
    {
        id: 'c',
        label: 'C',
        badge: <span className="font-extrabold text-xs text-[#659AD2]">C</span>
    },
    {
        id: 'cpp',
        label: 'C++',
        badge: <span className="font-extrabold text-xs text-[#38BDF8]">C++</span>
    },
    {
        id: 'java',
        label: 'Java',
        badge: <FaJava size={20} className="text-[#F89820]" />
    },
    {
        id: 'javascript',
        label: 'JavaScript',
        badge: <FaJs size={19} className="text-[#F7DF1E]" />
    },
    {
        id: 'web',
        label: 'HTML/CSS/JS',
        badge: <FaHtml5 size={19} className="text-[#E34F26]" />
    }
];

const Layout = () => {
    const {
        activeLanguage,
        setActiveLanguage,
        languages,
        currentCode,
        setCurrentCode,
        html, setHtml,
        css, setCss,
        js, setJs,
        isRunning,
        activeSnippet,
        loadSnippet,
        clearActiveSnippet
    } = useEditor();
    const { user, setIsAuthModalOpen, isReadOnly, runCodeWithSync } = useRoom();

    const { addToast } = useToast();


    const [activeWebTab, setActiveWebTab] = useState('html');
    const [copied, setCopied] = useState(false);
    const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
    const [mobilePanel, setMobilePanel] = useState('editor'); // 'editor' | 'output'
    const [isMobile, setIsMobile] = useState(false);

    useEffect(() => {
        const checkMobile = () => {
            setIsMobile(window.innerWidth <= 768);
        };
        checkMobile();
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);

    // Automatically load a shared program when opening a `?snippet=<id>` URL
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const snippetId = params.get('snippet');
        if (!snippetId) return;

        let cancelled = false;
        const fetchSharedSnippet = async () => {
            try {
                const res = await fetch(`${BASE_URL}/api/snippets/${encodeURIComponent(snippetId)}`);
                if (!res.ok) {
                    if (!cancelled) addToast('Shared program not found or deleted.', 'error');
                    return;
                }
                const data = await res.json();
                if (!cancelled) {
                    loadSnippet(data);
                    addToast(`Loaded "${data.title}" by ${data.authorUsername}`, 'success');
                }
            } catch {
                if (!cancelled) addToast('Could not load shared program.', 'error');
            }
        };
        fetchSharedSnippet();
        return () => { cancelled = true; };
    }, [loadSnippet, addToast]);

    const getActiveEditorValue = () => {
        if (activeLanguage !== 'web') return currentCode;
        if (activeWebTab === 'html') return html;
        if (activeWebTab === 'css') return css;
        return js;
    };

    const handleEditorChange = (val) => {
        if (activeLanguage !== 'web') {
            setCurrentCode(val);
            return;
        }
        if (activeWebTab === 'html') setHtml(val);
        else if (activeWebTab === 'css') setCss(val);
        else setJs(val);
    };

    const handleCopy = () => {
        navigator.clipboard.writeText(getActiveEditorValue());
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleSaveClick = () => {
        if (!user) {
            setIsAuthModalOpen(true);
            addToast('Please sign in to save your programs.', 'info');
            return;
        }
        setIsSaveModalOpen(true);
    };

    const handleShareActiveSnippet = () => {
        if (!activeSnippet) return;
        const shareUrl = `${window.location.origin}${window.location.pathname}?snippet=${activeSnippet.snippetId}`;
        navigator.clipboard.writeText(shareUrl);
        addToast('Shareable program link copied to clipboard!', 'success');
    };

    const handleRunClick = () => {
        runCodeWithSync();
        if (isMobile) {
            setMobilePanel('output');
        }
    };


    const activeLangMeta = languages[activeLanguage] || languages.python;
    const editorSyntaxLang = activeLanguage === 'web' ? activeWebTab : activeLanguage;

    const renderLanguageSidebar = () => (
        <aside className="w-full md:w-14 h-12 md:h-full bg-[#181824] border-b md:border-b-0 md:border-r border-[#34344a] flex md:flex-col items-center justify-start sm:justify-center md:justify-start px-2.5 md:px-0 md:py-3 gap-2 shrink-0 overflow-x-auto">
            {SIDEBAR_LANGUAGES.map((item) => {
                const isActive = activeLanguage === item.id;
                return (
                    <div
                        key={item.id}
                        className="relative md:w-full flex items-center justify-center shrink-0"
                    >
                        {isActive && (
                            <span
                                aria-hidden="true"
                                className="hidden md:block absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[#A100FF]"
                            />
                        )}
                        <button
                            type="button"
                            onClick={() => setActiveLanguage(item.id)}
                            aria-pressed={isActive}
                            className={`w-9 h-9 md:w-10 md:h-10 rounded-lg bg-[#262638] flex items-center justify-center shrink-0 transition cursor-pointer ${
                                isActive
                                    ? 'border-2 border-[#A100FF]'
                                    : 'border border-[#34344a] hover:border-[#A100FF]/60'
                            }`}
                            title={`${item.label} Online Compiler`}
                        >
                            {item.badge}
                        </button>
                    </div>
                );
            })}
        </aside>
    );

    const renderEditorPane = () => (
        <div className="flex-1 min-w-0 h-full flex flex-col bg-[#1e1e2e] md:border-r border-[#34344a]">
            {/* Top Bar with File Tab, Active Snippet Pill, Save & Run Buttons */}
            <div className="h-11 bg-[#181824] border-b border-[#34344a] flex items-center justify-between pr-3 shrink-0 gap-2">
                <div className="flex items-stretch h-full overflow-x-auto min-w-0">
                    {activeLanguage !== 'web' ? (
                        <div className="inline-flex items-center px-4 text-xs sm:text-sm font-semibold bg-[#1e1e2e] text-white border-r border-[#34344a] border-t-2 border-t-[#A100FF] shrink-0">
                            {activeLangMeta.fileName}
                        </div>
                    ) : (
                        [
                            { key: 'html', file: 'index.html' },
                            { key: 'css', file: 'style.css' },
                            { key: 'javascript', file: 'script.js' }
                        ].map((tab) => {
                            const isTabActive = activeWebTab === tab.key;
                            return (
                                <button
                                    key={tab.key}
                                    onClick={() => setActiveWebTab(tab.key)}
                                    className={`inline-flex items-center px-3.5 text-xs sm:text-sm font-semibold border-r border-[#34344a] border-t-2 transition cursor-pointer shrink-0 ${
                                        isTabActive
                                            ? 'bg-[#1e1e2e] text-white border-t-[#A100FF]'
                                            : 'bg-transparent text-[#b4b4c7] border-t-transparent hover:text-white'
                                    }`}
                                >
                                    {tab.file}
                                </button>
                            );
                        })
                    )}

                    {/* Read-Only Room Indicator for Guests */}
                    {isReadOnly && (
                        <div
                            className="inline-flex items-center gap-1.5 px-2.5 my-1.5 ml-2.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-xs font-semibold text-amber-300 shrink-0"
                            title="Room admin has locked editing. You can watch changes and run code."
                        >
                            <FaLock size={10} />
                            <span className="hidden sm:inline">View-Only Mode</span>
                        </div>
                    )}

                    {/* Loaded Cloud Snippet Indicator */}
                    {!isReadOnly && activeSnippet && activeSnippet.language === activeLanguage && (

                        <div className="hidden lg:inline-flex items-center gap-1.5 px-2.5 my-1.5 ml-2.5 rounded-md bg-[#262638] border border-[#34344a] text-xs text-[#e2b0ff] max-w-[200px]">
                            <span className="truncate font-medium" title={activeSnippet.title}>
                                {activeSnippet.title}
                            </span>
                            <button
                                onClick={handleShareActiveSnippet}
                                className="text-[#b4b4c7] hover:text-white transition cursor-pointer shrink-0"
                                title="Copy Shareable Link"
                            >
                                <FaShareAlt size={10} />
                            </button>
                            <button
                                onClick={clearActiveSnippet}
                                className="text-[#b4b4c7] hover:text-red-400 transition cursor-pointer shrink-0"
                                title="Detach Saved Program"
                            >
                                <FaTimes size={10} />
                            </button>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <button
                        onClick={handleCopy}
                        className="w-8 h-8 rounded border border-[#34344a] bg-[#262638] text-[#b4b4c7] hover:border-[#A100FF] hover:text-white flex items-center justify-center transition cursor-pointer"
                        title="Copy Code"
                    >
                        {copied ? <FaCheck size={12} className="text-[#e2b0ff]" /> : <FaCopy size={12} />}
                    </button>

                    <button
                        onClick={handleSaveClick}
                        className="inline-flex items-center gap-1.5 border border-[#34344a] bg-[#262638] hover:border-[#A100FF] text-white hover:text-[#e2b0ff] font-semibold text-xs sm:text-sm px-3 py-1.5 rounded transition cursor-pointer"
                        title="Save Program to Cloud"
                    >
                        <FaSave size={11} />
                        <span className="hidden sm:inline">Save</span>
                    </button>

                    <button
                        onClick={handleRunClick}
                        disabled={isRunning}
                        className="inline-flex items-center gap-1.5 bg-[#A100FF] hover:bg-[#7500C0] disabled:opacity-60 text-white font-semibold text-xs sm:text-sm px-4 py-1.5 rounded transition cursor-pointer shadow-[0_0_14px_rgba(161,0,255,0.4)]"
                        title="Compile & Run Code"
                    >
                        {isRunning ? (
                            <>
                                <FaSpinner className="animate-spin" size={12} />
                                <span>Running...</span>
                            </>
                        ) : (
                            <>
                                <FaPlay size={10} />
                                <span>Run</span>
                            </>
                        )}
                    </button>
                </div>
            </div>

            <div className="flex-1 min-h-0 overflow-hidden">
                <ErrorBoundary>
                    <CodeEditor
                        language={editorSyntaxLang}
                        value={getActiveEditorValue()}
                        onChange={handleEditorChange}
                        readOnly={isReadOnly}
                    />
                </ErrorBoundary>
            </div>

        </div>
    );

    return (
        <>
            {isMobile ? (
                <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                    {renderLanguageSidebar()}
                    <div className="flex border-b border-[#34344a] bg-[#181824] shrink-0">
                        {[
                            { key: 'editor', label: 'Code', icon: <FaCode /> },
                            { key: 'output', label: 'Output', icon: <FaTerminal /> }
                        ].map(({ key, label, icon }) => (
                            <button
                                key={key}
                                onClick={() => setMobilePanel(key)}
                                className={`flex-1 py-2.5 text-xs font-semibold uppercase flex items-center justify-center gap-1.5 border-b-2 transition cursor-pointer ${
                                    mobilePanel === key
                                        ? 'bg-[#262638] border-[#A100FF] text-[#e2b0ff]'
                                        : 'border-transparent text-[#b4b4c7]'
                                }`}
                            >
                                {icon} {label}
                            </button>
                        ))}
                    </div>
                    <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                        <div className={mobilePanel === 'editor' ? 'flex-1 min-h-0 flex flex-col' : 'hidden'}>
                            {renderEditorPane()}
                        </div>
                        <div className={mobilePanel === 'output' ? 'flex-1 min-h-0 flex flex-col' : 'hidden'}>
                            <Preview />
                        </div>
                    </div>
                </div>
            ) : (
                <div className="flex-1 flex min-h-0 w-full overflow-hidden">
                    {renderLanguageSidebar()}

                    <div className="flex-1 flex min-w-0 h-full overflow-hidden">
                        {renderEditorPane()}

                        <div className="flex-1 min-w-0 h-full flex flex-col bg-[#1e1e2e]">
                            <Preview />
                        </div>
                    </div>
                </div>
            )}

            <SaveSnippetModal
                isOpen={isSaveModalOpen}
                onClose={() => setIsSaveModalOpen(false)}
            />
        </>
    );
};

export default Layout;
