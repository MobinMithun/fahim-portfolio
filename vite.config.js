import { defineConfig } from 'vite';
import { cpSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

function copyStaticFiles() {
  return {
    name: 'copy-static-files',
    closeBundle() {
      // These files are served directly rather than imported by the Vite HTML
      // entry points, so they need to be included in the deployment output.
      const files = ['site.js', 'auth.js', 'login.html', 'uploads', 'assets/photos'];

      for (const file of files) {
        const source = resolve(file);
        const destination = resolve('dist', file);

        if (existsSync(source)) {
          cpSync(source, destination, {
            recursive: true,
            filter: (path) => !path.endsWith('/.git') && !path.endsWith('/.DS_Store'),
          });
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [copyStaticFiles()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        dashboard: 'dashboard.html',
        blog: 'blog.html',
        publications: 'publications.html',
        biography: 'biography.html',
        explore: 'explore.html',
        'volunteer-projects': 'volunteer-projects.html',
        'honours-awards': 'honours-awards.html',
      },
    },
  },
});
