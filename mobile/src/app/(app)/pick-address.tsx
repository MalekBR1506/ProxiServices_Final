import Feather from '@expo/vector-icons/Feather';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, Text, View } from 'react-native';

import { firstParam } from '@/components/booking/form';
import { usePickAddress } from '@/components/booking/usePickAddress';
import { MapPicker } from '@/components/map-picker/MapPicker';
import { Button, Screen } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// "Adresse sur la carte": the MapPicker of the booking form. The client searches a place or places
// the pin, and "Utiliser cette adresse" goes back to the form (/booking/new) with the text of the
// address. Parameter: providerId, to find the form again. It lives in (app)/ like every screen that
// is not a tab.
export default function PickAddressScreen() {
  const params = useLocalSearchParams<{ providerId?: string }>();
  const { t } = useTranslation();
  const { colors, typography, spacing, auth } = useTheme();
  const picker = usePickAddress(firstParam(params.providerId));

  return (
    <Screen testID="pick-address-screen">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('bookingAddress.back')}
        onPress={picker.goBack}
        style={{
          width: auth.backSize,
          height: auth.backSize,
          borderRadius: auth.backSize / 2,
          backgroundColor: colors.surface,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: auth.headerGap,
        }}
      >
        <Feather
          name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
          size={auth.backIconSize}
          color={colors.text}
        />
      </Pressable>
      <View style={{ gap: spacing.lg }}>
        <View style={{ gap: spacing.xs }}>
          <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
            {t('bookingAddress.title')}
          </Text>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            {t('bookingAddress.lead')}
          </Text>
        </View>
        <MapPicker value={picker.place} onChange={picker.setPlace} />
        <Button
          label={t('bookingAddress.confirm')}
          variant="action"
          disabled={picker.place === null}
          onPress={picker.confirm}
        />
      </View>
    </Screen>
  );
}
