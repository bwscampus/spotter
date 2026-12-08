import type pg from "pg";

export function zonedInstant(date: string, time: string, timeZone: string): Date;
export function seedPractice(
  client: pg.ClientBase,
  ownerId: string,
  data: unknown,
  options?: { timeZone?: string },
): Promise<{ teams: Record<string, string>; gameId: string }>;
