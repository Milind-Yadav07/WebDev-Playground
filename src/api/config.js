const rawBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
export const BASE_URL = rawBaseUrl.replace(/\/+$/, '');

