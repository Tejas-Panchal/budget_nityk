import { useEffect, useLayoutEffect, useRef, useState } from "react";

type DatePickerProps = {
  value: string;
  locale: string;
  onChange: (date: string) => void;
};

type PickerMode = "days" | "months" | "years";

const MONTH_INDEXES = Array.from({ length: 12 }, (_, index) => index);
const YEAR_INDEXES = Array.from({ length: 10 }, (_, index) => index);

function pad(number: number) {
  return String(number).padStart(2, "0");
}

function toIsoDate(year: number, monthIndex: number, day: number) {
  return `${year}-${pad(monthIndex + 1)}-${pad(day)}`;
}

function todayIso() {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

export default function DatePicker({
  value,
  locale,
  onChange,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<PickerMode>("days");
  const [viewYear, setViewYear] = useState(Number(value.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(Number(value.slice(5, 7)) - 1);
  const [coords, setCoords] = useState({ top: 0, left: 0 });

  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);

  const [valueYear, valueMonth, valueDay] = value.split("-").map(Number);

  const format = (options: Intl.DateTimeFormatOptions, date: Date) =>
    new Intl.DateTimeFormat(locale, options).format(date);

  const displayValue = format(
    { day: "numeric", month: "short", year: "numeric" },
    new Date(valueYear, valueMonth - 1, valueDay),
  );

  const monthName = (index: number, style: "long" | "short") =>
    format({ month: style }, new Date(2020, index, 1));

  const weekdayNames = Array.from({ length: 7 }, (_, index) =>
    format(
      { weekday: "narrow" },
      new Date(2021, 7, 1 + index), // 1 Aug 2021 is a Sunday
    ),
  );

  const today = todayIso();
  const decadeStart = Math.floor(viewYear / 10) * 10;

  function openPicker() {
    if (!open) {
      setViewYear(valueYear);
      setViewMonth(valueMonth - 1);
      setMode("days");
    }

    setOpen((current) => !current);
  }

  function shift(delta: -1 | 1) {
    if (mode === "days") {
      const next = new Date(viewYear, viewMonth + delta, 1);
      setViewYear(next.getFullYear());
      setViewMonth(next.getMonth());
    } else if (mode === "months") {
      setViewYear(viewYear + delta);
    } else {
      setViewYear(viewYear + delta * 10);
    }
  }

  function pickDate(date: string) {
    onChange(date);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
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
        if (mode === "days") {
          const next = new Date(viewYear, viewMonth + direction, 1);
          setViewYear(next.getFullYear());
          setViewMonth(next.getMonth());
        } else if (mode === "months") {
          setViewYear(viewYear + direction);
        } else {
          setViewYear(viewYear + direction * 10);
        }
        accumulated = 0;
      }
    }

    element.addEventListener("wheel", onWheel, { passive: false });

    return () => element.removeEventListener("wheel", onWheel);
  }, [open, mode, viewYear, viewMonth]);

  useLayoutEffect(() => {
    if (!open) return;

    function place() {
      const triggerElement = trigger.current;
      const popoverElement = popover.current;
      if (!triggerElement || !popoverElement) return;

      const triggerRect = triggerElement.getBoundingClientRect();
      const popoverRect = popoverElement.getBoundingClientRect();
      const margin = 8;

      let top = triggerRect.bottom + 6;
      if (top + popoverRect.height > window.innerHeight - margin) {
        top = Math.max(margin, triggerRect.top - popoverRect.height - 6);
      }

      let left = triggerRect.left;
      if (left + popoverRect.width > window.innerWidth - margin) {
        left = window.innerWidth - popoverRect.width - margin;
      }
      left = Math.max(margin, left);

      setCoords({ top, left });
    }

    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);

    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, mode, viewYear, viewMonth]);

  const dayCells: { date: string; day: number; outside: boolean }[] = [];
  if (open && mode === "days") {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

    for (let index = 0; index < totalCells; index++) {
      const date = new Date(viewYear, viewMonth, 1 - firstWeekday + index);
      dayCells.push({
        date: toIsoDate(date.getFullYear(), date.getMonth(), date.getDate()),
        day: date.getDate(),
        outside: date.getMonth() !== viewMonth,
      });
    }
  }

  const shiftLabel =
    mode === "days"
      ? ["Previous month", "Next month"]
      : mode === "months"
        ? ["Previous year", "Next year"]
        : ["Previous decade", "Next decade"];

  return (
    <div className="date-picker" ref={wrapper}>
      <button
        ref={trigger}
        type="button"
        className="date-picker-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Date: ${displayValue}`}
        onClick={openPicker}
      >
        {displayValue}
      </button>

      {open && (
        <div
          ref={popover}
          className="date-picker-popover"
          role="dialog"
          aria-label="Choose date"
          style={{ top: coords.top, left: coords.left }}
        >
          <div className="date-picker-header">
            <button
              type="button"
              onClick={() => shift(-1)}
              aria-label={shiftLabel[0]}
            >
              ‹
            </button>

            <div className="date-picker-title">
              {mode === "days" && (
                <>
                  <button
                    type="button"
                    onClick={() => setMode("months")}
                    aria-label="Choose month"
                  >
                    {monthName(viewMonth, "long")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("years")}
                    aria-label="Choose year"
                  >
                    {viewYear}
                  </button>
                </>
              )}
              {mode === "months" && (
                <button
                  type="button"
                  onClick={() => setMode("years")}
                  aria-label="Choose year"
                >
                  {viewYear}
                </button>
              )}
              {mode === "years" && (
                <span>
                  {decadeStart} – {decadeStart + 9}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => shift(1)}
              aria-label={shiftLabel[1]}
            >
              ›
            </button>
          </div>

          {mode === "days" && (
            <>
              <div className="date-picker-weekdays" aria-hidden="true">
                {weekdayNames.map((name, index) => (
                  <span key={index}>{name}</span>
                ))}
              </div>

              <div className="date-picker-days">
                {dayCells.map((cell) => {
                  const classes = [
                    cell.outside ? "is-outside" : "",
                    cell.date === value ? "is-selected" : "",
                    cell.date === today ? "is-today" : "",
                  ]
                    .filter(Boolean)
                    .join(" ");

                  return (
                    <button
                      key={cell.date}
                      type="button"
                      className={classes || undefined}
                      aria-pressed={cell.date === value}
                      onClick={() => pickDate(cell.date)}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>

              <div className="date-picker-footer">
                <button type="button" onClick={() => pickDate(today)}>
                  Today
                </button>
              </div>
            </>
          )}

          {mode === "months" && (
            <div className="date-picker-grid">
              {MONTH_INDEXES.map((index) => {
                const selected =
                  viewYear === valueYear && index === valueMonth - 1;

                return (
                  <button
                    key={index}
                    type="button"
                    className={selected ? "is-selected" : undefined}
                    aria-pressed={selected}
                    onClick={() => {
                      setViewMonth(index);
                      setMode("days");
                    }}
                  >
                    {monthName(index, "short")}
                  </button>
                );
              })}
            </div>
          )}

          {mode === "years" && (
            <div className="date-picker-grid date-picker-years">
              {YEAR_INDEXES.map((index) => {
                const year = decadeStart + index;
                const selected = year === valueYear;

                return (
                  <button
                    key={year}
                    type="button"
                    className={selected ? "is-selected" : undefined}
                    aria-pressed={selected}
                    onClick={() => {
                      setViewYear(year);
                      setMode("months");
                    }}
                  >
                    {year}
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
