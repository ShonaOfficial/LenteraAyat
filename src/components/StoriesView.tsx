import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  Search,
  Sparkles,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
} from 'lucide-react';
import { EQURAN_API, RUQYAH_QARI_OPTIONS, TAJWID_RULES_DB } from '../data/constants';
import {
  COMPANIONS_STORIES,
  PROPHETS_STORIES,
  type StoryEntry,
  type StoryVerseRef,
} from '../data/storiesContent';
import type { Ayat, SurahDetail } from '../types';
import {
  fmtTime,
  parseTajwidSegments,
  readJsonStorage,
  toArabicDigits,
  writeJsonStorage,
} from '../utils/helpers';
import { VolumeControl } from './VolumeControl';
import { announceAudioPlay, subscribeOtherAudioPlay } from '../utils/audioHub';

interface StoriesViewProps {
  mode: 'nabi' | 'sahabat';
  qari: string;
  onChangeQari: (q: string) => void;
  volume: number;
  onChangeVolume: (v: number) => void;
  tajwidOn: boolean;
  onToggleTajwid: () => void;
  onJumpToAyat: (surahNo: number, ayatNo: number) => void;
  onPauseMurottal: () => void;
  onMurottalTick: (secondsDelta: number) => void;
  onBack: () => void;
}

interface LoadedVerseData {
  ref: StoryVerseRef;
  surah: SurahDetail;
  ayat: Ayat;
}

const READ_STORAGE_KEY = 'lentera_stories_read_v1';

const EQURAN_QARI_FOLDERS: Record<string, string> = {
  '01': 'Abdullah-Al-Juhany',
  '02': 'Abdul-Muhsin-Al-Qasim',
  '03': 'Abdurrahman-as-Sudais',
  '04': 'Ibrahim-Al-Dossari',
  '05': 'Misyari-Rasyid-Al-Afasi',
};

const QC_VERSES_FOLDERS: Record<string, string> = {
  '05': 'Alafasy/mp3',
  '03': 'Sudais/mp3',
};

let cachedStorySilenceUrl: string | null = null;
function getPureSilenceWavUrl(): string {
  if (cachedStorySilenceUrl) return cachedStorySilenceUrl;
  const sampleRate = 8000;
  const numSamples = sampleRate * 4;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  cachedStorySilenceUrl = URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
  return cachedStorySilenceUrl;
}

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

function buildVerseAudioCandidates(
  surahNo: number,
  ayatNo: number,
  qari: string,
  ayatAudioMap?: Ayat['audio']
): string[] {
  const urls: string[] = [];
  const fileKey = `${pad3(surahNo)}${pad3(ayatNo)}.mp3`;
  const qcFolder = QC_VERSES_FOLDERS[qari];
  if (qcFolder) {
    urls.push(`https://verses.quran.com/${qcFolder}/${fileKey}`);
  }
  const eqFolder = EQURAN_QARI_FOLDERS[qari];
  if (eqFolder) {
    const eqUrl = `https://cdn.equran.id/audio-partial/${eqFolder}/${fileKey}`;
    if (!urls.includes(eqUrl)) urls.push(eqUrl);
  }
  const mapped = ayatAudioMap?.[qari];
  if (mapped && !urls.includes(mapped)) urls.push(mapped);
  return urls;
}

