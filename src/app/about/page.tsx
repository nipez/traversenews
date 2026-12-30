import { DeskRail } from "@/components/DeskRail";
import { PublicShell } from "@/components/PublicShell";
import {
  publicMetaDescriptions,
  publicPageMeta,
  publicTitleSegments,
} from "@/lib/page-meta";
import { getPageCopySnapshot } from "@/lib/public-snapshots";
import { SafeEssayBody, SafeInlineCopy } from "@/lib/safe-copy";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return publicPageMeta(publicTitleSegments().about, {
    description: publicMetaDescriptions().about,
    canonicalPath: "/about",
  });
}

export default async function AboutPage() {
  const { copy } = await getPageCopySnapshot();

  return (
    <PublicShell active="/about" header="compact">
      <div className="about-layout">
        <article className="about-essay">
          <h1 className="about-hed">{copy.about_title}</h1>
          <p className="about-dek">
            <SafeInlineCopy text={copy.about_dek} />
          </p>

          <div className="about-body">
            <SafeEssayBody body={copy.about_body} />
          </div>
        </article>

        <DeskRail active="/about" />
      </div>
    </PublicShell>
  );
}
