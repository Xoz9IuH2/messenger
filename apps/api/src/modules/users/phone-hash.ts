import { createHash } from 'node:crypto';
import { contactHashInput } from '@messenger/shared';

/**
 * Хэш телефона для хранения и поиска контактов.
 *
 * Формула зафиксирована в shared (`contactHashInput`): клиент считает
 * sha256 от той же строки и присылает hex. Открытый номер сюда не попадает
 * и в логи не пишется.
 */
export function hashPhone(phone: string): string {
  return createHash('sha256').update(contactHashInput(phone), 'utf8').digest('hex');
}
