import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// A portable build can be opened from disk. The optional personal build is
// produced separately, so the public build never reads local save data.
export default defineConfig({
  base: './',
  publicDir: false,
  assetsInclude: ['**/*.gz'],
  plugins: [react(), viteSingleFile()],
  build: { target: 'es2022', assetsInlineLimit: 10_000_000, reportCompressedSize: false },
  server: {
    fs: {
      deny: [
        '.env',
        '.env.*',
        '**/.git/**',
        '**/.local/**',
        '**/.cache/**',
        '**/*.{[zZ][iI][pP],[sS][aA][vV],[jJ][sS][aA][vV],pmtiles}',
        '**/[sS][aA][rR][cC][0-9][0-9][0-9][0-9]*',
        '**/[mM][eE][mM][oO][rR][yY].[dD][aA][tT]',
        '**/Leonida-Atlas*.html',
        '**/leonida-backup-*.json',
      ],
    },
  },
})
