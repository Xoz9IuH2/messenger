interface Asset {
  id: string;
  symbol: string;
  name: string;
  amount: string;
  valueUsd: number;
  changePercent: number;
  color: string;
}

interface Transaction {
  id: string;
  title: string;
  subtitle: string;
  amount: string;
  positive: boolean;
}

const MOCK_BALANCE_USD = 27072.8;
const MOCK_CHANGE_24H = 3.2;
const MOCK_ADDRESS = '0x7C3A...e091';

const MOCK_ASSETS: Asset[] = [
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
];

const MOCK_TRANSACTIONS: Transaction[] = [
  {
    id: 't1',
    title: 'От Дмитрий Орлов',
    subtitle: 'ETH · сегодня 11:48',
    amount: '+0.5 ETH',
    positive: true,
  },
  {
    id: 't2',
    title: 'Оплата подписки',
    subtitle: 'USDT · вчера 19:03',
    amount: '-12,00 USDT',
    positive: false,
  },
];

function formatUsd(n: number): string {
  return n
    .toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    .replace(/,/g, ' ');
}

export function WalletView() {
  return (
    <>
      <div className="content-header">
        <h2>Кошелёк</h2>
        <p>Демо-данные. Реальный кошелёк появится позже.</p>
      </div>

      <div className="content-body">
        <div className="wallet-card">
          <div className="wallet-label">Общий баланс</div>
          <div className="wallet-balance">
            ${formatUsd(MOCK_BALANCE_USD)}
          </div>
          <div className="wallet-change">
            +{MOCK_CHANGE_24H}% за 24 часа
          </div>

          <div className="wallet-address">
            <span>{MOCK_ADDRESS}</span>
            <button type="button" className="wallet-copy" title="Скопировать">
              <i className="far fa-copy" />
            </button>
          </div>

          <div className="wallet-actions">
            <button type="button" className="wallet-action">
              <i className="fas fa-arrow-up" />
              <span>Отправить</span>
            </button>
            <button type="button" className="wallet-action">
              <i className="fas fa-arrow-down" />
              <span>Получить</span>
            </button>
            <button type="button" className="wallet-action">
              <i className="fas fa-exchange-alt" />
              <span>Обмен</span>
            </button>
          </div>
        </div>

        <div className="section-title">АКТИВЫ</div>
        <div className="card">
          {MOCK_ASSETS.map((a) => (
            <div key={a.id} className="asset-row">
              <div
                className="asset-icon"
                style={{ backgroundColor: a.color + '22', color: a.color }}
              >
                {a.symbol}
              </div>
              <div className="asset-body">
                <div className="asset-name">{a.name}</div>
                <div className="asset-amount">{a.amount}</div>
              </div>
              <div className="asset-right">
                <div className="asset-value">${formatUsd(a.valueUsd)}</div>
                <div
                  className={`asset-change ${
                    a.changePercent > 0
                      ? 'up'
                      : a.changePercent < 0
                      ? 'down'
                      : ''
                  }`}
                >
                  {a.changePercent > 0 ? '+' : ''}
                  {a.changePercent.toFixed(1)}%
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="section-title">ИСТОРИЯ</div>
        <div className="card">
          {MOCK_TRANSACTIONS.map((t, i) => (
            <div
              key={t.id}
              className={`tx-row ${
                i === MOCK_TRANSACTIONS.length - 1 ? 'last' : ''
              }`}
            >
              <div
                className={`tx-icon ${
                  t.positive ? 'positive' : 'negative'
                }`}
              >
                <i
                  className={`fas ${
                    t.positive ? 'fa-arrow-down' : 'fa-arrow-up'
                  }`}
                />
              </div>
              <div className="tx-body">
                <div className="tx-title">{t.title}</div>
                <div className="tx-subtitle">{t.subtitle}</div>
              </div>
              <div className={`tx-amount ${t.positive ? 'up' : ''}`}>
                {t.amount}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}