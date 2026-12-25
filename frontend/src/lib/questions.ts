"use client";

import { useLocale } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { type ApiError, api, load } from "./api";
import { EMOJI } from "./marks";
import { usePref } from "./prefs";
import type { Mark, Question, Questions } from "./types";

/** Found at once, found on the second try, or missed. The same signs as in the route game. */
export function questionMark({ answer, tries }: Question): Mark | null {
  if (!answer) return null;
  if (!answer.right) return "detour";
  return tries.length ? "close" : "on_track";
}

export const questionMarks = ({ questions }: Questions) =>
  questions.map((q) => EMOJI[questionMark(q) ?? "off_land"]).join("");

/** What the right button said: a city, or an old name. */
export const solution = ({ answer, choices }: Question) =>
  choices.find((c) => c.id === answer?.city)?.name ?? answer?.name;

/**
 * Today's questions, for the player's age. `wanted` is false where they aren't shown. Then, and
 * until the player has said how old they are, nothing is asked for.
 */
export function useQuestions(wanted = true) {
  const lang = useLocale();
  const ages = usePref("ages");
  const url = `/questions?lang=${lang}&ages=${ages}`;
  const [questions, setQuestions] = useState<Questions | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [turn, setTurn] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `turn` asks for the next day
  useEffect(() => {
    if (!wanted || !ages) return;
    setError("");
    return load(url, setQuestions, setError);
  }, [url, wanted, ages, turn]);

  const answer = useCallback(
    async (question: string, city: string) => {
      setBusy(true);
      setError("");
      try {
        const body = { day: questions?.day, question, city };
        setQuestions(await api<Questions>(url, body));
      } catch (e) {
        setError((e as ApiError).code);
      } finally {
        setBusy(false);
      }
    },
    [url, questions?.day],
  );
  return { ages, questions, error, busy, answer, reopen: () => setTurn((n) => n + 1) };
}
