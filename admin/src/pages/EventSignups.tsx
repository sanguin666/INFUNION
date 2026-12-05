import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import { intlLocale } from '../i18n/translations';
import { getAttendees } from '../api/events';
import type { Attendee } from '../api/types';

/**
 * Who signed up for an event, who paid, who is still paying and who
 * cancelled (Seb, 5 Dec 2026: "we need to know who is joining the event,
 * who paid etc."). The short list sits beside the event form; the full
 * page is the event's "Sign-ups" tab.
 */

export const ATTENDEE_CHIP: Record<Attendee['state'], string> = {
  going: 'chip-state chip-ok',
  paying: 'chip-state chip-wait',
  cancelled: 'chip-state chip-grey',
};

type Filter = 'all' | 'going' | 'paid' | 'waiting' | 'cancelled';

export function useAttendees(poiId: string, eventId: string | null) {
  const [list, setList] = useState<Attendee[] | null>(null);
  useEffect(() => {
    if (!eventId) return;
    let live = true;
    setList(null);
    getAttendees(poiId, eventId)
      .then((rows) => live && setList(rows))
      .catch(() => live && setList([]));
    return () => {
      live = false;
    };
  }, [poiId, eventId]);
  return list;
}

export function useAttendeeWords() {
  const { t, language } = useI18n();
  const money = (amount: number) =>
    new Intl.NumberFormat(intlLocale(language), { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(amount);
  const label = (a: Attendee) =>
    a.state === 'going'
      ? a.paid
        ? t('events.attendeePaid')
        : t('events.attendeeGoing')
      : a.state === 'paying'
        ? t('events.attendeePaying')
        : t('events.attendeeCancelled');
  const display = (a: Attendee) => a.name ?? a.email ?? a.phone ?? '—';
  return { t, language, money, label, display };
}

export function downloadAttendees(list: Attendee[], title: string, label: (a: Attendee) => string, language: string) {
  const cell = (value: unknown) => {
    const text = value == null ? '' : String(value);
    return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const rows = [
    ['Name', 'Email', 'Phone', 'Status', 'Paid', 'Signed up'],
    ...list.map((a) => [a.name, a.email, a.phone, label(a), a.paid ?? '', new Date(a.signedUpAt).toLocaleString(intlLocale(language as never))]),
  ];
  const blob = new Blob([`﻿${rows.map((r) => r.map(cell).join(',')).join('\n')}\n`], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${(title || 'event').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-sign-ups.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function EventSignups({
  poiId,
  eventId,
  capacity,
  title,
}: {
  poiId: string;
  eventId: string;
  capacity: number | null;
  title: string;
}) {
  const list = useAttendees(poiId, eventId);
  const { t, language, money, label, display } = useAttendeeWords();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    const rows = list ?? [];
    return {
      all: rows.length,
      going: rows.filter((a) => a.state === 'going').length,
      paid: rows.filter((a) => a.state === 'going' && (a.paid ?? 0) > 0).length,
      waiting: rows.filter((a) => a.state === 'paying').length,
      cancelled: rows.filter((a) => a.state === 'cancelled').length,
      collected: rows.reduce((sum, a) => sum + (a.state === 'going' ? (a.paid ?? 0) : 0), 0),
    };
  }, [list]);

  if (list === null) return <p className="muted">{t('events.loading')}</p>;

  const taken = counts.going + counts.waiting;
  const placesLeft = capacity != null ? Math.max(0, capacity - taken) : null;
  const needle = query.trim().toLowerCase();
  const shown = list.filter((a) => {
    if (filter === 'going' && a.state !== 'going') return false;
    if (filter === 'paid' && !(a.state === 'going' && (a.paid ?? 0) > 0)) return false;
    if (filter === 'waiting' && a.state !== 'paying') return false;
    if (filter === 'cancelled' && a.state !== 'cancelled') return false;
    if (!needle) return true;
    return [a.name, a.email, a.phone].some((v) => v?.toLowerCase().includes(needle));
  });

  const filters: { key: Filter; label: string; count: number }[] = [
    { key: 'all' as const, label: t('events.filterAll'), count: counts.all },
    { key: 'going' as const, label: t('events.filterGoing'), count: counts.going },
    { key: 'paid' as const, label: t('events.filterPaid'), count: counts.paid },
    { key: 'waiting' as const, label: t('events.filterWaiting'), count: counts.waiting },
    { key: 'cancelled' as const, label: t('events.filterCancelled'), count: counts.cancelled },
  ].filter((f) => f.key === 'all' || f.key === 'going' || f.count > 0);

  const date = (iso: string) =>
    new Date(iso).toLocaleString(intlLocale(language), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="event-signups">
      <div className="kpi-row">
        <div className="stat-tile">
          <p className="stat-label">{t('events.statGoing')}</p>
          <p className="stat-value">{capacity != null ? `${counts.going} / ${capacity}` : counts.going}</p>
        </div>
        <div className="stat-tile">
          <p className="stat-label">{t('events.statPlacesLeft')}</p>
          <p className="stat-value">{placesLeft ?? t('events.statNoLimit')}</p>
        </div>
        <div className="stat-tile">
          <p className="stat-label">{t('events.statCollected')}</p>
          <p className="stat-value">{money(counts.collected)}</p>
        </div>
        <div className="stat-tile">
          <p className="stat-label">{t('events.statWaiting')}</p>
          <p className="stat-value">{counts.waiting}</p>
        </div>
      </div>

      <div className="card">
        <div className="event-signups-tools">
          <div className="chips" role="radiogroup" aria-label={t('events.tabSignups')}>
            {filters.map((f) => (
              <button
                key={f.key}
                type="button"
                role="radio"
                aria-checked={filter === f.key}
                className={`chip${filter === f.key ? ' chip-selected' : ''}`}
                onClick={() => setFilter(f.key)}
              >
                {f.label} · {f.count}
              </button>
            ))}
          </div>
          <input
            type="search"
            className="search-field"
            aria-label={t('events.signupsSearch')}
            placeholder={t('events.signupsSearch')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {list.length === 0 ? (
          <p className="muted">{t('events.attendeesEmpty')}</p>
        ) : shown.length === 0 ? (
          <p className="muted">{t('events.signupsNoMatch')}</p>
        ) : (
          <table className="signups-table">
            <thead>
              <tr>
                <th>{t('events.colPerson')}</th>
                <th>{t('events.colStatus')}</th>
                <th className="num">{t('events.colPaid')}</th>
                <th>{t('events.colSignedUp')}</th>
                <th aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id}>
                  <td>
                    <b>{display(a)}</b>
                    {(a.email || a.phone) && <span className="muted signups-contact">{[a.email, a.phone].filter(Boolean).join(' · ')}</span>}
                  </td>
                  <td>
                    <span className={ATTENDEE_CHIP[a.state]} title={a.state === 'paying' ? t('events.signupsWaitingHint') : undefined}>
                      {label(a)}
                    </span>
                  </td>
                  <td className="num">{a.paid ? money(a.paid) : '—'}</td>
                  <td>{date(a.signedUpAt)}</td>
                  <td className="signups-action">
                    {a.userId && (
                      <Link className="text-action" to={`/poi/${poiId}/members/${a.userId}`}>
                        {t('events.signupsMessage')}
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {list.length > 0 && (
          <button type="button" className="link-button" onClick={() => downloadAttendees(list, title, label, language)}>
            {t('events.attendeesDownload')}
          </button>
        )}
      </div>
    </div>
  );
}
