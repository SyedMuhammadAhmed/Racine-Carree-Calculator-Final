from pathlib import Path
from urllib.parse import urljoin, urlparse, unquote
from xml.etree import ElementTree as ET
from bs4 import BeautifulSoup

root = Path('dist')
base = 'https://www.racinecarreecalculatorr.com'
ns = {'s': 'http://www.sitemaps.org/schemas/sitemap/0.9'}
urls = [n.text for n in ET.parse(root / 'sitemap-0.xml').findall('s:url/s:loc', ns)]
pages = {}
for url in urls:
    path = urlparse(url).path
    pages[path] = BeautifulSoup((root / path.lstrip('/') / 'index.html').read_text(encoding='utf-8'), 'html.parser')
titles, descriptions = set(), set()
failures = 0
for path, soup in pages.items():
    errors = []
    title = soup.title.get_text(strip=True) if soup.title else ''
    desc = (soup.select_one('meta[name=description]') or {}).get('content', '')
    canonical = (soup.select_one('link[rel=canonical]') or {}).get('href')
    if len(soup.select('h1')) != 1: errors.append('H1')
    if not title or title in titles: errors.append('title')
    if not desc or desc in descriptions: errors.append('description')
    if canonical != base + path: errors.append('canonical')
    alternates = {a.get('hreflang'): a.get('href') for a in soup.select('link[rel=alternate][hreflang]')}
    if alternates.get('x-default') != alternates.get('en') or alternates.get('en') not in urls:
        errors.append('hreflang')
    if path.startswith('/fr/') and alternates.get('fr') != base + path:
        errors.append('French hreflang')
    if any('noindex' in m.get('content', '').lower() for m in soup.select('meta[name=robots]')): errors.append('noindex')
    titles.add(title)
    descriptions.add(desc)
    for a in soup.select('a[href]'):
        url = urlparse(urljoin(base + path, a['href']))
        if url.hostname != urlparse(base).hostname or not url.fragment: continue
        if url.path in pages and not pages[url.path].find(id=unquote(url.fragment)):
            errors.append('anchor ' + a['href'])
    for image in soup.select('img[src]'):
        url = urlparse(urljoin(base + path, image['src']))
        if url.hostname == urlparse(base).hostname and not (root / unquote(url.path).lstrip('/')).is_file():
            errors.append('image ' + url.path)
    print(('FAIL' if errors else 'PASS'), path, ', '.join(errors))
    failures += bool(errors)
assert len(urls) == len(set(urls)) == 18
assert not failures
