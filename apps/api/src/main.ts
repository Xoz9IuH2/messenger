import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Разрешаем запросы с фронтенда (в проде заменить на конкретный origin)
  app.enableCors({ origin: true });
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  console.log(`API запущен на http://127.0.0.1:${port}`);
}
bootstrap();
