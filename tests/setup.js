import '@testing-library/jest-dom/vitest'
import { vi } from 'vitest'

// Los récords y el ranking de la consola nunca salen a la red en las pruebas; cada una simula lo que necesite.
vi.mock('../src/features/arcade/leaderboardApi.js', async (original) => ({
  ...(await original()),
  fetchMyScores: vi.fn(async () => null),
  fetchLeaderboard: vi.fn(async () => null),
  submitScore: vi.fn(async () => null),
}))
