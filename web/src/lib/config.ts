/** The ChatWave API (Express + Socket.io). Set NEXT_PUBLIC_API_URL for the deployed server. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4100').replace(/\/$/, '');

/** Turn a server path like /uploads/abc.jpg into a full URL. */
export const assetUrl = (path: string) => (/^(https?:|blob:|data:)/.test(path) ? path : `${API_URL}${path}`);
