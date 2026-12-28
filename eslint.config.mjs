import { defineConfig, globalIgnores } from 'eslint/config';
import nextConfig from 'eslint-config-next';

export default defineConfig([
  ...nextConfig,
  {
    rules: {
      // Surface existing React Compiler diagnostics without blocking the lint command.
      'react-hooks/immutability': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  globalIgnores(['src/generated/**', '.sync-message-test-*/**']),
]);
