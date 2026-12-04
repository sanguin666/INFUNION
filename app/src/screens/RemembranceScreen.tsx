import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { AccessibleText } from '../components/AccessibleText';
import { AccessibleButton } from '../components/AccessibleButton';
import { FormCard, FormField } from '../components/FormCard';
import { ChatBubbleIcon, ChevronRightIcon } from '../components/icons';
import { SignInNotice } from '../components/SignInNotice';
import { deleteMyMessage, getRemembered, getRememberedPerson, leaveMessage } from '../api/remembrance';
import { ApiError, uploadUri } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { intlLocale } from '../i18n/translations';
import type { Poi, RememberedPerson, RemembranceMessage } from '../api/types';
import { cardSurface, colors, radii, spacing, themedStyles } from '../theme/theme';

// Dates come as YYYY-MM-DD and mean that day wherever the phone is, so
// they are read and written in UTC.
function utcDate(day: string): Date {
  return new Date(`${day}T12:00:00Z`);
}

function useDates() {
  const { language } = useI18n();
  const locale = intlLocale(language);
  return {
    long: (day: string) => utcDate(day).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
    dayMonth: (day: string) => utcDate(day).toLocaleDateString(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }),
  };
}

function years(person: RememberedPerson): string {
  const died = person.diedOn.slice(0, 4);
  return person.bornOn ? `${person.bornOn.slice(0, 4)} – ${died}` : died;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('');
}

function Portrait({ person, size }: { person: RememberedPerson; size: number }) {
  const round = { width: size, height: size, borderRadius: size / 2 };
  return person.photoUrl ? (
    <Image source={{ uri: uploadUri(person.photoUrl) }} style={round} resizeMode="cover" accessibilityIgnoresInvertColors />
  ) : (
    <View style={[styles.initials, round]}>
      <AccessibleText variant={size > 60 ? 'title' : 'body'} color={colors.primaryStrong} style={styles.initialsText}>
        {initials(person.name)}
      </AccessibleText>
    </View>
  );
}

/**
 * The book of remembrance (Seb, 3 Dec 2026): the people the community
 * remembers, those whose anniversary falls this month first.
 */
export function RemembranceScreen({ poi, onOpen }: { poi: Poi; onOpen: (id: string) => void }) {
  const { t } = useI18n();
  const dates = useDates();
  const [people, setPeople] = useState<RememberedPerson[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    getRemembered(poi.id)
      .then(setPeople)
      .catch(() => setError(true));
  }, [poi.id]);

  const month = String(new Date().getMonth() + 1).padStart(2, '0');
  const thisMonth = (people ?? [])
    .filter((p) => p.diedOn.slice(5, 7) === month)
    .sort((a, b) => a.diedOn.slice(8).localeCompare(b.diedOn.slice(8)));
  const others = (people ?? []).filter((p) => !thisMonth.includes(p));

  function row(person: RememberedPerson, anniversary: boolean) {
    const meta = anniversary ? `${years(person)} · ${dates.dayMonth(person.diedOn)}` : years(person);
    return (
      <Pressable
        key={person.id}
        accessibilityRole="button"
        accessibilityLabel={`${person.name}, ${meta}${person.messageCount ? `. ${t('remembrance.messagesCount', { count: person.messageCount })}` : ''}`}
        onPress={() => onOpen(person.id)}
        style={styles.row}
      >
        <Portrait person={person} size={48} />
        <View style={styles.grow}>
          <AccessibleText variant="body" style={styles.name}>
            {person.name}
          </AccessibleText>
          <AccessibleText variant="caption" color={colors.textMuted}>
            {meta}
          </AccessibleText>
        </View>
        {person.messageCount > 0 && (
          <View style={styles.count} importantForAccessibility="no-hide-descendants" aria-hidden>
            <ChatBubbleIcon size={16} color={colors.textMuted} />
            <AccessibleText variant="caption" color={colors.textMuted}>
              {person.messageCount}
            </AccessibleText>
          </View>
        )}
        <ChevronRightIcon />
      </Pressable>
    );
  }

  return (
    <>
      <View style={styles.titleBlock}>
        <AccessibleText variant="title">{t('remembrance.title')}</AccessibleText>
        <AccessibleText variant="body" color={colors.textMuted}>
          {t('remembrance.intro')}
        </AccessibleText>
      </View>

      {error && (
        <AccessibleText variant="body" color={colors.danger}>
          {t('remembrance.error')}
        </AccessibleText>
      )}
      {!error && people === null && (
        <AccessibleText variant="body" color={colors.textMuted}>
          {t('remembrance.loading')}
        </AccessibleText>
      )}
      {people?.length === 0 && (
        <AccessibleText variant="body" color={colors.textMuted}>
          {t('remembrance.empty')}
        </AccessibleText>
      )}

      {thisMonth.length > 0 && (
        <>
          <AccessibleText variant="caption" style={styles.heading} accessibilityRole="header">
            {t('remembrance.thisMonth')}
          </AccessibleText>
          <View style={styles.card}>{thisMonth.map((p) => row(p, true))}</View>
        </>
      )}
      {others.length > 0 && (
        <>
          {thisMonth.length > 0 && (
            <AccessibleText variant="caption" style={styles.heading} accessibilityRole="header">
              {t('remembrance.everyone')}
            </AccessibleText>
          )}
          <View style={styles.card}>{others.map((p) => row(p, false))}</View>
        </>
      )}
    </>
  );
}

