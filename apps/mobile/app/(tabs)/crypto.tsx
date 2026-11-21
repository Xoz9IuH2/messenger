import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  ActivityIndicator,
  Pressable,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  formatChangePercent,
  formatTime,
  formatUsd,
  type CryptoCoin,
} from '@messenger/shared';
import { useCrypto } from '../../hooks/useCrypto';
import type { ThemeColors } from '../../theme/colors';
import { useStyles, useThemeColors } from '../../theme/theme';

export default function CryptoScreen() {
  const colors = useThemeColors();
  const styles = useStyles(stylesFor);
  const { data, loading, error, reload } = useCrypto();

  const coins = data?.coins ?? [];

  const renderCoin = ({ item }: { item: CryptoCoin }) => {
    const up = item.priceChangePercentage24h >= 0;
    return (
      <View style={styles.row}>
        <Text style={styles.rank}>{item.marketCapRank}</Text>
        <Image source={{ uri: item.image }} style={styles.logo} />
        <View style={styles.body}>
          <Text style={styles.name} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.symbol}>{item.symbol.toUpperCase()}</Text>
        </View>
        <View style={styles.right}>
          <Text style={styles.price}>{formatUsd(item.currentPrice)}</Text>
          <Text style={[styles.change, up ? styles.up : styles.down]}>
            {formatChangePercent(item.priceChangePercentage24h)}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Крипта</Text>
          <Text style={styles.subtitle}>
            {data
              ? `Обновлено ${formatTime(data.updatedAt)} · топ-20`
              : 'Топ-20 по капитализации'}
          </Text>
        </View>
        <Pressable
          onPress={() => void reload()}
          disabled={loading}
          hitSlop={10}
          style={styles.refreshBtn}
          accessibilityLabel="Обновить"
        >
          {loading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <Ionicons name="refresh" size={22} color={colors.primary} />
          )}
        </Pressable>
      </View>

      {!!error && (
        <Pressable style={styles.errorBox} onPress={() => void reload()}>
          <Text style={styles.errorText}>{error}</Text>
          <Text style={styles.errorRetry}>Нажмите, чтобы повторить</Text>
        </Pressable>
      )}

      {loading && coins.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.centerText}>Загрузка курсов…</Text>
        </View>
      ) : (
        <FlatList
          data={coins}
          keyExtractor={(coin) => coin.id}
          renderItem={renderCoin}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={loading}
              onRefresh={() => void reload()}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          ListEmptyComponent={
            !error ? (
              <View style={styles.center}>
                <Text style={styles.centerText}>Нет данных</Text>
              </View>
            ) : null
          }
        />
      )}
    </SafeAreaView>
  );
}

const stylesFor = (colors: ThemeColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgWhite },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
  },
  title: { fontSize: 26, fontWeight: '700', color: colors.textPrimary },
  subtitle: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },

  errorBox: {
    marginHorizontal: 20,
    marginBottom: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#fef2f2',
  },
  errorText: { fontSize: 13, color: colors.danger, fontWeight: '600' },
  errorRetry: { fontSize: 12, color: colors.textMuted, marginTop: 2 },

  center: { paddingTop: 60, alignItems: 'center', gap: 10 },
  centerText: { fontSize: 14, color: colors.textMuted },

  listContent: { paddingHorizontal: 20, paddingBottom: 40 },
  separator: { height: 1, backgroundColor: colors.borderColor },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  rank: {
    width: 22,
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'right',
  },
  logo: { width: 36, height: 36, borderRadius: 18 },
  body: { flex: 1 },
  name: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  symbol: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  right: { alignItems: 'flex-end' },
  price: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  change: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  up: { color: colors.success },
  down: { color: colors.danger },
});
