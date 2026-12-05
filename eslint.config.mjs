// ESLint exists to watch what tsc cannot: the dependency arrays of hooks (COD-03).
// Only react-hooks rules are on; style stays out of scope.
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  { linterOptions: { reportUnusedDisableDirectives: 'off' } },
  { ignores: ['node_modules/**', 'ios/**', 'android/**', 'libs/api-client/generated/**', 'libs/validations/generated/**', 'libs/reglas/**', 'coverage/**'] },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { parser: tseslint.parser },
    // The plugin is registered only so existing `eslint-disable @typescript-eslint/...` comments resolve; none of its rules are on.
    plugins: { 'react-hooks': reactHooks, '@typescript-eslint': tseslint.plugin },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      // MA-10 (audit 10): new code neither types with `any` nor logs with `console` (the logger is `src/core/utils/logger.ts`).
      '@typescript-eslint/no-explicit-any': 'error',
      'no-console': 'error',
      // MA-05 (audit 10): a route goes through `irA` (typed); `router.push(x as never)` turned the typed-routes check off.
      'no-restricted-syntax': ['error', {
        selector: "CallExpression[callee.object.name='router'][callee.property.name=/^(push|replace|navigate)$/] > TSAsExpression[typeAnnotation.type='TSNeverKeyword']",
        message: 'Do not silence the typed routes with `as never`: use irA(router, href) from @/core/navigation/irA.',
      }],
    },
  },
  // Test wrappers and mocks are not components: hook-call placement is not meaningful there, and a mock may be typed loosely.
  {
    files: ['**/__tests__/**', '**/__mocks__/**', '**/*.test.{ts,tsx}', 'jest.setup.ts'],
    rules: { 'react-hooks/rules-of-hooks': 'off', '@typescript-eslint/no-explicit-any': 'off', 'no-console': 'off', 'no-restricted-syntax': 'off' },
  },
  // The logger is the one place that writes to the console.
  { files: ['src/core/utils/logger.ts'], rules: { 'no-console': 'off' } },
  // MA-01 (audit 10): the base layer (libs/api-client) does not import from the features; it is the other way round.
  // Warn only: the rest of MA-01 (the wider layering) is a larger job. Tests may still reach into features.
  {
    files: ['libs/api-client/**/*.{ts,tsx}'],
    ignores: ['libs/api-client/**/__tests__/**', 'libs/api-client/generated/**'],
    rules: {
      'no-restricted-imports': ['warn', {
        patterns: [{
          group: ['@/features/*', '@/src/features/*', '**/features/*'],
          message: 'libs/api-client is the base layer: it must not import from src/features. Move the shared piece down into libs/api-client.',
        }],
      }],
    },
  },
  // BASELINE (COD-03): hook dependency findings that existed when ESLint was added. They are warnings, not
  // fixed here because changing effect dependencies changes behavior. Fix one by one and delete its line.
  {
    files: [
      'hooks/useAuthGuard.ts',
      'src/components/layout/CustomDrawerContent.tsx',
      'src/core/ui/Skeleton.tsx',
      'src/features/venta-nueva/components/VentaNuevaPantalla.tsx',
      'src/features/venta-nueva/hooks/useAutoguardado.ts',
    ],
    rules: { 'react-hooks/exhaustive-deps': 'warn' },
  },
);
