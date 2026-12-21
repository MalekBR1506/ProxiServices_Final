import Feather from '@expo/vector-icons/Feather';
import { useTranslation } from 'react-i18next';
import { Text, TextInput, View } from 'react-native';

import { textsWith } from '@/i18n/live';
import { useTheme } from '@/lib/theme';

import { bioCounter, BIO_MAX, editKeys } from './profile-edit';

// The bio field: several lines (TextField is a single line), same look as TextField, with the counter.
export function BioField({
  value,
  onChangeText,
  error,
}: Readonly<{ value: string; onChangeText: (value: string) => void; error?: string }>) {
  const { t } = useTranslation();
  const editTexts = textsWith(t, editKeys);
  const { colors, typography, radius, spacing, textField } = useTheme();
  const tooLong = value.trim().length > BIO_MAX;

  return (
    <View style={{ gap: textField.labelGap }}>
      <Text
        style={[typography.bodyStrong, { fontSize: textField.labelFontSize, color: colors.text }]}
      >
        {editTexts.bioLabel}
      </Text>
      <TextInput
        multiline
        textAlignVertical="top"
        value={value}
        onChangeText={onChangeText}
        placeholder={editTexts.bioPlaceholder}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primary}
        accessibilityLabel={editTexts.bioLabel}
        accessibilityHint={bioCounter(value)}
        style={[
          typography.body,
          {
            minHeight: textField.height * 2,
            paddingHorizontal: textField.paddingHorizontal,
            paddingVertical: spacing.md,
            borderRadius: radius.input,
            borderWidth: textField.borderWidth,
            borderColor: error || tooLong ? colors.error : colors.line,
            backgroundColor: colors.surface,
            color: colors.text,
          },
        ]}
      />
      <Text
        style={[
          typography.small,
          { color: tooLong ? colors.error : colors.textMuted, textAlign: 'right' },
        ]}
      >
        {bioCounter(value)}
      </Text>
      {error ? (
        <View
          accessibilityRole="alert"
          style={{ flexDirection: 'row', alignItems: 'center', gap: textField.errorGap }}
        >
          <Feather name="alert-triangle" size={spacing.lg} color={colors.error} />
          <Text
            style={[
              typography.small,
              { fontSize: textField.errorFontSize, color: colors.error, flexShrink: 1 },
            ]}
          >
            {error}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
