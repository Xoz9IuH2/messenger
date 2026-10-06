// apps/mobile/metro.config.js
// Настройка Metro для работы в pnpm-монорепо:
// следим за packages/shared и резолвим симлинки.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// 1. Metro должен видеть изменения в packages/shared, а не только в apps/mobile
config.watchFolders = [workspaceRoot];

// 2. Искать модули в двух node_modules: локальном и корневом
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

// 3. pnpm использует симлинки — Metro должен их разворачивать
config.resolver.unstable_enableSymlinks = true;

module.exports = config;