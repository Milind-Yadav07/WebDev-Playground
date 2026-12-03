import React, { useState, useEffect, useCallback } from 'react';
import { FaTimes, FaSpinner, FaCode } from 'react-icons/fa';
import { useEditor } from '../context/EditorContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { BASE_URL } from '../api/config';

const SaveSnippetModal = ({ isOpen, onClose }) => {
    const {
        activeLanguage,
        languages,
        currentCode,
        html,
        css,
        js,
        activeSnippet,
        setActiveSnippet
    } = useEditor();
    const { user, openLogin } = useAuth();
    const { addToast } = useToast();

    const canUpdateExisting = Boolean(
        activeSnippet &&
        user &&
        activeSnippet.userId === user.id &&
        activeSnippet.language === activeLanguage
    );

    const [title, setTitle] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState('');

    const handleClose = useCallback(() => {
        if (isSaving) return;
        onClose();
    }, [isSaving, onClose]);

    useEffect(() => {
        if (!isOpen) return;
        setTitle(canUpdateExisting ? activeSnippet.title : '');
        setError('');
    }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') handleClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, handleClose]);

    if (!isOpen) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        const trimmedTitle = title.trim();
        if (!trimmedTitle) {
            setError('Please enter a title for your program.');
            return;
        }
        if (!user?.token) {
            onClose();
            openLogin();
            return;
        }

        setIsSaving(true);
        setError('');

        const isUpdate = canUpdateExisting && trimmedTitle === activeSnippet.title;
        const url = isUpdate
            ? `${BASE_URL}/api/snippets/${activeSnippet.snippetId}`
            : `${BASE_URL}/api/snippets`;

        const payload = {
            title: trimmedTitle,
            language: activeLanguage,
            code: activeLanguage === 'web' ? '' : currentCode,
            html: activeLanguage === 'web' ? html : '',
            css: activeLanguage === 'web' ? css : '',
            js: activeLanguage === 'web' ? js : ''
        };

        try {
            const response = await fetch(url, {
                method: isUpdate ? 'PUT' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${user.token}`
                },
                body: JSON.stringify(payload)
            });

            if (response.status === 401 || response.status === 403) {
                onClose();
                openLogin();
                addToast('Session expired. Please sign in again.', 'error');
                return;
            }

            const contentType = response.headers.get('content-type') || '';
            let data = null;
            if (contentType.includes('application/json')) {
                try {
                    data = await response.json();
                } catch {
                    data = null;
                }
            }

            if (!response.ok) {
                const fallbackMsg = response.status >= 500
                    ? 'Server is waking up or temporarily unavailable. Please try again.'
                    : 'Failed to save program';
                throw new Error(data?.error || fallbackMsg);
            }

            if (!data?.snippetId) {
                throw new Error('Unexpected response from server. Please try again.');
            }

            if (isUpdate) {
                setActiveSnippet({
                    snippetId: data.snippetId,
                    title: data.title,
                    language: data.language,
                    userId: data.userId,
                    authorUsername: data.authorUsername
                });
            }

            addToast('Program saved successfully!', 'success');
            onClose();
        } catch (err) {
            if (err instanceof TypeError) {
                setError('Unable to reach server. Please check your connection and try again.');
            } else {
                setError(err.message || 'Could not save program. Please try again.');
            }
        } finally {
            setIsSaving(false);
        }
    };

    const langLabel = languages[activeLanguage]?.name || activeLanguage.toUpperCase();

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="save-snippet-title"
            onClick={(e) => {
                if (e.target === e.currentTarget) handleClose();
            }}
            className="backdrop-enter fixed inset-0 z-[1900] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
            <div className="modal-enter w-full max-w-md bg-[#1e1e2e] border border-[#34344a] rounded-2xl p-6 shadow-2xl">
                <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                        <h2 id="save-snippet-title" className="text-lg font-bold text-white">
                            Save Program
                        </h2>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#A100FF]/20 text-[#e2b0ff] border border-[#A100FF]/40">
                            {langLabel}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        disabled={isSaving}
                        aria-label="Close save program modal"
                        className="p-1.5 text-[#b4b4c7] hover:text-white disabled:opacity-40 transition cursor-pointer"
                    >
                        <FaTimes />
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <p className="text-xs text-[#b4b4c7] mb-4 leading-relaxed">
                        Save your {langLabel} code to access it later from any device.
                    </p>

                    {error && (
                        <div className="p-2.5 mb-4 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-medium text-center">
                            {error}
                        </div>
                    )}

                    <div className="mb-5">
                        <label
                            htmlFor="save-snippet-input"
                            className="block text-xs font-semibold text-[#b4b4c7] mb-1.5"
                        >
                            Program Title
                        </label>
                        <div className="flex items-center gap-2.5 bg-[#262638] px-3 py-2 rounded-xl border border-[#34344a] focus-within:border-[#A100FF]">
                            <FaCode className="text-[#b4b4c7] text-xs shrink-0" />
                            <input
                                id="save-snippet-input"
                                type="text"
                                placeholder={`e.g. Binary Search in ${langLabel}`}
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                maxLength={80}
                                disabled={isSaving}
                                className="flex-1 bg-transparent border-0 outline-none text-sm text-white"
                                autoFocus
                            />
                        </div>
                    </div>

                    <div className="flex items-center justify-between gap-2.5">
                        <button
                            type="button"
                            onClick={handleClose}
                            disabled={isSaving}
                            className="px-4 py-2 rounded-xl border border-[#34344a] text-xs font-semibold text-[#b4b4c7] hover:bg-[#262638] hover:text-white transition cursor-pointer"
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            disabled={isSaving || !title.trim()}
                            className="px-5 py-2 rounded-xl bg-[#A100FF] hover:bg-[#7500C0] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-[0_0_12px_rgba(161,0,255,0.35)] transition cursor-pointer"
                        >
                            {isSaving && <FaSpinner className="animate-spin" />}
                            <span>{isSaving ? 'Saving...' : 'Save'}</span>
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default SaveSnippetModal;
