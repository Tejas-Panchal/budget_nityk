import { useEffect, useRef, useState } from "react";
import { formatMonthLabel } from "../lib/dates";

type MonthPickerProps = {
  month: string;
  locale: string;
  onChange: (month: string) => void;
};

const MONTH_INDEXES = Array.from({ length: 12 }, (_, index) => index);

export default function MonthPicker({
  month,
  locale,
  onChange,
}: MonthPickerProps) {
  const [open, setOpen] = useState(false);
  const [year, monthNumber] = month.split("-").map(Number);
  const [viewYear, setViewYear] = useState(year);
  const wrapper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) setViewYear(year);
  }, [open, year]);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const monthName = (index: number) =>
    new Intl.DateTimeFormat(locale, { month: "short" }).format(
      new Date(2020, index, 1),
    );

  function pick(index: number) {
    onChange(`${viewYear}-${String(index + 1).padStart(2, "0")}`);
    setOpen(false);
  }

  return (
    <div className="month-picker" ref={wrapper}>
      <button
        type="button"
        className="month-picker-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {formatMonthLabel(month, locale)}
      </button>

      {open && (
        <div
          className="month-picker-popover"
          role="dialog"
          aria-label="Choose month"
        >
          <div className="month-picker-header">
            <button
              type="button"
              onClick={() => setViewYear(viewYear - 1)}
              aria-label="Previous year"
            >
              ‹
            </button>
            <span>{viewYear}</span>
            <button
              type="button"
              onClick={() => setViewYear(viewYear + 1)}
              aria-label="Next year"
            >
              ›
            </button>
          </div>

          <div className="month-picker-grid">
            {MONTH_INDEXES.map((index) => {
              const selected = viewYear === year && index === monthNumber - 1;

              return (
                <button
                  key={index}
                  type="button"
                  className={selected ? "is-selected" : undefined}
                  aria-pressed={selected}
                  onClick={() => pick(index)}
                >
                  {monthName(index)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
