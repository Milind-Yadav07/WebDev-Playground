import React, { createContext, useContext, useState, useCallback } from 'react';
import { FaCheckCircle, FaExclamationCircle, FaInfoCircle, FaTimes } from 'react-icons/fa';

const ToastContext = createContext();

export const useToast = () => {
    return useContext(ToastContext);
};

export const ToastProvider = ({ children }) => {
    const [toasts, setToasts] = useState([]);

    const addToast = useCallback((message, type = 'info') => {
        const id = Date.now() + Math.random();
        setToasts((prev) => [...prev, { id, message, type }]);

        setTimeout(() => {
            setToasts((prev) => prev.filter((toast) => toast.id !== id));
        }, 4000);
    }, []);

    const removeToast = useCallback((id) => {
        setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, []);

    const getIcon = (type) => {
        switch (type) {
            case 'success':
                return <FaCheckCircle className="text-emerald-400" />;
            case 'error':
                return <FaExclamationCircle className="text-red-400" />;
            case 'info':
            default:
                return <FaInfoCircle className="text-[#c86bff]" />;
        }
    };

    const getBorderAccent = (type) => {
        switch (type) {
            case 'success': return 'border-l-4 border-l-emerald-500';
            case 'error': return 'border-l-4 border-l-red-500';
            default: return 'border-l-4 border-l-[#A100FF]';
        }
    };

    return (
        <ToastContext.Provider value={{ addToast }}>
            {children}

            <div className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2.5 max-w-sm w-[calc(100%-2rem)] sm:w-96 pointer-events-none">
                {toasts.map((toast) => (
                    <div
                        key={toast.id}
                        role="status"
                        className={`toast-enter pointer-events-auto flex items-start gap-3 bg-[#1e1e2e] border border-[#34344a] ${getBorderAccent(toast.type)} px-4 py-3 rounded-xl shadow-2xl text-white text-xs font-medium`}
                    >
                        <div className="mt-0.5 text-base shrink-0">
                            {getIcon(toast.type)}
                        </div>
                        <div className="flex-1 leading-relaxed break-words">
                            {toast.message}
                        </div>
                        <button
                            type="button"
                            onClick={() => removeToast(toast.id)}
                            aria-label="Dismiss notification"
                            className="text-[#b4b4c7] hover:text-white p-0.5 transition cursor-pointer shrink-0"
                        >
                            <FaTimes size={11} />
                        </button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
};
