import { fileURLToPath } from 'node:url';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // Only server integrations. Vite's browser envPrefix remains VITE_.
  const env = loadEnv(mode, process.cwd(), ['SUPABASE_', 'WHATSAPP_', 'RIDEZY_', 'RESEND_', 'EXOTEL_', 'TWILIO_']);
  for (const [key,value] of Object.entries(env)) {
    if (value) process.env[key] = value;
  }
  return {
    server: { port: 3000 },
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    plugins: [tanstackStart(), process.env.VERCEL === '1' && nitro({ preset: 'vercel' }), react()],
  };
});
