export interface YouTubeVideo {
  id: string;
  title: string;
  url: string;
  thumbnail: string;
  publishedAt: string;
  views: number;
  isShort: boolean;
}

export const YOUTUBE_CHANNEL = {
  id: 'UCtdJaRmSPAtlD8QOLZcnpkA',
  handle: '@infernomc_uz',
  name: 'INFERNO MC',
  url: 'https://www.youtube.com/@infernomc_uz',
  subscribeUrl: 'https://www.youtube.com/@infernomc_uz?sub_confirmation=1',
  avatar:
    'https://yt3.googleusercontent.com/oPHhbcbXaVzTUm4jGIkuR5EnLVi7-rgsdz_MlqiGjCRqROzoa18YqGV7StPUPBpYe1QCm3sV=s900-c-k-c0x00ffffff-no-rj',
};

// Real verified videos from @infernomc_uz RSS feed (used as instant fallback on static hosts)
export const INITIAL_YOUTUBE_VIDEOS: YouTubeVideo[] = [
  {
    id: 'heaIk1w6rZE',
    title: '🔥 INFERNO SMP | KATTA YANGILANISH | QISQACHA ABZOR !',
    url: 'https://www.youtube.com/watch?v=heaIk1w6rZE',
    thumbnail: 'https://i.ytimg.com/vi/heaIk1w6rZE/hqdefault.jpg',
    publishedAt: '2026-11-30T15:12:43+00:00',
    views: 55,
    isShort: false,
  },
  {
    id: '4Rymqblid1o',
    title: "🎮 O'zimiznig yangi SMP server | InfernoMC Obzor 🔥",
    url: 'https://www.youtube.com/watch?v=4Rymqblid1o',
    thumbnail: 'https://i.ytimg.com/vi/4Rymqblid1o/hqdefault.jpg',
    publishedAt: '2026-11-03T02:57:50+00:00',
    views: 100,
    isShort: false,
  },
  {
    id: '-yrmX7TKxu4',
    title: "Men do'stim bilan InfernoMC serverida pvp qildim",
    url: 'https://www.youtube.com/watch?v=-yrmX7TKxu4',
    thumbnail: 'https://i.ytimg.com/vi/-yrmX7TKxu4/hqdefault.jpg',
    publishedAt: '2026-11-01T11:49:01+00:00',
    views: 158,
    isShort: false,
  },
];

export function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('uz-UZ', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export function formatViews(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '0';
  if (count >= 1000000) return `${(count / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 1000) return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(count));
}
