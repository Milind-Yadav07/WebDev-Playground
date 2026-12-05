const isLocalhost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const envUrl = import.meta.env.VITE_API_URL || '';
const isEnvLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(envUrl);

const rawBaseUrl = isLocalhost
    ? 'http://localhost:5000'
    : (envUrl && !isEnvLocal ? envUrl : 'https://webdev-playground-bol3.onrender.com');

export const BASE_URL = rawBaseUrl.replace(/\/+$/, '');



