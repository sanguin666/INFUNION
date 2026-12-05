import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibleButton } from './AccessibleButton';
import { AccessibleText } from './AccessibleText';
import { EventSignup } from './EventSignup';
import { repeatingLabel } from './ReminderSheets';
import { repeats, timeKey, weekdaysOf, type Occurrence } from '../utils/schedule';
import { eventPrice } from '../utils/currency';
import { useI18n } from '../i18n/I18nContext';
import { categoryColors } from '../theme/eventColors';
import { colors, radii, spacing, themedStyles } from '../theme/theme';

const DATE_LOCALES: Record<string, string> = { en: 'en-GB', es: 'es-ES', va: 'ca-ES', ca: 'ca-ES', gl: 'gl-ES', pt: 'pt-PT', fr: 'fr-FR' };

function capitalise(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

/**
 * One event, opened by tapping it in the calendar or the agenda (Seb,
 * 1 Dec 2026: the description was written in the admin but no member
 * could read it). A sheet rather than a page, so the calendar keeps the
 * day it was on: its colour, title, day and time, how it repeats, where,
 * what it costs, the whole description, and the reminder bell.
 */
export function EventSheet({
  occurrence,
  bell,
  onClose,
  poiId,
  onSignupChanged,
}: {
  // For sign-up (Seb, 5 Dec 2026): the community, and what to reload
  // when the member signs up or cancels.
  poiId?: string;
  onSignupChanged?: () => void;
  // The event on the day it was tapped, or null when the sheet is closed.
  occurrence: Occurrence | null;
  // Left out where no reminder can be set (a guest, a past time).
  bell?: { on: boolean; onPress: () => void };
  onClose: () => void;
}) {
  const { t, language } = useI18n();
  const insets = useSafeAreaInsets();
  const locale = DATE_LOCALES[language] ?? language;
  const event = occurrence?.event;
  const tone = event ? (categoryColors()[event.category] ?? categoryColors().other) : null;
  const when = occurrence
    ? `${capitalise(occurrence.startsAt.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }))}, ${timeKey(
        occurrence.startsAt,
      )}${occurrence.endsAt ? ` – ${timeKey(occurrence.endsAt)}` : ''}`
    : '';
  const price = event ? eventPrice(event.price, t('events.free'), language) : null;
  return (
    <Modal visible={occurrence !== null} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.scrim} accessibilityLabel={t('events.close')} onPress={onClose} />
      {event && tone && (
        // Clear of Android's navigation buttons.
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
            <View style={[styles.edge, { backgroundColor: tone.edge }]} />
            <AccessibleText variant="title" accessibilityRole="header">
              {event.title}
            </AccessibleText>
            <View style={styles.facts}>
              <AccessibleText variant="bodyLarge" style={styles.bold}>
                {when}
              </AccessibleText>
              {/* How it repeats, where the day above does not already say it. */}
              {repeats(event) && (event.recurrence === 'monthly' || weekdaysOf(event).length > 1) && (
                <AccessibleText variant="body" color={colors.textMuted}>
                  {repeatingLabel(event, t, language)}
                </AccessibleText>
              )}
              {!!event.location && <AccessibleText variant="body">{event.location}</AccessibleText>}
              {price && (
                <AccessibleText variant="bodyLarge" color={colors.primaryStrong} style={styles.bold}>
                  {price}
                </AccessibleText>
              )}
            </View>
            {!!event.description && (
              <AccessibleText variant="body" style={styles.description}>
                {event.description}
              </AccessibleText>
            )}
            {poiId && event.signup && <EventSignup poiId={poiId} event={event} onChanged={onSignupChanged} />}
          </ScrollView>
          {bell && (
            <AccessibleButton
              label={bell.on ? t('events.reminderOn') : t('events.remindMe')}
              variant="secondary"
              onPress={bell.onPress}
            />
          )}
          <AccessibleButton label={t('events.close')} onPress={onClose} />
        </View>
      )}
    </Modal>
  );
}

const styles = themedStyles(() => ({
  scrim: {
    flex: 1,
    backgroundColor: colors.scrim,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
    maxHeight: '85%',
  },
  scroll: {
    flexGrow: 0,
  },
  body: {
    gap: spacing.sm,
  },
  // The kind's colour, as on the calendar row it was opened from.
  edge: {
    width: 40,
    height: 5,
    borderRadius: 3,
  },
  facts: {
    gap: 2,
  },
  bold: {
    fontWeight: '700',
  },
  description: {
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
  },
}));
