import { defineConfig, type Plugin } from 'vite';

const PHASER_CDN = 'https://cdn.jsdelivr.net/npm/phaser@4.2.1/dist/phaser.esm.min.js';

/**
 * `vite build --mode web-preview` makes a small preview build for sharing as a web page:
 * Phaser comes from its CDN and Inter from Google Fonts, so only our own code is shipped.
 * The normal build (`npm run build`) bundles everything, which is what the desktop app will use.
 */
function webPreview(): Plugin {
  return {
    name: 'web-preview',
    enforce: 'pre',
    resolveId(id) {
      if (id.startsWith('@fontsource/')) return '\0empty-font';
      return null;
    },
    load(id) {
      return id === '\0empty-font' ? '' : null;
    },
    transformIndexHtml(html) {
      return html.replace(
        '</head>',
        '    <link rel="preconnect" href="https://fonts.googleapis.com" />\n' +
          '    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Nunito:wght@500;600;700;800&family=Lora:ital,wght@0,400;0,600;1,400;1,500;1,600&family=Cinzel:wght@600;700&display=swap" />\n  </head>',
      );
    },
  };
}

export default defineConfig(({ mode }) => {
  const preview = mode === 'web-preview';
  return {
    base: './',
    plugins: preview ? [webPreview()] : [],
    build: {
      outDir: preview ? 'dist-web' : 'dist',
      chunkSizeWarningLimit: 2000,
      rollupOptions: preview
        ? { external: ['phaser'], output: { paths: { phaser: PHASER_CDN } } }
        : {},
    },
  };
});
