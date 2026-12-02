import React, { useState, useEffect } from 'react';
import { FaCopy, FaCheck, FaTimes } from 'react-icons/fa';

const ShareModal = ({ isOpen, onClose, shareUrl }) => {
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const handleCopy = () => {
        navigator.clipboard.writeText(shareUrl).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    };

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-modal-title"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
            className="fixed inset-0 z-[1800] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
            <div className="w-full max-w-md bg-[#1e1e2e] border border-[#34344a] rounded-2xl p-6 shadow-2xl">
                <div className="flex items-center justify-between mb-3">
                    <h2 id="share-modal-title" className="text-lg font-bold text-white">Share Room</h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close share room modal"
                        className="p-1.5 text-[#b4b4c7] hover:text-white transition cursor-pointer"
                    >
                        <FaTimes />
                    </button>
                </div>

                <p className="text-xs text-[#b4b4c7] mb-4 leading-relaxed">
                    Invite others to code with you in real-time by sharing this link.
                </p>

                <div className="flex items-center gap-2 bg-[#262638] p-1.5 rounded-xl border border-[#34344a] mb-5">
                    <input
                        type="text"
                        value={shareUrl}
                        readOnly
                        className="flex-1 bg-transparent border-0 text-xs font-mono text-white px-2 outline-none"
                    />
                    <button
                        onClick={handleCopy}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold text-white inline-flex items-center gap-1.5 transition cursor-pointer ${
                            copied ? 'bg-emerald-600' : 'bg-[#A100FF] hover:bg-[#7500C0]'
                        }`}
                    >
                        {copied ? <FaCheck size={11} /> : <FaCopy size={11} />}
                        <span>{copied ? 'Copied!' : 'Copy'}</span>
                    </button>
                </div>

                <div className="flex justify-end">
                    <button
                        onClick={onClose}
                        className="px-5 py-2 rounded-xl border border-[#34344a] text-xs font-semibold text-white hover:border-[#A100FF] transition cursor-pointer"
                    >
                        Done
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ShareModal;
