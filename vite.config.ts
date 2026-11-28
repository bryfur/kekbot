import { defineConfig } from "vite";

// The site in web/ is built into dist/web, which the server serves.
export default defineConfig({
    root: "web",
    build: {
        outDir: "../dist/web",
        emptyOutDir: true,
        target: "es2022",
        // The minifier shortens Bootstrap's line heights (1.42857143 -> 1.42857), which
        // moves the page by fractions of a pixel. The stylesheet is 9 kB; leave it as written.
        cssMinify: false,
    },
    server: {
        // `npm run dev:web`: pages from Vite, the API from the server on :3000
        proxy: { "/api": "http://localhost:3000" },
    },
});
