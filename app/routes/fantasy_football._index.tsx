import type { LoaderFunctionArgs } from "@remix-run/node";
import { getPreview } from "~/og/index.server";
import { previewMeta } from "~/og/meta";
import { AllTimeArchiveContent } from "~/routes/fantasy_football.all_time";

export const loader = async ({ request }: LoaderFunctionArgs) => ({
  preview: await getPreview(request, "league"),
});

export const meta = previewMeta();

export default function Football() {
  return (
    <div className="flex w-full justify-center">
      <AllTimeArchiveContent />
    </div>
  );
}
