import { useEffect, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { getShare, type ShareKind, type SharePayload } from '../api/share';
import { getSocial, getSocialPosts, publishSocial, type PublishResult, type SocialNetwork, type SocialStatus } from '../api/social';
import { Dialog } from './Dialog';

/** Whether the publish forms open the share panel after publishing; remembered per browser. */
const AFTER_PUBLISH_KEY = 'infunion.shareAfterPublish';

export function shareAfterPublish(): boolean {
  return localStorage.getItem(AFTER_PUBLISH_KEY) !== 'off';
}

export function setShareAfterPublish(on: boolean): void {
  localStorage.setItem(AFTER_PUBLISH_KEY, on ? 'on' : 'off');
}

export type ShareTarget = { kind: ShareKind; id: string };

/**
 * "Share it" (Seb, 5 Dec 2026): after a news post or an event is published,
 * a ready text with the link to the post's own public page, and one button
 * per network. WhatsApp, Facebook, LinkedIn, Telegram and X open their own share
 * screen; Instagram and TikTok have none, so the text is copied and the
 * picture downloaded for the team to post from the app.
 */
export function SharePanel({ poiId, target, onClose }: { poiId: string; target: ShareTarget | null; onClose: () => void }) {
  const { t } = useI18n();
  const [payload, setPayload] = useState<SharePayload | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState<'text' | 'link' | null>(null);
  const [social, setSocial] = useState<SocialStatus | null>(null);
  const [posted, setPosted] = useState<PublishResult[]>([]);
  // Unticked every time: posting outside the app is chosen post by post.
  const [ticked, setTicked] = useState<SocialNetwork[]>([]);
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState(false);

  useEffect(() => {
    setPayload(null);
    setError(false);
    setCopied(null);
    setTicked([]);
    setPosted([]);
    setPostError(false);
    if (!target) return;
    getShare(poiId, target.kind, target.id)
      .then((p) => {
        setPayload(p);
        setText(p.text);
      })
      .catch(() => setError(true));
    getSocial(poiId)
      .then((status) => {
        setSocial(status);
        if (status.connected) return getSocialPosts(poiId, target.kind, target.id).then(setPosted);
      })
      .catch(() => setSocial(null));
  }, [poiId, target]);

  async function postNow() {
    if (!target || !ticked.length) return;
    setPosting(true);
    setPostError(false);
    try {
      const results = await publishSocial(poiId, target.kind, target.id, ticked, text);
      setPosted((current) => [...current.filter((c) => !results.some((r) => r.network === c.network)), ...results]);
      setTicked([]);
    } catch {
      setPostError(true);
    } finally {
      setPosting(false);
    }
  }

  async function copy(what: 'text' | 'link') {
    if (!payload) return;
    try {
      await navigator.clipboard.writeText(what === 'text' ? text : payload.url);
      setCopied(what);
      window.setTimeout(() => setCopied(null), 2500);
    } catch {
      // Clipboard refused (not https): the text stays selectable.
    }
  }

  async function downloadPicture() {
    if (!payload?.imageUrl) return;
    try {
      const blob = await (await fetch(payload.imageUrl)).blob();
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = `${payload.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'picture'}.${blob.type.split('/')[1] ?? 'jpg'}`;
      a.click();
      URL.revokeObjectURL(href);
    } catch {
      window.open(payload.imageUrl, '_blank', 'noopener');
    }
  }

  const enc = encodeURIComponent;
  // The link is already at the end of the text; Facebook only takes a link.
  const links = payload
    ? [
        { key: 'whatsapp', label: t('share.whatsapp'), href: `https://wa.me/?text=${enc(text)}` },
        { key: 'facebook', label: t('share.facebook'), href: `https://www.facebook.com/sharer/sharer.php?u=${enc(payload.url)}` },
        { key: 'linkedin', label: t('share.linkedin'), href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(payload.url)}` },
        { key: 'telegram', label: t('share.telegram'), href: `https://t.me/share/url?url=${enc(payload.url)}&text=${enc(text.replace(payload.url, '').trim())}` },
        { key: 'x', label: t('share.x'), href: `https://x.com/intent/post?text=${enc(text.replace(payload.url, '').trim().slice(0, 230))}&url=${enc(payload.url)}` },
      ]
    : [];

  return (
    <Dialog open={target !== null} onClose={onClose} title={t('share.title')} closeLabel={t('share.close')}>
      <div className="form share-panel">
        <p className="muted">{t('share.intro')}</p>
        {error && <p className="error-text">{t('share.error')}</p>}
        {!payload && !error && <p className="muted">{t('share.loading')}</p>}
        {payload && (
          <>
            <label>
              {t('share.textLabel')}
              <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            {social?.connected && (
              <fieldset className="share-auto">
                <legend>{t('social.postAuto')}</legend>
                {(['facebook', 'instagram'] as SocialNetwork[]).map((network) => {
                  const done = posted.find((p) => p.network === network && p.status === 'posted');
                  const failed = posted.find((p) => p.network === network && p.status === 'failed');
                  const name =
                    network === 'facebook'
                      ? `${t('social.facebookPage')} ${social.connected!.pageName}`
                      : `${t('social.instagram')} ${social.connected!.instagramUsername ? `@${social.connected!.instagramUsername}` : t('social.noInstagram')}`;
                  const blocked = network === 'instagram' && (!social.connected!.instagramUsername || !payload.imageUrl);
                  if (done) {
                    return (
                      <p key={network} className="share-done">
                        ✓ {name} ·{' '}
                        {done.url ? (
                          <a href={done.url} target="_blank" rel="noopener noreferrer">
                            {t('social.seePost')}
                          </a>
                        ) : (
                          t('social.posted')
                        )}
                      </p>
                    );
                  }
                  return (
                    <label key={network} className="import-check">
                      <input
                        type="checkbox"
                        disabled={blocked || posting}
                        checked={ticked.includes(network)}
                        onChange={(e) =>
                          setTicked((current) => (e.target.checked ? [...current, network] : current.filter((n) => n !== network)))
                        }
                      />
                      <span>
                        {name}
                        {network === 'instagram' && social.connected!.instagramUsername && !payload.imageUrl && (
                          <small className="field-hint"> · {t('social.needsPicture')}</small>
                        )}
                        {failed && <small className="error-text"> · {t('social.failed', { error: failed.error ?? '' })}</small>}
                      </span>
                    </label>
                  );
                })}
                {(['facebook', 'instagram'] as SocialNetwork[]).some((n) => !posted.some((p) => p.network === n && p.status === 'posted')) && (
                  <div className="card-actions">
                    <button type="button" className="btn btn-primary" disabled={!ticked.length || posting} onClick={() => void postNow()}>
                      {posting ? t('social.posting') : t('social.postNow')}
                    </button>
                  </div>
                )}
                {postError && <p className="error-text">{t('social.error')}</p>}
              </fieldset>
            )}
            {social?.connected && <p className="card-title share-or">{t('share.orByHand')}</p>}
            <div className="share-buttons">
              {links.map((link) => (
                <a key={link.key} className={`btn share-${link.key}`} href={link.href} target="_blank" rel="noopener noreferrer">
                  {link.label}
                </a>
              ))}
            </div>
            <div className="share-buttons">
              <button type="button" className="btn" onClick={() => copy('text')}>
                {copied === 'text' ? t('share.copied') : t('share.copyText')}
              </button>
              <button type="button" className="btn" onClick={() => copy('link')}>
                {copied === 'link' ? t('share.copied') : t('share.copyLink')}
              </button>
              {payload.imageUrl && (
                <button type="button" className="btn" onClick={downloadPicture}>
                  {t('share.downloadPicture')}
                </button>
              )}
            </div>
            <p className="field-hint">{payload.imageUrl ? t('share.instagramNote') : t('share.instagramNoPicture')}</p>
            <p className="field-hint">
              <a href={payload.url} target="_blank" rel="noopener noreferrer">
                {t('share.openPage')}
              </a>
            </p>
          </>
        )}
      </div>
    </Dialog>
  );
}

/** The "Share it after publishing" switch of the publish forms. */
export function ShareAfterPublishField({ value, onChange }: { value: boolean; onChange: (on: boolean) => void }) {
  const { t } = useI18n();
  return (
    <label className="import-check">
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => {
          setShareAfterPublish(e.target.checked);
          onChange(e.target.checked);
        }}
      />
      <span>{t('share.afterPublish')}</span>
    </label>
  );
}
