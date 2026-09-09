import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Разрешаем запросы с фронтенда (в проде заменить на конкретный origin)
  app.enableCors({ origin: '*' });
  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`API запущен на http://localhost:${port}`);
}
bootstrap();
