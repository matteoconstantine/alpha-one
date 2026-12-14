import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    license: { fileName: 'THIRD-PARTY-LICENSES.md' },
    // Keep deployment lazy and let browsers reuse the engine across art changes.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /[\\/]three[\\/]build[\\/]three\.core\.js$/ },
            { name: 'three-webgl', test: /[\\/]three[\\/]build[\\/]three\.module\.js$/ },
          ],
        },
      },
    },
  },
});
