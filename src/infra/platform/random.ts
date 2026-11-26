import { getRandomBytes } from 'expo-crypto';

import type { RandomBytes } from '../security/crypto';

export const secureRandomBytes: RandomBytes = (length) => getRandomBytes(length);
