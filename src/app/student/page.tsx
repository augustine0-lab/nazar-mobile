import { I } from "@/components/ui/Icon";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { StarRow } from "@/components/Stars";
import { HomeworkForm } from "@/components/HomeworkForm";
import { MoodPicker } from "@/components/MoodPicker";
import { PetCard } from "@/components/PetCard";
import { ScheduleList } from "@/components/ScheduleList";
import { SpeakButton } from "@/components/SpeakButton";
import * as F from "@/lib/feature-services";
import * as M from "@/lib/more-services";
import { BagList } from "@/components/BagList";
import { SavingGoal } from "@/components/SavingGoal";
import { getDb } from "@/db";
import { hasActiveConsent } from "@/lib/access";
import { myStudent } from "@/lib/me";
import { requireUser } from "@/lib/session";
import * as S from "@/lib/services";
import * as D from "@/lib/domain";
import { getT } from "@/lib/i18n/server";
import * as X from "@/lib/flex-services";
import { StartDice } from "@/components/flex/StartDice";
import { DealBadge } from "@/components/flex/Deals";
import { NowCard, type NowData } from "@/components/inclusion/NowCard";
import * as Inc from "@/lib/inclusion-services";
import { SCHEDULE_EMOJI } from "@/lib/icons";
import { demoEnabled } from "@/lib/demo-mode";

