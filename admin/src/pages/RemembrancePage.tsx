import { useEffect, useState, type FormEvent } from 'react';
import { usePoiId } from '../layout/usePoiId';
import { useI18n } from '../i18n/I18nContext';
import { intlLocale } from '../i18n/translations';
import { API_BASE_URL } from '../api/client';
import {
  createRemembered,
  deleteRemembered,
  getRemembered,
  getRememberedPerson,
  removeRememberedPhoto,
  removeRemembranceMessage,
  updateRemembered,
  uploadRememberedPhoto,
  type RememberedPersonInput,
} from '../api/remembrance';
import type { RememberedPerson, RemembranceMessage } from '../api/types';
import { Dialog } from '../components/Dialog';
import { MoreMenu } from '../components/Reorder';
import { hideFromList, useUndo } from '../components/Undo';

/**
 * In memory (Seb, 3 Dec 2026): the people the community remembers. The
 * team adds them here; members read about them in the app and leave a few
 * words, which the team can remove.
 */

type Draft = RememberedPersonInput & { photo: File | null };

const EMPTY: Draft = {
  name: '',
  bornOn: null,
  diedOn: '',
  text: null,
  messagesOpen: true,
  anniversaryReminder: true,
  photo: null,
};

function imageSrc(url: string) {
  return /^https?:\/\//.test(url) ? url : `${API_BASE_URL}${url}`;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

export function RemembrancePage() {
  const poiId = usePoiId();
  const { t, language } = useI18n();
  const [people, setPeople] = useState<RememberedPerson[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<RememberedPerson | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [opened, setOpened] = useState<(RememberedPerson & { messages: RemembranceMessage[] }) | null>(null);
  const undo = useUndo();

  useEffect(() => {
    setPeople(null);
    getRemembered(poiId)
      .then(setPeople)
      .catch(() => setError(t('remembrance.loadError')));
  }, [poiId]);

  const year = (date: string | null) => (date ? date.slice(0, 4) : '');
  const longDate = (date: string) =>
    new Date(`${date}T12:00:00Z`).toLocaleDateString(intlLocale(language), { day: 'numeric', month: 'long', year: 'numeric' });

  function openNew() {
    setDraft(EMPTY);
    setEditing('new');
  }

  function openEdit(person: RememberedPerson) {
    setDraft({
      name: person.name,
      bornOn: person.bornOn,
      diedOn: person.diedOn,
      text: person.text,
      messagesOpen: person.messagesOpen,
      anniversaryReminder: person.anniversaryReminder,
      photo: null,
    });
    setEditing(person);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!draft.name.trim() || !draft.diedOn) return;
    setSaving(true);
    setError(null);
    const { photo, ...body } = draft;
    const input = { ...body, name: body.name.trim(), bornOn: body.bornOn || null, text: body.text?.trim() || null };
    try {
      let saved =
        editing === 'new' ? await createRemembered(poiId, input) : await updateRemembered(poiId, (editing as RememberedPerson).id, input);
      if (photo) saved = await uploadRememberedPhoto(poiId, saved.id, photo);
      setPeople((current) => {
        const rest = (current ?? []).filter((p) => p.id !== saved.id);
        return [saved, ...rest].sort((a, b) => b.diedOn.localeCompare(a.diedOn) || a.name.localeCompare(b.name));
      });
      setEditing(null);
    } catch {
      setError(t('remembrance.saveError'));
    } finally {
      setSaving(false);
    }
  }

  async function handleRemovePhoto(person: RememberedPerson) {
    try {
      const saved = await removeRememberedPhoto(poiId, person.id);
      setPeople((current) => current?.map((p) => (p.id === saved.id ? saved : p)) ?? null);
      setEditing(saved);
    } catch {
      setError(t('remembrance.saveError'));
    }
  }

  function handleDelete(person: RememberedPerson) {
    undo.deleteLater({
      name: person.name,
      hide: () => hideFromList(setPeople, person.id),
      commit: () => deleteRemembered(poiId, person.id),
      onError: () => setError(t('remembrance.deleteError')),
    });
  }

  async function openMessages(person: RememberedPerson) {
    try {
      setOpened(await getRememberedPerson(poiId, person.id));
    } catch {
      setError(t('remembrance.loadError'));
    }
  }

  async function handleRemoveMessage(message: RemembranceMessage) {
    try {
      await removeRemembranceMessage(poiId, message.id);
      setOpened((current) => (current ? { ...current, messages: current.messages.filter((m) => m.id !== message.id) } : current));
      setPeople((current) => current?.map((p) => (p.id === opened?.id ? { ...p, messageCount: Math.max(0, p.messageCount - 1) } : p)) ?? null);
    } catch {
      setError(t('remembrance.deleteError'));
    }
  }

  const current = editing && editing !== 'new' ? editing : null;

  return (
    <div>
      <div className="page-head">
        <div>
          <h2>{t('remembrance.title')}</h2>
          <p className="muted">{t('remembrance.subtitle')}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openNew}>
          {t('remembrance.newButton')}
        </button>
      </div>

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? t('remembrance.addTitle') : t('remembrance.editTitle')}
        closeLabel={t('common.cancel')}
      >
        <form className="form" onSubmit={handleSave}>
          <label>
            {t('remembrance.name')}
            <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={120} required />
          </label>
          <div className="remembrance-dates">
            <label>
              {t('remembrance.bornOn')}
              <input type="date" value={draft.bornOn ?? ''} onChange={(e) => setDraft({ ...draft, bornOn: e.target.value || null })} />
            </label>
            <label>
              {t('remembrance.diedOn')}
              <input type="date" value={draft.diedOn} onChange={(e) => setDraft({ ...draft, diedOn: e.target.value })} required />
            </label>
          </div>
          <label>
            {t('remembrance.photo')}
            {current?.photoUrl && !draft.photo ? (
              <span className="remembrance-photo-row">
                <img className="remembrance-avatar" src={imageSrc(current.photoUrl)} alt="" />
                <button type="button" className="link-button" onClick={() => void handleRemovePhoto(current)}>
                  {t('remembrance.removePhoto')}
                </button>
              </span>
            ) : (
              <input
                type="file"
                accept="image/*"
                aria-label={t('remembrance.choosePhoto')}
                onChange={(e) => setDraft({ ...draft, photo: e.target.files?.[0] ?? null })}
              />
            )}
          </label>
          <label>
            {t('remembrance.text')}
            <textarea value={draft.text ?? ''} onChange={(e) => setDraft({ ...draft, text: e.target.value })} maxLength={2000} />
          </label>
          <div className="site-online">
            <span>{t('remembrance.messagesOpen')}</span>
            <input
              type="checkbox"
              role="switch"
              className="switch"
              checked={draft.messagesOpen}
              onChange={() => setDraft({ ...draft, messagesOpen: !draft.messagesOpen })}
              aria-label={t('remembrance.messagesOpen')}
            />
          </div>
          <div className="site-online">
            <span>{t('remembrance.anniversary')}</span>
            <input
              type="checkbox"
              role="switch"
              className="switch"
              checked={draft.anniversaryReminder}
              onChange={() => setDraft({ ...draft, anniversaryReminder: !draft.anniversaryReminder })}
              aria-label={t('remembrance.anniversary')}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving || !draft.name.trim() || !draft.diedOn}>
            {saving ? t('remembrance.saving') : editing === 'new' ? t('remembrance.add') : t('remembrance.save')}
          </button>
        </form>
      </Dialog>

      <Dialog
        open={opened !== null}
        onClose={() => setOpened(null)}
        title={opened ? `${t('remembrance.messagesTitle')} · ${opened.name}` : ''}
        closeLabel={t('remembrance.close')}
      >
        {opened && opened.messages.length === 0 && <p className="muted">{t('remembrance.noMessages')}</p>}
        {opened && opened.messages.length > 0 && (
          <ul className="card-list" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {opened.messages.map((message) => (
              <li key={message.id} className="card-row">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: 0, overflowWrap: 'anywhere' }}>{message.body}</p>
                  <p className="card-meta" style={{ margin: 0 }}>
                    {message.authorName ?? '—'} ·{' '}
                    {new Date(message.createdAt).toLocaleDateString(intlLocale(language), { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                </div>
                <button type="button" className="link-button" onClick={() => void handleRemoveMessage(message)}>
                  {t('remembrance.removeMessage')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Dialog>

      {error && <p className="error-text">{error}</p>}
      {people === null && !error && <p className="muted">{t('remembrance.loading')}</p>}
      {people?.length === 0 && <p className="muted">{t('remembrance.empty')}</p>}

      {people && people.length > 0 && (
        <ul className="card card-list" style={{ listStyle: 'none' }}>
          {people.map((person) => (
            <li key={person.id} className="card-row">
              {person.photoUrl ? (
                <img className="remembrance-avatar" src={imageSrc(person.photoUrl)} alt="" />
              ) : (
                <span className="remembrance-avatar remembrance-initials" aria-hidden="true">
                  {initials(person.name)}
                </span>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <p className="card-title" style={{ margin: 0 }}>
                  {person.name}
                </p>
                <p className="card-meta" style={{ margin: 0 }}>
                  {person.bornOn ? `${year(person.bornOn)} – ` : ''}
                  {longDate(person.diedOn)}
                  {!person.messagesOpen && ` · ${t('remembrance.closedMessages')}`}
                </p>
              </div>
              <button type="button" className="link-button" onClick={() => void openMessages(person)}>
                {t('remembrance.messagesCount', { count: person.messageCount })}
              </button>
              <MoreMenu
                label={t('reorder.more', { name: person.name })}
                items={[
                  { label: t('remembrance.edit'), onSelect: () => openEdit(person) },
                  { label: t('remembrance.remove'), destructive: true, undoable: true, onSelect: () => handleDelete(person) },
                ]}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
