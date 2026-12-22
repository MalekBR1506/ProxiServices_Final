import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Chip, Sheet } from '@/components/ui';
import {
  ARRIVAL_CLOSE_LABEL,
  ARRIVAL_HINT,
  ARRIVAL_TITLE,
  arrivalConfirmLabel,
  arrivalOptions,
} from '@/lib/provider-bookings';
import { useTheme } from '@/lib/theme';

// "Vous arrivez vers quelle heure ?": what a provider says to accept an urgent request. The time chosen
// becomes the time of the booking.
export function ArrivalSheet({
  visible,
  onClose,
  onConfirm,
}: Readonly<{
  visible: boolean;
  onClose: () => void;
  onConfirm: (arrivalAt: Date) => void;
}>) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={ARRIVAL_TITLE}
      closeLabel={ARRIVAL_CLOSE_LABEL}
    >
      <ArrivalChoices onConfirm={onConfirm} />
    </Sheet>
  );
}

// The choices are counted from the moment the sheet opens (the sheet only mounts its content while it
// is shown), so a time never goes by while it is read.
function ArrivalChoices({ onConfirm }: Readonly<{ onConfirm: (arrivalAt: Date) => void }>) {
  const { colors, typography, spacing } = useTheme();
  const [options] = useState(() => arrivalOptions(new Date()));
  const [chosen, setChosen] = useState(0);
  const selected = options[chosen];

  return (
    <View style={{ gap: spacing.lg }}>
      <Text style={[typography.body, { color: colors.textMuted }]}>{ARRIVAL_HINT}</Text>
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
      <Button
        label={arrivalConfirmLabel(selected.time)}
        variant="primary"
        onPress={() => onConfirm(selected.at)}
      />
    </View>
  );
}
