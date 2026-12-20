import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, I18nManager, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useConversations } from '@/components/chat/useConversations';
import { Card, EmptyState, ErrorState, LoadingState, Screen, TextField } from '@/components/ui';
import { searchConversations } from '@/lib/conversations';
import { minTouchTarget, useTheme } from '@/lib/theme';

// The conversations inbox of a client or of a provider: one row per booking that has messages, the
// latest first, with a search by name. A row opens the chat.
export default function MessagesScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, typography, spacing, radius } = useTheme();
  const { items, errorCode, retry } = useConversations();
  const [query, setQuery] = useState('');

  const rows = items ? searchConversations(items, query) : [];
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const header = (
    <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('buttons.back')}
          hitSlop={spacing.sm}
          onPress={goBack}
          style={{
            width: minTouchTarget,
            height: minTouchTarget,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
            marginStart: -spacing.md,
          }}
        >
          <Feather
            name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
            size={24}
            color={colors.text}
          />
        </Pressable>
        <Text
          accessibilityRole="header"
          numberOfLines={2}
          style={[typography.title, { color: colors.text, flex: 1 }]}
        >
          {t('messages.title')}
        </Text>
      </View>
      {items && items.length > 0 ? (
        <TextField
          label={t('messages.search')}
          leftIcon="search"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
        />
      ) : null}
    </View>
  );

  let empty;
  if (items === null) {
    empty = errorCode ? (
      <ErrorState code={errorCode} onRetry={retry} />
    ) : (
      <LoadingState variant="skeleton" rows={4} label={t('messages.loading')} />
    );
  } else if (items.length === 0) {
    empty = (
      <EmptyState
        icon="message-circle"
        title={t('messages.emptyTitle')}
        message={t('messages.emptyMessage')}
      />
    );
  } else {
    empty = <EmptyState icon="search" title={t('messages.noResult')} />;
  }

  return (
    <Screen scroll={false} contentStyle={{ flex: 1, paddingBottom: 0 }}>
      <FlatList
        data={rows}
        keyExtractor={(item) => item.bookingId}
        // An element, not a component: the search field keeps the keyboard while typing.
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}
        renderItem={({ item }) => (
          <Card
            size="sm"
            onPress={() =>
              router.push({ pathname: '/chat/[bookingId]', params: { bookingId: item.bookingId } })
            }
            accessibilityLabel={t('messages.open', { name: item.name })}
            testID={`conversation-${item.bookingId}`}
          >
            <View
              style={{
                minHeight: minTouchTarget,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
              }}
            >
              <Text
                numberOfLines={1}
                style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}
              >
                {item.name}
              </Text>
              <Feather
                name={I18nManager.isRTL ? 'chevron-left' : 'chevron-right'}
                size={22}
                color={colors.textMuted}
              />
            </View>
          </Card>
        )}
      />
    </Screen>
  );
}
