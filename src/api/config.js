const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const rawBaseUrl = isLocalhost
    ? 'http://localhost:5000'
    : (import.meta.env.VITE_API_URL || 'https://webdev-playground-ibov.onrender.com');

export const BASE_URL = rawBaseUrl.replace(/\/+$/, '');


