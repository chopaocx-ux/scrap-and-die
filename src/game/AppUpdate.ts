import type { UpdateStatus } from '../types/index.ts';
import { state } from './state.ts';
import { UISystem } from './UISystem.ts';

/** 読み込み直しのときに付ける。毎回違う値にして、ブラウザに残った古いページを使わせない */
const MARK = 'updated';
const TIMEOUT = 10000;

export interface UpdateHost {
  href: string;
  /** いま動いている版 */
  current: string;
  fetchPage(url: string, cache: RequestCache): Promise<string>;
  go(url: string): void;
  replace(url: string): void;
}

/** ビルドのたびに名前が変わるファイルから版を見分ける。開発中は入口のファイル名になる */
export function buildId(html: string) {
  const files = (html.match(/<(?:script|link)\b[^>]*>/g) ?? [])
    .filter(tag => /type="module"|rel="(?:stylesheet|modulepreload)"/.test(tag))
    .map(tag => tag.match(/\b(?:src|href)="([^"]+)"/)?.[1] ?? '')
    .filter(src => src && !/^(?:https?:)?\/\//.test(src) && !src.includes('@vite/client'));
  const built = files.filter(src => /assets\/[^/]+\.(?:js|css)$/.test(src));
  return [...new Set(built.length ? built : files)].sort().join(' ');
}

function browserHost(): UpdateHost {
  const tags = [...document.querySelectorAll('script[src], link[href]')].map(el => el.outerHTML).join('');
  return {
    href: location.href,
    current: buildId(tags),
    async fetchPage(url, cache) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
      try {
        const res = await fetch(url, { cache, signal: ctrl.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.text();
      } finally {
        clearTimeout(timer);
      }
    },
    go: url => location.replace(url),
    replace: url => history.replaceState(history.state, '', url),
  };
}

let host: UpdateHost | null = null;
let status: UpdateStatus = 'idle';

function setStatus(next: UpdateStatus) {
  status = next;
  UISystem.setUpdate(next);
}

function pageUrl(h: UpdateHost, mark?: string) {
  const url = new URL(h.href);
  url.hash = '';
  if (mark) url.searchParams.set(MARK, mark);
  else url.searchParams.delete(MARK);
  return url.href;
}

async function hasUpdate(h: UpdateHost) {
  const latest = buildId(await h.fetchPage(pageUrl(h, String(Date.now())), 'no-store'));
  if (!latest || !h.current) throw new Error('版を読み取れない');
  return latest !== h.current;
}

const busy = () => status === 'checking' || status === 'loading';

/** 新しい版があれば、ボタンで知らせるだけにする */
async function lookForUpdate() {
  if (!host || busy()) return;
  try {
    if ((await hasUpdate(host)) && !busy()) setStatus('available');
  } catch {
    // 裏での確認に失敗しても知らせない
  }
}

/** 起動時に呼ぶ。戻り値で見張りをやめる */
export function watchUpdate(h: UpdateHost = browserHost()) {
  host = h;
  if (new URL(h.href).searchParams.has(MARK)) {
    h.href = pageUrl(h);
    h.replace(h.href);
    setStatus('done');
  } else if (status !== 'done') {
    setStatus('idle');
    void lookForUpdate();
  }
  // ホーム画面のアプリは、開きっぱなしのまま戻ってくることが多い
  const onShow = () => {
    if (document.visibilityState === 'visible') void lookForUpdate();
  };
  document.addEventListener?.('visibilitychange', onShow);
  return () => {
    document.removeEventListener?.('visibilitychange', onShow);
    host = null;
  };
}

/** セーブデータには触れず、ゲーム本体だけを最新版に入れ替える */
export async function applyUpdate() {
  const h = host;
  if (!h || busy() || state.mode !== 'title') return;
  setStatus('checking');
  try {
    if (!(await hasUpdate(h))) {
      setStatus('latest');
      return;
    }
    // 次に普通に開いたときも新しい版になるよう、ブラウザのキャッシュを入れ替えておく
    await h.fetchPage(pageUrl(h), 'reload').catch(() => '');
    // 確認中にゲームを始めていたら、読み込み直さない
    if (state.mode !== 'title') {
      setStatus('available');
      return;
    }
    setStatus('loading');
    h.go(pageUrl(h, String(Date.now())));
  } catch {
    setStatus('failed');
  }
}
