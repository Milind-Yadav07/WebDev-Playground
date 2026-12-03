import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    FaArrowLeft,
    FaSearch,
    FaTrash,
    FaCode,
    FaSpinner
} from 'react-icons/fa';
import Navbar from '../components/Navbar';
import { useEditor } from '../context/EditorContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { BASE_URL } from '../api/config';

const LANG_META = {
    python: { label: 'Python', file: 'main.py', dot: 'bg-[#FFD43B]', badge: 'text-[#FFD43B] bg-[#FFD43B]/10 border-[#FFD43B]/30' },
    c: { label: 'C', file: 'main.c', dot: 'bg-[#659AD2]', badge: 'text-[#659AD2] bg-[#659AD2]/10 border-[#659AD2]/30' },
    cpp: { label: 'C++', file: 'main.cpp', dot: 'bg-[#38BDF8]', badge: 'text-[#38BDF8] bg-[#38BDF8]/10 border-[#38BDF8]/30' },
    java: { label: 'Java', file: 'Main.java', dot: 'bg-[#F89820]', badge: 'text-[#F89820] bg-[#F89820]/10 border-[#F89820]/30' },
    javascript: { label: 'JavaScript', file: 'index.js', dot: 'bg-[#F7DF1E]', badge: 'text-[#F7DF1E] bg-[#F7DF1E]/10 border-[#F7DF1E]/30' },
    web: { label: 'HTML/CSS/JS', file: 'index.html', dot: 'bg-[#E34F26]', badge: 'text-[#E34F26] bg-[#E34F26]/10 border-[#E34F26]/30' }
};

const FILTER_OPTIONS = [
    { id: 'all', label: 'All' },
    { id: 'python', label: 'Python' },
    { id: 'c', label: 'C' },
    { id: 'cpp', label: 'C++' },
    { id: 'java', label: 'Java' },
    { id: 'javascript', label: 'JavaScript' },
    { id: 'web', label: 'HTML/CSS/JS' }
];

function getCodePreview(snippet) {
    const raw = snippet.language === 'web'
        ? (snippet.html || snippet.css || snippet.js || '')
        : (snippet.code || '');
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(0, 3);
    return lines.join('\n') || '// Empty program';
}

