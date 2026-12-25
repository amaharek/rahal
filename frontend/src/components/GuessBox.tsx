"use client";

import { useLocale, useTranslations } from "next-intl";
import { type KeyboardEvent, useId, useMemo, useRef, useState } from "react";
import { buildIndex, search } from "@/lib/search";
import type { Place } from "@/lib/types";

type Props = {
  places: Map<string, Place> | null;
  busy?: boolean;
  /** Places already used, shown as such in the list. */
  used?: Set<string>;
  onPick: (place: Place) => Promise<boolean> | boolean | undefined;
  onUnknown: () => void;
  onType?: () => void;
  onFocus?: () => void;
  label?: string;
};

/** The search box. Works by typing, by keyboard and by touch, in either language (R-08). */
export function GuessBox(props: Props) {
  const { places, busy, used, onPick, onUnknown, onType, onFocus, label } = props;
  const t = useTranslations("game");
  const locale = useLocale();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const index = useMemo(() => buildIndex([...(places?.values() ?? [])]), [places]);
  const found = useMemo(() => (open ? search(index, text) : []), [index, text, open]);

  const pick = async (place: Place | undefined) => {
    if (busy) return;
    if (!place) {
      if (text.trim()) onUnknown();
      return;
    }
    setOpen(false);
    input.current?.focus();
    if ((await onPick(place)) !== false) setText("");
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && found.length) {
      e.preventDefault();
      setActive((active + step + found.length) % found.length);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <form
      className="relative flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        pick(found[active] ?? search(index, text)[0]);
      }}
    >
      <input
        ref={input}
        role="combobox"
        aria-label={label ?? t("placeholder")}
        aria-expanded={found.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={found[active] ? `${listId}-${found[active].id}` : undefined}
        className="field text-lg"
        placeholder={label ?? t("placeholder")}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        // An empty box follows the page, so its hint starts on the right side.
        dir={text ? "auto" : undefined}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
          setOpen(true);
          onType?.();
        }}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        onBlur={() => setOpen(false)}
      />
      <button type="submit" className="btn-main" disabled={busy || !places}>
        {t("guess")}
      </button>
      <div
        id={listId}
        role="listbox"
        aria-label={t("suggestions")}
        hidden={!found.length}
        // Above the box on a phone, because the keyboard is right below it. The best match is nearest.
        className="absolute inset-x-0 z-30 flex max-h-60 overflow-y-auto rounded-lg border border-line bg-card shadow-lg max-lg:bottom-full max-lg:mb-1 max-lg:flex-col-reverse lg:top-full lg:mt-1 lg:flex-col"
      >
        {found.map((place, i) => (
          // biome-ignore lint/a11y/useFocusableInteractive: the input keeps focus and points here
          <div
            key={place.id}
            id={`${listId}-${place.id}`}
            role="option"
            aria-selected={i === active}
            className="flex items-baseline justify-between gap-3 px-3 py-2.5 aria-selected:bg-tint"
            // Before the input loses focus, which would close the list first.
            onPointerDown={(e) => {
              e.preventDefault();
              pick(place);
            }}
          >
            <span className={used?.has(place.id) ? "text-soft line-through" : "font-semibold"}>
              {place.name}
            </span>
            {locale !== "en" && (
              <bdi lang="en" className="text-sm text-soft">
                {place.en}
              </bdi>
            )}
          </div>
        ))}
      </div>
    </form>
  );
}