/** «Один экран, одно дело»: the first screen shows one thing for now, everything else waits behind «Ещё». */
export default async function StudentHome({ searchParams }: { searchParams: Promise<{ now?: string; more?: string }> }) {
  const user = await requireUser("STUDENT");
  const { lang, t, L } = await getT();
  const db = getDb();
  const me = await myStudent(db, user);
  if (!(await hasActiveConsent(db, me.id))) {
    return (
      <Shell current="/student">
        <section className="card child"><h1>{t("st.hello", { name: me.displayName.split(" ")[0] })}</h1><p>{t("st.soon")}</p></section>
      </Shell>
    );
  }
  const day = S.workDay();
  const [st, rewards, hw, plan, sched, moods, pet, bag, goal] = await Promise.all([
    S.stars(db, me.id, day),
    S.rewardsOf(db, me.id),
    S.homeworkOf(db, me.id, S.today()),
    S.planFor(db, me.id, day),
    F.scheduleForDay(db, me.id, S.today()),
    F.moodsOf(db, me.id, S.today()),
    F.petOf(db, me.id),
    M.bagFor(db, me.id, S.today()),
    M.savingGoal(db, me.id),
  ]);
  const deals = await X.dealsFor(db, hw.map((h) => h.id));
  const dealOf = (id: string) => deals.filter((d) => d.homeworkId === id).at(-1);
  const { now: askedPart, more } = await searchParams;
  const hour = S.nowLocal().hour;
  const demo = demoEnabled();
  // In show mode the part of the day can be picked, so the whole day fits into a demonstration.
  const part = demo && D.isDayPart(askedPart) ? askedPart : D.dayPart(hour);
  const evening = hour >= D.BAG_EVENING_HOUR;
  const bagCard = bag.items.length > 0 && (
    <section className="card">
      <h2><I name="bag" /> {t("bag.title")}</h2>
      <BagList items={bag.items.map((i) => ({ id: i.id, title: i.title, icon: i.icon }))} doneIds={[...bag.doneIds]} interactive />
    </section>
  );
  const moodSlot = part === "morning" ? "MORNING" : "AFTER_SCHOOL";
  const moodNow = moods.find((m) => m.date === S.today() && m.slot === moodSlot)?.mood ?? null;
  const affordable = rewards.filter((r) => r.cost <= st.balance).at(-1);
  const next = rewards.find((r) => r.cost > st.balance);
  const lessonGoals = plan?.goals ?? [];
  const asked = await Inc.planToVoice(db, me.id);
  // Only a new plan asks by itself; the child can answer about the current one from «Мои цели» at any time.
  const newPlan = asked?.status === "PENDING" && !(await Inc.voicesOf(db, user, me.id)).has(asked.id);

  const tasks = D.startOptions(hw);
  const task = tasks[0];
  const morning = sched.items.filter((i) => Number(i.time.slice(0, 2)) < D.NOON && !sched.doneIds.has(i.id));
  const unpacked = bag.items.filter((i) => !bag.doneIds.has(i.id));
  const kind = D.nowKind(part, { plan: newPlan, mood: moodNow === null, schedule: morning.length > 0, homework: Boolean(task), bag: unpacked.length > 0 });
  const now: NowData = {
    mood: { studentId: me.id, slot: moodSlot, initial: moodNow },
    schedule: morning[0] ? { id: morning[0].id, icon: SCHEDULE_EMOJI[morning[0].icon], title: L(morning[0].title), time: morning[0].time, left: morning.length } : null,
    bag: unpacked[0] ? { id: unpacked[0].id, icon: unpacked[0].icon, title: L(unpacked[0].title), left: unpacked.length } : null,
    homework: task ? { id: task.homeworkId, subject: L(task.subject), step: L(task.step), stepNo: task.stepNo, steps: hw.find((h) => h.id === task.homeworkId)!.steps.length } : null,
  };

  return (
    <Shell current="/student">
      <div className="child stack">
        <h1>{t("st.hello", { name: me.displayName.split(" ")[0] })}</h1>

        {demo && (
          <nav className="chips now-parts" aria-label={t("now.parts")}>
            {D.DAY_PARTS.map((p) => <Link key={p} className="chip" href={`/student?now=${p}`} aria-current={p === part ? "page" : undefined}>{t(`now.${p}`)}</Link>)}
          </nav>
        )}

        <NowCard key={part} kind={kind} data={now} />

        <details className="now-more" open={more === "1"}>
          <summary className="btn">{t("now.more")}</summary>
          <div className="stack">
            {evening && bagCard}

            <section className="card">
              <span className="eyebrow">{day === S.today() ? t("st.starsToday") : t("st.starsDay", { date: D.formatDate(day, lang) })}</span>
              <StarRow lit={st.earnedToday} total={Math.max(10, st.earnedToday)} />
              <div className="goalcard">
                {t("st.total")} <b className="num">{st.balance}</b>.{" "}
                {affordable ? <>{t("st.canAfford", { title: L(affordable.title) })} <Link href="/student/rewards">{t("st.ask")}</Link></> : next ? <>{t("st.untilNext", { title: L(next.title), n: next.cost - st.balance })}</> : null}
              </div>
            </section>

            {goal && <SavingGoal goal={goal} />}

            {(
              <section className="card">
                <h2>{t("sch.title")}</h2>
                <ScheduleList
                  items={sched.items.map((i) => ({ id: i.id, time: i.time, title: i.title, icon: i.icon }))}
                  doneIds={[...sched.doneIds]}
                  interactive
                />
              </section>
            )}

            {kind !== "mood" && (
              <section className="card">
                <h2>{t("mood.title")}</h2>
                <MoodPicker key={moodSlot} studentId={me.id} slot={moodSlot} initial={moodNow} />
              </section>
            )}

            {lessonGoals.length > 0 && (
              <section className="card">
                <div className="row between">
                  <h2>{t("st.myGoals")}</h2>
                  <SpeakButton text={lessonGoals.map((g) => L(g.childText)).join(". ")} />
                </div>
                <ul className="stack" style={{ margin: 0, paddingLeft: 20 }}>
                  {lessonGoals.map((g) => <li key={g.id}>{L(g.childText)}</li>)}
                </ul>
                <Link href="/student/plan">{t("voice.link")}</Link>
              </section>
            )}

            <section className="card">
              <h2>{t("st.homework")}</h2>
              <div className="list">
                {hw.map((h) => {
                  const done = h.steps.filter((s) => s.doneAt).length;
                  return (
                    <Link key={h.id} href={`/student/homework/${h.id}`} className="list-link">
                      <span><b>{L(h.subject)}</b> · {L(h.title)} <DealBadge deal={dealOf(h.id)} /></span>
                      <span className={`pill ${done === h.steps.length ? "good" : ""}`}>{done === h.steps.length ? t("st.done") : t("st.progress", { done, n: h.steps.length })}</span>
                    </Link>
                  );
                })}
                {!hw.length && <p className="muted">{t("st.noHw")}</p>}
              </div>
              <StartDice options={tasks.map((o) => ({ ...o, subject: L(o.subject), title: L(o.title), step: L(o.step) }))} />
              <details>
                <summary className="muted small">{t("st.addSelf")}</summary>
                <div style={{ marginTop: 12 }}><HomeworkForm studentId={me.id} defaultDue={D.nextSchoolDay(S.today())} /></div>
              </details>
            </section>

            {!evening && bagCard}

            <Link href="/student/recap" className="card list-link recap-card">
              <span><I name="recap" /> <b>{t("rc.card")}</b></span>
              <span className="muted small">{t("rc.cardLead")}</span>
            </Link>

            <Link href="/student/calm" className="card list-link">
              <span><I name="wind" /> <b>{t("bl.pageTitle")}</b></span>
              <span className="muted small">{t("bl.card")}</span>
            </Link>

            <Link href="/room" className="card list-link">
              <span><I name="room" /> <b>{t("room.title")}</b></span>
              <span className="muted small">{t("room.st.card")}</span>
            </Link>

            <Link href="/student/read" className="card list-link">
              <span><I name="read" /> <b>{t("read.title")}</b></span>
              <span className="muted small">{t("read.studentLead")}</span>
            </Link>

            <Link href="/student/stories" className="card list-link">
              <span><I name="stories" /> <b>{t("story.title")}</b></span>
              <span className="muted small">{t("story.lead")}</span>
            </Link>

            <PetCard studentId={me.id} info={pet} />
          </div>
        </details>
      </div>
    </Shell>
  );
}
