import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Select, TextField } from '@/components/ui';
import { ALL } from '@/lib/admin-search';
import { useTheme } from '@/lib/theme';

// The search field and one filter (a Select whose first option is "all") above an admin list.
export function ListSearch({
  query,
  onQueryChange,
  placeholder,
  filterLabel,
  allLabel,
  options,
  value,
  onValueChange,
}: Readonly<{
  query: string;
  onQueryChange: (query: string) => void;
  placeholder: string;
  filterLabel: string;
  allLabel: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onValueChange: (value: string) => void;
}>) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <TextField
        label={t('admin.search.label')}
        value={query}
        onChangeText={onQueryChange}
        placeholder={placeholder}
        leftIcon="search"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
        accessibilityLabel={t('admin.search.label')}
      />
      <Select
        label={filterLabel}
        options={[{ value: ALL, label: allLabel }, ...options]}
        value={value}
        onValueChange={onValueChange}
        closeLabel={t('buttons.close')}
      />
    </View>
  );
}
