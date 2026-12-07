// Variables d'environnement (voir .env.example)
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api'
export const USE_MOCKS = (import.meta.env.VITE_USE_MOCKS ?? 'true') !== 'false'
export const SITE_URL = import.meta.env.VITE_SITE_URL ?? 'http://localhost:5173'
