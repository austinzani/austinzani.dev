import type { LoaderFunctionArgs } from "@remix-run/node";
import { redirect } from "@remix-run/node";
import { fantasyPaths } from "~/utils/fantasy/paths";

export const loader = ({ request }: LoaderFunctionArgs) =>
  redirect(`${fantasyPaths.league()}${new URL(request.url).search}`);
