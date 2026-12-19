export interface Coin {
  id: string;
  symbol: string;
  name: string;
  image?: string;
  price: number;
  change24h: number;
  marketCap: number;
  spark: number[];
}

interface CoinGeckoMarket {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  price_change_percentage_24h: number | null;
  market_cap: number;
  sparkline_in_7d?: { price: number[] };
}

export interface CoinSource {
  coins: Coin[];
  source: 'live' | 'api' | 'demo';
  updatedAt: string;
}

const COINGECKO_URL =
  'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=12&page=1&sparkline=true';

const DEMO_BASE: Array<{
  id: string;
  symbol: string;
  name: string;
  price: number;
  change: number;
  cap: number;
  emoji: string;
}> = [
  { id: 'bitcoin', symbol: 'btc', name: 'Bitcoin', price: 96840, change: 2.41, cap: 1_918_000_000_000, emoji: '₿' },
  { id: 'ethereum', symbol: 'eth', name: 'Ethereum', price: 3412, change: 1.12, cap: 411_000_000_000, emoji: 'Ξ' },
  { id: 'tether', symbol: 'usdt', name: 'Tether', price: 1.0, change: 0.02, cap: 139_000_000_000, emoji: '₮' },
  { id: 'solana', symbol: 'sol', name: 'Solana', price: 198.4, change: -1.84, cap: 94_000_000_000, emoji: '◎' },
  { id: 'binancecoin', symbol: 'bnb', name: 'BNB', price: 712.5, change: 0.74, cap: 103_000_000_000, emoji: '⬡' },
  { id: 'ripple', symbol: 'xrp', name: 'XRP', price: 2.31, change: -0.63, cap: 132_000_000_000, emoji: '✕' },
  { id: 'dogecoin', symbol: 'doge', name: 'Dogecoin', price: 0.318, change: 4.12, cap: 47_000_000_000, emoji: 'Ð' },
  { id: 'cardano', symbol: 'ada', name: 'Cardano', price: 0.94, change: -2.05, cap: 33_000_000_000, emoji: '₳' },
  { id: 'tron', symbol: 'trx', name: 'TRON', price: 0.256, change: 0.31, cap: 22_000_000_000, emoji: '◈' },
  { id: 'avalanche-2', symbol: 'avax', name: 'Avalanche', price: 41.2, change: 3.05, cap: 17_000_000_000, emoji: '▲' },
  { id: 'chainlink', symbol: 'link', name: 'Chainlink', price: 24.8, change: -0.92, cap: 16_000_000_000, emoji: '⬢' },
  { id: 'polkadot', symbol: 'dot', name: 'Polkadot', price: 8.4, change: 1.28, cap: 12_000_000_000, emoji: '●' },
];

function seededSeries(price: number, change: number, seed: number): number[] {
  const points = 56;
  const values: number[] = [];
  const start = price / (1 + change / 100);
  for (let index = 0; index < points; index += 1) {
    const progress = index / (points - 1);
    const trend = start + (price - start) * progress;
    const wave =
      Math.sin(index * 0.55 + seed) * price * 0.008 +
      Math.sin(index * 1.7 + seed * 0.7) * price * 0.004;
    values.push(Math.max(trend + wave, price * 0.5));
  }
  values[values.length - 1] = price;
  return values;
}

export function demoCoins(): Coin[] {
  return DEMO_BASE.map((item, index) => ({
    id: item.id,
    symbol: item.symbol,
    name: item.name,
    price: item.price,
    change24h: item.change,
    marketCap: item.cap,
    spark: seededSeries(item.price, item.change, index * 1.9 + 1),
  }));
}

function withGeneratedSpark(coin: Omit<Coin, 'spark'>): Coin {
  return { ...coin, spark: seededSeries(coin.price, coin.change24h, coin.price % 7) };
}

async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchCoinGecko(): Promise<CoinSource> {
  const response = await fetchWithTimeout(COINGECKO_URL, 9000);
  if (!response.ok) throw new Error(`CoinGecko ${response.status}`);
  const raw = (await response.json()) as CoinGeckoMarket[];
  const coins = raw.map((item) => ({
    id: item.id,
    symbol: item.symbol,
    name: item.name,
    image: item.image,
    price: item.current_price,
    change24h: item.price_change_percentage_24h ?? 0,
    marketCap: item.market_cap,
    spark: item.sparkline_in_7d?.price?.length
      ? item.sparkline_in_7d.price
      : seededSeries(item.current_price, item.price_change_percentage_24h ?? 0, 3),
  }));
  return { coins, source: 'live', updatedAt: new Date().toISOString() };
}

async function fetchLocalApi(): Promise<CoinSource> {
  const response = await fetchWithTimeout('http://127.0.0.1:5173/crypto/markets', 6000);
  if (!response.ok) throw new Error(`API ${response.status}`);
  const payload = (await response.json()) as {
    coins: Array<{
      id: string;
      symbol: string;
      name: string;
      image?: string;
      currentPrice: number;
      priceChangePercentage24h: number;
      marketCap: number;
    }>;
    updatedAt: string;
  };
  const coins = payload.coins.map((item) =>
    withGeneratedSpark({
      id: item.id,
      symbol: item.symbol,
      name: item.name,
      image: item.image,
      price: item.currentPrice,
      change24h: item.priceChangePercentage24h,
      marketCap: item.marketCap,
    }),
  );
  return { coins, source: 'api', updatedAt: payload.updatedAt };
}

export async function loadCoins(): Promise<CoinSource> {
  try {
    return await fetchCoinGecko();
  } catch {
    /* пробуем локальный API мессенджера */
  }
  try {
    return await fetchLocalApi();
  } catch {
    /* офлайн-режим */
  }
  return {
    coins: demoCoins(),
    source: 'demo',
    updatedAt: new Date().toISOString(),
  };
}
