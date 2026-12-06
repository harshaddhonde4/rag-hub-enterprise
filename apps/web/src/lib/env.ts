export const API_BASE =
  (typeof __VITE_API_URL__ !== 'undefined' && __VITE_API_URL__) ||
  (typeof process !== 'undefined' && process.env?.VITE_API_URL) ||
  'http://localhost:4000/api';
