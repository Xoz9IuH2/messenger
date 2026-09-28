import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Разрешаем запросы с фронтенда (в проде заменить на конкретный origin)
  app.enableCors({ origin: '*' });

  // Валидация всех входящих тел и query-параметров через class-validator:
  // whitelist — выкидываем поля, которых нет в DTO,
  // forbidNonWhitelisted — ругаемся 400, если клиент прислал лишнее.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
  console.log(`API запущен на http://localhost:${port}`);
}
bootstrap();
