// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/*.tsbuildinfo',
      'apps/desktop/main.cjs',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // Скрипты (.mjs/.cjs) из apps/api/scripts и конфиги Expo (apps/mobile/*.config.js)
  // выполняются в Node: console, process, fetch и таймеры — глобалы окружения,
  // а не опечатки. В .cjs require — это способ подключить модуль, а не нарушение
  // стиля (там вообще нет import). Блок стоит после tseslint.configs.recommended:
  // иначе его rules перебивают.
  {
    files: ['**/*.mjs', '**/*.cjs', 'apps/mobile/*.config.js'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  prettier,
);
