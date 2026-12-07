import type { Metadata } from "next";
import { Admin, type AdminData } from "@/components/admin/Admin";
import { EVENT_NAMES } from "@/lib/analytics/events";

export const metadata: Metadata = { title: "Sample Admin page: StatCast styleguide" };

// /admin with made-up numbers and made-up announcers (Claude's call, Dec 6).
const MONTH = [412, 96, 31, 58, 41, 39, 37, 33, 30, 12, 26, 19, 44, 21, 9, 22, 18, 7, 19, 15, 6, 8, 5, 3, 4, 1];
const SAMPLE: AdminData = {
  env: "production",
  northStar: { week: 3, month: 4, allTime: 4 },
  funnel: EVENT_NAMES.map((name, i) => ({ name, month: MONTH[i], week: Math.round(MONTH[i] * 0.4) })),
  spend: [
    { route: "deepgram_token", calls: 14, failed: 0, costUsd: 0 },
    { route: "upload", calls: 9, failed: 1, costUsd: 0.62 },
  ],
  feedback: [
    {
      id: "1",
      email: "dana.reyes@example.com",
      question: "hard",
      answer: "Finding the backup point guard when they subbed in fast.",
      at: "2026-12-11T04:10:00Z",
    },
    { id: "2", email: "marcus.lee@example.com", question: "upload", answer: "A photo of the program, the roster is on page 2.", at: "2026-12-10T22:30:00Z" },
  ],
  accounts: [
    {
      id: "a",
      email: "dana.reyes@example.com",
      name: "Dana Reyes",
      signedUp: "2026-12-07T15:00:00Z",
      heard: "announcer",
      teams: 4,
      games: 3,
      fullGames: 2,
      lastGame: "2026-12-11T01:00:00Z",
      partnerGames: 0,
      freeForever: true,
      admin: false,
    },
    {
      id: "b",
      email: "marcus.lee@example.com",
      name: "Marcus Lee",
      signedUp: "2026-12-08T18:20:00Z",
      heard: "search",
      teams: 2,
      games: 1,
      fullGames: 1,
      lastGame: "2026-12-10T01:00:00Z",
      partnerGames: 1,
      freeForever: true,
      admin: false,
    },
    {
      id: "c",
      email: "pat.okafor@example.com",
      name: null,
      signedUp: "2026-12-10T12:00:00Z",
      heard: null,
      teams: 0,
      games: 0,
      fullGames: 0,
      lastGame: null,
      partnerGames: 0,
      freeForever: false,
      admin: false,
    },
  ],
};

export default function SampleAdminPage() {
  return <Admin data={SAMPLE} />;
}
