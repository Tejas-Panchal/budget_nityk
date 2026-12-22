import { useEffect, useRef, useState } from "react";
import { formatMonthLabel } from "../lib/dates";

type MonthPickerProps = {
  month: string;
  locale: string;
  onChange: (month: string) => void;
};

const MONTH_INDEXES = Array.from({ length: 12 }, (_, index) => index);
const YEAR_INDEXES = Array.from({ length: 10 }, (_, index) => index);

type PickerMode = "months" | "years";

export default function MonthPicker({
  month,
  locale,
  onChange,
}: MonthPickerProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<PickerMode>("months");
  const [year, monthNumber] = month.split("-").map(Number);
  const [viewYear, setViewYear] = useState(year);
  const wrapper = useRef<HTMLDivElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const decadeStart = Math.floor(viewYear / 10) * 10;

  function toggle() {
    if (!open) {
      setViewYear(year);
      setMode("months");
    }
    setOpen((value) => !value);
  }

  function shift(delta: -1 | 1) {
    if (mode === "years") setViewYear(viewYear + delta * 10);
    else setViewYear(viewYear + delta);
  }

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

  useEffect(() => {
    if (!open) return;

    const element = popover.current;
    if (!element) return;

    let accumulated = 0;

    function onWheel(event: WheelEvent) {
      const delta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;

      if (delta === 0) return;

      event.preventDefault();
      accumulated += delta;

      if (Math.abs(accumulated) >= 40) {
        const direction = accumulated > 0 ? 1 : -1;
        if (mode === "years") setViewYear(viewYear + direction * 10);
        else setViewYear(viewYear + direction);
        accumulated = 0;
      }
    }

    element.addEventListener("wheel", onWheel, { passive: false });

    return () => element.removeEventListener("wheel", onWheel);
  }, [open, mode, viewYear]);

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
        onClick={toggle}
      >
        {formatMonthLabel(month, locale)}
      </button>

      {open && (
        <div
          ref={popover}
          className="month-picker-popover"
          role="dialog"
          aria-label="Choose month"
        >
          <div className="month-picker-header">
            <button
              type="button"
              onClick={() => shift(-1)}
              aria-label={
                mode === "years" ? "Previous decade" : "Previous year"
              }
            >
              ‹
            </button>
            {mode === "months" ? (
              <button
                type="button"
                className="month-picker-year"
                onClick={() => setMode("years")}
                aria-label="Choose year"
              >
                {viewYear}
              </button>
            ) : (
              <span>
                {decadeStart} – {decadeStart + 9}
              </span>
            )}
            <button
              type="button"
              onClick={() => shift(1)}
              aria-label={mode === "years" ? "Next decade" : "Next year"}
            >
              ›
            </button>
          </div>

          {mode === "months" ? (
            <div className="month-picker-grid">
              {MONTH_INDEXES.map((index) => {
                const selected =
                  viewYear === year && index === monthNumber - 1;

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
          ) : (
            <div className="month-picker-grid is-years">
              {YEAR_INDEXES.map((index) => {
                const option = decadeStart + index;
                const selected = option === year;

                return (
                  <button
                    key={option}
                    type="button"
                    className={selected ? "is-selected" : undefined}
                    aria-pressed={selected}
                    onClick={() => {
                      setViewYear(option);
                      setMode("months");
                    }}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
