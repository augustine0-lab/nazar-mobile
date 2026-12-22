import Link from "next/link";
import { Shell } from "@/components/Shell";
import { CrashTest } from "@/components/inclusion/CrashTest";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import * as C from "@/lib/concept-services";
import * as Inc from "@/lib/inclusion-services";
import * as D from "@/lib/domain";
import { getT } from "@/lib/i18n/server";

/** «Краш-тест урока»: the plan is checked before the lesson, so that the lesson is fixed and not the child. */
export default async function CrashTestPage({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const user = await requireUser("TEACHER");
  const { t, L } = await getT();
  const db = getDb();
  const classes = await C.teacherClasses(db, user);
  const asked = (await searchParams).class;
  const cls = classes.find((c) => c.id === asked) ?? classes[0];
  const [board, portrait] = cls ? await Promise.all([C.boardOf(db, user, cls.id), Inc.portraitOf(db, user, cls.id)]) : [[], null];
  const stages = D.stagesFromBoard(board.map((s) => ({ ...s, text: L(s.text) })));

  return (
    <Shell current="/teacher/class">
      <div className="stack" style={{ gap: 2 }}>
        <Link href={`/teacher/class${cls ? `?class=${cls.id}` : ""}`} className="small">← {t("udl.title")}</Link>
        <h1>{t("crash.title")}{cls ? `: ${cls.name}` : ""}</h1>
      </div>
      {cls ? <CrashTest classId={cls.id} initial={stages} portrait={portrait?.status === "DONE" ? portrait.summary : null} /> : <p className="muted">{t("udl.noClass")}</p>}
    </Shell>
  );
}
