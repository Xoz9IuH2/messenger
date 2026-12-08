import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { CryptoMarketsResponse } from '@messenger/shared';

const CACHE_TTL_MS = 60_000;
const COINGECKO_URL =
  'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=20&page=1&sparkline=false';

interface CoinGeckoMarket {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  price_change_percentage_24h: number | null;
  market_cap: number;
  market_cap_rank: number;
}

@Injectable()
export class CryptoService {
  private cache: CryptoMarketsResponse | null = null;
  private cachedAt = 0;
  private inflight: Promise<CryptoMarketsResponse> | null = null;

  async getMarkets(): Promise<CryptoMarketsResponse> {
    if (this.cache && Date.now() - this.cachedAt < CACHE_TTL_MS) {
      return this.cache;
    }
    if (this.inflight) {
      return this.inflight;
    }
    this.inflight = this.fetchMarkets().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  private async fetchMarkets(): Promise<CryptoMarketsResponse> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'messenger/0.0.1',
    };
    if (process.env.COINGECKO_API_KEY) {
      headers['x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
    }

    try {
      const response = await fetch(COINGECKO_URL, {
        headers,
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        throw new Error(`CoinGecko ${response.status}`);
      }
      const raw = (await response.json()) as CoinGeckoMarket[];
      const payload: CryptoMarketsResponse = {
        coins: raw.map((item) => ({
          id: item.id,
          symbol: item.symbol,
          name: item.name,
          image: item.image,
          currentPrice: item.current_price,
          priceChangePercentage24h: item.price_change_percentage_24h ?? 0,
          marketCap: item.market_cap,
          marketCapRank: item.market_cap_rank,
        })),
        updatedAt: new Date().toISOString(),
      };
      this.cache = payload;
      this.cachedAt = Date.now();
      return payload;
    } catch {
      if (this.cache) {
        return this.cache;
      }
      throw new ServiceUnavailableException('Не удалось получить курсы криптовалют');
    }
  }
}
