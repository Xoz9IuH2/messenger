import { useEffect, useState } from 'react';

export interface Asset {
  id: string;
  symbol: string;
  name: string;
  amount: string;      // "0.1842 BTC"
  valueUsd: number;    // 12480.20
  changePercent: number; // +2.4 | -1.2 | 0
  color: string;
}

export interface Transaction {
  id: string;
  title: string;
  subtitle: string;
  amount: string;   // "+0.5 ETH" | "-12,00 USDT"
  positive: boolean;
  icon: 'arrow-down' | 'arrow-up';
}

export interface WalletData {
  balanceUsd: number;
  change24h: number;
  address: string;
  assets: Asset[];
  transactions: Transaction[];
}

const MOCK: WalletData = {
  balanceUsd: 27072.8,
  change24h: 3.2,
  address: '0x7C3A...e091',
  assets: [
    {
      id: 'btc',
      symbol: 'BTC',
      name: 'Bitcoin',
      amount: '0.1842 BTC',
      valueUsd: 12480.2,
      changePercent: 2.4,
      color: '#f7931a',
    },
    {
      id: 'eth',
      symbol: 'ETH',
      name: 'Ethereum',
      amount: '3.51 ETH',
      valueUsd: 9240.6,
      changePercent: -1.2,
      color: '#627eea',
    },
    {
      id: 'ton',
      symbol: 'TON',
      name: 'Toncoin',
      amount: '820.4 TON',
      valueUsd: 4102.0,
      changePercent: 5.8,
      color: '#0098ea',
    },
    {
      id: 'usdt',
      symbol: 'USDT',
      name: 'Tether',
      amount: '1250.00 USDT',
      valueUsd: 1250.0,
      changePercent: 0,
      color: '#26a17b',
    },
  ],
  transactions: [
    {
      id: 't1',
      title: 'От Дмитрий Орлов',
      subtitle: 'ETH · сегодня 11:48',
      amount: '+0.5 ETH',
      positive: true,
      icon: 'arrow-down',
    },
    {
      id: 't2',
      title: 'Оплата подписки',
      subtitle: 'USDT · вчера 19:03',
      amount: '-12,00 USDT',
      positive: false,
      icon: 'arrow-up',
    },
  ],
};

export function useWallet() {
  const [data, setData] = useState<WalletData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // TODO: заменить на fetch('/api/wallet')
    const t = setTimeout(() => {
      setData(MOCK);
      setLoading(false);
    }, 200);
    return () => clearTimeout(t);
  }, []);

  return { data, loading };
}