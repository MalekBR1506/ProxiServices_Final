import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorState, LoadingState, useToast } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { minTouchTarget, useTheme } from '@/lib/theme';

import { categoryLabel, type ProfileCategory } from './profile';
import {
  deleteErrorMessage,
  deleteService,
  durationText,
  priceRangeText,
  serviceStrings,
  type ProviderService,
} from './services';
import { ServiceSheet } from './ServiceSheet';
import { useCategories } from './useCategories';
import { useServices } from './useServices';

// The Services tab of a provider: the list (GET /api/provider/services), the add / edit sheet and the
// delete with a confirmation. Pull to refresh and the empty-state art come in step 5.
export function ServicesSection() {
  const { spacing } = useTheme();
  const toast = useToast();
  const services = useServices();
  const categories = useCategories();
  // The sheet: closed, or open for a new service (service null), or for one to edit.
  const [sheet, setSheet] = useState<{ open: boolean; service: ProviderService | null }>({
    open: false,
    service: null,
  });
  // Goes up at each opening: the form inside the sheet starts again.
  const [openId, setOpenId] = useState(0);

  const categoryList: readonly ProfileCategory[] =
    categories.state.status === 'ready' ? categories.state.categories : [];

  const openSheet = (service: ProviderService | null) => {
    setOpenId((current) => current + 1);
    setSheet({ open: true, service });
  };
  const closeSheet = () => setSheet((current) => ({ ...current, open: false }));

  const onSaved = (saved: ProviderService, created: boolean) => {
    services.upsert(saved);
    closeSheet();
    toast.show(created ? serviceStrings.added : serviceStrings.updated, 'success');
  };

  const confirmDelete = (service: ProviderService) => {
    Alert.alert(
      serviceStrings.confirmTitle,
      serviceStrings.confirmMessage(service.title),
      [
        { text: serviceStrings.confirmCancel, style: 'cancel' },
        {
          text: serviceStrings.confirmDelete,
          style: 'destructive',
          onPress: () => {
            void runDelete(service);
          },
        },
      ],
      { cancelable: true },
    );
  };

  const runDelete = async (service: ProviderService) => {
    try {
      await deleteService(service.id);
      services.remove(service.id);
      toast.show(serviceStrings.deleted, 'success');
    } catch (error) {
      toast.show(deleteErrorMessage(error), 'error');
      // A service that is already gone: show the real list.
      if (error instanceof ApiError && error.code === 'NOT_FOUND') {
        services.reload();
      }
    }
  };

  return (
    <View style={{ gap: spacing.lg }}>
      <Button label={serviceStrings.add} icon="plus" onPress={() => openSheet(null)} />

      {services.state.status === 'loading' ? (
        <LoadingState variant="skeleton" rows={3} label={serviceStrings.loading} />
      ) : null}
      {services.state.status === 'error' ? (
        <ErrorState
          title={serviceStrings.errorTitle}
          message={services.state.message}
          onRetry={services.retry}
        />
      ) : null}
      {services.state.status === 'ready' && services.state.services.length === 0 ? (
        <EmptyState title="Aucun service" message="Ajoutez votre premier service." />
      ) : null}
      {services.state.status === 'ready'
        ? services.state.services.map((service) => (
            <ServiceRow
              key={service.id}
              service={service}
              categories={categoryList}
              onEdit={() => openSheet(service)}
              onDelete={() => confirmDelete(service)}
            />
          ))
        : null}

      <ServiceSheet
        visible={sheet.open}
        openId={openId}
        service={sheet.service}
        categories={categoryList}
        onClose={closeSheet}
        onSaved={onSaved}
      />
    </View>
  );
}

function ServiceRow({
  service,
  categories,
  onEdit,
  onDelete,
}: Readonly<{
  service: ProviderService;
  categories: readonly ProfileCategory[];
  onEdit: () => void;
  onDelete: () => void;
}>) {
  const { colors, typography, spacing, radius } = useTheme();
  const category = categories.find((item) => item.id === service.categoryId);
  const duration = durationText(service);
  const details = [category ? categoryLabel(category) : null, duration]
    .filter((part): part is string => part !== null)
    .join(' · ');

  const iconButton = {
    width: minTouchTarget,
    height: minTouchTarget,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  } as const;

  return (
    <Card testID={`service-${service.id}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text numberOfLines={2} style={[typography.bodyStrong, { color: colors.text }]}>
            {service.title}
          </Text>
          <Text style={[typography.body, { color: colors.text }]}>{priceRangeText(service)}</Text>
          {details !== '' ? (
            <Text style={[typography.small, { color: colors.textMuted }]}>{details}</Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${serviceStrings.edit} ${service.title}`}
          onPress={onEdit}
          style={iconButton}
        >
          <Feather name="edit-2" size={20} color={colors.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${serviceStrings.remove} ${service.title}`}
          onPress={onDelete}
          style={iconButton}
        >
          <Feather name="trash-2" size={20} color={colors.error} />
        </Pressable>
      </View>
    </Card>
  );
}
