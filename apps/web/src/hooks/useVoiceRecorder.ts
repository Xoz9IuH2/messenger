import { useCallback, useEffect, useRef, useState } from 'react';
import { Limits } from '@messenger/shared';

interface Options {
  /** Вызывается после остановки записи, если её не отменили. */
  onRecorded: (file: File, durationMs: number) => void;
  onError: (message: string) => void;
}

/** Предпочтительные форматы записи: от самых совместимых к запасным. */
const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
];

const MIME_EXTENSION: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
};

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const type of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // Некоторые браузеры кидают на isTypeSupported — пробуем следующий.
    }
  }
  return '';
}

/**
 * Запись голосового через MediaRecorder. По остановке отдаёт готовый File
 * с длительностью; при отмене или размонтировании ничего не отправляет.
 */
export function useVoiceRecorder({ onRecorded, onError }: Options) {
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const cancelledRef = useRef(false);
  const onRecordedRef = useRef(onRecorded);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onRecordedRef.current = onRecorded;
    onErrorRef.current = onError;
  });

  const cleanup = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
    setRecording(false);
  }, []);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        cleanup();
        setElapsedMs(0);
      }
    }
  }, [cleanup]);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    stop();
  }, [stop]);

  const start = useCallback(async () => {
    if (recorderRef.current) return;
    if (
      typeof MediaRecorder === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      onErrorRef.current('Запись голоса не поддерживается этим браузером');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onErrorRef.current('Нет доступа к микрофону');
      return;
    }

    try {
      const mimeType = pickMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      cancelledRef.current = false;
      startedAtRef.current = Date.now();

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const elapsed = Date.now() - startedAtRef.current;
        const chunks = chunksRef.current;
        const type = recorder.mimeType || mimeType || 'audio/webm';
        const wasCancelled = cancelledRef.current;
        cleanup();
        setElapsedMs(0);
        if (wasCancelled) return;

        const blob = new Blob(chunks, { type });
        if (blob.size === 0) {
          onErrorRef.current('Запись получилась пустой. Попробуйте ещё раз');
          return;
        }
        const baseType = type.split(';')[0]?.trim() || 'audio/webm';
        const extension = MIME_EXTENSION[baseType] ?? 'webm';
        const file = new File([blob], `voice-${Date.now()}.${extension}`, {
          type: baseType,
        });
        onRecordedRef.current(
          file,
          Math.max(1, Math.min(elapsed, Limits.voiceMaxDurationMs)),
        );
      };

      recorder.onerror = () => {
        cleanup();
        setElapsedMs(0);
        onErrorRef.current('Ошибка записи голоса');
      };

      recorder.start(250);
      setRecording(true);
      setElapsedMs(0);

      timerRef.current = window.setInterval(() => {
        const current = Date.now() - startedAtRef.current;
        setElapsedMs(current);
        if (current >= Limits.voiceMaxDurationMs) {
          stop();
        }
      }, 200);
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      cleanup();
      onErrorRef.current('Не удалось начать запись голоса');
    }
  }, [cleanup, stop]);

  // Размонтирование (ушли из чата / закрыли приложение) не должно оставлять
  // включённый микрофон и таймер.
  useEffect(
    () => () => {
      cancelledRef.current = true;
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Игнорируем: компонент уже размонтирован.
        }
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    },
    [],
  );

  return { recording, elapsedMs, start, stop, cancel };
}
