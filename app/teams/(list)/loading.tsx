import { Delayed } from "@/components/ds/Delayed";
import { TableSkeleton } from "@/components/ds/Skeleton";
import { PageToolbar } from "@/components/ds/Toolbar";
import { AppPage } from "@/components/layout/Page";

/** While the teams list loads (design: T-List-Loading): the table's header and grey rows, only after 300 ms. */
export default function TeamsLoading() {
  return (
    <AppPage active="teams" toolbar={<PageToolbar title="Teams" />}>
      <div className="px-[clamp(16px,2.4vw,32px)] pt-6 pb-8">
        <Delayed>
          <TableSkeleton columns={["TEAM", "SPORT", "PLAYERS", "LAST UPDATED", "USED IN", "NEEDS A LOOK"]} />
        </Delayed>
      </div>
    </AppPage>
  );
}
