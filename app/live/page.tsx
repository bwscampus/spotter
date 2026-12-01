import { OpenGameRedirect } from "@/components/game/OpenGameRedirect";

/** The live screen moved to /games/[id]/live (build phase 2). This address forwards to it. */
export default function OldLivePage() {
  return <OpenGameRedirect />;
}
