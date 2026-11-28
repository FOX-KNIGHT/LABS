import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // AURIX_STRICT_STORE makes the test database refuse what Firestore refuses (see src/lib/store/strict.ts)
  test: { environment: "node", include: ["tests/**/*.test.ts"], testTimeout: 20000, env: { AURIX_STRICT_STORE: "1" } },
});
