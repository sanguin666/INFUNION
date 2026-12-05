import QRCode from 'qrcode';
import type { PostPage } from './post-share.service.js';
import { ACCENTS, esc, initials, joinBox, joinUrl, metaDescription, paragraphs } from './site-render.js';
import { fill, siteLocale, siteStrings } from './site-strings.js';

/**
 * The public page of one news post or event (Seb, 5 Dec 2026): what a link
 * shared on WhatsApp, Facebook, Instagram and the rest opens. Its Open
 * Graph tags give the preview card (title, text, picture); the page itself
 * shows the post and invites people to join the community in the app.
 */
export async function renderPost(post: PostPage, siteUrl: string): Promise<string> {
  const { poi } = post;
  const s = siteStrings(poi.language);
  const accent = ACCENTS[poi.theme] ?? ACCENTS.purple;
  const join = joinUrl(poi.qrCodeToken);
  const qr = await QRCode.toString(join, { type: 'svg', margin: 0, color: { dark: '#1D1A2D', light: '#FFFFFF' } });
  const absolute = (url: string) => (url.startsWith('http') ? url : siteUrl + url);
  const canonical = `${siteUrl}/c/${poi.siteSlug}/${post.kind}/${post.id}`;
  const siteHref = `${siteUrl}/c/${poi.siteSlug}`;
  const description = metaDescription([post.when, post.location, post.body].filter(Boolean).join(' · ') || poi.name, 190);
  const title = `${post.title} · ${poi.name}`;
  const image = post.imageUrl ?? poi.logoUrl ?? null;
  const posted =
    post.kind === 'news' && post.date
      ? new Intl.DateTimeFormat(siteLocale(poi.language), { day: 'numeric', month: 'long', year: 'numeric', timeZone: post.timeZone }).format(post.date)
      : null;
  const logo = poi.logoUrl
    ? `<img class="logo" src="${esc(poi.logoUrl)}" alt="${esc(fill(s.logoAlt, { name: poi.name }))}">`
    : `<span class="logo" aria-hidden="true">${esc(initials(poi.name))}</span>`;
  const meta = [post.when, post.location, posted].filter(Boolean) as string[];

  return `<!doctype html>
<html lang="${esc(poi.language === 'va' ? 'ca' : poi.language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${poi.sitePublished ? '' : '<meta name="robots" content="noindex">\n'}<link rel="canonical" href="${esc(canonical)}">
<meta property="og:title" content="${esc(post.title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${esc(poi.name)}">
<meta property="og:url" content="${esc(canonical)}">
${image ? `<meta property="og:image" content="${esc(absolute(image))}">\n<meta name="twitter:card" content="${post.imageUrl ? 'summary_large_image' : 'summary'}">` : '<meta name="twitter:card" content="summary">'}
<meta name="theme-color" content="${accent.primary}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
:root{--c:${accent.primary};--cs:${accent.strong};--soft:${accent.soft};--ink:#1D1A2D;--muted:#5d5a70;--line:rgba(45,30,110,.14);--bg:#fff;--page:#f7f6fa}
*{box-sizing:border-box}
body{margin:0;background:var(--page);color:var(--ink);font:16px/1.55 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
a{color:var(--cs)}
.top{background:var(--bg);border-bottom:1px solid var(--line)}
.top .in{max-width:760px;margin:0 auto;padding:14px 20px;display:flex;align-items:center;gap:14px;text-decoration:none;color:inherit}
.logo{width:42px;height:42px;border-radius:50%;object-fit:cover;flex:none;background:var(--c);color:#fff;display:grid;place-items:center;font-weight:800;font-size:14px}
.name{font-weight:800;font-size:17px;line-height:1.15}
.name small{display:block;font-weight:500;font-size:13px;color:var(--muted)}
main{max-width:760px;margin:0 auto;padding:24px 20px 40px}
.post{background:var(--bg);border:1px solid var(--line);border-radius:18px;overflow:hidden;margin-bottom:20px}
.post img{width:100%;max-height:560px;object-fit:contain;display:block;background:var(--soft)}
.post .txt{padding:20px 22px}
h1{font-size:clamp(24px,3.6vw,32px);line-height:1.15;margin:0 0 10px}
.meta{margin:0 0 14px;color:var(--cs);font-weight:600}
.meta span{display:block}
.post p{margin:0 0 12px}
.btn{display:inline-block;white-space:nowrap;background:var(--c);color:#fff;text-decoration:none;font-weight:700;border-radius:999px;padding:10px 20px}
.join{display:flex;gap:16px;align-items:center;background:var(--soft);border-radius:18px;padding:16px}
.join .qr{width:104px;height:104px;flex:none;background:#fff;border-radius:10px;padding:8px}
.join .qr svg{width:100%;height:100%;display:block}
.join b{display:block;font-size:18px}
.join p{margin:4px 0 8px;color:var(--muted);font-size:14px}
.stores{display:flex;gap:8px;flex-wrap:wrap}
.store{background:var(--ink);color:#fff;text-decoration:none;border-radius:9px;padding:6px 12px;font-size:11px;line-height:1.15}
.store b{font-size:14px;display:block}
.join a.web{color:var(--c);font-weight:700;text-decoration:none}
.phone-only{display:none}
.more{display:inline-block;margin-top:18px;font-weight:600;text-decoration:none}
footer{max-width:760px;margin:0 auto;padding:0 20px 40px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;color:var(--muted);font-size:13px}
footer a{color:var(--muted)}
@media (max-width:760px){
  main{padding:16px 14px 32px}
  .join .qr,.join .desk{display:none}
  .phone-only{display:block}
  .join{flex-direction:column;align-items:stretch;text-align:center}
  .join .btn{display:block;padding:14px}
}
</style>
</head>
<body>
<header class="top"><a class="in" href="${esc(poi.sitePublished ? siteHref : join)}">${logo}<span class="name">${esc(poi.name)}${poi.city ? `<small>${esc(poi.city)}</small>` : ''}</span></a></header>
<main>
<article class="post">${post.imageUrl ? `<img src="${esc(post.imageUrl)}" alt="${esc(post.title)}">` : ''}<div class="txt">
<h1>${esc(post.title)}</h1>
${meta.length ? `<p class="meta">${meta.map((m) => `<span>${esc(m)}</span>`).join('')}</p>` : ''}
${paragraphs(post.body)}
</div></article>
${joinBox(s, join, qr, poi.name)}
${poi.sitePublished ? `<a class="more" href="${esc(siteHref)}">${esc(fill(s.moreAbout, { name: poi.name }))} ›</a>` : ''}
</main>
<footer><span>© ${esc(poi.name)}</span><a href="https://infunion.app" rel="noopener">${esc(s.madeWith)}</a></footer>
</body>
</html>`;
}
