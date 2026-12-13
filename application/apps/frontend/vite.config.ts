import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The API port is overridable so the demo can run beside the real database.
const api = `http://localhost:${process.env.API_PORT ?? 8080}`;
export default defineConfig({ plugins: [react()], server: { port: 5180, proxy: { '/api': api } } });
