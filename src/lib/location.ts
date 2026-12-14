import { LoginLocationInfo } from '../types/cipher';

const SESSION_LOCATION_CACHE_KEY = 'cipherchat_login_location_v1';
const CACHE_TTL_MS = 30 * 60 * 1000;

function formatUtcOffsetLabel(): string {
  const offsetMin = -new Date().getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${hh}:${mm}`;
}

export function getTimezoneFallbackLocation(): LoginLocationInfo {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const offset = formatUtcOffsetLabel();
  const parts = tz.split('/');
  const rawRegion = parts.length > 1 ? parts[0].replace(/_/g, ' ') : undefined;
  const rawCity =
    parts.length > 1
      ? parts[parts.length - 1].replace(/_/g, ' ')
      : tz.replace(/_/g, ' ');

  const city = rawCity.slice(0, 80);
  const region = rawRegion?.slice(0, 80);
  const baseLabel = region && city !== region ? `${city}, ${region}` : city;
  const label = `${baseLabel} (${offset})`.slice(0, 160);

  return {
    label,
    city,
    ...(region ? { region } : {}),
    timezone: tz.slice(0, 80),
    capturedAtMs: Date.now(),
  };
}

function clampLocation(info: LoginLocationInfo): LoginLocationInfo {
  const clean: LoginLocationInfo = {
    label: (info.label || 'Unknown Region').trim().slice(0, 160),
    capturedAtMs: info.capturedAtMs || Date.now(),
  };
  if (info.city?.trim()) clean.city = info.city.trim().slice(0, 80);
  if (info.region?.trim()) clean.region = info.region.trim().slice(0, 80);
  if (info.country?.trim()) clean.country = info.country.trim().slice(0, 80);
  if (info.timezone?.trim()) clean.timezone = info.timezone.trim().slice(0, 80);
  return clean;
}

export async function resolveLoginLocation(
  forceRefresh = false
): Promise<LoginLocationInfo> {
  if (!forceRefresh) {
    try {
      const cachedRaw = sessionStorage.getItem(SESSION_LOCATION_CACHE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as LoginLocationInfo;
        if (
          parsed?.label &&
          parsed?.capturedAtMs &&
          Date.now() - parsed.capturedAtMs < CACHE_TTL_MS
        ) {
          return parsed;
        }
      }
    } catch {
      // ignore storage access issues
    }
  }

  let resolved: LoginLocationInfo | null = null;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 2400);

  try {
    const res = await fetch('https://ipwho.is/', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        success?: boolean;
        city?: string;
        region?: string;
        country?: string;
        timezone?: { id?: string };
      };
      if (data?.success && (data.city || data.region || data.country)) {
        const parts = [data.city, data.region, data.country].filter(Boolean);
        resolved = clampLocation({
          label: parts.join(', '),
          city: data.city,
          region: data.region,
          country: data.country,
          timezone:
            data.timezone?.id ||
            Intl.DateTimeFormat().resolvedOptions().timeZone,
          capturedAtMs: Date.now(),
        });
      }
    }
  } catch {
    // Network blocked or timed out; fall through cleanly to browser timezone fallback
  } finally {
    window.clearTimeout(timeoutId);
  }

  const finalLoc = resolved || clampLocation(getTimezoneFallbackLocation());

  try {
    sessionStorage.setItem(
      SESSION_LOCATION_CACHE_KEY,
      JSON.stringify(finalLoc)
    );
  } catch {
    // ignore storage quota errors
  }

  return finalLoc;
}
