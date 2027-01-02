import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { I18nManager, Pressable, Text, View } from 'react-native';

import {
  checkNeed,
  governorateOptions,
  needBody,
  needErrorKey,
  NEED_TEXT_MAX,
  NEEDS_PATH,
  type NeedGovernorate,
} from '@/components/search/need-form';
import { searchScreenStrings } from '@/components/search/screen-strings';
import { Button, EmptyState, Screen, Select, TextField } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useAppLocale } from '@/lib/locale';
import { minTouchTarget, useTheme } from '@/lib/theme';

// "Je ne trouve pas mon besoin" (/need?q=..., task R30): opened from the empty search. The client writes
// what they need in their own words, with an optional governorate, and it is sent to POST /api/needs.
// Then a short confirmation. Open to any logged-in user like every screen of (app)/; the server only
// accepts a client (403 otherwise, with a message here).
export default function NeedScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string }>();
  const locale = useAppLocale();
  const text = searchScreenStrings[locale].need;
  const { colors, typography, spacing, radius } = useTheme();
  const [need, setNeed] = useState(typeof params.q === 'string' ? params.q : '');
  const [governorate, setGovernorate] = useState<NeedGovernorate | null>(null);
  const [problem, setProblem] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/search'));
  const options = [
    { value: 'none' as const, label: text.governorateNone },
    ...governorateOptions(locale),
  ];

  const send = async () => {
    const found = checkNeed(need);
    setProblem(found === null ? '' : text.problems[found]);
    if (found !== null) return;
    setSending(true);
    setError('');
    try {
      await api.post(NEEDS_PATH, needBody(need, governorate));
      setDone(true);
    } catch (failure) {
      setError(text.errors[needErrorKey(failure instanceof ApiError ? failure.code : 'UNKNOWN')]);
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen testID="need-screen" contentStyle={{ gap: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text.back}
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
          {text.title}
        </Text>
      </View>

      {done ? (
        <View accessibilityLiveRegion="polite">
          <EmptyState
            icon="check-circle"
            title={text.doneTitle}
            message={text.doneText}
            actionLabel={text.doneButton}
            onAction={goBack}
          />
        </View>
      ) : (
        <View style={{ gap: spacing.lg }}>
          <Text style={[typography.body, { color: colors.textMuted }]}>{text.intro}</Text>
          <TextField
            label={text.textLabel}
            value={need}
            onChangeText={(value) => {
              setNeed(value);
              if (problem) setProblem('');
            }}
            placeholder={text.textPlaceholder}
            maxLength={NEED_TEXT_MAX}
            multiline
            editable={!sending}
            error={problem || undefined}
          />
          <Select
            label={text.governorateLabel}
            options={options}
            value={governorate}
            onValueChange={(value) => setGovernorate(value === 'none' ? null : value)}
            placeholder={text.governoratePlaceholder}
            leftIcon="map-pin"
            closeLabel={text.back}
            disabled={sending}
          />
          {error ? (
            <Text accessibilityRole="alert" style={[typography.small, { color: colors.error }]}>
              {error}
            </Text>
          ) : null}
          <Button
            variant="primary"
            label={text.send}
            loading={sending}
            disabled={sending}
            onPress={() => void send()}
          />
        </View>
      )}
    </Screen>
  );
}
