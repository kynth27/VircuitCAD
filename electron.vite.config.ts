import { defineConfig } from "electron-vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  main: {
    plugins: [],
    resolve: {
      alias: {
        "@shared": resolve("src/shared"),
        "@main": resolve("src/main"),
        "@renderer": resolve("src/renderer"),
      },
    },
    build: {
      rollupOptions: {
        input: {
          index: resolve("src/main/index.ts"),
        },
      },
    },
  },
  preload: {
    plugins: [],
    resolve: {
      alias: {
        "@shared": resolve("src/shared"),
      },
    },
    build: {
      rollupOptions: {
        input: {
          index: resolve("src/preload/index.ts"),
        },
      },
    },
  },
  renderer: {
    root: resolve("src/renderer"),
    /*
     * The legacy standalone scripts (damage core, schematic engine) live in
     * `public/assets` and are copied verbatim into the renderer output, next to
     * the bundled chunk. `index.html` loads them with relative paths so they
     * resolve under `file://` as well as over HTTP.
     */
    publicDir: resolve("public"),
    plugins: [react()],
    resolve: {
      alias: {
        "@shared": resolve("src/shared"),
        "@renderer": resolve("src/renderer"),
      },
      /*
       * React and React DOM must share one copy. Without this, the dev
       * dependency optimiser can bundle a private React into the React DOM
       * chunk, which leaves the renderer's React with a null dispatcher and
       * every hook call fails with "Invalid hook call".
       */
      dedupe: ["react", "react-dom"],
    },
    optimizeDeps: {
      /*
       * Pre-bundle every React entry point together so the optimiser always
       * produces a single React instance shared by React DOM, the JSX
       * runtimes and react-konva.
       */
      include: [
        "react",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "react-dom",
        "react-dom/client",
        "react-konva",
        "konva",
      ],
    },
    build: {
      rollupOptions: {
        input: {
          index: resolve("src/renderer/index.html"),
        },
      },
    },
  },
});