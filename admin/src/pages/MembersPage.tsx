import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useModules, usePoiId, useRefreshModules } from '../layout/usePoiId';
import { useI18n } from '../i18n/I18nContext';
import { MoreMenu } from '../components/Reorder';
import { intlLocale } from '../i18n/translations';
import { getBilling, startModule, startPlanTrial } from '../api/billing';
import type { BillingSummary } from '../api/types';
import {
  MODULE_OFF,
  exportMemberData,
  getMemberConversation,
  getMembers,
  removeMemberData,
  sendMemberMessage,
  type MemberConversation,
  type MemberRow,
} from '../api/members';
import { getContacts, type ContactRow } from '../api/contacts';
import { TabBar, useTab } from '../components/Tabs';
import { JoiningTab } from './JoiningTab';
import { getMemberFees, getMembershipSettings, setMemberOffered, type MemberFeeLine } from '../api/membership';
import { ContactsTab } from './ContactsTab';

type T = ReturnType<typeof useI18n>['t'];

const LIVE = new Set(['trial', 'active']);

function nameOf(member: Pick<MemberRow, 'firstName' | 'lastName' | 'phone' | 'email'>, t: T): string {
  return [member.firstName, member.lastName].filter(Boolean).join(' ') || contactOf(member) || t('members.unnamed');
}

// How the member signed in: their phone, or their email.
function contactOf(member: Pick<MemberRow, 'phone' | 'email'>): string | null {
  return member.phone || member.email || null;
}

function initials(member: Pick<MemberRow, 'firstName' | 'lastName'>): string {
  return [member.firstName, member.lastName].map((part) => part?.trim()[0] ?? '').join('').toUpperCase() || '·';
}

// Accents and case aside, so "maria" finds María; digits only for phones;
// an email by any part of it.
function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function matches(member: MemberRow, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const name = fold([member.firstName, member.lastName].filter(Boolean).join(' '));
  const digits = (member.phone ?? '').replace(/\D/g, '');
  const email = (member.email ?? '').toLowerCase();
  return words.every(
    (word) =>
      name.includes(word) ||
      (email !== '' && email.includes(word)) ||
      (/\d/.test(word) && digits.includes(word.replace(/\D/g, ''))),
  );
}

/**
 * Membres (Seb, 25 Oct 2026): everyone who joined the place, and with the
 * Messages module a conversation with each of them. Without the module
 * the list stays, and the page offers the module instead of writing.
 */
