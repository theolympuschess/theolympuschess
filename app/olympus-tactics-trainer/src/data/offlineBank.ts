import rawOffline from './offlinePuzzles.json';
import { RawPuzzle } from '../types/chess';

export const OFFLINE_PUZZLES: RawPuzzle[] = (rawOffline as Array<Omit<RawPuzzle, 'source'>>).map(
  (p) => ({
    ...p,
    source: 'offline' as const,
  })
);
