import React, { useState } from 'react';
import { FaSignInAlt, FaTimes, FaSpinner } from 'react-icons/fa';

const JoinModal = ({ isOpen, onClose, onJoin }) => {
    const [inputValue, setInputValue] = useState('');
    const [isJoining, setIsJoining] = useState(false);

    if (!isOpen) return null;

    const handleJoin = async (e) => {
        e.preventDefault();
        if (inputValue.trim() && !isJoining) {
            setIsJoining(true);
            let id = inputValue.trim();
            try {
                const url = new URL(id);
                const roomParam = url.searchParams.get('room');
                if (roomParam) id = roomParam;
            } catch {
                // Input is a raw room ID rather than a full URL
            }

            await onJoin(id);
            setIsJoining(false);
            setInputValue('');
        }
    };

    return (
        <div className="fixed inset-0 z-[1800] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-[#1e1e2e] border border-[#34344a] rounded-2xl p-6 shadow-2xl">
                <div className="flex items-center justify-between mb-3">
                    <h2 className="text-lg font-bold text-white">Join Room</h2>
                    <button
                        onClick={onClose}
                        className="p-1.5 text-[#b4b4c7] hover:text-white transition cursor-pointer"
                    >
                        <FaTimes />
                    </button>
                </div>

                <p className="text-xs text-[#b4b4c7] mb-4 leading-relaxed">
                    Paste the Room ID or the complete URL shared by your colleague to join their live coding session.
                </p>

                <form onSubmit={handleJoin}>
                    <input
                        type="text"
                        placeholder="Enter Room ID or URL..."
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        className="w-full bg-[#262638] border border-[#34344a] focus:border-[#A100FF] text-white px-3.5 py-2.5 rounded-xl text-sm outline-none mb-5"
                        autoFocus
                    />

                    <div className="flex items-center justify-between gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={isJoining}
                            className="px-4 py-2 rounded-xl border border-[#34344a] text-xs font-semibold text-[#b4b4c7] hover:bg-[#262638] hover:text-white transition cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={isJoining || !inputValue.trim()}
                            className="px-5 py-2 rounded-xl bg-[#A100FF] hover:bg-[#7500C0] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer"
                        >
                            {isJoining ? <FaSpinner className="animate-spin" /> : <FaSignInAlt />}
                            <span>{isJoining ? 'Joining...' : 'Join Now'}</span>
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default JoinModal;
