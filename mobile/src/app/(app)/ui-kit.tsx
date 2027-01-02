import Feather from '@expo/vector-icons/Feather';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Appearance, I18nManager, Pressable, Text, View } from 'react-native';

import { TipsCard } from '@/components/provider/TipsCard';
import { WelcomeChecklist } from '@/components/provider/WelcomeChecklist';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  LoadingState,
  ListRow,
  PressableCard,
  Screen,
  SegmentedControl,
  Select,
  Sheet,
  Skeleton,
  SkeletonBlock,
  StatRow,
  StatTile,
  TextField,
  useToast,
} from '@/components/ui';
import { lightColors, minTouchTarget, useTheme } from '@/lib/theme';

// Developer-only preview of the whole UI kit (M4). It is not reachable in production builds.
// Open it from the Profile tab. Every component is shown with its variants and states; the
// Auto / Clair / Sombre selector switches between light and dark without leaving the screen.
// Throws while it renders, on purpose: the error boundary of the (app) group must catch it.
function Crash(): never {
  throw new Error('Erreur volontaire du UI kit');
}

export default function UiKitRoute() {
  if (!__DEV__) return <Redirect href="/home" />;
  return <UiKit />;
}

type Mode = 'auto' | 'light' | 'dark';

const MODES = [
  { value: 'auto', label: 'Auto' },
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
] as const;

// The four levels of the password strength bar: weak (red), medium (orange), good and excellent (green).
const STRENGTH_LEVELS = [
  [1, 'Mot de passe trop faible'],
  [2, 'Mot de passe correct'],
  [3, 'Bon mot de passe'],
  [4, 'Excellent mot de passe'],
] as const;

const SERVICES = [
  { value: 'porte', label: 'Porte', description: 'Pose et réparation' },
  { value: 'placard', label: 'Placard', description: 'Sur mesure' },
  { value: 'meuble', label: 'Meuble', description: 'Montage et réparation' },
  { value: 'autre', label: 'Autre' },
] as const;

const KINDS = [
  { value: 'porte', label: 'Porte' },
  { value: 'placard', label: 'Placard' },
  { value: 'meuble', label: 'Meuble' },
] as const;

