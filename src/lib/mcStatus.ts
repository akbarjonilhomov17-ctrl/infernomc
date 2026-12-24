export interface LiveMcStatus {
  online: boolean;
  playersOnline: number;
  playersMax: number;
  version: string;
  motd: string;
  icon: string;
  fetchedAt: number;
}

/**
 * Fetches live Minecraft server status from api.mcsrvstat.us (public CORS-enabled API).
 * Returns null if the network request fails or the address is unreachable.
 */
export async function fetchLiveMcStatus(serverIp: string): Promise<LiveMcStatus | null> {
  const cleanIp = serverIp.trim();
  if (!cleanIp || cleanIp.includes(' ')) return null;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 7000);

  try {
    const res = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(cleanIp)}`, {
      signal: controller.signal,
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
      playersMax: typeof data.players?.max === 'number' ? data.players.max : 0,
      version: typeof data.version === 'string' ? data.version : '',
      motd: Array.isArray(data.motd?.clean) ? data.motd.clean.join(' ').trim() : '',
      icon: typeof data.icon === 'string' ? data.icon : '',
      fetchedAt: Date.now(),
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}
