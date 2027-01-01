import { Suspense } from "react";
import { BottomBar } from "@/components/ds/Chrome";
import { FRONT_PATH, HOME_PATH } from "@/lib/nav";
import { getViewer } from "@/lib/server/auth";

async function BarForViewer() {
  const viewer = await getViewer();
  return <BottomBar nameHref={viewer.user ? HOME_PATH : FRONT_PATH} />;
}

/**
 * The bottom bar on a page anyone can open: the name goes to Home when signed
 * in, and to the front page for a visitor, who only met the sign-in page there
 * before (Jed, Dec 30). The session is request data, so it's read inside Suspense.
 */
export function SessionBottomBar() {
  return (
    <Suspense fallback={<BottomBar nameHref={FRONT_PATH} />}>
      <BarForViewer />
    </Suspense>
  );
}
