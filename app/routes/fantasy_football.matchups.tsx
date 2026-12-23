import { redirect, type LoaderFunctionArgs } from "@remix-run/node";
import { fantasyPaths } from "~/utils/fantasy/paths";

/** The games page used to be here. Old links still point at it. */
export const loader = ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  const year = Number(search.get("year"));
  const week = Number(search.get("week")) || undefined;
  return redirect(year ? fantasyPaths.games(year, { week }) : fantasyPaths.league());
};
