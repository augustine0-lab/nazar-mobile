import { Emoji } from "@/components/ui/Emoji";
import type { planVoices } from "@/db/schema";
import { formatStamp, VOICE_ASKS, VOICE_ICON } from "@/lib/domain";
import type { PlanWithGoals } from "@/lib/services";
import { getT } from "@/lib/i18n/server";

/** What the child said about this version of the plan, or a reminder that nobody has asked yet. */
export async function VoiceCard({ plan, voice, name }: { plan: PlanWithGoals; voice?: typeof planVoices.$inferSelect; name: string }) {
  const { lang, t, L } = await getT();
  if (!voice)
    return (
      <div className="voice none">
        <b>{t("voice.notAsked")}</b>
        <span className="small">{t("voice.notAskedHow", { name })}</span>
      </div>
    );
  const differs = plan.goals.some((g) => voice.answers[g.id] !== "FITS");
  return (
    <div className="voice">
      <div className="row between"><b>{t("voice.says", { name })}</b><span className="muted small">{formatStamp(voice.answeredAt, lang)}</span></div>
      <ul>
        {plan.goals.map((g) => {
          const a = voice.answers[g.id];
          return a && <li key={g.id}><Emoji e={VOICE_ICON[a]} /> <span>«{L(g.childText)}»: <b>{t(`voice.${a}`)}</b></span></li>;
        })}
      </ul>
      {voice.asks.length > 0 && (
        <>
          <b>{t("voice.asks")}</b>
          <ul>{VOICE_ASKS.filter((a) => voice.asks.includes(a.key)).map((a) => <li key={a.key}><Emoji e={a.icon} /> <span>{t(`voice.ask.${a.key}`)}</span></li>)}</ul>
        </>
      )}
      {differs && <p className="small">{t("voice.talk")}</p>}
    </div>
  );
}
