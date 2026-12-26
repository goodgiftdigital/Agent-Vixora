import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  GitBranch,
  RefreshCw,
  Smartphone,
} from 'lucide-react';

const GITHUB_REPO = 'goodgiftdigital/Agent-Vixora';
const LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
const LATEST_RELEASE_PAGE = `https://github.com/${GITHUB_REPO}/releases/latest`;
const ALL_RELEASES_PAGE = `https://github.com/${GITHUB_REPO}/releases`;
const ACTIONS_BUILD_PAGE = `https://github.com/${GITHUB_REPO}/actions/workflows/android-build.yml`;

const CACHE_KEY = 'vixora_android_apk_release_v1';
const RELEASE_CACHE_TTL_MS = 12 * 60 * 1000; // 12 minutes
const FALLBACK_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

interface GitHubReleaseAsset {
  name?: string;
  size?: number;
  browser_download_url?: string;
}

interface GitHubReleasePayload {
  tag_name?: string;
  name?: string;
  published_at?: string;
  html_url?: string;
  assets?: GitHubReleaseAsset[];
}

export interface AndroidApkReleaseInfo {
  status: 'ready' | 'missing' | 'rate_limited' | 'error';
  tagName?: string;
  releaseName?: string;
  publishedAt?: string;
  assetName?: string;
  sizeBytes?: number;
  downloadUrl: string;
  fetchedAt: number;
}

interface AndroidApkDownloadCardProps {
  themeMode?: 'light' | 'dark';
  compact?: boolean;
  className?: string;
}

function isSafeGitHubDownloadUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'github.com' ||
      parsed.hostname.endsWith('.github.com') ||
      parsed.hostname.endsWith('.githubusercontent.com')
    );
  } catch {
    return false;
  }
}

function formatMegabytes(bytes?: number): string | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return null;
  }
  const mb = bytes / (1024 * 1024);
  return mb >= 100 ? `${mb.toFixed(0)} MB` : `${mb.toFixed(1)} MB`;
}

