export type AudioSourceId = 'ruqyah' | 'mushaf' | 'stories' | 'quiz' | 'daily' | 'adzan';

export interface RuqyahMiniPlayerState {
  active: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  title: string;
  subtitle: string;
  surahNumber: number;
  ayatNumber: number;
  currentTime: number;
  duration: number;
}

export const INITIAL_RUQYAH_MINI_PLAYER_STATE: RuqyahMiniPlayerState = {
  active: false,
  isPlaying: false,
  isBuffering: false,
  title: 'Audio Ruqyah',
  subtitle: '',
  surahNumber: 1,
  ayatNumber: 1,
  currentTime: 0,
  duration: 0,
};

export const INITIAL_MUROTTAL_MINI_PLAYER_STATE: RuqyahMiniPlayerState = {
  active: false,
  isPlaying: false,
  isBuffering: false,
  title: 'Murottal Al-Qur\'an',
  subtitle: '',
  surahNumber: 1,
  ayatNumber: 1,
  currentTime: 0,
  duration: 0,
};

const AUDIO_PLAY_EVENT = 'la:audio-play';

interface AudioPlayDetail {
  source: AudioSourceId;
}

/**
 * Broadcast that a specific audio source has started playing so every other
 * player in the app can pause/stop immediately (single active audio rule).
 */
export function announceAudioPlay(source: AudioSourceId): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent<AudioPlayDetail>(AUDIO_PLAY_EVENT, {
        detail: { source },
      })
    );
  } catch {
    // Ignore event dispatch edge cases
  }
}

/**
 * Subscribe to playback started by any OTHER audio source.
 */
export function subscribeOtherAudioPlay(
  ownSource: AudioSourceId,
  onOtherPlay: (otherSource: AudioSourceId) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<AudioPlayDetail>;
    const source = custom.detail?.source;
    if (source && source !== ownSource) {
      onOtherPlay(source);
    }
  };
  window.addEventListener(AUDIO_PLAY_EVENT, handler);
  return () => window.removeEventListener(AUDIO_PLAY_EVENT, handler);
}
