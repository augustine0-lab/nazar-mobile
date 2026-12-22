import Link from "next/link";
import { Shell } from "@/components/Shell";
import { VoiceAsk } from "@/components/inclusion/VoiceAsk";
import { getDb } from "@/db";
import { can } from "@/lib/access";
import { myStudent } from "@/lib/me";
import { requireUser } from "@/lib/session";
import * as Inc from "@/lib/inclusion-services";
import { getT } from "@/lib/i18n/server";

/** «Подпись ребёнка»: the plan is about the child, so the child answers it too. */
export default async function StudentPlan() {
  const user = await requireUser("STUDENT");
  const { t, L } = await getT();
  const db = getDb();
  const me = await myStudent(db, user);
  const allowed = await can(db, user, "VOICE_PLAN", me.id);
  const plan = allowed ? await Inc.planToVoice(db, me.id) : null;
  const voice = plan ? (await Inc.voicesOf(db, user, me.id)).get(plan.id) : undefined;
  return (
    <Shell current="/student">
      <div className="child stack">
        <Link href="/student" className="small">← {t("nav.myDay")}</Link>
        <h1>{t("voice.title")}</h1>
        {plan ? (
          <>
            <p className="muted">{t("voice.lead")}</p>
            <VoiceAsk
              key={plan.id}
              studentId={me.id}
              planId={plan.id}
              goals={plan.goals.map((g) => ({ id: g.id, text: L(g.childText), promise: g.promise && L(g.promise) }))}
              initial={voice?.asks ?? []}
            />
          </>
        ) : (
          <section className="card"><p>{t("voice.noPlan")}</p></section>
        )}
      </div>
    </Shell>
  );
}
