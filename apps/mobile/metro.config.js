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

// 3. packages/shared собирается под NodeNext, поэтому в его исходниках импорты
//    пишутся как './x.js', хотя на диске лежит './x.ts'. tsc и Vite (web) это
//    разрешают, а Metro — нет. Если './x.js' не найден, пробуем './x'.
const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = defaultResolve ?? context.resolveRequest;
  const isRelative = moduleName.startsWith('./') || moduleName.startsWith('../');

  if (isRelative && moduleName.endsWith('.js')) {
    try {
      return resolve(context, moduleName, platform);
    } catch {
      return resolve(context, moduleName.slice(0, -'.js'.length), platform);
    }
  }
  return resolve(context, moduleName, platform);
};

module.exports = config;
