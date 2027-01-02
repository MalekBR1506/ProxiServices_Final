import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Card } from '@/components/ui';
import type { Evidence, PersonHistory } from '@/lib/evidence';
import type { AppLocale } from '@/lib/locale';
import { useTheme } from '@/lib/theme';

import type { EvidenceTexts } from './evidence-strings';
import {
  countOrNotAvailable,
  dateOrNotAvailable,
  labelOf,
  orNotAvailable,
  pendingField,
  ratingLine,
  sideLabel,
  warningsLine,
} from './evidence-view';
import { VersionSection } from './VersionSection';

// The evidence of a booking, read only (task R33): the booking, its timeline, the chat, the reports
// of the booking, the version of the person the report is about, and the history of both people. Every missing value says "Non disponible".

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  const { colors, typography, spacing } = useTheme();
  return (
    <Card>
      <View style={{ gap: spacing.md }}>
        <Text accessibilityRole="header" style={[typography.heading, { color: colors.text }]}>
          {title}
        </Text>
        {children}
      </View>
    </Card>
  );
}

// One "label: value" line, read as one sentence by the screen reader.
function Row({ label, value }: Readonly<{ label: string; value: string }>) {
  const { colors, typography, spacing } = useTheme();
  return (
    <View accessible accessibilityLabel={`${label} : ${value}`} style={{ gap: spacing.xs }}>
      <Text style={[typography.small, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[typography.body, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

function Muted({ children }: Readonly<{ children: string }>) {
  const { colors, typography } = useTheme();
  return <Text style={[typography.body, { color: colors.textMuted }]}>{children}</Text>;
}

function Person({
  title,
  person,
  locale,
  texts,
}: Readonly<{ title: string; person: PersonHistory; locale: AppLocale; texts: EvidenceTexts }>) {
  const { colors, typography, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={[typography.bodyStrong, { color: colors.text }]}>
        {`${title} · ${orNotAvailable(person.name, texts)}`}
      </Text>
      <Row
        label={texts.history.reportsAgainst}
        value={countOrNotAvailable(person.reportsAgainst, texts)}
      />
      <Row
        label={texts.history.cancelled}
        value={countOrNotAvailable(person.cancelledBookings, texts)}
      />
      <Row
        label={texts.history.completed}
        value={countOrNotAvailable(person.completedBookings, texts)}
      />
      <Row label={texts.history.warnings} value={warningsLine(person, texts)} />
      {person.warnings.latest.length > 0 ? (
        <Row
          label={texts.history.latest}
          value={person.warnings.latest
            .map(
              (warning) =>
                `${labelOf(texts.reasons, warning.reason)} · ${dateOrNotAvailable(warning.createdAt, texts)}`,
            )
            .join('\n')}
        />
      ) : null}
      <Row label={texts.history.rating} value={ratingLine(person, locale, texts)} />
    </View>
  );
}

export function EvidencePanel({
  evidence,
  locale,
  texts,
}: Readonly<{ evidence: Evidence; locale: AppLocale; texts: EvidenceTexts }>) {
  const { colors, typography, spacing, radius } = useTheme();
  const { booking } = evidence;
  const statusText = booking.status
    ? labelOf(texts.bookingStatus, booking.status)
    : texts.notAvailable;

  return (
    <View style={{ gap: spacing.lg }}>
      <Section title={texts.sections.booking}>
        <Row label={texts.booking.status} value={statusText} />
        <Row label={texts.booking.service} value={orNotAvailable(booking.serviceTitle, texts)} />
        <Row
          label={texts.booking.scheduledAt}
          value={dateOrNotAvailable(booking.scheduledAt, texts)}
        />
        <Row label={texts.booking.createdAt} value={dateOrNotAvailable(booking.createdAt, texts)} />
        <Row label={texts.booking.address} value={orNotAvailable(booking.address, texts)} />
        <Row label={texts.booking.description} value={orNotAvailable(booking.description, texts)} />
        <Row label={texts.booking.estimate} value={pendingField(evidence.estimate, texts)} />
        <Row label={texts.booking.finalPrice} value={pendingField(evidence.finalPrice, texts)} />
        <Row label={texts.booking.enRoute} value={dateOrNotAvailable(evidence.enRouteAt, texts)} />
        <Row label={texts.booking.arrived} value={dateOrNotAvailable(evidence.arrivedAt, texts)} />
        <Row label={texts.booking.photos} value={pendingField(evidence.photos, texts)} />
      </Section>

      <Section title={texts.sections.timeline}>
        {evidence.timeline.length === 0 ? <Muted>{texts.noTimeline}</Muted> : null}
        {evidence.timeline.map((step, index) => (
          <Row
            key={`${step.status}-${index}`}
            label={`${dateOrNotAvailable(step.at, texts)} · ${sideLabel(step.by, texts)}`}
            value={labelOf(texts.bookingStatus, step.status)}
          />
        ))}
      </Section>

      <Section title={texts.sections.messages}>
        {evidence.messages.length === 0 ? <Muted>{texts.noMessages}</Muted> : null}
        {evidence.messages.map((message) => {
          const meta = `${sideLabel(message.sender, texts)} · ${dateOrNotAvailable(message.createdAt, texts)} · ${message.readAt ? texts.read : texts.unread}`;
          const fromClient = message.sender === 'CLIENT';
          return (
            <View
              key={message.id}
              accessible
              accessibilityLabel={`${meta} : ${message.text}`}
              style={{
                gap: spacing.xs,
                padding: spacing.md,
                borderRadius: radius.thumbnail,
                backgroundColor: fromClient ? colors.surfaceAlt : colors.background,
                borderWidth: 1,
                borderColor: colors.line,
              }}
            >
              <Text style={[typography.small, { color: colors.textMuted }]}>{meta}</Text>
              <Text style={[typography.body, { color: colors.text }]}>{message.text}</Text>
            </View>
          );
        })}
        {evidence.messagesTruncated ? <Muted>{texts.truncated}</Muted> : null}
      </Section>

      <Section title={texts.sections.reports}>
        {evidence.reports.length === 0 ? <Muted>{texts.noReports}</Muted> : null}
        {evidence.reports.map((report) => (
          <Row
            key={report.id}
            label={`${labelOf(texts.reportStatus, report.status)} · ${dateOrNotAvailable(report.createdAt, texts)}`}
            value={`${labelOf(texts.reasons, report.reason)} · ${texts.filedBy} ${sideLabel(report.filedBy, texts)}`}
          />
        ))}
      </Section>

      <VersionSection evidence={evidence} texts={texts} />

      <Section title={texts.sections.history}>
        <Person
          title={texts.sides.CLIENT}
          person={evidence.history.client}
          locale={locale}
          texts={texts}
        />
        <View style={{ height: 1, backgroundColor: colors.line }} />
        <Person
          title={texts.sides.PROVIDER}
          person={evidence.history.provider}
          locale={locale}
          texts={texts}
        />
      </Section>
    </View>
  );
}
