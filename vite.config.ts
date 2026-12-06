import { networkInterfaces } from 'node:os';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function detectLanIp(): string {
  const nets = networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '';
}

export default defineConfig({
  plugins: [react()],
  define: {
    __LAN_HOST__: JSON.stringify(detectLanIp()),
  },
  server: { host: '0.0.0.0' },
  preview: { host: '0.0.0.0' },
});
