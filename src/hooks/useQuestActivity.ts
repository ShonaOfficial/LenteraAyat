import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { SurahSummary, UserQuestState } from '../types';
import { getTodayDateKey } from '../utils/helpers';
import { getSurahAyatCount } from '../utils/surahAyatCounts';
import {
  QUEST_ACTIVITY_EVENT,
  readQuestState,
  sanitizeQuestState,
  writeQuestState,
  type QuestActivityMeta,
  type QuestSocialAction,
} from '../utils/quests';

interface UseQuestActivityParams {
  surahList: SurahSummary[];
  showToastRef: MutableRefObject<(msg: string) => void>;
}

export function useQuestActivity({ surahList, showToastRef }: UseQuestActivityParams): {
  questState: UserQuestState;
  setQuestState: Dispatch<SetStateAction<UserQuestState>>;
  questDayKey: string;
  recordMurottalQuestTick: (
    deltaSec: number,
    meta?: { kind?: 'surah' | 'ruqyah'; surahNo?: number; ayatNo?: number }
  ) => void;
  handleAyatVerified: (surahNo: number, ayatNo: number) => void;
  handleCheatDetected: (reason: 'seek' | 'speed' | 'muted', surahNo?: number) => void;
} {
  const [questState, setQuestState] = useState<UserQuestState>(() => readQuestState());
  const [questDayKey, setQuestDayKey] = useState(() => getTodayDateKey());
  const surahListRef = useRef<SurahSummary[]>([]);
  surahListRef.current = surahList;

  useEffect(() => {
    writeQuestState(questState);
  }, [questState]);

  // Mark today's login automatically (and on midnight 00:00 rollover)
  useEffect(() => {
    const markTodayLogin = () => {
      const todayKey = getTodayDateKey();
      setQuestDayKey((prevKey) => (prevKey === todayKey ? prevKey : todayKey));
      setQuestState((prev) => {
        if (prev.loginDays[todayKey]) return prev;
        return sanitizeQuestState({
          ...prev,
          loginDays: { ...prev.loginDays, [todayKey]: true },
          updatedAt: Date.now(),
        });
      });
    };
    markTodayLogin();
    const id = window.setInterval(markTodayLogin, 60000);
    window.addEventListener('focus', markTodayLogin);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', markTodayLogin);
    };
  }, []);

  // Listen to social quest activities (like / share / comment) from anywhere in the app
  useEffect(() => {
    const onSocialQuestActivity = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          action?: QuestSocialAction;
          amount?: number;
          meta?: QuestActivityMeta;
        }>
      ).detail;
      const action = detail?.action;
      if (action !== 'like' && action !== 'share' && action !== 'comment') return;
      const amount = Math.max(1, Math.floor(Number(detail?.amount) || 1));
      const meta = detail?.meta;
      const todayKey = getTodayDateKey();
      setQuestState((prev) => {
        if (action === 'like') {
          const prevVal = Number(prev.dailyLikes?.[todayKey] || 0);
          return sanitizeQuestState({
            ...prev,
            dailyLikes: { ...(prev.dailyLikes || {}), [todayKey]: prevVal + amount },
            updatedAt: Date.now(),
          });
        }
        if (action === 'share') {
          const prevVal = Number(prev.dailyShares?.[todayKey] || 0);
          const nextShareSurah = prev.dailyShareSurah ? { ...prev.dailyShareSurah } : {};
          const nextShareAyat = prev.dailyShareAyat ? { ...prev.dailyShareAyat } : {};
          const nextShareById = prev.dailyShareById ? { ...prev.dailyShareById } : {};

          const surahNo = Number(meta?.surahNo);
          const ayatNo = Number(meta?.ayatNo);
          if (Number.isFinite(surahNo) && surahNo >= 1 && surahNo <= 114) {
            const sKey = String(Math.floor(surahNo));
            const dayMap = { ...(nextShareSurah[todayKey] || {}) };
            dayMap[sKey] = Number(dayMap[sKey] || 0) + amount;
            nextShareSurah[todayKey] = dayMap;

            if (Number.isFinite(ayatNo) && ayatNo >= 1 && ayatNo <= 300) {
              const aKey = `${sKey}:${Math.floor(ayatNo)}`;
              const aDayMap = { ...(nextShareAyat[todayKey] || {}) };
              aDayMap[aKey] = Number(aDayMap[aKey] || 0) + amount;
              nextShareAyat[todayKey] = aDayMap;
            }
          }

          const itemId = typeof meta?.itemId === 'string' ? meta.itemId.trim().slice(0, 120) : '';
          if (itemId) {
            const idDayMap = { ...(nextShareById[todayKey] || {}) };
            idDayMap[itemId] = Number(idDayMap[itemId] || 0) + amount;
            nextShareById[todayKey] = idDayMap;
          }

          return sanitizeQuestState({
            ...prev,
            dailyShares: { ...(prev.dailyShares || {}), [todayKey]: prevVal + amount },
            dailyShareSurah: nextShareSurah,
            dailyShareAyat: nextShareAyat,
            dailyShareById: nextShareById,
            updatedAt: Date.now(),
          });
        }
        const prevVal = Number(prev.dailyComments?.[todayKey] || 0);
        return sanitizeQuestState({
          ...prev,
          dailyComments: { ...(prev.dailyComments || {}), [todayKey]: prevVal + amount },
          updatedAt: Date.now(),
        });
      });
    };
    window.addEventListener(QUEST_ACTIVITY_EVENT, onSocialQuestActivity);
    return () => window.removeEventListener(QUEST_ACTIVITY_EVENT, onSocialQuestActivity);
  }, []);

  const recordMurottalQuestTick = useCallback(
    (
      deltaSec: number,
      meta?: { kind?: 'surah' | 'ruqyah'; surahNo?: number; ayatNo?: number }
    ) => {
      if (deltaSec <= 0) return;
      const today = getTodayDateKey();
      if (meta?.kind === 'ruqyah') {
        setQuestState((prev) => {
          const prevRuqyah = Number(prev.dailyRuqyahSec?.[today] || 0);
          return sanitizeQuestState({
            ...prev,
            dailyRuqyahSec: {
              ...(prev.dailyRuqyahSec || {}),
              [today]: prevRuqyah + deltaSec,
            },
            updatedAt: Date.now(),
          });
        });
      } else if (meta?.kind === 'surah' && meta.surahNo && meta.surahNo >= 1) {
        const sKey = String(Math.floor(meta.surahNo));
        const aKey =
          meta.ayatNo && meta.ayatNo >= 1 ? `${sKey}:${Math.floor(meta.ayatNo)}` : '';
        setQuestState((prev) => {
          const daySurah = { ...(prev.dailySurahSec?.[today] || {}) };
          daySurah[sKey] = Number(daySurah[sKey] || 0) + deltaSec;
          const nextAyatMap = { ...(prev.dailyAyatSec || {}) };
          if (aKey) {
            const dayAyat = { ...(nextAyatMap[today] || {}) };
            dayAyat[aKey] = Number(dayAyat[aKey] || 0) + deltaSec;
            nextAyatMap[today] = dayAyat;
          }
          return sanitizeQuestState({
            ...prev,
            dailySurahSec: {
              ...(prev.dailySurahSec || {}),
              [today]: daySurah,
            },
            dailyAyatSec: nextAyatMap,
            updatedAt: Date.now(),
          });
        });
      }
    },
    []
  );

  const handleAyatVerified = useCallback((surahNo: number, ayatNo: number) => {
    const sNo = Math.floor(Number(surahNo));
    const aNo = Math.floor(Number(ayatNo));
    const maxAyat = getSurahAyatCount(sNo);
    if (!Number.isFinite(sNo) || sNo < 1 || sNo > 114 || maxAyat <= 0 || !Number.isFinite(aNo) || aNo < 1 || aNo > maxAyat) {
      return;
    }
    const today = getTodayDateKey();
    const sKey = String(sNo);
    setQuestState((prev) => {
      const dayMap = { ...(prev.dailySurahVerifiedAyat?.[today] || {}) };
      const existing = Array.isArray(dayMap[sKey]) ? dayMap[sKey] : [];
      if (existing.includes(aNo)) return prev;
      const nextList = [...existing, aNo].sort((a, b) => a - b);
      dayMap[sKey] = nextList;
      if (existing.length < maxAyat && nextList.length >= maxAyat) {
        const sName =
          surahListRef.current.find((s) => s.nomor === sNo)?.namaLatin || `Surah ${sNo}`;
        window.setTimeout(() => {
          showToastRef.current(
            `Alhamdulillah! QS. ${sName} (${maxAyat} ayat) terverifikasi penuh untuk Quest`
          );
        }, 0);
      }
      return sanitizeQuestState({
        ...prev,
        dailySurahVerifiedAyat: {
          ...(prev.dailySurahVerifiedAyat || {}),
          [today]: dayMap,
        },
        updatedAt: Date.now(),
      });
    });
  }, [showToastRef]);

  const handleCheatDetected = useCallback((reason: 'seek' | 'speed' | 'muted', _surahNo?: number) => {
    const today = getTodayDateKey();
    setQuestState((prev) => {
      const cur = prev.dailyCheatFlags?.[today] || {
        seeks: 0,
        speedHacks: 0,
        mutedBlocks: 0,
      };
      const nextEntry = {
        seeks: cur.seeks + (reason === 'seek' ? 1 : 0),
        speedHacks: cur.speedHacks + (reason === 'speed' ? 1 : 0),
        mutedBlocks: cur.mutedBlocks + (reason === 'muted' ? 1 : 0),
        lastReason: reason,
        lastAt: Date.now(),
      };
      return sanitizeQuestState({
        ...prev,
        dailyCheatFlags: {
          ...(prev.dailyCheatFlags || {}),
          [today]: nextEntry,
        },
        updatedAt: Date.now(),
      });
    });
  }, []);

  return {
    questState,
    setQuestState,
    questDayKey,
    recordMurottalQuestTick,
    handleAyatVerified,
    handleCheatDetected,
  };
}
