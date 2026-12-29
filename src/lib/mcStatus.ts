export interface LiveMcStatus {
  online: boolean;
  playersOnline: number;
  playersMax: number;
  version: string;
  motd: string;
  icon: string;
  fetchedAt: number;
}

const LIVE_CACHE_KEY = 'inferno_live_mc_status_v1';
const LIVE_CACHE_MAX_AGE_MS = 10 * 60 * 1000;

function normalizeServerTarget(serverIp: string): string {
  const clean = serverIp.trim();
  if (!clean || clean.includes(' ')) return '';
  return clean.replace(/:25565$/, '');
}

export function readCachedLiveMcStatus(): LiveMcStatus | null {
  try {
    const raw = window.localStorage.getItem(LIVE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LiveMcStatus>;
    if (
      typeof parsed.online === 'boolean' &&
      typeof parsed.playersOnline === 'number' &&
      typeof parsed.playersMax === 'number' &&
      typeof parsed.fetchedAt === 'number' &&
      Date.now() - parsed.fetchedAt < LIVE_CACHE_MAX_AGE_MS
    ) {
      return {
        online: parsed.online,
        playersOnline: parsed.playersOnline,
        playersMax: parsed.playersMax > 0 ? parsed.playersMax : 100,
        version: typeof parsed.version === 'string' ? parsed.version : '',
        motd: typeof parsed.motd === 'string' ? parsed.motd : '',
        icon: typeof parsed.icon === 'string' ? parsed.icon : '',
        fetchedAt: parsed.fetchedAt,
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedLiveMcStatus(status: LiveMcStatus) {
  try {
    // Keep cache tiny (skip large base64 server icon in localStorage)
    const compact: LiveMcStatus = { ...status, icon: '' };
    window.localStorage.setItem(LIVE_CACHE_KEY, JSON.stringify(compact));
  } catch {
    // ignore quota/private-mode errors
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function fetchFromLocalApi(): Promise<LiveMcStatus | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch('/api/server/status', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    const data = (await res.json()) as Partial<LiveMcStatus>;
    if (typeof data.online !== 'boolean') return null;
    return {
      online: data.online,
      playersOnline: typeof data.playersOnline === 'number' ? data.playersOnline : 0,
      playersMax: typeof data.playersMax === 'number' && data.playersMax > 0 ? data.playersMax : 100,
      version: typeof data.version === 'string' ? data.version : '',
      motd: typeof data.motd === 'string' ? data.motd : '',
      icon: typeof data.icon === 'string' ? data.icon : '',
      fetchedAt: typeof data.fetchedAt === 'number' ? data.fetchedAt : Date.now(),
    };
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchFromMcStatusIo(target: string): Promise<LiveMcStatus | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`https://api.mcstatus.io/v2/status/java/${encodeURIComponent(target)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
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
      playersMax:
        typeof data.players?.max === 'number' && data.players.max > 0 ? data.players.max : 100,
      version: typeof data.version?.name_clean === 'string' ? data.version.name_clean : '',
      motd: typeof data.motd?.clean === 'string' ? data.motd.clean.trim() : '',
      icon: typeof data.icon === 'string' ? data.icon : '',
      fetchedAt: Date.now(),
    };
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchFromMinetools(target: string): Promise<LiveMcStatus | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`https://api.minetools.eu/ping/${encodeURIComponent(target)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      error?: string;
      players?: { online?: number; max?: number };
      version?: { name?: string };
      description?: string;
      favicon?: string;
    };
    if (data.error || !data.players) return null;
    return {
      online: true,
      playersOnline: typeof data.players.online === 'number' ? data.players.online : 0,
      playersMax:
        typeof data.players.max === 'number' && data.players.max > 0 ? data.players.max : 100,
      version: typeof data.version?.name === 'string' ? data.version.name : '',
      motd: typeof data.description === 'string' ? data.description.replace(/§[0-9a-fk-or]/gi, '').trim() : '',
      icon: typeof data.favicon === 'string' ? data.favicon : '',
      fetchedAt: Date.now(),
    };
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchFromMcSrvStat(target: string): Promise<LiveMcStatus | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(target)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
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
      playersMax:
        typeof data.players?.max === 'number' && data.players.max > 0 ? data.players.max : 100,
      version: typeof data.version === 'string' ? data.version : '',
      motd: Array.isArray(data.motd?.clean) ? data.motd.clean.join(' ').trim() : '',
      icon: typeof data.icon === 'string' ? data.icon : '',
      fetchedAt: Date.now(),
    };
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Races all reliable live Minecraft status sources in parallel (ideal for slow mobile / Telegram Mini App).
 * Returns the fastest online result immediately, or best offline result if all confirm offline.
 */
export async function fetchLiveMcStatus(serverIp: string): Promise<LiveMcStatus | null> {
  const target = normalizeServerTarget(serverIp);
  if (!target) return null;

  const tasks: Array<Promise<LiveMcStatus | null>> = [
    withTimeout(fetchFromLocalApi(), 3500),
    withTimeout(fetchFromMcStatusIo(target), 7000),
    withTimeout(fetchFromMinetools(target), 7000),
    withTimeout(fetchFromMcSrvStat(target), 7000),
  ];

  let firstOffline: LiveMcStatus | null = null;

  const winner = await new Promise<LiveMcStatus | null>((resolve) => {
    let remaining = tasks.length;
    let settled = false;

    const doneOne = (result: LiveMcStatus | null) => {
      if (settled) return;
      if (result && result.online) {
        settled = true;
        resolve(result);
        return;
      }
      if (result && !firstOffline) {
        firstOffline = result;
      }
      remaining -= 1;
      if (remaining === 0) {
        settled = true;
        resolve(firstOffline);
      }
    };

    for (const task of tasks) {
      task.then(doneOne, () => doneOne(null));
    }
  });

  if (winner && winner.online) {
    writeCachedLiveMcStatus(winner);
  }
  return winner;
}
