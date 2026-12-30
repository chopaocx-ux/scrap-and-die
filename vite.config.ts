import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages では /scrap-and-die/ 以下に置かれるため相対パスにする
  base: './',
  plugins: [react(), tailwindcss()],
})
