import { shortWeekday, type Tally } from "@/lib/domain";
import { getT } from "@/lib/i18n/server";

/** How many times a day something worked out, not a percentage of what was expected. */
export async function WeekStrip({ days, today }: { days: { date: string; tally: Tally; success: boolean }[]; today: string }) {
  const { lang, t } = await getT();
  return (
    <div className="week">
      {days.map((d) => {
        return (
          <div key={d.date} className={`cell ${d.success ? "success" : ""} ${d.date === today ? "today" : ""}`}>
            {shortWeekday(d.date, lang)}
            <b>{d.tally.ratio === null ? "—" : d.tally.yes}</b>
            <span className="small">{d.success ? t("week.goalDay") : " "}</span>
          </div>
        );
      })}
    </div>
  );
}
