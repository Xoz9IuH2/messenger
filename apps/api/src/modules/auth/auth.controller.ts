import { Body, Controller, Post } from '@nestjs/common';
import type { AuthCredentials, LoginResponse, User as SharedUser } from '@messenger/shared';
import { AuthService } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(@Body() body: AuthCredentials): Promise<SharedUser> {
    return this.authService.register(body.username, body.password);
  }

  @Post('login')
  login(@Body() body: AuthCredentials): Promise<LoginResponse> {
    return this.authService.login(body.username, body.password);
  }
}
