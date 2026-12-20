import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [tailwindcss(), react()],
  // Hors de node_modules : le conteneur de dev y écrivait en root (plus de `vite` ni de `git checkout` ensuite sur
  // la machine), et des worktrees qui partagent un node_modules s'y marchaient dessus.
  cacheDir: process.env.VITE_CACHE_DIR || '.vite',
  server: {
    port: 5173,
    host: true,
    // Le serveur de l'agent est relayé sur le tailnet par `tailscale serve` du NAS.
    allowedHosts: ['.ts.net'],
    // scripts/local-stack.sh : le backend sous la même origine que les pages, comme derrière nginx en production.
    // xfwd nomme le visiteur au backend : la connexion de dev ne répond qu'à la machine, pas au réseau relayé ici.
    proxy: process.env.API_PROXY ? { '/api': { target: process.env.API_PROXY, xfwd: true } } : undefined,
    headers: {
      // Required for SharedArrayBuffer which Stockfish WASM may use
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cross-Origin-Opener-Policy': 'same-origin'
    }
  }
})
