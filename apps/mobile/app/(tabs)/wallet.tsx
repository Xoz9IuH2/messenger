import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useWallet, Asset, Transaction } from '../../hooks/useWallet';
import { gradients, shadows, type ThemeColors } from '../../theme/colors';
import { useStyles, useThemeColors } from '../../theme/theme';

export default function WalletScreen() {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const { data } = useWallet();
  if (!data) return <SafeAreaView style={styles.safe} />;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.headerTitle}>Кошелёк</Text>
        <Pressable hitSlop={10}>
          <Ionicons name="eye-outline" size={22} color={colors.textPrimary} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeIn.duration(300)}>
          <LinearGradient
            colors={gradients.wallet}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.balanceCard, shadows.primary]}
          >
            <Text style={styles.balanceLabel}>Общий баланс</Text>
            <Text style={styles.balanceValue}>
              ${formatUsd(data.balanceUsd)}
            </Text>
            <Text style={styles.balanceChange}>
              +{data.change24h}% за 24 часа
            </Text>

            <View style={styles.addressRow}>
              <Text style={styles.address}>{data.address}</Text>
              <Pressable hitSlop={10}>
                <Ionicons name="copy-outline" size={18} color="#fff" />
              </Pressable>
            </View>

            <View style={styles.actionsRow}>
              <ActionButton icon="arrow-up-outline" label="Отправить" />
              <ActionButton icon="arrow-down-outline" label="Получить" />
              <ActionButton icon="swap-horizontal-outline" label="Обмен" />
            </View>
          </LinearGradient>
        </Animated.View>

        <Text style={styles.sectionTitle}>АКТИВЫ</Text>
        <View style={styles.card}>
          {data.assets.map((a, i) => (
            <AssetRow key={a.id} asset={a} index={i} />
          ))}
        </View>

        <Text style={styles.sectionTitle}>ИСТОРИЯ</Text>
        <View style={styles.card}>
          {data.transactions.map((t, i) => (
            <TxRow key={t.id} tx={t} index={i} last={i === data.transactions.length - 1} />
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function ActionButton({
  icon,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
}) {
  const styles = useStyles(stylesFor);

  return (
    <Pressable style={styles.action}>
      <Ionicons name={icon} size={18} color="#fff" />
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

function AssetRow({ asset, index }: { asset: Asset; index: number }) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const change =
    asset.changePercent === 0
      ? '0,0%'
      : `${asset.changePercent > 0 ? '+' : ''}${asset.changePercent}%`;
  const changeColor =
    asset.changePercent === 0
      ? colors.textMuted
      : asset.changePercent > 0
      ? colors.success
      : colors.danger;

  return (
    <Animated.View entering={FadeIn.delay(index * 40).duration(200)}>
      <View style={styles.assetRow}>
        <View style={[styles.assetIcon, { backgroundColor: asset.color + '22' }]}>
          <Text style={[styles.assetSymbol, { color: asset.color }]}>
            {asset.symbol}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.assetName}>{asset.name}</Text>
          <Text style={styles.assetAmount}>{asset.amount}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.assetValue}>${formatUsd(asset.valueUsd)}</Text>
          <Text style={[styles.assetChange, { color: changeColor }]}>
            {change}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
}

function TxRow({
  tx,
  index,
  last,
}: {
  tx: Transaction;
  index: number;
  last?: boolean;
}) {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);

  return (
    <Animated.View entering={FadeIn.delay(index * 40).duration(200)}>
      <View style={[styles.txRow, !last && styles.txDivider]}>
        <View
          style={[
            styles.txIcon,
            {
              backgroundColor: tx.positive
                ? colors.success + '22'
                : colors.primaryBg,
            },
          ]}
        >
          <Ionicons
            name={tx.positive ? 'arrow-down' : 'arrow-up'}
            size={18}
            color={tx.positive ? colors.success : colors.primary}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.txTitle}>{tx.title}</Text>
          <Text style={styles.txSubtitle}>{tx.subtitle}</Text>
        </View>
        <Text
          style={[
            styles.txAmount,
            { color: tx.positive ? colors.success : colors.textPrimary },
          ]}
        >
          {tx.amount}
        </Text>
      </View>
    </Animated.View>
  );
}

function formatUsd(n: number) {
  return n
    .toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .replace(/,/g, ' ');
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgWhite },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  content: { paddingHorizontal: 20, paddingBottom: 40 },

  balanceCard: {
    borderRadius: 24,
    padding: 20,
    marginTop: 4,
  },
  balanceLabel: { color: '#ede9fe', fontSize: 13 },
  balanceValue: {
    color: '#fff',
    fontSize: 30,
    fontWeight: '700',
    marginTop: 4,
  },
  balanceChange: { color: '#ede9fe', fontSize: 13, marginTop: 2 },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 16,
  },
  address: { color: '#fff', fontSize: 13 },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  action: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    gap: 4,
  },
  actionLabel: { color: '#fff', fontSize: 12, fontWeight: '600' },

  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 0.5,
    marginTop: 22,
    marginBottom: 8,
  },
  card: {
    backgroundColor: colors.bgWhite,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.borderColor,
    overflow: 'hidden',
  },
  assetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  assetIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assetSymbol: { fontSize: 11, fontWeight: '800' },
  assetName: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  assetAmount: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  assetValue: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  assetChange: { fontSize: 12, marginTop: 2 },

  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  txDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.borderColor,
  },
  txIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txTitle: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  txSubtitle: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  txAmount: { fontSize: 14, fontWeight: '600' },
});