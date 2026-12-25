"use client";

import { useLocale } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { type ApiError, api, load } from "./api";
import { EMOJI } from "./marks";
import type { Mark, Question, Questions } from "./types";

/** Found at once, found on the second try, or missed. The same signs as in the route game. */
export function questionMark({ answer, tries }: Question): Mark | null {
  if (!answer) return null;
  if (!answer.right) return "detour";
  return tries.length ? "close" : "on_track";
}

export const questionMarks = ({ questions }: Questions) =>
  questions.map((q) => EMOJI[questionMark(q) ?? "off_land"]).join("");

/** Today's questions. `wanted` is false where they aren't shown, so nothing is asked for. */
export function useQuestions(wanted = true) {
  const lang = useLocale();
  const [questions, setQuestions] = useState<Questions | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [turn, setTurn] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `turn` asks for the next day
  useEffect(() => {
    if (!wanted) return;
    setError("");
    return load(`/questions?lang=${lang}`, setQuestions, setError);
  }, [lang, wanted, turn]);

  const answer = useCallback(
    async (question: string, city: string) => {
      setBusy(true);
      setError("");
      try {
        const body = { day: questions?.day, question, city };
        setQuestions(await api<Questions>(`/questions?lang=${lang}`, body));
      } catch (e) {
        setError((e as ApiError).code);
      } finally {
        setBusy(false);
      }
    },
    [lang, questions?.day],
  );
  return { questions, error, busy, answer, reopen: () => setTurn((n) => n + 1) };
}
