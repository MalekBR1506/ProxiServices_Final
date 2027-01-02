import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorState, LoadingState, useToast } from '@/components/ui';
import { textsWith } from '@/i18n/live';
import { ApiError } from '@/lib/api';
import { describeTimeOff, type TimeOff } from '@/lib/schedule';
import { minTouchTarget, useTheme } from '@/lib/theme';

import { calendarKeys, calendarStrings, deleteErrorMessage, deleteTimeOff } from './calendar';
import { RefreshNotice } from './RefreshNotice';
import { TimeOffSheet } from './TimeOffSheet';
import type { RemoteHook } from './useRemote';

// Same order as the server: the first to start first.
function sorted(list: readonly TimeOff[]): TimeOff[] {
  return [...list].sort((a, b) => a.from.localeCompare(b.from) || a.id.localeCompare(b.id));
}

// The days off: the list (GET /api/provider/time-off), an add sheet and the delete with a confirmation.
export function TimeOffSection({ timeOffs }: Readonly<{ timeOffs: RemoteHook<TimeOff[]> }>) {
  const { spacing } = useTheme();
  const { t } = useTranslation();
  const texts = textsWith(t, calendarKeys);
  const toast = useToast();
  const [sheetOpen, setSheetOpen] = useState(false);
  // Goes up at each opening: the form inside the sheet starts again.
  const [openId, setOpenId] = useState(0);
  const { state } = timeOffs;

  const openSheet = () => {
    setOpenId((current) => current + 1);
    setSheetOpen(true);
  };

  const onAdded = (created: TimeOff) => {
    if (state.status === 'ready') timeOffs.set(sorted([...state.data, created]));
    setSheetOpen(false);
    toast.show(texts.offAdded, 'success');
  };

  const confirmDelete = (item: TimeOff) => {
    Alert.alert(
      texts.offConfirmTitle,
      calendarStrings.offConfirmMessage(describeTimeOff(item.from, item.to, t), t),
      [
        { text: texts.offConfirmCancel, style: 'cancel' },
        {
          text: texts.offConfirmDelete,
          style: 'destructive',
          onPress: () => {
            void runDelete(item);
          },
        },
      ],
      { cancelable: true },
    );
  };

  const runDelete = async (item: TimeOff) => {
    try {
      await deleteTimeOff(item.id);
      if (state.status === 'ready') {
        timeOffs.set(state.data.filter((other) => other.id !== item.id));
      }
      toast.show(texts.offDeleted, 'success');
    } catch (error) {
      toast.show(deleteErrorMessage(error), 'error');
      // A day off that is already gone: show the real list.
      if (error instanceof ApiError && error.code === 'NOT_FOUND') {
        void timeOffs.refresh(texts.offFailed);
      }
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <RefreshNotice message={timeOffs.notice} />
      {state.status === 'loading' ? (
        <LoadingState variant="skeleton" rows={2} label={texts.loading} />
      ) : null}
      {state.status === 'error' ? (
        <ErrorState title={texts.errorTitle} message={state.message} onRetry={timeOffs.retry} />
      ) : null}
      {state.status === 'ready' && state.data.length > 0 ? (
        <Button label={texts.offAdd} icon="plus" onPress={openSheet} />
      ) : null}
      {state.status === 'ready' && state.data.length === 0 ? (
        <EmptyState
          title={texts.offEmptyTitle}
          message={texts.offEmptyMessage}
          actionLabel={texts.offAdd}
          onAction={openSheet}
        />
      ) : null}
      {state.status === 'ready'
        ? state.data.map((item) => (
            <TimeOffRow key={item.id} item={item} onDelete={() => confirmDelete(item)} />
          ))
        : null}
      <TimeOffSheet
        visible={sheetOpen}
        openId={openId}
        onClose={() => setSheetOpen(false)}
        onAdded={onAdded}
      />
    </View>
  );
}

function TimeOffRow({ item, onDelete }: Readonly<{ item: TimeOff; onDelete: () => void }>) {
  const { colors, typography, spacing, radius } = useTheme();
  const { t } = useTranslation();
  const texts = textsWith(t, calendarKeys);
  const label = describeTimeOff(item.from, item.to, t);
  return (
    <Card testID={`time-off-${item.id}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>{label}</Text>
          {item.reason !== null ? (
            <Text style={[typography.small, { color: colors.textMuted }]}>{item.reason}</Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${texts.offDelete} : ${label}`}
          onPress={onDelete}
          style={{
            width: minTouchTarget,
            height: minTouchTarget,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Feather name="trash-2" size={20} color={colors.error} />
        </Pressable>
      </View>
    </Card>
  );
}
