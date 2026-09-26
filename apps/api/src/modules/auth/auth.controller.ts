import { Body, Controller, Post } from '@nestjs/common';
import type { AuthCredentials } from '@messenger/shared';
import { AuthService } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(@Body() body: AuthCredentials) {
    return this.authService.register(body.username, body.password);
  }

  @Post('login')
  login(@Body() body: AuthCredentials) {
    return this.authService.login(body.username, body.password);
  }
}