function formatPublishedDate(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function readCachedRelease(): AndroidApkReleaseInfo | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AndroidApkReleaseInfo;
    if (!parsed || typeof parsed.fetchedAt !== 'number' || !parsed.status) {
      return null;
    }
    const ttl = parsed.status === 'ready' ? RELEASE_CACHE_TTL_MS : FALLBACK_CACHE_TTL_MS;
    if (Date.now() - parsed.fetchedAt > ttl) {
      return null;
    }
    if (!isSafeGitHubDownloadUrl(parsed.downloadUrl)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedRelease(info: AndroidApkReleaseInfo): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(info));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export const AndroidApkDownloadCard: React.FC<AndroidApkDownloadCardProps> = ({
  themeMode = 'dark',
  compact = false,
  className = '',
}) => {
  const isLight = themeMode === 'light';
  const [release, setRelease] = useState<AndroidApkReleaseInfo | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const loadLatestRelease = useCallback(async (force = false) => {
    if (!force) {
      const cached = readCachedRelease();
      if (cached) {
        setRelease(cached);
        setLoading(false);
        return;
      }
    }

    if (force) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const res = await fetch(LATEST_RELEASE_API, {
        headers: {
          Accept: 'application/vnd.github+json',
        },
      });

      if (res.status === 403 || res.status === 429) {
        const info: AndroidApkReleaseInfo = {
          status: 'rate_limited',
          downloadUrl: LATEST_RELEASE_PAGE,
          fetchedAt: Date.now(),
        };
        writeCachedRelease(info);
        setRelease(info);
        return;
      }

      if (!res.ok) {
        const info: AndroidApkReleaseInfo = {
          status: res.status === 404 ? 'missing' : 'error',
          downloadUrl: LATEST_RELEASE_PAGE,
          fetchedAt: Date.now(),
        };
        writeCachedRelease(info);
        setRelease(info);
        return;
      }

      const data = (await res.json()) as GitHubReleasePayload;
      const assets = Array.isArray(data?.assets) ? data.assets : [];
      const apkAsset = assets.find(
        (asset) =>
          typeof asset?.name === 'string' &&
          asset.name.toLowerCase().endsWith('.apk') &&
          isSafeGitHubDownloadUrl(asset.browser_download_url)
      );

      if (!apkAsset || !isSafeGitHubDownloadUrl(apkAsset.browser_download_url)) {
        const info: AndroidApkReleaseInfo = {
          status: 'missing',
          tagName: typeof data?.tag_name === 'string' ? data.tag_name : undefined,
          releaseName: typeof data?.name === 'string' ? data.name : undefined,
          publishedAt: typeof data?.published_at === 'string' ? data.published_at : undefined,
          downloadUrl: LATEST_RELEASE_PAGE,
          fetchedAt: Date.now(),
        };
        writeCachedRelease(info);
        setRelease(info);
        return;
      }

      const info: AndroidApkReleaseInfo = {
        status: 'ready',
        tagName: typeof data?.tag_name === 'string' ? data.tag_name : undefined,
        releaseName: typeof data?.name === 'string' && data.name.trim() ? data.name.trim() : undefined,
        publishedAt: typeof data?.published_at === 'string' ? data.published_at : undefined,
        assetName: apkAsset.name,
        sizeBytes: typeof apkAsset.size === 'number' ? apkAsset.size : undefined,
        downloadUrl: apkAsset.browser_download_url,
        fetchedAt: Date.now(),
      };
      writeCachedRelease(info);
      setRelease(info);
    } catch {
      const info: AndroidApkReleaseInfo = {
        status: 'error',
        downloadUrl: LATEST_RELEASE_PAGE,
        fetchedAt: Date.now(),
      };
      writeCachedRelease(info);
      setRelease(info);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadLatestRelease(false);
  }, [loadLatestRelease]);

  const isReady = release?.status === 'ready';
  const sizeLabel = formatMegabytes(release?.sizeBytes);
  const dateLabel = formatPublishedDate(release?.publishedAt);
  const versionLabel = release?.releaseName || release?.tagName || 'Latest Release';
  const showTagSeparately =
    Boolean(release?.tagName) &&
    Boolean(release?.releaseName) &&
    release?.releaseName?.trim() !== release?.tagName?.trim();

  const surfaceCls = isLight
    ? 'bg-slate-50 border-slate-200 text-slate-900'
    : 'bg-slate-950/70 border-white/10 text-white';

  const mutedCls = isLight ? 'text-slate-600' : 'text-slate-400';

  const secondaryBtnCls = isLight
    ? 'bg-white hover:bg-slate-100 border-slate-300 text-slate-800'
    : 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-200';

  return (
    <div
      className={`rounded-xl border ${compact ? 'p-3' : 'p-4'} space-y-3 transition-colors ${surfaceCls} ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-lg bg-[#E67E22]/15 border border-[#E67E22]/30 flex items-center justify-center shrink-0 mt-0.5">
            <Smartphone className="w-4 h-4 text-[#E67E22]" />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className={`${compact ? 'text-xs' : 'text-sm'} font-bold leading-tight`}>
                Download Android App
              </h3>
              {isReady && (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-500">
                  {release.tagName || 'APK Ready'}
                </span>
              )}
              {!loading && !isReady && (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-500">
                  Releases Fallback
                </span>
              )}
            </div>

            {loading ? (
              <p className={`text-[11px] ${mutedCls}`}>
                Checking latest APK on GitHub Releases...
              </p>
            ) : isReady ? (
              <div className={`text-[11px] flex flex-wrap items-center gap-x-2 gap-y-0.5 ${mutedCls}`}>
                <span className={isLight ? 'font-semibold text-slate-800' : 'font-semibold text-slate-200'}>
                  {versionLabel}
                </span>
                {showTagSeparately && <span className="font-mono text-[10px]">({release.tagName})</span>}
                {sizeLabel && (
                  <>
                    <span aria-hidden="true">•</span>
                    <span className="font-semibold text-[#E67E22]">{sizeLabel}</span>
                  </>
                )}
                {dateLabel && (
                  <>
                    <span aria-hidden="true">•</span>
                    <span>{dateLabel}</span>
                  </>
                )}
              </div>
            ) : (
              <p className={`text-[11px] flex items-center gap-1.5 ${mutedCls}`}>
                <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>
                  {release?.status === 'rate_limited'
                    ? 'GitHub API rate limit reached — open Releases directly to download.'
                    : 'Latest APK not published to Releases yet.'}
                </span>
              </p>
            )}

            {isReady && release.assetName && !compact && (
              <p className={`text-[10px] font-mono truncate opacity-75 ${mutedCls}`}>
                {release.assetName}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadLatestRelease(true)}
          disabled={loading || refreshing}
          title="Check GitHub Releases again"
          aria-label="Refresh latest APK release info"
          className={`p-1.5 rounded-lg border transition-colors cursor-pointer disabled:opacity-50 shrink-0 ${secondaryBtnCls}`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <a
          href={release?.downloadUrl || LATEST_RELEASE_PAGE}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E67E22] hover:bg-[#cf6d17] text-white font-bold transition-colors ${
            compact ? 'px-3 py-1.5 text-[11px]' : 'px-4 py-2 text-xs'
          }`}
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download APK</span>
          {!isReady && <ExternalLink className="w-3 h-3 opacity-80" />}
        </a>

        <a
          href={ALL_RELEASES_PAGE}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border font-semibold transition-colors ${secondaryBtnCls} ${
            compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
          }`}
        >
          <ExternalLink className="w-3 h-3" />
          <span>All Releases</span>
        </a>

        {!loading && !isReady && (
          <a
            href={ACTIONS_BUILD_PAGE}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border font-semibold transition-colors ${secondaryBtnCls} ${
              compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'
            }`}
          >
            <GitBranch className="w-3 h-3 text-[#E67E22]" />
            <span>Check Recent Builds</span>
          </a>
        )}
      </div>
    </div>
  );
};