const SavedProgramsPage = () => {
    const { activeSnippet, loadSnippet, clearActiveSnippet } = useEditor();
    const { user } = useAuth();
    const { addToast } = useToast();
    const navigate = useNavigate();

    const [snippets, setSnippets] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedLang, setSelectedLang] = useState('all');

    useEffect(() => {
        if (!user?.token) return;
        let cancelled = false;

        const fetchSnippets = async () => {
            setIsLoading(true);
            setError('');
            try {
                const res = await fetch(`${BASE_URL}/api/snippets`, {
                    headers: { 'Authorization': `Bearer ${user.token}` }
                });
                const contentType = res.headers.get('content-type') || '';
                const data = contentType.includes('application/json') ? await res.json() : null;

                if (!res.ok) {
                    throw new Error(data?.error || 'Could not load saved programs.');
                }
                if (!cancelled) {
                    setSnippets(Array.isArray(data) ? data : []);
                }
            } catch (err) {
                if (!cancelled) {
                    setError(err.message || 'Unable to reach server. Please try again.');
                }
            } finally {
                if (!cancelled) {
                    setIsLoading(false);
                }
            }
        };

        fetchSnippets();
        return () => { cancelled = true; };
    }, [user]);

    const filteredSnippets = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return snippets.filter((s) => {
            if (selectedLang !== 'all' && s.language !== selectedLang) return false;
            if (!q) return true;
            return (
                s.title?.toLowerCase().includes(q) ||
                s.language?.toLowerCase().includes(q)
            );
        });
    }, [snippets, searchQuery, selectedLang]);

    const handleOpenSnippet = (snippet) => {
        loadSnippet(snippet);
        addToast(`Loaded "${snippet.title}"`, 'success');
        navigate(`/?snippet=${encodeURIComponent(snippet.snippetId)}`);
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
                setSnippets((prev) => prev.filter((s) => s.snippetId !== snippetId));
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

    return (
        <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#181824] text-white">
            <Navbar />

            <main className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 sm:py-8">
                <div className="max-w-6xl mx-auto">
                    {/* Header Row */}
                    <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#2d2d42]">
                        <div>
                            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                                Saved Programs
                            </h1>
                            <p className="text-xs sm:text-sm text-[#9e9eb3] mt-1">
                                Open and manage your cloud-saved programs across all 6 compilers.
                            </p>
                        </div>

                        <Link
                            to="/"
                            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#34344a] bg-[#222233] hover:border-[#A100FF] text-xs font-semibold text-[#e2e2f0] hover:text-white transition"
                        >
                            <FaArrowLeft size={10} />
                            <span>Back to Editor</span>
                        </Link>
                    </div>

                    {!user ? (
                        /* Signed-out state */
                        <div className="mt-12 max-w-md mx-auto bg-[#1e1e2e] border border-[#34344a] rounded-2xl p-8 text-center shadow-xl">
                            <div className="w-12 h-12 rounded-xl bg-[#A100FF]/15 border border-[#A100FF]/35 text-[#c86bff] flex items-center justify-center mx-auto mb-4">
                                <FaCode size={20} />
                            </div>
                            <h2 className="text-lg font-bold text-white mb-1.5">Sign in to view your programs</h2>
                            <p className="text-xs text-[#9e9eb3] leading-relaxed mb-5">
                                Sign in to save programs to the cloud and access them anytime from any device.
                            </p>
                            <Link
                                to="/login"
                                className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#A100FF] hover:bg-[#7500C0] text-white text-xs font-semibold shadow-[0_4px_16px_rgba(161,0,255,0.35)] transition"
                            >
                                Sign in
                            </Link>
                        </div>
                    ) : (
                        <>
                            {/* Search & Language Filter Toolbar */}
                            <div className="mt-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 bg-[#222233] border border-[#34344a] focus-within:border-[#A100FF] focus-within:ring-2 focus-within:ring-[#A100FF]/20 px-3.5 py-2 rounded-lg w-full lg:max-w-sm transition">
                                    <FaSearch size={12} className="text-[#8e8ea6] shrink-0" />
                                    <input
                                        type="text"
                                        placeholder="Find a saved program..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="flex-1 bg-transparent border-0 outline-none text-xs sm:text-sm text-white placeholder:text-[#767690]"
                                    />
                                </div>

                                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                                    {FILTER_OPTIONS.map((opt) => {
                                        const isActive = selectedLang === opt.id;
                                        return (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                onClick={() => setSelectedLang(opt.id)}
                                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer shrink-0 ${
                                                    isActive
                                                        ? 'bg-[#A100FF] border-[#A100FF] text-white'
                                                        : 'bg-[#222233] border-[#34344a] text-[#b4b4c7] hover:border-[#A100FF]/60 hover:text-white'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {error && (
                                <div className="mt-5 p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-medium">
                                    {error}
                                </div>
                            )}

                            {/* Program Cards Grid */}
                            {isLoading ? (
                                <div className="mt-16 flex flex-col items-center justify-center gap-3 text-[#9e9eb3]">
                                    <FaSpinner className="animate-spin text-[#c86bff]" size={22} />
                                    <span className="text-xs font-medium">Loading your saved programs...</span>
                                </div>
                            ) : filteredSnippets.length > 0 ? (
                                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                                    {filteredSnippets.map((snippet) => {
                                        const meta = LANG_META[snippet.language] || {
                                            label: snippet.language,
                                            file: 'main.txt',
                                            dot: 'bg-[#c86bff]',
                                            badge: 'text-[#e2b0ff] bg-[#A100FF]/15 border-[#A100FF]/40'
                                        };
                                        const isCurrent = activeSnippet?.snippetId === snippet.snippetId;
                                        const preview = getCodePreview(snippet);

                                        return (
                                            <div
                                                key={snippet.snippetId}
                                                onClick={() => handleOpenSnippet(snippet)}
                                                className={`group relative overflow-hidden flex flex-col bg-gradient-to-b from-[#212134] to-[#1a1a29] border rounded-xl p-3.5 transition-all duration-200 cursor-pointer hover:-translate-y-0.5 hover:border-[#A100FF]/80 hover:shadow-[0_10px_28px_rgba(161,0,255,0.16)] ${
                                                    isCurrent ? 'border-[#A100FF]' : 'border-[#32324a]'
                                                }`}
                                            >
                                                {/* Card Header */}
                                                <div className="flex items-start justify-between gap-2 mb-2.5">
                                                    <div className="min-w-0 flex-1">
                                                        <h3
                                                            className="text-[13px] font-semibold text-white group-hover:text-[#e2b0ff] truncate leading-snug transition"
                                                            title={snippet.title}
                                                        >
                                                            {snippet.title}
                                                        </h3>
                                                        <p className="text-[10px] text-[#8585a0] mt-0.5">
                                                            {new Date(snippet.updatedAt || snippet.createdAt).toLocaleDateString()}
                                                        </p>
                                                    </div>

                                                    <span className={`inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border shrink-0 ${meta.badge}`}>
                                                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                                                        {meta.label}
                                                    </span>
                                                </div>

                                                {/* Compact Mini-IDE Code Preview */}
                                                <div className="relative rounded-lg bg-[#13131f] border border-[#2a2a40] overflow-hidden mb-3">
                                                    <div className="flex items-center justify-between px-2.5 py-1 bg-[#181826] border-b border-[#252538]">
                                                        <div className="flex items-center gap-1">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-[#ff5f56]/75" />
                                                            <span className="w-1.5 h-1.5 rounded-full bg-[#ffbd2e]/75" />
                                                            <span className="w-1.5 h-1.5 rounded-full bg-[#27c93f]/75" />
                                                        </div>
                                                        <span className="text-[9px] font-mono text-[#7a7a96]">
                                                            {meta.file}
                                                        </span>
                                                    </div>
                                                    <pre className="px-2.5 py-2 text-[10.5px] leading-relaxed font-mono text-[#bdbdd4] h-[64px] overflow-hidden whitespace-pre-wrap break-words select-none">
                                                        {preview}
                                                    </pre>
                                                    <div
                                                        aria-hidden="true"
                                                        className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-[#13131f] to-transparent"
                                                    />
                                                </div>

                                                {/* Card Footer Actions */}
                                                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#2b2b40]">
                                                    <span className="text-[11px] font-semibold text-[#c86bff] group-hover:text-[#e2b0ff] transition">
                                                        Open &rarr;
                                                    </span>

                                                    <button
                                                        type="button"
                                                        onClick={(e) => handleDeleteSnippet(e, snippet.snippetId)}
                                                        className="p-1.5 rounded-md bg-[#26263a]/80 border border-[#34344c] text-[#9e9eb8] hover:text-red-400 hover:border-red-500/40 transition cursor-pointer"
                                                        title="Delete program"
                                                    >
                                                        <FaTrash size={10} />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <div className="mt-10 max-w-md mx-auto bg-[#1e1e2e] border border-[#34344a] rounded-2xl p-7 text-center shadow-lg">
                                    <img
                                        src="/no-program.svg"
                                        alt="No saved programs"
                                        className="w-48 max-w-full h-auto mx-auto mb-4 select-none pointer-events-none"
                                    />
                                    <h3 className="text-sm font-bold text-white mb-1">
                                        {snippets.length === 0 ? 'No saved programs yet' : 'No matching programs'}
                                    </h3>
                                    <p className="text-xs text-[#9e9eb3] leading-relaxed mb-4">
                                        {snippets.length === 0
                                            ? 'Write code in any compiler and click Save to store it here.'
                                            : 'Try clearing your search or selecting another language filter.'}
                                    </p>
                                    {snippets.length === 0 ? (
                                        <Link
                                            to="/"
                                            className="inline-flex items-center px-4 py-2 rounded-lg bg-[#A100FF] hover:bg-[#7500C0] text-white text-xs font-semibold transition"
                                        >
                                            Go to Editor
                                        </Link>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSearchQuery('');
                                                setSelectedLang('all');
                                            }}
                                            className="px-4 py-2 rounded-lg border border-[#34344a] bg-[#262638] hover:border-[#A100FF] text-white text-xs font-semibold transition cursor-pointer"
                                        >
                                            Clear filters
                                        </button>
                                    )}
                                </div>
                            )}
                        </>
                    )}
                </div>
            </main>
        </div>
    );
};

export default SavedProgramsPage;
