import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/@tensorflow/"))
            return "motor-tensorflow";
          if (id.includes("/node_modules/three/")) return "motor-three";
        },
      },
    },
  },
});
