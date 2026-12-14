import { DeskChrome } from "@/components/desk/DeskChrome";
import { SchoolClosingsEditor } from "@/components/desk/SchoolClosingsEditor";
import { getAppData } from "@/lib/data/store";
import { getClosingDistricts } from "@/lib/school-closings";

export const dynamic = "force-dynamic";

export default async function DeskSchoolsPage() {
  const data = await getAppData();
  const districts = getClosingDistricts();

  return (
    <DeskChrome
      active="schools"
      lastPullAt={data.last_pull_at}
      pulledItemCount={data.stories.filter((s) => !s.is_original).length}
    >
      <div className="mx-auto max-w-4xl px-4 py-6 md:px-6">
        <h1 className="font-serif text-3xl text-ink">School closings</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Post today’s closings and delays for /schools. No public TV feed is
          reliable enough to scrape from the Worker — desk entry is the source
          of truth. Never invent a closing.
        </p>
        <div className="mt-8">
          <SchoolClosingsEditor
            districts={districts}
            initial={data.school_closings ?? null}
          />
        </div>
      </div>
    </DeskChrome>
  );
}
