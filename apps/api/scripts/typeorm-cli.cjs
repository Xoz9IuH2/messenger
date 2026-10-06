'use strict';

/**
 * Запуск typeorm CLI по исходникам (src/*.ts), а не по dist.
 *
 * Штатный бин `typeorm-ts-node-commonjs` здесь не проходит: во всём src
 * относительные импорты идут с суффиксом `.js` (`./room.entity.js`) — так
 * принято в репозитории, и nest build на этом собирается в dist, где такие
 * файлы существуют. ts-node же грузит src, где лежит только room.entity.ts,
 * а Node по запросу `./room.entity.js` попробует найти `room.entity.js.ts`
 * и уйдёт в MODULE_NOT_FOUND. Проверено: ts-node 10.9.2 сам такое не чинит.
 *
 * Поэтому: перехватываем резолв и на одну попытку подменяем `.js` на `.ts`.
 * Патч ставим ДО ts-node.register(), чтобы обернуть исходный хук Node, а не
 * встать внутрь него — повторный resolve по `.ts` тогда отдаст файл сразу.
 *
 * Запуск: pnpm --filter @messenger/api migration:run
 *         pnpm --filter @messenger/api migration:generate src/migrations/Название
 */
const Module = require('module');

const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function resolveWithTsFallback(request, ...rest) {
  try {
    return resolveFilename.call(this, request, ...rest);
  } catch (error) {
    const isRelativeJs =
      typeof request === 'string' &&
      request.endsWith('.js') &&
      (request.startsWith('./') || request.startsWith('../'));
    if (!isRelativeJs || error?.code !== 'MODULE_NOT_FOUND') {
      throw error;
    }
    return resolveFilename.call(this, `${request.slice(0, -3)}.ts`, ...rest);
  }
};

require('ts-node').register();
require('typeorm/cli.js');
