/// <reference types="vitest/config" />

import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import svgr from "vite-plugin-svgr"

// https://vite.dev/config/
export default defineConfig({
    resolve: {
        alias: {
            "@": path.resolve(import.meta.dirname, "src"),
        },
    },

    plugins: [react(), svgr(), tailwindcss()],

    build: {
        rolldownOptions: {
            output: {
                codeSplitting: {
                    groups: [
                        {
                            name: "react-vendor",
                            test: /node_modules[\\/](react|react-dom|react-router|react-router-dom)[\\/]/,
                        },
                        {
                            name: "gsap-vendor",
                            test: /node_modules[\\/]gsap[\\/]/,
                        },
                        {
                            name: "vidstack-vendor",
                            test: /node_modules[\\/]@vidstack[\\/]/,
                        },
                    ],
                },
            },
        },
    },

    test: {
        globals: true,
        environment: "jsdom",
        setupFiles: "./src/test/setup.ts",
    },

    base: "/",
})
