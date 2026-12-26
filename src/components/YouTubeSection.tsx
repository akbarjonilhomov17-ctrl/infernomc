import { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Play, Eye, Calendar, Radio } from 'lucide-react';
import {
  formatShortDate,
  formatViews,
  INITIAL_YOUTUBE_VIDEOS,
  YOUTUBE_CHANNEL,
  YouTubeVideo,
} from '../lib/youtube';

function YouTubeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
    </svg>
  );
}

export function YouTubeSection() {
  const [videos, setVideos] = useState<YouTubeVideo[]>(
    INITIAL_YOUTUBE_VIDEOS.filter((v) => !v.isShort)
  );
  const [activeVideoId, setActiveVideoId] = useState<string>(INITIAL_YOUTUBE_VIDEOS[0].id);
  const [isPlayingInline, setIsPlayingInline] = useState(false);
  const playerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/youtube/videos', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { videos?: YouTubeVideo[] };
      })
      .then((data) => {
        if (cancelled || !data?.videos) return;
        const onlyLongForm = data.videos.filter(
          (v) => !v.isShort && !v.url.includes('/shorts/')
        );
        if (onlyLongForm.length === 0) return;
        setVideos(onlyLongForm);
        setActiveVideoId((prev) =>
          onlyLongForm.some((v) => v.id === prev) ? prev : onlyLongForm[0].id
        );
      })
      .catch(() => {
        // Static hosting fallback: keep INITIAL_YOUTUBE_VIDEOS
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeVideo = useMemo(
    () => videos.find((v) => v.id === activeVideoId) || videos[0],
    [videos, activeVideoId]
  );

  const handleWatchHere = (video: YouTubeVideo) => {
    setActiveVideoId(video.id);
    setIsPlayingInline(true);
    playerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  if (!activeVideo) return null;

  return (
    <section
      id="youtube"
      aria-label="INFERNO MC YouTube kanali"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14 sm:mt-16"
    >
      <div className="glass-panel rounded-2xl p-6 sm:p-8 space-y-6">
        {/* Channel header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-6 border-b border-white/10">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src={YOUTUBE_CHANNEL.avatar}
              alt={`${YOUTUBE_CHANNEL.name} kanali avatari`}
              referrerPolicy="no-referrer"
              loading="lazy"
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-red-500/55 shrink-0 bg-black/40"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-red-400 flex items-center gap-1.5">
                <YouTubeIcon className="w-4 h-4 shrink-0" />
                <span>Rasmiy YouTube kanal · Videolar va strimlar</span>
              </p>
              <h2 className="mt-0.5 text-xl sm:text-2xl font-extrabold text-white tracking-tight truncate">
                {YOUTUBE_CHANNEL.name}
              </h2>
              <p className="text-xs sm:text-sm text-white/60 font-mono truncate">
                {YOUTUBE_CHANNEL.handle} · {videos.length} ta video
              </p>
            </div>
          </div>

          <a
            href={YOUTUBE_CHANNEL.subscribeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <YouTubeIcon className="w-4 h-4 shrink-0" />
            <span>YouTube kanalga o'tish</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-85 shrink-0" />
          </a>
        </div>

        {/* Inline player + active video details */}
        <div
          ref={playerRef}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <div className="lg:col-span-8">
            <div className="aspect-video w-full rounded-xl overflow-hidden bg-black/65 border border-white/12 relative">
              {isPlayingInline ? (
                <iframe
                  key={activeVideo.id}
                  src={`https://www.youtube.com/embed/${activeVideo.id}?autoplay=1&rel=0&modestbranding=1`}
                  title={activeVideo.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setIsPlayingInline(true)}
                  aria-label={`${activeVideo.title} videosini shu yerda ko'rish`}
                  className="w-full h-full relative group cursor-pointer text-left block"
                >
                  <img
                    src={activeVideo.thumbnail}
                    alt={activeVideo.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-full bg-red-600 group-hover:bg-red-500 text-white flex items-center justify-center shadow-[0_14px_38px_rgba(220,38,38,0.55)] transition-transform duration-200 group-hover:scale-105">
                      <Play className="w-7 h-7 fill-white ml-1" />
                    </span>
                  </span>
                  <div className="absolute bottom-3.5 left-4 right-4 flex items-center justify-between gap-3">
                    <span className="text-xs sm:text-sm font-semibold text-white truncate drop-shadow">
                      Shu yerda tomosha qilish uchun bosing
                    </span>
                    <span className="text-[11px] font-mono text-white/80 shrink-0">
                      Video / Strim
                    </span>
                  </div>
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col justify-between gap-4 h-full">
            <div>
              <p className="text-xs font-medium text-amber-300/90">Tanlangan video</p>
              <h3 className="mt-1.5 text-lg sm:text-xl font-bold text-white leading-snug">
                {activeVideo.title}
              </h3>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-white/60">
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-white/45" />
                  {formatViews(activeVideo.views)} ko'rishlar
                </span>
                {activeVideo.publishedAt && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-white/45" />
                    {formatShortDate(activeVideo.publishedAt)}
                  </span>
                )}
              </div>
              <p className="mt-4 text-xs sm:text-sm text-white/65 leading-relaxed">
                Kanaldagi barcha asosiy videolar va strimlarni shu sahifaning o'zida tomosha
                qilishingiz yoki to'g'ridan-to'g'ri YouTube'da ochishingiz mumkin.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              {!isPlayingInline && (
                <button
                  type="button"
                  onClick={() => setIsPlayingInline(true)}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0b0c10] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Shu yerda ko'rish</span>
                </button>
              )}
              <a
                href={activeVideo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <YouTubeIcon className="w-3.5 h-3.5 text-red-400" />
                <span>YouTube'da ochish</span>
                <ExternalLink className="w-3 h-3 opacity-75" />
              </a>
            </div>
          </div>
        </div>

        {/* Section strip with direct Videos & Streams links */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
          <p className="text-sm font-bold text-white">Videolar va strimlar</p>
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
            <a
              href={`${YOUTUBE_CHANNEL.url}/videos`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-white/70 hover:text-white inline-flex items-center gap-1 transition-colors"
            >
              <span>Barcha videolar</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={`${YOUTUBE_CHANNEL.url}/streams`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-red-300/90 hover:text-red-200 inline-flex items-center gap-1 transition-colors"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Strimlar</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Video cards grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {videos.map((video) => {
            const isSelected = video.id === activeVideo.id;
            return (
              <article
                key={video.id}
                className={`rounded-xl overflow-hidden border transition-colors flex flex-col bg-black/30 ${
                  isSelected
                    ? 'border-amber-400/65 shadow-[0_12px_28px_-14px_rgba(245,158,11,0.4)]'
                    : 'border-white/10 hover:border-white/25'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleWatchHere(video)}
                  aria-label={`${video.title} videosini o'ynatish`}
                  className="aspect-video w-full relative overflow-hidden bg-black/50 group cursor-pointer block"
                >
                  <img
                    src={video.thumbnail}
                    alt={video.title}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="w-11 h-11 rounded-full bg-black/65 group-hover:bg-red-600 text-white flex items-center justify-center transition-colors">
                      <Play className="w-4 h-4 fill-white ml-0.5" />
                    </span>
                  </span>
                </button>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-white leading-snug line-clamp-2">
                      {video.title}
                    </h4>
                    <p className="mt-1.5 text-[11px] text-white/55">
                      {formatViews(video.views)} ko'rishlar
                      {video.publishedAt ? ` · ${formatShortDate(video.publishedAt)}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-white/8">
                    <button
                      type="button"
                      onClick={() => handleWatchHere(video)}
                      className="flex-1 px-3 py-2 rounded-lg bg-white/10 hover:bg-amber-500 hover:text-[#0b0c10] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>{isSelected && isPlayingInline ? 'Ijro etilmoqda' : 'Shu yerda'}</span>
                    </button>
                    <a
                      href={video.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-lg bg-red-600/18 hover:bg-red-600 border border-red-500/35 text-red-100 hover:text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors shrink-0"
                      title="YouTube'da ochish"
                    >
                      <YouTubeIcon className="w-3 h-3" />
                      <span>YouTube</span>
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
