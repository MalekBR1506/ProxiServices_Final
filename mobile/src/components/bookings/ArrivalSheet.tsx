import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { FormError } from '@/components/auth/FormError';
import { Button, Chip, Sheet } from '@/components/ui';
import { arrivalConfirmLabel, arrivalOptions, urgentTexts } from '@/lib/provider-bookings';
import { useTheme } from '@/lib/theme';

// "Vous arrivez vers quelle heure ?": what a provider says to accept an urgent request. The time chosen
// becomes the time of the booking.
export function ArrivalSheet({
  visible,
  onClose,
  onConfirm,
  error,
  sending = false,
}: Readonly<{
  visible: boolean;
  onClose: () => void;
  onConfirm: (arrivalAt: Date) => void;
  // What the server refused (the provider is booked at that time): shown in the sheet, which stays open.
  error?: string | null;
  sending?: boolean;
}>) {
  // Renders again when the language changes: the texts below are read from the dictionaries.
  useTranslation();
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={urgentTexts.arrivalTitle}
      closeLabel={urgentTexts.arrivalClose}
    >
      <ArrivalChoices onConfirm={onConfirm} error={error ?? null} sending={sending} />
    </Sheet>
  );
}

// The choices are counted from the moment the sheet opens (the sheet only mounts its content while it
// is shown), so a time never goes by while it is read.
function ArrivalChoices({
  onConfirm,
  error,
  sending,
}: Readonly<{ onConfirm: (arrivalAt: Date) => void; error: string | null; sending: boolean }>) {
  const { colors, typography, spacing } = useTheme();
  const [options] = useState(() => arrivalOptions(new Date()));
  const [chosen, setChosen] = useState(0);
  const selected = options[chosen];

  return (
    <View style={{ gap: spacing.lg }}>
      <Text style={[typography.body, { color: colors.textMuted }]}>{urgentTexts.arrivalHint}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {options.map((option, index) => (
          <Chip
            key={option.minutes}
            label={option.label}
            selected={index === chosen}
            onPress={() => setChosen(index)}
          />
        ))}
      </View>
      <FormError message={error ?? undefined} />
      <Button
        label={arrivalConfirmLabel(selected.time)}
        variant="primary"
        loading={sending}
        disabled={sending}
        onPress={() => onConfirm(selected.at)}
      />
    </View>
  );
}
