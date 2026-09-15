import { Controller, Get } from '@nestjs/common';
import { CryptoService } from './crypto.service.js';

@Controller('crypto')
export class CryptoController {
  constructor(private readonly cryptoService: CryptoService) {}

  @Get('markets')
  getMarkets() {
    return this.cryptoService.getMarkets();
  }
}
