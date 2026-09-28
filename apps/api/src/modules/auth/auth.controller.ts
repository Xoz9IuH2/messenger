import { Body, Controller, Post } from '@nestjs/common';
import type { LoginResponse, User as SharedUser } from '@messenger/shared';
import { LoginDto, RegisterDto } from './auth.dto.js';
import { AuthService } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(@Body() body: RegisterDto): Promise<SharedUser> {
    return this.authService.register(body.username, body.password);
  }

  @Post('login')
  login(@Body() body: LoginDto): Promise<LoginResponse> {
    return this.authService.login(body.username, body.password);
  }
}
