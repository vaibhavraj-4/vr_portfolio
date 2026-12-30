import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  site: 'https://vaibhavraj4.netlify.app', // change this if you buy a custom domain
  build: {
    inlineStylesheets: 'auto',
  },
  compressHTML: true,
});
