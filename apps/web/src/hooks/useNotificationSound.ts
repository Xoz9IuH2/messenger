import { useEffect, useRef } from 'react';

/**
 * Проигрывает звук уведомления.
 * Возвращает функцию play(), которая перезапускает звук с начала.
 */
export function useNotificationSound() {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio('/notification.mp3');
    audio.preload = 'auto';
    audio.volume = 0.7;
    audioRef.current = audio;

    return () => {
      audioRef.current = null;
    };
  }, []);

  const play = () => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.currentTime = 0;
      void audio.play().catch(() => {
        // Браузер блокирует автоплей до первого клика — игнорируем
      });
    } catch {
      // ignore
    }
  };

  return { play };
}