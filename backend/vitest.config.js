import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "node",
        globalSetup: ["./tests/globalSetup.js"],
        setupFiles: ["./tests/setup.js"],
        // One in-memory MongoDB is shared, so test files run one at a time.
        fileParallelism: false,
        testTimeout: 30_000,
        hookTimeout: 180_000, // first run downloads the MongoDB binary
        coverage: {
            provider: "v8",
            include: ["**/*.js"],
            // Entry point and one-off scripts are exercised by running the app, not unit tests.
            exclude: ["tests/**", "scripts/**", "coverage/**", "*.config.js", "server.js"],
            reporter: ["text-summary", "html"],
        },
    },
});