/** One person: their picture, dates, the team's words and the members' messages. */
export function RememberedPersonScreen({ poi, id, onSignIn }: { poi: Poi; id: string; onSignIn: () => void }) {
  const { t } = useI18n();
  const { me } = useAuth();
  const dates = useDates();
  const [person, setPerson] = useState<(RememberedPerson & { messages: RemembranceMessage[] }) | null>(null);
  const [error, setError] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    getRememberedPerson(poi.id, id)
      .then(setPerson)
      .catch(() => setError(true));
  }, [poi.id, id, me?.id]);

  async function send() {
    if (!person || !draft.trim()) return;
    setSending(true);
    setSendError(null);
    try {
      const message = await leaveMessage(poi.id, person.id, draft.trim());
      setPerson({ ...person, messages: [message, ...person.messages] });
      setDraft('');
    } catch (e) {
      setSendError(
        e instanceof ApiError && e.message === 'posting_blocked'
          ? t('moderation.blocked')
          : e instanceof ApiError && e.message === 'messages_closed'
            ? t('remembrance.closed')
            : t('remembrance.sendError'),
      );
    } finally {
      setSending(false);
    }
  }

  async function remove(messageId: string) {
    if (!person) return;
    try {
      await deleteMyMessage(poi.id, messageId);
      setPerson({ ...person, messages: person.messages.filter((m) => m.id !== messageId) });
    } catch {
      setSendError(t('remembrance.sendError'));
    }
  }

  if (error) {
    return (
      <AccessibleText variant="body" color={colors.danger}>
        {t('remembrance.error')}
      </AccessibleText>
    );
  }
  if (!person) {
    return (
      <AccessibleText variant="body" color={colors.textMuted}>
        {t('remembrance.loading')}
      </AccessibleText>
    );
  }

  return (
    <>
      <View style={styles.card}>
        <View style={styles.hero}>
          <Portrait person={person} size={96} />
          <AccessibleText variant="title" style={styles.center} accessibilityRole="header">
            {person.name}
          </AccessibleText>
          <AccessibleText variant="body" color={colors.textMuted} style={styles.center}>
            {person.bornOn ? `${dates.long(person.bornOn)} – ${dates.long(person.diedOn)}` : dates.long(person.diedOn)}
          </AccessibleText>
        </View>
        {!!person.text && <AccessibleText variant="body">{person.text}</AccessibleText>}
      </View>

      <AccessibleText variant="caption" style={styles.heading} accessibilityRole="header">
        {t('remembrance.messagesTitle')}
      </AccessibleText>

      {person.messagesOpen ? (
        me ? (
          <>
            <FormCard>
              <FormField label={t('remembrance.leaveMessage')} value={draft} onChangeText={setDraft} multiline tall maxLength={1000} />
            </FormCard>
            <AccessibleButton
              label={sending ? t('remembrance.sending') : t('remembrance.send')}
              onPress={send}
              disabled={sending || !draft.trim()}
            />
          </>
        ) : (
          <SignInNotice onSignIn={onSignIn} />
        )
      ) : (
        <AccessibleText variant="body" color={colors.textMuted}>
          {t('remembrance.closed')}
        </AccessibleText>
      )}

      {sendError && (
        <AccessibleText variant="body" color={colors.danger}>
          {sendError}
        </AccessibleText>
      )}

      {person.messages.length === 0 && person.messagesOpen && (
        <AccessibleText variant="body" color={colors.textMuted}>
          {t('remembrance.noMessages')}
        </AccessibleText>
      )}

      {person.messages.map((message) => (
        <View key={message.id} style={styles.message}>
          <AccessibleText variant="body">{message.body}</AccessibleText>
          <View style={styles.messageFooter}>
            <AccessibleText variant="caption" color={colors.textMuted} style={styles.grow}>
              — {message.authorName ?? t('common.anonymous')}
            </AccessibleText>
            {message.mine && (
              <Pressable accessibilityRole="button" onPress={() => remove(message.id)} style={styles.deleteButton}>
                <AccessibleText variant="caption" color={colors.danger}>
                  {t('remembrance.deleteMine')}
                </AccessibleText>
              </Pressable>
            )}
          </View>
        </View>
      ))}
    </>
  );
}

const styles = themedStyles(() => ({
  titleBlock: {
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  heading: {
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
  card: {
    ...cardSurface,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
  },
  grow: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontWeight: '700',
  },
  count: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  initials: {
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: {
    fontWeight: '700',
  },
  hero: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
  },
  center: {
    textAlign: 'center',
  },
  message: {
    ...cardSurface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  messageFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  deleteButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
}));
