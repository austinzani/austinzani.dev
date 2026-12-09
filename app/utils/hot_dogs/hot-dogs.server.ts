import { randomUUID } from "node:crypto";

import {
  requireFantasyMember,
  type FantasyMemberContext,
} from "~/utils/fantasy-auth.server";
import { createSupabaseServiceClient } from "~/utils/supabase.server";

import type { Meal } from "./meal-window";
import {
  buildSentenceView,
  type DogLogInput,
  type MissedMealInput,
  type SentenceView,
} from "./sentence-view";
import {
  buildOriginalPath,
  HOT_DOG_BUCKET,
  isOriginalPathForSentence,
} from "./upload-rules";

type SentenceRow = {
  id: number;
  season: number;
  manager_id: number;
  chestnut_number: number;
  started_at: string | null;
  completed_at: string | null;
  manager: { name: string } | { name: string }[] | null;
};

export type HotDogSentence = {
  id: number;
  season: number;
  managerId: number;
  gobblerName: string;
  chestnutNumber: number;
  startedAt: string | null;
  completedAt: string | null;
};

/** Who the requester is relative to the current Sentence. */
export type HotDogGate =
  | { kind: "none" }
  | { kind: "served"; sentence: HotDogSentence; view: SentenceView }
  | { kind: "not-yours"; sentence: HotDogSentence }
  | { kind: "gobbler"; sentence: HotDogSentence; view: SentenceView };

function toSentence(row: SentenceRow): HotDogSentence {
  const manager = Array.isArray(row.manager) ? row.manager[0] : row.manager;
  return {
    id: row.id,
    season: row.season,
    managerId: row.manager_id,
    gobblerName: manager?.name ?? "The Glizzy Gobbler",
    chestnutNumber: row.chestnut_number,
    startedAt: row.started_at,
    completedAt: row.completed_at,
  };
}

async function loadView(
  member: FantasyMemberContext,
  sentence: HotDogSentence
): Promise<SentenceView> {
  const [dogLogs, missedMeals] = await Promise.all([
    member.supabase
      .from("dog_log")
      .select("id, dog_count, submitted_at, meal, meal_date, status")
      .eq("sentence_id", sentence.id),
    member.supabase
      .from("missed_meal")
      .select("meal_date, meal")
      .eq("sentence_id", sentence.id),
  ]);

  if (dogLogs.error || missedMeals.error) {
    throw new Response("Unable to load the Sentence.", { status: 500 });
  }

  return buildSentenceView({
    sentence: {
      id: sentence.id,
      chestnut_number: sentence.chestnutNumber,
      started_at: sentence.startedAt,
      completed_at: sentence.completedAt,
    },
    dogLogs: dogLogs.data as DogLogInput[],
    missedMeals: missedMeals.data as MissedMealInput[],
    now: new Date(),
  });
}

/**
 * Resolves the signed-in league member (non-members follow the usual login
 * redirect) and where they stand with the current Sentence: the open one, or
 * failing that the most recent one.
 */
export async function loadHotDogGate(
  request: Request
): Promise<{ member: FantasyMemberContext; gate: HotDogGate }> {
  const member = await requireFantasyMember(request);
  const { data, error } = await member.supabase
    .from("hot_dog_sentence")
    .select(
      "id, season, manager_id, chestnut_number, started_at, completed_at, manager:manager(name)"
    )
    .order("season", { ascending: false });

  if (error) {
    throw new Response("Unable to load the Sentence.", {
      status: 500,
      headers: member.headers,
    });
  }

  const rows = (data ?? []) as SentenceRow[];
  const row = rows.find((candidate) => candidate.completed_at === null) ?? rows[0];

  if (!row) {
    return { member, gate: { kind: "none" } };
  }

  const sentence = toSentence(row);

  if (sentence.completedAt !== null) {
    return {
      member,
      gate: { kind: "served", sentence, view: await loadView(member, sentence) },
    };
  }

  if (member.membership.manager_id !== sentence.managerId) {
    return { member, gate: { kind: "not-yours", sentence } };
  }

  return {
    member,
    gate: { kind: "gobbler", sentence, view: await loadView(member, sentence) },
  };
}

/**
 * Issues a short-lived signed upload URL for a new raw upload in the open
 * Sentence's folder. Call only after the gate resolved to the Glizzy Gobbler.
 */
export async function createDogLogUpload(
  sentence: HotDogSentence,
  fileName: string
): Promise<{ path: string; token: string }> {
  const path = buildOriginalPath(sentence.id, randomUUID(), fileName);
  const { data, error } = await createSupabaseServiceClient()
    .storage.from(HOT_DOG_BUCKET)
    .createSignedUploadUrl(path);

  if (error || !data) {
    throw new Error(`Unable to create a signed upload URL: ${error?.message}`);
  }

  return { path: data.path, token: data.token };
}

export const UPLOADS_UNAVAILABLE =
  "Uploads aren't available right now. Tell the Commissioner.";

export type RecordDogLogResult =
  | { ok: true; meal: Meal | null; mealDate: string; dogCount: number }
  | { ok: false; error: string };

/**
 * Records a Dog Log for an upload that has finished. The object must exist
 * under the Sentence's folder; the insert runs as the user so RLS re-checks
 * the Glizzy Gobbler, and the trigger stamps the arrival time and window.
 */
export async function recordDogLog(
  member: FantasyMemberContext,
  sentence: HotDogSentence,
  path: string,
  dogCount: number
): Promise<RecordDogLogResult> {
  if (!isOriginalPathForSentence(path, sentence.id)) {
    return { ok: false, error: "That upload doesn't belong to this Sentence." };
  }

  const folder = path.slice(0, path.lastIndexOf("/"));
  const fileName = path.slice(path.lastIndexOf("/") + 1);
  let storage: ReturnType<typeof createSupabaseServiceClient>["storage"];
  try {
    storage = createSupabaseServiceClient().storage;
  } catch (error) {
    // Missing service-role env.
    console.error("Dog Log upload check failed", error);
    return { ok: false, error: UPLOADS_UNAVAILABLE };
  }
  const { data: objects, error: listError } = await storage
    .from(HOT_DOG_BUCKET)
    .list(folder, { search: fileName })
    .catch((error: unknown) => ({ data: null, error }));

  if (listError) {
    return { ok: false, error: "Couldn't confirm the upload. Try again." };
  }
  if (!objects?.some((object) => object.name === fileName)) {
    return { ok: false, error: "The video never reached storage. Try again." };
  }

  const { data, error } = await member.supabase
    .from("dog_log")
    .insert({ sentence_id: sentence.id, dog_count: dogCount, original_path: path })
    .select("meal, meal_date, dog_count")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "That video is already logged." };
    }
    return { ok: false, error: "Couldn't record the Dog Log. Try again." };
  }

  return {
    ok: true,
    meal: data.meal as Meal | null,
    mealDate: data.meal_date,
    dogCount: data.dog_count,
  };
}