export function MembersPage() {
  const poiId = usePoiId();
  const modules = useModules();
  const refreshModules = useRefreshModules();
  const navigate = useNavigate();
  const { t, language } = useI18n();
  const [loaded, setLoaded] = useState<{ poiId: string; members: MemberRow[] } | null>(null);
  const members = loaded && loaded.poiId === poiId ? loaded.members : null;
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Whether this place already had its free month, so the offer either
  // starts the trial here or sends the office to Modules.
  // Without Messages: what the button can do (show it, try Essentials, or
  // go to the plans).
  const [billing, setBilling] = useState<BillingSummary | null>(null);
  const trialUsed = billing ? billing.plan !== 'basic' || billing.trialUsed : null;
  const inPlan = !!billing && billing.plan !== 'basic';
  const [starting, setStarting] = useState(false);
  const offerRef = useRef<HTMLDivElement>(null);

  const live = !!modules?.some((m) => m.moduleType === 'messages' && LIVE.has(m.status));
  // The community's own list: who is on it and not in the app yet.
  const [contactsLoaded, setContactsLoaded] = useState<{ poiId: string; list: ContactRow[] } | null>(null);
  const contacts = contactsLoaded && contactsLoaded.poiId === poiId ? contactsLoaded.list : null;
  const waitingCount = contacts?.filter((c) => !c.userId).length ?? null;
  // App members who said "I don't want to receive these emails".
  const noEmails = new Set((contacts ?? []).filter((c) => c.userId && c.unsubscribedAt).map((c) => c.userId));
  const [tab, setTab] = useTab(['app', 'list', 'joining'] as const);
  // Paid membership (Seb, 5 Dec 2026): each member's fee situation, when
  // the community charges one.
  const [fees, setFees] = useState<{ poiId: string; lines: Map<string, MemberFeeLine> } | null>(null);
  const feeOf = (userId: string) => (fees && fees.poiId === poiId ? fees.lines.get(userId) : undefined);
  const [charging, setCharging] = useState(false);

  function loadFees() {
    Promise.all([getMemberFees(poiId), getMembershipSettings(poiId)])
      .then(([lines, settings]) => {
        setFees({ poiId, lines: new Map(lines.map((l) => [l.userId, l])) });
        setCharging(settings.membershipPeriod !== null);
      })
      .catch(() => setFees(null));
  }

  useEffect(loadFees, [poiId]);

  async function setOffered(member: MemberRow, offered: boolean) {
    try {
      const line = await setMemberOffered(poiId, member.userId, offered);
      setFees((current) => {
        const lines = new Map(current?.lines ?? []);
        lines.set(member.userId, line);
        return { poiId, lines };
      });
    } catch {
      setError(t('joining.saveError'));
    }
  }

  function feeChip(line: MemberFeeLine | undefined) {
    if (!line || !charging) return null;
    if (line.access === 'offered') return <span className="chip-state chip-grey">{t('joining.stateOffered')}</span>;
    if (line.access === 'free') return <span className="chip-state chip-grey">{t('joining.stateFreeBefore')}</span>;
    if (line.paymentProblem === 'failed' && line.state === 'ok') return <span className="chip-state chip-bad">{t('joining.stateProblem')}</span>;
    switch (line.state) {
      case 'ok':
        return <span className="chip-state chip-ok">{line.recurring ? t('joining.statePaidMonthly') : t('joining.statePaidOnce')}</span>;
      case 'paying':
        return <span className="chip-state chip-wait">{t('joining.statePaying')}</span>;
      case 'lapsed':
        return <span className="chip-state chip-bad">{t('joining.stateLapsed')}</span>;
      default:
        return <span className="chip-state chip-wait">{t('joining.stateMustPay')}</span>;
    }
  }

  useEffect(() => {
    getContacts(poiId)
      .then((list) => setContactsLoaded({ poiId, list }))
      .catch(() => setContactsLoaded({ poiId, list: [] }));
  }, [poiId]);

  useEffect(() => {
    getMembers(poiId)
      .then((list) => setLoaded({ poiId, members: list }))
      .catch(() => setError(t('members.loadError')));
  }, [poiId]);

  useEffect(() => {
    if (modules === null || live) return;
    getBilling(poiId)
      .then(setBilling)
      // Unknown: the button then leads to the Modules page.
      .catch(() => setBilling({ plan: 'basic', trialUsed: true } as BillingSummary));
  }, [poiId, modules === null, live]);

  async function startTrial() {
    if (trialUsed && !inPlan) {
      navigate('../modules', { relative: 'path' });
      return;
    }
    setStarting(true);
    setError(null);
    try {
      await (inPlan ? startModule(poiId, 'messages') : startPlanTrial(poiId, 'essentials'));
      refreshModules();
    } catch {
      setError(t('members.promoError'));
    } finally {
      setStarting(false);
    }
  }

  /**
   * A member asking the office for a copy of their data, or for it to be
   * erased (the community is responsible for what they did here). The copy
   * downloads as a JSON file.
   */
  async function downloadData(member: MemberRow) {
    setError(null);
    try {
      const data = await exportMemberData(poiId, member.userId);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${fold(nameOf(member, t)).replace(/[^a-z0-9]+/g, '-')}-data.json`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch {
      setError(t('members.dataError'));
    }
  }

  async function removeData(member: MemberRow) {
    if (!window.confirm(t('members.dataRemoveConfirm', { name: nameOf(member, t) }))) return;
    setError(null);
    try {
      await removeMemberData(poiId, member.userId);
      setLoaded((current) =>
        current ? { ...current, members: current.members.filter((m) => m.userId !== member.userId) } : current,
      );
    } catch {
      setError(t('members.dataError'));
    }
  }

  function write(member: MemberRow) {
    if (live) {
      navigate(member.userId);
      return;
    }
    offerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    offerRef.current?.querySelector('button')?.focus({ preventScroll: true });
  }

  const date = (iso: string) => new Date(iso).toLocaleDateString(intlLocale(language), { day: 'numeric', month: 'long' });
  const when = (iso: string) => {
    const at = new Date(iso);
    const sameDay = at.toDateString() === new Date().toDateString();
    return sameDay
      ? at.toLocaleTimeString(intlLocale(language), { hour: '2-digit', minute: '2-digit' })
      : at.toLocaleDateString(intlLocale(language), { day: 'numeric', month: 'short' });
  };
  const shown = members?.filter((m) => !query.trim() || matches(m, query)) ?? null;

  return (
    <div>
      <div className="page-head">
        <div>
          <h2>{t('members.title')}</h2>
          <p className="muted">
            {tab === 'list'
              ? t('contacts.subtitle')
              : live ? t('members.subtitleLive') : members ? members.length === 1 ? t('members.subtitleOffOne') : t('members.subtitleOff', { count: members.length }) : ''}
          </p>
        </div>
        <div className="tab-actions" style={{ marginBottom: 0 }}>
          <Link to="import" className="btn">
            {t('contacts.import')}
          </Link>
          <Link to="write" className="btn btn-primary">
            {t('contacts.writeTitle')}
          </Link>
        </div>
      </div>

      <TabBar
        tabs={[
          { key: 'app', label: t('contacts.tabInApp'), count: members?.length ?? null },
          { key: 'list', label: t('contacts.tabNotInApp'), count: waitingCount },
          { key: 'joining', label: t('joining.tab') },
        ]}
        current={tab}
        onChange={setTab}
        label={t('members.title')}
        idPrefix="members"
        withPanels={false}
      />

      {tab === 'list' && contacts && (
        <ContactsTab poiId={poiId} contacts={contacts} onChange={(list) => setContactsLoaded({ poiId, list })} />
      )}
      {tab === 'list' && !contacts && <p className="muted">{t('members.loading')}</p>}
      {tab === 'joining' && <JoiningTab poiId={poiId} onChange={loadFees} />}

      {tab === 'app' && modules !== null && !live && (
        <div className="card" ref={offerRef}>
          <p className="card-title">{t('members.promoTitle')}</p>
          <p className="muted" style={{ margin: '4px 0 0' }}>
            {t('members.promoText')}
          </p>
          <div className="card-actions">
            <button type="button" className="btn btn-primary" onClick={startTrial} disabled={starting || trialUsed === null}>
              {trialUsed ? t('members.promoActivate') : t('members.promoTry')}
            </button>
          </div>
        </div>
      )}

      {tab === 'app' && error && <p className="error-text">{error}</p>}
      {tab === 'app' && members === null && !error && <p className="muted">{t('members.loading')}</p>}
      {tab === 'app' && members?.length === 0 && <p className="muted">{t('members.empty')}</p>}

      {tab === 'app' && members && members.length > 0 && (
        <>
          {/* A plain field, not a box of its own (Seb, 21 Nov 2026). */}
          <input
            type="search"
            className="search-field"
            aria-label={t('members.search')}
            placeholder={t('members.search')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {shown?.length === 0 && <p className="muted">{t('members.noMatch')}</p>}
          {shown && shown.length > 0 && (
            <div className="card card-list" role="list">
              {shown.map((member) => (
                <div key={member.userId} className="card-row" role="listitem">
                  <span className="member-initials" aria-hidden="true">
                    {initials(member)}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p className="card-title" style={{ margin: 0, fontSize: 17 }}>
                      {nameOf(member, t)}
                      {live && member.unread && <span className="badge badge-active">{`\u00a0· ${t('members.newBadge')}`}</span>}
                      {noEmails.has(member.userId) && <span className="badge badge-no-emails">{t('contacts.noEmailsBadge')}</span>}
                    </p>
                    <p className="card-meta member-preview">
                      {live && member.lastMessage
                        ? `${member.lastMessage.fromStaff ? t('members.you', { body: member.lastMessage.body }) : member.lastMessage.body} · ${when(member.lastMessage.createdAt)}`
                        : [contactOf(member), t('members.memberSince', { date: date(member.joinedAt) })].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  {feeChip(feeOf(member.userId))}
                  <button type="button" className="btn btn-small" onClick={() => write(member)}>
                    {live && member.lastMessage ? t('members.open') : t('members.write')}
                  </button>
                  {/* The data requests are rare: behind ⋯ (Seb, 21 Nov 2026). */}
                  <MoreMenu
                    label={t('reorder.more', { name: nameOf(member, t) })}
                    items={[
                      ...(charging && feeOf(member.userId)
                        ? [
                            feeOf(member.userId)?.access === 'offered'
                              ? { label: t('joining.unoffer'), onSelect: () => void setOffered(member, false) }
                              : { label: t('joining.offer'), onSelect: () => void setOffered(member, true) },
                          ]
                        : []),
                      { label: t('members.dataExport'), onSelect: () => void downloadData(member) },
                      // removeData asks its own question first.
                      { label: t('members.dataRemove'), destructive: true, undoable: true, onSelect: () => void removeData(member) },
                    ]}
                  />
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** One member's conversation with the office. */
export function MemberConversationPage() {
  const poiId = usePoiId();
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const { t, language } = useI18n();
  const [conversation, setConversation] = useState<MemberConversation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setConversation(null);
    getMemberConversation(poiId, userId!)
      .then(setConversation)
      .catch((err: Error) => {
        // Module switched off meanwhile: back to the list, which offers it.
        if (err.message === MODULE_OFF) navigate('..', { relative: 'path', replace: true });
        else setError(t('members.loadError'));
      });
  }, [poiId, userId]);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!message.trim()) return;
    setSending(true);
    setError(null);
    try {
      setConversation(await sendMemberMessage(poiId, userId!, message.trim()));
      setMessage('');
    } catch {
      setError(t('members.sendError'));
    } finally {
      setSending(false);
    }
  }

  const formatDateTime = (iso: string) =>
    new Date(iso).toLocaleString(intlLocale(language), { dateStyle: 'medium', timeStyle: 'short' });
  const back = (
    <div style={{ marginBottom: 16 }}>
      <Link to=".." relative="path" className="btn">
        {t('members.back')}
      </Link>
    </div>
  );

  if (!conversation) {
    return (
      <div>
        {back}
        {error ? <p className="error-text">{error}</p> : <p className="muted">{t('members.loading')}</p>}
      </div>
    );
  }

  const { member, messages } = conversation;
  const name = nameOf(member, t);

  return (
    <div>
      {back}
      <h2>{name}</h2>
      <p className="muted">
        {[contactOf(member), t('members.memberSince', { date: new Date(member.joinedAt).toLocaleDateString(intlLocale(language), { day: 'numeric', month: 'long' }) })]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {error && <p className="error-text">{error}</p>}

      <div className="card">
        {messages.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            {t('members.noMessages')}
          </p>
        ) : (
          <ul className="card-rows" style={{ marginTop: 0 }}>
            {messages.map((m) => (
              <li key={m.id} className="card-row" style={{ display: 'block' }}>
                <p style={{ margin: 0, fontWeight: 700 }} className={m.fromStaff ? 'badge-active' : undefined}>
                  {m.fromStaff ? t('requests.fromOffice', { name: m.authorName ?? t('requests.office') }) : name}
                </p>
                <p style={{ margin: '4px 0 0', whiteSpace: 'pre-wrap' }}>{m.body}</p>
                <p className="card-meta">{formatDateTime(m.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}

        <form className="form form-after-rows" onSubmit={handleSend}>
          <label>
            {t('members.messageLabel')}
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={4000} />
          </label>
          <div className="card-actions">
            <button type="submit" className="btn btn-primary" disabled={sending || !message.trim()}>
              {sending ? t('members.sending') : t('members.send')}
            </button>
          </div>
          <p className="muted" style={{ fontSize: 15 }}>
            {t('members.sendHint', { name: member.firstName || name })}
          </p>
        </form>
      </div>
    </div>
  );
}