export function StoriesView({
  mode,
  qari,
  onChangeQari,
  volume,
  onChangeVolume,
  tajwidOn,
  onToggleTajwid,
  onJumpToAyat,
  onPauseMurottal,
  onMurottalTick,
  onBack,
}: StoriesViewProps) {
  const stories = mode === 'nabi' ? PROPHETS_STORIES : COMPANIONS_STORIES;
  const pageTitle = mode === 'nabi' ? 'Kisah Para Nabi' : 'Kisah Para Sahabat';
  const pageSubtitle =
    mode === 'nabi'
      ? '25 Nabi & Rasul lengkap dengan ayat Al-Qur’an & audio tilawah'
      : 'Teladan mulia para sahabat lengkap dengan ayat Al-Qur’an & audio tilawah';

  const filterOptions =
    mode === 'nabi'
      ? [
          { id: 'all', label: 'Semua (25)' },
          { id: 'ulul_azmi', label: 'Ulul ‘Azmi' },
          { id: 'surah_name', label: 'Nama Surat' },
          { id: 'nabi_lain', label: 'Nabi Pilihan' },
        ]
      : [
          { id: 'all', label: 'Semua (10)' },
          { id: 'khulafa', label: 'Khulafaur Rasyidin' },
          { id: 'pejuang_ilmu', label: 'Pejuang & Ilmu' },
          { id: 'sahabiyat', label: 'Sahabiyat Teladan' },
        ];

  const [query, setQuery] = useState('');
  const [filterCat, setFilterCat] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [readMap, setReadMap] = useState<Record<string, boolean>>(() =>
    readJsonStorage<Record<string, boolean>>(READ_STORAGE_KEY, {})
  );

  // Loaded Qur'an verses for the open story
  const [loadedVerses, setLoadedVerses] = useState<LoadedVerseData[]>([]);
  const [versesLoading, setVersesLoading] = useState(false);
  const [activeTajwidRule, setActiveTajwidRule] = useState<string | null>(null);

  // Audio playback state
  const [playingVerseIdx, setPlayingVerseIdx] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [playAllMode, setPlayAllMode] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);

  const surahCacheRef = useRef<Record<number, SurahDetail>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const anchorRef = useRef<HTMLAudioElement | null>(null);
  const scrollTopRef = useRef<HTMLDivElement | null>(null);

  const shouldPlayRef = useRef(false);
  const playGenRef = useRef(0);
  const playAllRef = useRef(false);
  const verseIdxRef = useRef<number | null>(null);
  const candidatesRef = useRef<string[]>([]);
  const candidateIdxRef = useRef(0);
  const loadedVersesRef = useRef<LoadedVerseData[]>([]);
  loadedVersesRef.current = loadedVerses;
  const qariRef = useRef(qari);
  qariRef.current = qari;
  const volumeRef = useRef(Math.max(0, Math.min(1, volume)));
  volumeRef.current = Math.max(0, Math.min(1, volume));
  const lastStatTickRef = useRef<number>(0);
  const onMurottalTickRef = useRef(onMurottalTick);
  onMurottalTickRef.current = onMurottalTick;

  const flushStatTick = useCallback((discard = false) => {
    const prev = lastStatTickRef.current;
    if (!discard && prev > 0) {
      const delta = (Date.now() - prev) / 1000;
      if (delta > 0 && delta <= 15) {
        onMurottalTickRef.current(delta);
      }
    }
    lastStatTickRef.current = 0;
  }, []);

  useEffect(() => {
    return () => {
      flushStatTick();
    };
  }, [flushStatTick]);

  const selectedStory: StoryEntry | null = useMemo(
    () => (selectedId ? stories.find((s) => s.id === selectedId) || null : null),
    [selectedId, stories]
  );
  const selectedStoryRef = useRef<StoryEntry | null>(selectedStory);
  selectedStoryRef.current = selectedStory;

  const selectedIdx = useMemo(
    () => (selectedId ? stories.findIndex((s) => s.id === selectedId) : -1),
    [selectedId, stories]
  );

  // Reset state when switching mode (nabi <-> sahabat)
  useEffect(() => {
    setSelectedId(null);
    setQuery('');
    setFilterCat('all');
    setActiveTajwidRule(null);
  }, [mode]);

  const readKey = (id: string) => `${mode}:${id}`;

  const toggleRead = (id: string) => {
    setReadMap((prev) => {
      const k = readKey(id);
      const next = { ...prev, [k]: !prev[k] };
      writeJsonStorage(READ_STORAGE_KEY, next);
      return next;
    });
  };

  const readCount = useMemo(
    () => stories.filter((s) => Boolean(readMap[`${mode}:${s.id}`])).length,
    [stories, readMap, mode]
  );

  const filteredStories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stories.filter((s) => {
      if (filterCat !== 'all' && s.category !== filterCat) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.era.toLowerCase().includes(q)
      );
    });
  }, [stories, filterCat, query]);

  const startSilenceAnchor = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    try {
      const url = getPureSilenceWavUrl();
      if (anchor.src !== url) anchor.src = url;
      anchor.muted = false;
      anchor.volume = 1;
      anchor.loop = true;
      if (anchor.paused) anchor.play().catch(() => {});
    } catch {
      // Ignore
    }
  }, []);

  const stopSilenceAnchor = useCallback(() => {
    try {
      anchorRef.current?.pause();
    } catch {
      // Ignore
    }
  }, []);

  const setMediaState = useCallback((state: MediaSessionPlaybackState) => {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = state;
    } catch {
      // Ignore
    }
  }, []);

  const stopAudio = useCallback(() => {
    playGenRef.current += 1;
    shouldPlayRef.current = false;
    playAllRef.current = false;
    verseIdxRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    stopSilenceAnchor();
    setPlayingVerseIdx(null);
    setPlayAllMode(false);
    setIsPlaying(false);
    setIsBuffering(false);
    setCurrentTime(0);
    setDuration(0);
    setAudioError(null);
    setMediaState('none');
  }, [setMediaState, stopSilenceAnchor]);

  useEffect(() => {
    return subscribeOtherAudioPlay('stories', () => {
      stopAudio();
    });
  }, [stopAudio]);

  const pauseAudio = useCallback(() => {
    playGenRef.current += 1;
    shouldPlayRef.current = false;
    audioRef.current?.pause();
    stopSilenceAnchor();
    setIsPlaying(false);
    setIsBuffering(false);
    setMediaState('paused');
  }, [setMediaState, stopSilenceAnchor]);

  const playVerseAtIndex = useCallback(
    (idx: number, qariId: string, continuous: boolean, isFallback = false) => {
      const audio = audioRef.current;
      const list = loadedVersesRef.current;
      const item = list[idx];
      if (!audio || !item) return;

      const myGen = ++playGenRef.current;
      onPauseMurottal();

      if (!isFallback) {
        candidatesRef.current = buildVerseAudioCandidates(
          item.ref.surah,
          item.ref.ayat,
          qariId,
          item.ayat.audio
        );
        candidateIdxRef.current = 0;
      }
      const url = candidatesRef.current[candidateIdxRef.current] || '';
      if (!url) {
        stopAudio();
        setAudioError('Audio ayat ini belum tersedia untuk qari terpilih.');
        return;
      }

      shouldPlayRef.current = true;
      playAllRef.current = continuous;
      verseIdxRef.current = idx;
      setPlayAllMode(continuous);
      setPlayingVerseIdx(idx);
      setIsPlaying(true);
      setIsBuffering(true);
      setAudioError(null);

      startSilenceAnchor();

      const sameSrc = audio.src === url && !isFallback;
      if (!sameSrc) {
        audio.src = url;
        setCurrentTime(0);
        setDuration(0);
      }
      try {
        audio.volume = volumeRef.current;
        audio.muted = volumeRef.current === 0;
      } catch {
        // iOS Safari hardware volume
      }

      if ('mediaSession' in navigator) {
        const qName = RUQYAH_QARI_OPTIONS.find((q) => q.id === qariId)?.name || 'LenteraAyat';
        const storyName = selectedStoryRef.current?.name || pageTitle;
        try {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: `QS. ${item.surah.namaLatin} : ${item.ref.ayat}`,
            artist: qName,
            album: `${pageTitle} · ${storyName}`,
            artwork: [
              { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
              { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
            ],
          });
          navigator.mediaSession.playbackState = 'playing';
        } catch {
          // Ignore
        }
      }

      const promise = audio.play();
      if (promise && typeof promise.then === 'function') {
        promise
          .then(() => {
            if (playGenRef.current !== myGen) return;
            setIsPlaying(true);
            setIsBuffering(false);
            setMediaState('playing');
          })
          .catch((err) => {
            if (playGenRef.current !== myGen) return;
            const name = err instanceof Error ? err.name : '';
            if (name === 'AbortError') return;
            if (candidateIdxRef.current + 1 < candidatesRef.current.length) {
              candidateIdxRef.current += 1;
              playVerseAtIndex(idx, qariId, continuous, true);
              return;
            }
            shouldPlayRef.current = false;
            stopSilenceAnchor();
            setIsPlaying(false);
            setIsBuffering(false);
            setMediaState('paused');
            setAudioError(
              name === 'NotAllowedError'
                ? 'Ketuk tombol Putar untuk memulai audio ayat.'
                : 'Gagal memuat audio. Periksa koneksi internet Anda.'
            );
          });
      }
    },
    [onPauseMurottal, pageTitle, setMediaState, startSilenceAnchor, stopAudio, stopSilenceAnchor]
  );

  // Sync volume
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.volume = Math.max(0, Math.min(1, volume));
      audio.muted = volume === 0;
    } catch {
      // Ignore
    }
  }, [volume]);

  // Register MediaSession controls for lock-screen / minimized background playback
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported
      }
    };
    safeSet('play', () => {
      if (verseIdxRef.current !== null && audioRef.current) {
        shouldPlayRef.current = true;
        startSilenceAnchor();
        audioRef.current.play().catch(() => {
          if (verseIdxRef.current !== null) {
            playVerseAtIndex(verseIdxRef.current, qariRef.current, playAllRef.current);
          }
        });
      } else if (loadedVersesRef.current.length > 0) {
        playVerseAtIndex(0, qariRef.current, true);
      }
    });
    safeSet('pause', pauseAudio);
    safeSet('stop', stopAudio);
    safeSet('nexttrack', () => {
      const cur = verseIdxRef.current;
      if (cur !== null && cur + 1 < loadedVersesRef.current.length) {
        playVerseAtIndex(cur + 1, qariRef.current, playAllRef.current);
      }
    });
    safeSet('previoustrack', () => {
      const cur = verseIdxRef.current;
      if (cur !== null && cur > 0) {
        playVerseAtIndex(cur - 1, qariRef.current, playAllRef.current);
      }
    });
    return () => {
      safeSet('play', null);
      safeSet('pause', null);
      safeSet('stop', null);
      safeSet('nexttrack', null);
      safeSet('previoustrack', null);
    };
  }, [pauseAudio, playVerseAtIndex, startSilenceAnchor, stopAudio]);

  // Fetch real Qur'an verses whenever a story is opened
  useEffect(() => {
    stopAudio();
    setActiveTajwidRule(null);
    if (!selectedStory) {
      setLoadedVerses([]);
      return;
    }

    let cancelled = false;
    setVersesLoading(true);
    scrollTopRef.current?.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

    const uniqueSurahs = Array.from(new Set(selectedStory.verses.map((v) => v.surah)));

    Promise.all(
      uniqueSurahs.map(async (sNo) => {
        if (surahCacheRef.current[sNo]) return surahCacheRef.current[sNo];
        try {
          const res = await fetch(`${EQURAN_API}/surat/${sNo}`);
          const json = (await res.json()) as { data?: SurahDetail };
          if (json.data) {
            surahCacheRef.current[sNo] = json.data;
            return json.data;
          }
        } catch {
          // Ignore individual surah error
        }
        return null;
      })
    ).then(() => {
      if (cancelled) return;
      const items: LoadedVerseData[] = [];
      for (const ref of selectedStory.verses) {
        const s = surahCacheRef.current[ref.surah];
        const a = s?.ayat.find((x) => x.nomorAyat === ref.ayat);
        if (s && a) {
          items.push({ ref, surah: s, ayat: a });
        }
      }
      setLoadedVerses(items);
      setVersesLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [selectedStory, stopAudio]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      playGenRef.current += 1;
      shouldPlayRef.current = false;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
      }
      stopSilenceAnchor();
      setMediaState('none');
    };
  }, [setMediaState, stopSilenceAnchor]);

  const handleToggleVersePlay = (idx: number) => {
    if (playingVerseIdx === idx && isPlaying) {
      pauseAudio();
      return;
    }
    if (playingVerseIdx === idx && !isPlaying && audioRef.current?.src && !audioRef.current.ended) {
      shouldPlayRef.current = true;
      startSilenceAnchor();
      audioRef.current.play().catch(() => {
        playVerseAtIndex(idx, qariRef.current, playAllRef.current);
      });
      return;
    }
    playVerseAtIndex(idx, qariRef.current, false);
  };

  const handlePlayAllToggle = () => {
    if (loadedVerses.length === 0) return;
    if (isPlaying && playAllMode) {
      pauseAudio();
      return;
    }
    if (!isPlaying && playAllMode && playingVerseIdx !== null && audioRef.current?.src && !audioRef.current.ended) {
      shouldPlayRef.current = true;
      startSilenceAnchor();
      audioRef.current.play().catch(() => {
        playVerseAtIndex(playingVerseIdx, qariRef.current, true);
      });
      return;
    }
    const startIdx = playingVerseIdx !== null ? playingVerseIdx : 0;
    playVerseAtIndex(startIdx, qariRef.current, true);
  };

  const handleEnded = () => {
    const cur = verseIdxRef.current;
    if (playAllRef.current && cur !== null && cur + 1 < loadedVersesRef.current.length) {
      playVerseAtIndex(cur + 1, qariRef.current, true);
      return;
    }
    shouldPlayRef.current = false;
    stopSilenceAnchor();
    setIsPlaying(false);
    setIsBuffering(false);
    setPlayAllMode(false);
    setCurrentTime(0);
    setMediaState('none');
  };

  const handleAudioError = () => {
    if (!shouldPlayRef.current || verseIdxRef.current === null) return;
    if (candidateIdxRef.current + 1 < candidatesRef.current.length) {
      candidateIdxRef.current += 1;
      playVerseAtIndex(verseIdxRef.current, qariRef.current, playAllRef.current, true);
      return;
    }
    shouldPlayRef.current = false;
    stopSilenceAnchor();
    setIsPlaying(false);
    setIsBuffering(false);
    setAudioError('Gagal memuat audio. Silakan coba qari lain atau periksa koneksi.');
    setMediaState('paused');
  };

  const handleChangeQari = (nextQari: string) => {
    qariRef.current = nextQari;
    onChangeQari(nextQari);
    if (shouldPlayRef.current && verseIdxRef.current !== null) {
      playVerseAtIndex(verseIdxRef.current, nextQari, playAllRef.current);
    }
  };

  const renderTajwidArabic = (text: string) => {
    const cleanText = text || '';
    if (!tajwidOn) return cleanText;
    // Run tajwid segmentation on the intact verse text so spaces, waqaf marks,
    // and Arabic cursive connections are never dropped or broken across lines.
    return parseTajwidSegments(cleanText).map((seg, si) =>
      seg.rule ? (
        <span
          key={si}
          className={seg.rule}
          onClick={(e) => {
            e.stopPropagation();
            setActiveTajwidRule(seg.rule);
          }}
          title={TAJWID_RULES_DB[seg.rule]?.name || seg.rule}
        >
          {seg.text}
        </span>
      ) : (
        <span key={si}>{seg.text}</span>
      )
    );
  };

  const activeVerseItem =
    playingVerseIdx !== null ? loadedVerses[playingVerseIdx] || null : null;

  return (
    <div ref={scrollTopRef} className="h-full overflow-y-auto">
      {/* Main isolated recitation element */}
      <audio
        ref={audioRef}
        preload="auto"
        playsInline
        onPlay={() => {
          announceAudioPlay('stories');
          setIsPlaying(true);
          setIsBuffering(false);
          setMediaState('playing');
          startSilenceAnchor();
          if (lastStatTickRef.current === 0) lastStatTickRef.current = Date.now();
        }}
        onPlaying={() => {
          setIsBuffering(false);
          setAudioError(null);
          if (lastStatTickRef.current === 0) lastStatTickRef.current = Date.now();
        }}
        onWaiting={() => {
          flushStatTick();
          if (shouldPlayRef.current) setIsBuffering(true);
        }}
        onPause={() => {
          flushStatTick();
          if (!shouldPlayRef.current) {
            stopSilenceAnchor();
            setIsPlaying(false);
            setMediaState('paused');
          }
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (!el.paused && !el.ended && el.readyState >= 2) {
            const now = Date.now();
            if (lastStatTickRef.current === 0) {
              lastStatTickRef.current = now;
            } else {
              const delta = (now - lastStatTickRef.current) / 1000;
              if (delta >= 2) {
                onMurottalTickRef.current(Math.min(delta, 15));
                lastStatTickRef.current = now;
              }
            }
          }
          if (!document.hidden) setCurrentTime(el.currentTime);
        }}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onEnded={() => {
          flushStatTick();
          handleEnded();
        }}
        onError={() => {
          flushStatTick(true);
          handleAudioError();
        }}
      />
      {/* Pure digital-silence anchor (all 0x00 PCM bytes, zero noise/clicks) */}
      <audio
        ref={anchorRef}
        loop
        playsInline
        preload="auto"
        aria-hidden="true"
        className="fixed bottom-0 right-0 w-px h-px opacity-0 pointer-events-none"
      />

      <div className="max-w-[960px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5 pb-28">
        {/* ================= CATALOG VIEW ================= */}
        {!selectedStory && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={onBack}
                  className="w-9 h-9 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center hover:border-[var(--primary)] cursor-pointer shrink-0"
                  aria-label="Kembali ke Beranda"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--primary-ink)] truncate">
                      {pageTitle}
                    </h1>
                    <span className="bg-amber-400 text-amber-950 text-[9.5px] font-extrabold px-2 py-0.5 rounded-full shrink-0">
                      BARU
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--ink-muted)] mt-0.5 truncate">
                    {pageSubtitle}
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-[var(--primary-ink)] bg-[var(--surface-strong)] border border-[var(--border-subtle)] px-3 py-1.5 rounded-xl tabular-nums shrink-0">
                {readCount}/{stories.length} dibaca
              </span>
            </div>

            {/* Search & Filter */}
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    mode === 'nabi'
                      ? 'Cari nama nabi, gelar, atau kisah...'
                      : 'Cari nama sahabat, gelar, atau kisah...'
                  }
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] pl-10 pr-4 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--primary)] transition"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {filterOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilterCat(opt.id)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-bold border cursor-pointer whitespace-nowrap shrink-0 transition ${
                      filterCat === opt.id
                        ? 'bg-emeraldDeep text-white border-emeraldDeep shadow-sm'
                        : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-emeraldDeep/60'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Story Cards Grid */}
            {filteredStories.length === 0 ? (
              <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] py-14 text-center">
                <p className="text-sm font-bold text-[var(--ink)]">Kisah tidak ditemukan</p>
                <p className="text-xs text-[var(--ink-muted)] mt-1">
                  Coba kata kunci atau kategori lain.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredStories.map((story) => {
                  const isRead = Boolean(readMap[readKey(story.id)]);
                  return (
                    <button
                      key={story.id}
                      type="button"
                      onClick={() => setSelectedId(story.id)}
                      className="glass-card rounded-3xl p-4 sm:p-5 text-left flex flex-col gap-3 cursor-pointer group border border-[var(--border-subtle)] hover:border-teal-300/45 transition"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-10 h-10 rounded-2xl text-sm font-extrabold flex items-center justify-center shrink-0 tabular-nums border ${
                              isRead
                                ? 'bg-emerald-600 text-white border-emerald-400/50'
                                : 'bg-[var(--surface)] border-[var(--border-subtle)] text-[var(--primary-ink)]'
                            }`}
                          >
                            {isRead ? <Check className="w-4 h-4" /> : story.order}
                          </span>
                          <div className="min-w-0">
                            <p className="text-[10.5px] font-bold uppercase tracking-wider la-amber-text truncate">
                              {story.categoryLabel} &bull; {story.era}
                            </p>
                            <h2 className="text-base font-extrabold text-[var(--ink)] group-hover:text-[var(--primary-ink)] transition truncate">
                              {story.name}
                            </h2>
                          </div>
                        </div>
                        <span
                          dir="rtl"
                          className="font-amiri text-base font-bold la-amber-text shrink-0 text-right max-w-[115px] leading-snug"
                        >
                          {story.arabicName}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <p className="text-xs font-bold text-[var(--primary-ink)]">
                          {story.title}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)] leading-relaxed line-clamp-2">
                          {story.summary}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-dashed border-[var(--border-subtle)] mt-auto">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--primary-ink)] tabular-nums">
                          <Volume2 className="w-3.5 h-3.5" />
                          {story.verses.length} Ayat &amp; Audio
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--ink-muted)] group-hover:text-[var(--ink)] transition">
                          Baca Kisah
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ================= READER VIEW ================= */}
        {selectedStory && (
          <>
            {/* Top Navigation Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-bold text-[var(--primary-ink)] hover:border-[var(--primary)] cursor-pointer transition"
              >
                <ArrowLeft className="w-4 h-4" />
                Daftar {mode === 'nabi' ? 'Nabi' : 'Sahabat'}
              </button>

              <button
                type="button"
                onClick={() => toggleRead(selectedStory.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border cursor-pointer transition ${
                  readMap[readKey(selectedStory.id)]
                    ? 'bg-emerald-600 text-white border-emerald-400/60'
                    : 'bg-[var(--surface-strong)] border-[var(--border-subtle)] text-[var(--ink)] hover:border-emeraldDeep/60'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                {readMap[readKey(selectedStory.id)] ? 'Sudah Dibaca' : 'Tandai Dibaca'}
              </button>
            </div>

            {/* Hero Banner */}
            <section
              className="hero-pattern rounded-3xl p-5 sm:p-6 text-white border border-[var(--border-subtle)] space-y-4"
              style={{ boxShadow: 'var(--shadow-soft)' }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-goldLight tabular-nums">
                    Urutan #{selectedStory.order} &bull; {selectedStory.categoryLabel} &bull;{' '}
                    {selectedStory.era}
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    {selectedStory.name}
                  </h1>
                  <p className="text-sm font-semibold text-emerald-100/90">
                    {selectedStory.title}
                  </p>
                </div>
                <p
                  dir="rtl"
                  className="font-amiri text-3xl sm:text-4xl font-bold text-goldLight shrink-0 leading-tight"
                >
                  {selectedStory.arabicName}
                </p>
              </div>

              {/* Quick Audio & Tajwid Controls */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/15">
                <button
                  type="button"
                  onClick={handlePlayAllToggle}
                  disabled={versesLoading || loadedVerses.length === 0}
                  className="inline-flex items-center gap-2 rounded-xl bg-goldAccent hover:brightness-105 text-emeraldDark px-4 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-50 transition"
                >
                  {isBuffering && playAllMode ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isPlaying && playAllMode ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  {isPlaying && playAllMode
                    ? 'Jeda Tilawah Kisah'
                    : `Putar Semua Ayat (${selectedStory.verses.length})`}
                </button>

                <button
                  type="button"
                  onClick={onToggleTajwid}
                  className={`rounded-xl px-3 py-2 text-xs font-bold border transition cursor-pointer ${
                    tajwidOn
                      ? 'bg-emerald-500/25 text-emerald-100 border-emerald-300/60'
                      : 'bg-emeraldDark/75 text-emerald-50 border-goldAccent/45 hover:border-goldLight'
                  }`}
                >
                  Tajwid
                </button>

                <select
                  aria-label="Pilih Qari Kisah"
                  value={qari}
                  onChange={(e) => handleChangeQari(e.target.value)}
                  className="rounded-xl border border-goldAccent/45 bg-emeraldDark/75 px-3 py-2 text-xs font-bold text-emerald-50 outline-none cursor-pointer"
                >
                  {RUQYAH_QARI_OPTIONS.map((q) => (
                    <option key={q.id} value={q.id} className="bg-emeraldDark text-white">
                      {q.name}
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {/* Story Narrative Card */}
            <section
              className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-5 sm:p-6 space-y-4"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex items-center gap-2 text-[var(--primary-ink)]">
                <BookOpen className="w-4 h-4" />
                <h2 className="text-sm sm:text-base font-extrabold">Alur Kisah</h2>
              </div>
              <div className="space-y-3.5 text-sm sm:text-[15px] leading-[1.85] text-[var(--arti-ink)]">
                {selectedStory.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
            </section>

            {/* Related Qur'an Verses & Audio Section */}
            <section className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[var(--primary-ink)]">
                  <Volume2 className="w-4 h-4" />
                  <h2 className="text-base sm:text-lg font-extrabold">
                    Ayat Al-Qur&apos;an &amp; Audio Tilawah
                  </h2>
                </div>
                <span className="text-xs font-semibold text-[var(--ink-muted)] tabular-nums">
                  {selectedStory.verses.length} ayat rujukan
                </span>
              </div>

              {audioError && (
                <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold la-amber-text">
                  {audioError}
                </div>
              )}

              {activeTajwidRule && TAJWID_RULES_DB[activeTajwidRule] && (
                <div className="flex items-start justify-between gap-3 rounded-2xl bg-[var(--surface-strong)] border border-[var(--border-strong)] px-4 py-3 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-bold text-[var(--primary-ink)] flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: TAJWID_RULES_DB[activeTajwidRule].dotColor }}
                      />
                      {TAJWID_RULES_DB[activeTajwidRule].name}
                    </p>
                    <p className="text-[var(--ink-muted)] leading-relaxed">
                      {TAJWID_RULES_DB[activeTajwidRule].how}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTajwidRule(null)}
                    className="text-[11px] font-bold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
                  >
                    Tutup
                  </button>
                </div>
              )}

              {versesLoading ? (
                <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] py-12 flex flex-col items-center justify-center gap-2.5 text-[var(--ink-muted)]">
                  <Loader2 className="w-6 h-6 animate-spin text-[var(--primary-ink)]" />
                  <p className="text-xs font-semibold">Memuat ayat Al-Qur&apos;an &amp; audio...</p>
                </div>
              ) : loadedVerses.length === 0 ? (
                <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-6 text-center text-xs text-[var(--ink-muted)]">
                  Ayat rujukan sedang tidak dapat dimuat. Pastikan perangkat terhubung internet.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {loadedVerses.map((item, idx) => {
                    const isThisActive = playingVerseIdx === idx;
                    const isThisPlaying = isThisActive && isPlaying;
                    return (
                      <article
                        key={`${item.ref.surah}:${item.ref.ayat}`}
                        className={`rounded-3xl border p-4 sm:p-5 space-y-3.5 transition ${
                          isThisActive
                            ? 'bg-[var(--primary-soft)] border-[var(--border-strong)]'
                            : 'bg-[var(--surface-strong)] border-[var(--border-subtle)]'
                        } ${tajwidOn ? 'tajwid-on' : ''}`}
                        style={{ boxShadow: 'var(--shadow-card)' }}
                      >
                        {/* Verse header */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[var(--primary-ink)] tabular-nums">
                              QS. {item.surah.nomor}. {item.surah.namaLatin} : {item.ref.ayat}
                            </p>
                            <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                              {item.ref.context}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleVersePlay(idx)}
                              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold border cursor-pointer transition ${
                                isThisPlaying
                                  ? 'bg-goldAccent text-emeraldDark border-goldLight'
                                  : 'bg-emeraldDeep hover:bg-emeraldDark text-white border-emeraldDeep'
                              }`}
                            >
                              {isThisActive && isBuffering ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : isThisPlaying ? (
                                <Pause className="w-3.5 h-3.5 fill-current" />
                              ) : (
                                <Play className="w-3.5 h-3.5 fill-current" />
                              )}
                              {isThisPlaying ? 'Jeda' : 'Putar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onJumpToAyat(item.ref.surah, item.ref.ayat)}
                              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--primary)] px-2.5 py-1.5 text-xs font-bold text-[var(--ink)] cursor-pointer transition"
                              title="Buka ayat di Mushaf Al-Qur'an"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Mushaf</span>
                            </button>
                          </div>
                        </div>

                        {/* Arabic verse text + circular ayat badge */}
                        <div dir="rtl" lang="ar" className="ayat-arab text-right pt-1 pb-2">
                          <span className="ayat-arab-text">
                            {renderTajwidArabic(item.ayat.teksArab)}
                          </span>{' '}
                          <span
                            aria-label={`Ayat ${item.ref.ayat}`}
                            className="inline-flex items-center justify-center relative align-middle mr-1.5 ml-0.5 mb-1.5 w-8 h-8 sm:w-9 sm:h-9 rounded-full border-[1.7px] border-[var(--primary)] bg-[var(--surface)] text-[var(--primary-ink)] select-none shrink-0"
                          >
                            <span className="font-amiri text-[18px] sm:text-[20px] font-bold leading-none -mt-0.5">
                              {toArabicDigits(item.ref.ayat)}
                            </span>
                            <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 rounded-full bg-[var(--primary)] text-white text-[9px] font-extrabold leading-tight font-sans tabular-nums">
                              {item.ref.ayat}
                            </span>
                          </span>
                        </div>

                        {/* Latin & Indonesian translation */}
                        <div className="pt-2 border-t border-dashed border-[var(--border-subtle)] space-y-1.5">
                          <p className="text-xs sm:text-[13px] italic font-semibold leading-relaxed text-[var(--primary-ink)]">
                            {item.ayat.teksLatin}
                          </p>
                          <p className="text-xs sm:text-[13.5px] leading-relaxed text-[var(--arti-ink)]">
                            &ldquo;{item.ayat.teksIndonesia}&rdquo;
                          </p>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Hikmah & Pelajaran Card */}
            <section
              className="rounded-3xl border border-amber-400/25 bg-[var(--surface-strong)] p-5 sm:p-6 space-y-3"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex items-center gap-2 la-amber-text">
                <Sparkles className="w-4 h-4" />
                <h2 className="text-sm sm:text-base font-extrabold">Hikmah &amp; Pelajaran</h2>
              </div>
              <ul className="space-y-2.5">
                {selectedStory.hikmah.map((h, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--arti-ink)] leading-relaxed"
                  >
                    <span className="w-5 h-5 rounded-full bg-amber-400/20 border border-amber-300/35 la-amber-text text-[10.5px] font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      {i + 1}
                    </span>
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Prev / Next Story Navigation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={selectedIdx <= 0}
                onClick={() => {
                  if (selectedIdx > 0) setSelectedId(stories[selectedIdx - 1].id);
                }}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-[var(--primary)] p-4 text-left flex items-center gap-3 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
              >
                <ChevronLeft className="w-5 h-5 text-[var(--primary-ink)] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Kisah Sebelumnya
                  </p>
                  <p className="text-sm font-bold text-[var(--ink)] truncate">
                    {selectedIdx > 0 ? stories[selectedIdx - 1].name : '—'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={selectedIdx < 0 || selectedIdx >= stories.length - 1}
                onClick={() => {
                  if (selectedIdx >= 0 && selectedIdx < stories.length - 1) {
                    setSelectedId(stories[selectedIdx + 1].id);
                  }
                }}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-[var(--primary)] p-4 text-right flex items-center justify-end gap-3 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
              >
                <div className="min-w-0">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Kisah Berikutnya
                  </p>
                  <p className="text-sm font-bold text-[var(--ink)] truncate">
                    {selectedIdx >= 0 && selectedIdx < stories.length - 1
                      ? stories[selectedIdx + 1].name
                      : '—'}
                  </p>
                </div>
                <ChevronRight className="w-5 h-5 text-[var(--primary-ink)] shrink-0" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Floating Audio Bar when playing a verse inside a story */}
      {selectedStory && activeVerseItem && (
        <div className="fixed bottom-4 left-4 right-4 lg:left-[296px] z-30 max-w-[920px] mx-auto">
          <div
            className="glass-panel rounded-2xl border border-teal-300/35 px-4 py-3 space-y-2 shadow-2xl"
            style={{ backdropFilter: 'blur(18px)' }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-[var(--primary-ink)] truncate tabular-nums">
                  QS. {activeVerseItem.surah.namaLatin} : {activeVerseItem.ref.ayat}
                  {playAllMode ? ' • Putar Berurutan' : ''}
                </p>
                <p className="text-[11px] text-[var(--ink-muted)] truncate">
                  {selectedStory.name} &bull;{' '}
                  {RUQYAH_QARI_OPTIONS.find((q) => q.id === qari)?.name || 'Al-Afasy'}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={playingVerseIdx === null || playingVerseIdx <= 0}
                  onClick={() => {
                    if (playingVerseIdx !== null && playingVerseIdx > 0) {
                      playVerseAtIndex(playingVerseIdx - 1, qariRef.current, playAllRef.current);
                    }
                  }}
                  className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink)] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                  aria-label="Ayat sebelumnya"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (playingVerseIdx !== null) handleToggleVersePlay(playingVerseIdx);
                  }}
                  className="w-9 h-9 rounded-xl bg-emeraldDeep text-white flex items-center justify-center cursor-pointer"
                  aria-label={isPlaying ? 'Jeda' : 'Putar'}
                >
                  {isBuffering && !isPlaying ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  disabled={
                    playingVerseIdx === null || playingVerseIdx >= loadedVerses.length - 1
                  }
                  onClick={() => {
                    if (
                      playingVerseIdx !== null &&
                      playingVerseIdx < loadedVerses.length - 1
                    ) {
                      playVerseAtIndex(playingVerseIdx + 1, qariRef.current, playAllRef.current);
                    }
                  }}
                  className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink)] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                  aria-label="Ayat berikutnya"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={stopAudio}
                  className="w-8 h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer"
                  aria-label="Hentikan audio"
                >
                  <Square className="w-3 h-3 fill-current" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] tabular-nums w-9">
                {fmtTime(currentTime)}
              </span>
              <input
                type="range"
                aria-label="Posisi audio ayat"
                min={0}
                max={duration || 1}
                step={0.1}
                value={Math.min(currentTime, duration || 1)}
                onChange={(e) => {
                  const t = Number(e.target.value);
                  if (audioRef.current && Number.isFinite(t)) {
                    audioRef.current.currentTime = t;
                    setCurrentTime(t);
                  }
                }}
                disabled={!duration}
                className="lentera-range flex-1 h-1.5 rounded-lg cursor-pointer disabled:opacity-50"
              />
              <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] tabular-nums w-9 text-right">
                {fmtTime(duration)}
              </span>
              <div className="hidden sm:block shrink-0">
                <VolumeControl volume={volume} onChangeVolume={onChangeVolume} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