const FILTERS = ['Tous', 'Plomberie', 'Électricité', 'Peinture', 'Menuiserie'] as const;

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  const { colors, typography, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md, marginTop: spacing.xl }}>
      <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function UiKit() {
  const router = useRouter();
  const toast = useToast();
  const { colors, typography, spacing, radius, avatar, button, isDark } = useTheme();

  const [mode, setMode] = useState<Mode>('auto');
  const [loading, setLoading] = useState(false);
  const [crash, setCrash] = useState(false);
  const [phone, setPhone] = useState('22 12 34');
  const [password, setPassword] = useState('motdepasse');
  const [service, setService] = useState<string | null>('meuble');
  const [kind, setKind] = useState<string>('meuble');
  const [filter, setFilter] = useState<string>('Tous');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [taps, setTaps] = useState(0);

  // Forces the colour scheme for this screen, and gives it back to the phone when leaving.
  useEffect(() => {
    Appearance.setColorScheme?.(mode === 'auto' ? 'unspecified' : mode);
  }, [mode]);
  useEffect(
    () => () => {
      Appearance.setColorScheme?.('unspecified');
    },
    [],
  );

  const strength = Math.min(4, Math.floor(password.length / 3)) as 0 | 1 | 2 | 3 | 4;
  const phoneError =
    phone.replaceAll(/\s/g, '').length === 8 ? undefined : 'Numéro tunisien : 8 chiffres';
  const swatches = Object.entries(colors).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string',
  );

  const startLoading = () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 2200);
  };

  // Fixed light tokens on the dark hero, as for the other always-dark surfaces.
  const hero = (
    <View
      style={{
        backgroundColor: lightColors.primaryDeep,
        paddingHorizontal: spacing.page,
        paddingBottom: spacing.xxxl,
        paddingTop: spacing.xxxl * 2,
        gap: spacing.sm,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Retour"
        hitSlop={spacing.sm}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
        style={{
          width: minTouchTarget,
          height: minTouchTarget,
          borderRadius: radius.full,
          backgroundColor: lightColors.surface,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Feather
          name={I18nManager.isRTL ? 'chevron-right' : 'chevron-left'}
          size={24}
          color={lightColors.text}
        />
      </Pressable>
      <Text accessibilityRole="header" style={[typography.title, { color: lightColors.surface }]}>
        UI kit · Atelier
      </Text>
      <Text style={[typography.body, { color: lightColors.onDarkMuted }]}>
        Tous les composants, en clair et en sombre.
      </Text>
    </View>
  );

  return (
    <>
      <Screen hero={hero}>
        <SegmentedControl
          options={MODES}
          value={mode}
          onChange={(value) => setMode(value as Mode)}
          accessibilityLabel="Thème"
        />
        <Text style={[typography.small, { color: colors.textMuted, marginTop: spacing.sm }]}>
          Thème actuel : {isDark ? 'sombre' : 'clair'}
        </Text>

        <Section title="Couleurs">
          {swatches.map(([name, value]) => (
            <View
              key={name}
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}
            >
              <View
                style={{
                  width: spacing.xxxl,
                  height: spacing.xxxl,
                  borderRadius: radius.thumbnail,
                  backgroundColor: value,
                  borderWidth: 1,
                  borderColor: colors.line,
                }}
              />
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodyStrong, { color: colors.text }]}>{name}</Text>
                <Text style={[typography.small, { color: colors.textMuted }]}>{value}</Text>
              </View>
            </View>
          ))}
        </Section>

        <Section title="Typographie">
          {Object.entries(typography).map(([name, style]) => (
            <View key={name}>
              <Text style={[typography.small, { color: colors.textMuted }]}>{name}</Text>
              <Text style={[style, { color: colors.text }]}>Le bon artisan, au bon moment</Text>
            </View>
          ))}
        </Section>

        <Section title="Button">
          <Button label="Commencer (action)" variant="action" arrow />
          <Button label="Réserver (primary)" variant="primary" />
          <Button label="Voir le profil (secondary)" variant="secondary" />
          <Button label="Annuler (ghost)" variant="ghost" />
          <Button label="Désactivé" variant="primary" disabled />
          <Button label="Avec icône" variant="primary" icon="calendar" />
          <Button label="Petit bouton" variant="primary" size="sm" />
          <Button
            label={loading ? 'Confirmation…' : 'Confirmer (chargement)'}
            variant="action"
            loading={loading}
            onPress={startLoading}
          />
        </Section>

        <Section title="TextField">
          <TextField label="Nom complet" defaultValue="Malek Ben Romdhane" returnKeyType="next" />
          <TextField
            label="Email"
            leftIcon="mail"
            defaultValue="malek@proxiservice.tn"
            keyboardType="email-address"
            autoCapitalize="none"
            returnKeyType="next"
          />
          <TextField
            label="Téléphone"
            prefix="+216"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
            error={phoneError}
            returnKeyType="next"
          />
          <TextField
            label="Mot de passe"
            leftIcon="lock"
            secure
            value={password}
            onChangeText={setPassword}
            strength={strength}
            strengthLabel={strength >= 3 ? 'Bon mot de passe' : 'Mot de passe trop court'}
            returnKeyType="done"
          />
          {STRENGTH_LEVELS.map(([level, label]) => (
            <TextField
              key={level}
              label={`Niveau ${level} de robustesse`}
              secure
              editable={false}
              value="motdepasse"
              strength={level}
              strengthLabel={label}
            />
          ))}
        </Section>

        <Section title="Select">
          <Select
            label="Type de service"
            placeholder="Choisir un service"
            options={SERVICES}
            value={service}
            onValueChange={setService}
          />
        </Section>

        <Section title="SegmentedControl">
          <SegmentedControl
            options={KINDS}
            value={kind}
            onChange={setKind}
            accessibilityLabel="Type"
          />
        </Section>

        <Section title="Chip">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {FILTERS.map((name) => (
              <Chip
                key={name}
                label={name}
                selected={filter === name}
                onPress={() => setFilter(name)}
              />
            ))}
          </View>
        </Section>

        <Section title="Badge">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            <Badge variant="trade" icon="shield" label="Vérifiée · Menuiserie" />
            <Badge variant="trade" label="Plomberie" />
            <Badge variant="trade" icon="star" label="Nouveau" />
            <Badge variant="neutral" label="Neutre" />
            <Badge variant="good" label="Confirmée" />
            <Badge variant="warning" label="En attente" />
            <Badge variant="critical" label="Refusée" />
          </View>
        </Section>

        <Section title="Bienvenue et conseils (prestataire)">
          <WelcomeChecklist
            checklist={{
              percent: 50,
              items: [
                { code: 'BIO', done: true },
                { code: 'CATEGORY', done: true },
                { code: 'SERVICE', done: true },
                { code: 'PRICE', done: false },
                { code: 'LOCATION', done: false },
                { code: 'APPROVED', done: false },
              ],
            }}
          />
          <TipsCard tips={['ADD_PRICES', 'SET_LOCATION']} />
        </Section>

        <Section title="Avatar">
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md }}>
            <Avatar name="Nour Haddad" size="sm" />
            <Avatar name="Karim Ben Salah" size="md" />
            <Avatar name="Sami Trabelsi" size="lg" arched />
            <Avatar name="Leila Mansouri" size="xl" />
          </View>
        </Section>

        <Section title="Card">
          <Card size="sm">
            <Text style={[typography.body, { color: colors.text }]}>Carte sm</Text>
          </Card>
          <Card size="md">
            <Text style={[typography.body, { color: colors.text }]}>Carte md</Text>
          </Card>
          <PressableCard
            size="lg"
            onPress={() => setTaps((count) => count + 1)}
            accessibilityLabel="Carte appuyable"
            accessibilityHint="Ajoute un appui au compteur"
          >
            <Text style={[typography.bodyStrong, { color: colors.text }]}>
              Carte lg appuyable : {taps} appui(s)
            </Text>
          </PressableCard>
          <Card size="sm">
            <ListRow
              title="Langue"
              value="Français"
              onPress={() => setTaps((count) => count + 1)}
            />
            <ListRow title="Version" subtitle="Ligne sans action : pas de chevron" value="1.0" />
          </Card>
        </Section>

        <Section title="StatRow et StatTile">
          <StatRow
            stats={[
              { value: '4.9', label: '87 avis' },
              { value: '1,9 km', label: 'de chez vous' },
              { value: '15 min', label: 'pour répondre' },
            ]}
          />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <StatTile style={{ flex: 1 }} label="Réservations" value="342" delta="+12 % ce mois" />
            <StatTile style={{ flex: 1 }} label="Artisans actifs" value="128" delta="9 nouveaux" />
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <StatTile
              style={{ flex: 1 }}
              label="Note moyenne"
              value="4,8"
              delta="sur 1 912 avis"
              deltaIcon="star"
            />
            <StatTile
              style={{ flex: 1 }}
              tone="alert"
              label="À traiter"
              value="8"
              delta="5 artisans · 3 signalements"
              deltaIcon="alert-triangle"
            />
          </View>
        </Section>

        <Section title="Sheet et Toast">
          <Button label="Ouvrir la feuille" variant="primary" onPress={() => setSheetOpen(true)} />
          <Button
            label="Toast succès"
            variant="secondary"
            onPress={() => toast.show('Réservation envoyée', 'success')}
          />
          <Button
            label="Toast erreur"
            variant="secondary"
            onPress={() => toast.show('Connexion impossible', 'error')}
          />
          <Button
            label="Toast info"
            variant="ghost"
            onPress={() => toast.show('Nour a reçu votre demande', 'info')}
          />
        </Section>

        <Section title="LoadingState">
          <LoadingState />
          <LoadingState label="Chargement des artisans" />
          <LoadingState variant="skeleton" rows={2} label="Chargement de la liste" />
        </Section>

        <Section title="Skeleton">
          {/* Shaped like an artisan card: avatar, name, job and rating, then the price button. */}
          <Skeleton label="Chargement de l'artisan">
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <SkeletonBlock circle width={avatar.sizes.lg} />
                <View style={{ flex: 1, gap: spacing.sm }}>
                  <SkeletonBlock width="55%" />
                  <SkeletonBlock width="35%" height={spacing.md} />
                </View>
              </View>
              <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
                <SkeletonBlock />
                <SkeletonBlock width="80%" />
                <SkeletonBlock width="40%" height={button.smallHeight} radius={radius.full} />
              </View>
            </Card>
          </Skeleton>
          {/* A row of avatars, like the "Artisans proches" strip. */}
          <Skeleton label="Chargement des artisans proches">
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              {Array.from({ length: 4 }, (_unused, index) => (
                <SkeletonBlock key={index} circle width={avatar.sizes.md} />
              ))}
            </View>
          </Skeleton>
        </Section>

        <Section title="ErrorState">
          <ErrorState
            code="NETWORK_ERROR"
            onRetry={() => toast.show('Nouvelle tentative', 'info')}
          />
          <ErrorState
            code="RATE_LIMITED"
            onRetry={() => toast.show('Nouvelle tentative', 'info')}
          />
          <ErrorState
            code="INTERNAL_ERROR"
            onRetry={() => toast.show('Nouvelle tentative', 'info')}
          />
          <ErrorState
            code="NETWORK_ERROR"
            compact
            onRetry={() => toast.show('Nouvelle tentative', 'info')}
          />
        </Section>

        <Section title="EmptyState">
          <EmptyState
            icon="calendar"
            title="Aucune réservation"
            message="Vos prochaines réservations apparaîtront ici."
            actionLabel="Chercher un artisan"
            onAction={() => toast.show('Ouverture de la recherche', 'info')}
          />
          <EmptyState
            icon="search"
            title="Aucun résultat"
            message="Essayez un autre mot ou élargissez la zone de recherche."
          />
        </Section>

        <Section title="Error boundary (dev)">
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Lance une erreur volontaire : l&apos;écran est remplacé par ErrorState. « Réessayer »
            revient ici.
          </Text>
          <Button label="Provoquer une erreur" variant="secondary" onPress={() => setCrash(true)} />
          {crash ? <Crash /> : null}
        </Section>

        <Section title="Screen">
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Cette page utilise Screen avec un hero : le panneau sable chevauche le hero de 28 et un
            bandeau sable couvre la barre d&apos;état quand le hero a défilé.
          </Text>
        </Section>
      </Screen>

      <Sheet visible={sheetOpen} onClose={() => setSheetOpen(false)} title="Réserver Nour">
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
          <SegmentedControl
            options={KINDS}
            value={kind}
            onChange={setKind}
            accessibilityLabel="Type"
          />
          <Select
            label="Service"
            placeholder="Choisir"
            options={SERVICES}
            value={service}
            onValueChange={setService}
          />
          <Button
            label="Confirmer"
            variant="action"
            onPress={() => {
              setSheetOpen(false);
              toast.show('Réservation confirmée', 'success');
            }}
          />
        </View>
      </Sheet>
    </>
  );
}
