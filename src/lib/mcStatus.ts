export interface LiveMcStatus {
  online: boolean;
  playersOnline: number;
  playersMax: number;
  version: string;
  motd: string;
  icon: string;
  fetchedAt: number;
}

function normalizeServerTarget(serverIp: string): string {
  const clean = serverIp.trim();
  if (!clean || clean.includes(' ')) return '';
  return clean.replace(/:25565$/, '');
}

async function fetchFromMcStatusIo(target: string, signal: AbortSignal): Promise<LiveMcStatus | null> {
  const res = await fetch(`https://api.mcstatus.io/v2/status/java/${encodeURIComponent(target)}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    online?: boolean;
    players?: { online?: number; max?: number };
    version?: { name_clean?: string };
    motd?: { clean?: string };
    icon?: string;
  };
  return {
    online: Boolean(data.online),
    playersOnline: typeof data.players?.online === 'number' ? data.players.online : 0,
    playersMax: typeof data.players?.max === 'number' ? data.players.max : 100,
    version: typeof data.version?.name_clean === 'string' ? data.version.name_clean : '',
    motd: typeof data.motd?.clean === 'string' ? data.motd.clean.trim() : '',
    icon: typeof data.icon === 'string' ? data.icon : '',
    fetchedAt: Date.now(),
  };
}

async function fetchFromMcSrvStat(target: string, signal: AbortSignal): Promise<LiveMcStatus | null> {
  const res = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(target)}`, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    online?: boolean;
    players?: { online?: number; max?: number };
    version?: string;
    motd?: { clean?: string[] };
    icon?: string;
  };
  return {
    online: Boolean(data.online),
    playersOnline: typeof data.players?.online === 'number' ? data.players.online : 0,
    playersMax: typeof data.players?.max === 'number' ? data.players.max : 100,
    version: typeof data.version === 'string' ? data.version : '',
    motd: Array.isArray(data.motd?.clean) ? data.motd.clean.join(' ').trim() : '',
    icon: typeof data.icon === 'string' ? data.icon : '',
    fetchedAt: Date.now(),
  };
}

async function fetchFromLocalApi(signal: AbortSignal): Promise<LiveMcStatus | null> {
  const res = await fetch('/api/server/status', {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) return null;
  const data = (await res.json()) as Partial<LiveMcStatus>;
  if (typeof data.online !== 'boolean') return null;
  return {
    online: data.online,
    playersOnline: typeof data.playersOnline === 'number' ? data.playersOnline : 0,
    playersMax: typeof data.playersMax === 'number' ? data.playersMax : 100,
    version: typeof data.version === 'string' ? data.version : '',
    motd: typeof data.motd === 'string' ? data.motd : '',
    icon: typeof data.icon === 'string' ? data.icon : '',
    fetchedAt: typeof data.fetchedAt === 'number' ? data.fetchedAt : Date.now(),
  };
}

/**
 * Fetches live Minecraft server status reliably using backend proxy + mcstatus.io + mcsrvstat.us fallbacks.
 * Returns the first online response, or the best available snapshot.
 */
export async function fetchLiveMcStatus(serverIp: string): Promise<LiveMcStatus | null> {
  const target = normalizeServerTarget(serverIp);
  if (!target) return null;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);

  try {
    // 1) Try same-origin cached backend proxy first (never blocked by browser ISP / adblockers)
    try {
      const proxied = await fetchFromLocalApi(controller.signal);
      if (proxied && proxied.online) return proxied;
    } catch {
      // ignore if hosted statically without /api/*
    }

    // 2) Try mcstatus.io (real-time, SRV-aware)
    try {
      const live = await fetchFromMcStatusIo(target, controller.signal);
      if (live && live.online) return live;
      if (live) {
        // Double-check mcsrvstat before declaring offline
        const backup = await fetchFromMcSrvStat(target, controller.signal).catch(() => null);
        return backup?.online ? backup : live;
      }
    } catch {
      // fall through to mcsrvstat
    }

    // 3) Fallback to mcsrvstat.us
    try {
      const backup = await fetchFromMcSrvStat(target, controller.signal);
      if (backup) return backup;
    } catch {
      // ignore
    }

    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}
