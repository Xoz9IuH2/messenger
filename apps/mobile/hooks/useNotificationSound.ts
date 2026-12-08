import { useEffect, useRef } from 'react';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

// Expo packager резолвит mp3 только через require — import здесь не работает.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const SOURCE = require('../assets/sounds/notification.mp3');

/**
 * Готовит плеер для звука уведомления.
 * Возвращает функцию play() — она перезапускает звук с начала.
 */
export function useNotificationSound() {
  const playerRef = useRef<AudioPlayer | null>(null);

  useEffect(() => {
    const player = createAudioPlayer(SOURCE);
    player.volume = 1.0;
    playerRef.current = player;

    return () => {
      player.release();
      playerRef.current = null;
    };
  }, []);

  const play = () => {
    const player = playerRef.current;
    if (!player) return;
    try {
      player.seekTo(0);
      player.play();
    } catch {
      // Игнорируем: на вебе иногда плеер ещё не готов
    }
  };

  return { play };
}