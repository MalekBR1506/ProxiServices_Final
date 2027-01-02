import Feather from '@expo/vector-icons/Feather';
import { I18nManager, Pressable, TextInput, View } from 'react-native';

import { minTouchTarget, useTheme } from '@/lib/theme';

import { MAX_QUERY_LENGTH } from './filters';

// Back button and search field (docs/design/screens/12-search-results.png).
export function SearchBar({
  value,
  onChangeText,
  onBack,
  onSubmit,
  placeholder,
  backLabel,
  clearLabel,
}: Readonly<{
  value: string;
  onChangeText: (text: string) => void;
  onBack: () => void;
  // The user pressed the search key of the keyboard.
  onSubmit: () => void;
  placeholder: string;
  backLabel: string;
  clearLabel: string;
}>) {
  const { colors, typography, radius, search } = useTheme();
  const { screen } = search;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: screen.headerGap }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        onPress={onBack}
        style={{
          width: minTouchTarget,
          height: minTouchTarget,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: radius.full,
        }}
      >
        <Feather
          name={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'}
          size={screen.iconSize + 4}
          color={colors.text}
        />
      </Pressable>
      <View
        style={{
          flex: 1,
          height: screen.fieldHeight,
          flexDirection: 'row',
          alignItems: 'center',
          gap: screen.fieldGap,
          paddingHorizontal: screen.fieldPaddingHorizontal,
          borderRadius: radius.input,
          borderWidth: 1,
          borderColor: colors.line,
          backgroundColor: colors.surface,
        }}
      >
        <Feather name="search" size={screen.iconSize} color={colors.textMuted} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={placeholder}
          testID="search-input"
          maxLength={MAX_QUERY_LENGTH}
          returnKeyType="search"
          onSubmitEditing={onSubmit}
          autoCorrect={false}
          style={[
            typography.body,
            { flex: 1, color: colors.text, paddingVertical: 0, textAlign: 'auto' },
          ]}
        />
        {value === '' ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={clearLabel}
            onPress={() => onChangeText('')}
            hitSlop={(minTouchTarget - screen.iconSize) / 2}
          >
            <Feather name="x" size={screen.iconSize} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
    </View>
  );
}
