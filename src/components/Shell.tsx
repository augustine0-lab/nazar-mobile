import Link from "next/link";
import { cookies } from "next/headers";
import { Flash } from "./Flash";
import { logoutAction } from "@/app/actions";
import { requireUser } from "@/lib/session";
import { LangSwitch } from "./LangSwitch";
import { A11yPanel } from "./A11yPanel";
import { NavScroll } from "./NavScroll";
import { InstallButton } from "./pwa/InstallApp";
import { NotifyWatcher } from "./BrowserNotify";
import { BottomNav } from "./mobile/BottomNav";
import { getDb } from "@/db";
import { BrandMark, Icon, initials } from "./ui/Icon";
import { totalUnreadChat, unreadNotifications } from "@/lib/feature-services";
import { getPrefs } from "@/lib/prefs-server";
import { getT } from "@/lib/i18n/server";
import { getRoleNav, isNavActive } from "@/lib/mobile-nav";
import { demoEnabled } from "@/lib/demo-mode";

export async function Shell({ current, children }: { current: string; children: React.ReactNode }) {
  const user = await requireUser();
  const { t, L } = await getT();
  const flash = (await cookies()).get("nazar_flash")?.value;
  const adult = user.role === "TEACHER" || user.role === "PARENT" || user.role === "PSYCHOLOGIST";
  const demoOn = demoEnabled();
  const navItems = getRoleNav(user.role);
  const db = getDb();
  const [unreadChat, unread, prefs] = await Promise.all([
    adult ? totalUnreadChat(db, user) : 0,
    adult ? unreadNotifications(db, user.id) : [],
    getPrefs(),
  ]);
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/" className="brand"><BrandMark /><span>Nazar</span></Link>
          <nav className="topnav" aria-label={t("nav.sections")}>
            {navItems.map((n) => (
              <Link key={n.href} href={n.href} aria-current={isNavActive(n.href, current) ? "page" : undefined}>
                <Icon name={n.icon} />
                {t(n.label)}
                {n.href === "/chat" && unreadChat > 0 && <span className="badge" aria-label={t("chat.unread", { n: unreadChat })}>{unreadChat}</span>}
              </Link>
            ))}
          </nav>
          <div className="who">
            {demoOn && (
              <Link
                href="/demo"
                className="btn quiet demo-switch-btn"
                aria-label={t("mobile.demoSwitch")}
                title={t("mobile.demoSwitch")}
              >
                <Icon name="roles" />
                <span className="lbl">{t("mobile.roles")}</span>
              </Link>
            )}
            {user.role === "STUDENT" ? (
              <span className="who-link who-static">
                <span className="avatar" aria-hidden="true">{initials(L(user.name))}</span>
                <span className="who-name">{L(user.name)}<small>{t(`role.${user.role}`)}</small></span>
              </span>
            ) : (
              <Link href="/account" className="who-link" aria-label={`${t("nav.account")}: ${L(user.name)}`}>
                <span className="avatar" aria-hidden="true">{initials(L(user.name))}</span>
                <span className="who-name">{L(user.name)}<small>{t(`role.${user.role}`)}</small></span>
              </Link>
            )}
            {adult && (
              <Link href="/notifications" className="bell" aria-label={unread.length ? t("ntf.bell", { n: unread.length }) : t("nav.notifications")}>
                <Icon name="bell" />
                {unread.length > 0 && <span className="badge">{unread.length}</span>}
              </Link>
            )}
            <InstallButton />
            <A11yPanel initial={prefs} />
            <LangSwitch />
            <form action={logoutAction}>
              <button className="btn quiet logout" type="submit" aria-label={t("nav.logout")} title={t("nav.logout")}>
                <Icon name="logout" />
                <span className="lbl">{t("nav.logout")}</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <NavScroll />
      <main className="page">{children}</main>
      <BottomNav role={user.role} current={current} unreadChat={unreadChat} demoOn={demoOn} adult={adult} />
      {adult && <NotifyWatcher />}
      <Flash value={flash ? decodeURIComponent(flash) : null} />
    </>
  );
}
