"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Fragment, useMemo, useState } from "react";
import { useOverviewSnapshot } from "@/lib/admin/overview-client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AdminOverviewPanel } from "@/components/profile/AdminOverviewPanel";
import { CoachPortalOverview } from "@/components/profile/dashboard/CoachPortalOverview";
import { FanPortalOverview } from "@/components/profile/dashboard/FanPortalOverview";
import { ProfileActivityFeed, ProfileCareerTimeline } from "@/components/profile/dashboard/ProfileCareerTimeline";
import { ProfileCommandCenter } from "@/components/profile/dashboard/ProfileCommandCenter";
import { ProfileCommandPalette, ProfileCommandPaletteHotkey } from "@/components/profile/dashboard/ProfileCommandPalette";
import { ProfileFighterHero, ProfileFighterMobileIntro } from "@/components/profile/dashboard/fighter/ProfileFighterHero";
import { ProfileFighterPrivateDashboard } from "@/components/profile/dashboard/fighter/ProfileFighterPrivateDashboard";
import { ProfileFighterPublicProfile } from "@/components/profile/dashboard/fighter/ProfileFighterPublicProfile";
import { ProfileInteractiveCredential } from "@/components/profile/dashboard/ProfileInteractiveCredential";
import { ProfileMissionHero } from "@/components/profile/dashboard/ProfileMissionHero";
import { ProfileMobileNav } from "@/components/profile/dashboard/ProfileMobileNav";
import { ProfileRoleWorkspace } from "@/components/profile/dashboard/ProfileRoleWorkspace";
import { MemberStatisticsRow } from "@/components/profile/MemberPortalPanels";
import type { ProfileSectionId } from "@/components/profile/ProfileSidebarNav";
import type { LicenseApplication } from "@/data/license-applications";
import type { MemberRecord } from "@/lib/profile/member-record";
import { resolveAthleteProfile } from "@/lib/profile/identity";
import type { ProfileIdentity } from "@/lib/profile/identity";
import type { UserProfile } from "@/lib/auth/types";
import { buildFighterProfileView } from "@/lib/profile/fighter-profile-view";
import {
  adminTabGroupStarts,
  adminWorkspaceTabs,
  canAccessWorkspaceTab,
  deriveMobileTabFromWorkspace,
  fighterWorkspaceTabs,
  mobileTabToWorkspace,
  workspaceTabs,
  type MobileTabId,
  type WorkspaceTabId,
} from "@/lib/profile/mission-control";
import { coachWorkspaceTabs, fanWorkspaceTabs } from "@/lib/profile/portal-experience";
import { getProfileRolePreviewLabel, type ProfileRoleKind } from "@/lib/profile/role-modules";

/**
 * Page title for workspace tabs. Phone only: on desktop the selected tab in
 * the tab bar already names the page, so the content starts right under it.
 */
function OpsBrandHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex items-center gap-3 lg:hidden">
      <Link
        aria-label="Juego Todo home"
        className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[0.9rem] border border-[#FF1010]/35 bg-black shadow-[0_0_20px_rgba(255,16,16,0.22)]"
        href="/"
      >
        <Image
          alt="Juego Todo official logo"
          className="h-full w-full object-contain"
          height={44}
          priority
          src="/juego-todo-logo.png"
          width={44}
        />
      </Link>
      <div className="min-w-0">
        <h1 className="font-display text-2xl uppercase leading-none tracking-wide text-white">{title}</h1>
        <p className="mt-1 truncate text-xs text-zinc-500">{subtitle}</p>
      </div>
    </div>
  );
}

export function ProfileDashboard({
  user,
  identity,
  memberRecord,
  licenseApplication,
  activeTab,
  onTabChange,
  onNavigateSection,
  deepSectionContent,
  settingsContent,
  documentsContent,
  achievementsContent,
  membershipAnalyticsContent,
  membershipContent,
  pageAccessContent,
  calendarContent,
  ticketsContent,
  ordersContent,
  shopContent,
  membersContent,
  licensesContent,
  latayanologyContent,
  shopAnalyticsContent,
  previewRoleKind = null,
  onExitViewAs,
  portraitImage,
  onPortraitUpload,
  onPortraitRemove,
  allowPortraitUpload = false,
}: {
  user: UserProfile;
  identity: ProfileIdentity;
  memberRecord: MemberRecord;
  licenseApplication: LicenseApplication | null;
  activeTab: WorkspaceTabId;
  onTabChange: (tab: WorkspaceTabId) => void;
  onNavigateSection: (section: ProfileSectionId) => void;
  deepSectionContent?: React.ReactNode;
  settingsContent?: React.ReactNode;
  documentsContent?: React.ReactNode;
  achievementsContent?: React.ReactNode;
  membershipAnalyticsContent?: React.ReactNode;
  shopAnalyticsContent?: React.ReactNode;
  membershipContent?: React.ReactNode;
  pageAccessContent?: React.ReactNode;
  calendarContent?: React.ReactNode;
  ticketsContent?: React.ReactNode;
  ordersContent?: React.ReactNode;
  shopContent?: React.ReactNode;
  membersContent?: React.ReactNode;
  licensesContent?: React.ReactNode;
  latayanologyContent?: React.ReactNode;
  previewRoleKind?: ProfileRoleKind | null;
  onExitViewAs?: () => void;
  portraitImage?: string;
  onPortraitUpload?: (dataUrl: string) => Promise<void> | void;
  onPortraitRemove?: () => Promise<void> | void;
  allowPortraitUpload?: boolean;
}) {
  const router = useRouter();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNavOverride, setMobileNavOverride] = useState<{
    tab: MobileTabId;
    forWorkspace: WorkspaceTabId;
  } | null>(null);
  const canAccessOpsTabs = memberRecord.canAccessOpsTabs;
  const portalExperience = memberRecord.portalExperience;
  const isFanPortal = !canAccessOpsTabs && portalExperience === "fan";
  const isCoachPortal = !canAccessOpsTabs && portalExperience === "coach";
  const isStandardMemberPortal = !canAccessOpsTabs && !isFanPortal && !isCoachPortal;
  const isFighterRole = memberRecord.roleModule.kind === "fighter";

  const derivedMobileTab = useMemo(
    () =>
      deriveMobileTabFromWorkspace(activeTab, {
        canAccessOpsTabs,
        isCoachPortal,
        isFighterPortal: isFighterRole,
      }),
    [activeTab, canAccessOpsTabs, isCoachPortal, isFighterRole],
  );
  const mobileTab =
    mobileNavOverride?.forWorkspace === activeTab ? mobileNavOverride.tab : derivedMobileTab;

  function handleMobileTab(tab: MobileTabId) {
    if (tab === "credential") {
      setMobileNavOverride({ tab, forWorkspace: activeTab });
      return;
    }
    if (canAccessOpsTabs) {
      if (tab === "career") {
        setMobileNavOverride({ tab, forWorkspace: "shop" });
        onTabChange("shop");
        return;
      }
      if (tab === "activity") {
        setMobileNavOverride({ tab, forWorkspace: "licenses" });
        onTabChange("licenses");
        return;
      }
    }
    if (isFanPortal) {
      // Fan mobile nav: Home · Calendar · Latayanology · Settings.
      if (tab === "career") {
        router.push("/calendar?from=profile");
        return;
      }
      if (tab === "activity") {
        router.push("/latayanology?from=profile");
        return;
      }
    }
    if (isCoachPortal && tab === "career") {
      setMobileNavOverride({ tab, forWorkspace: "documents" });
      onTabChange("documents");
      return;
    }
    if (isStandardMemberPortal && tab === "career") {
      setMobileNavOverride({ tab, forWorkspace: "activity" });
      onTabChange("activity");
      return;
    }
    const nextWorkspace = mobileTabToWorkspace(tab, portalExperience);
    setMobileNavOverride({ tab, forWorkspace: nextWorkspace });
    onTabChange(nextWorkspace);
  }

  function handleOpsMoreNavigate(tab: WorkspaceTabId) {
    onTabChange(tab);
  }

  function handleNavigateSection(section: ProfileSectionId) {
    onNavigateSection(section);
  }

  function handleAction(href?: string, section?: ProfileSectionId) {
    if (href) return;
    if (section) onNavigateSection(section);
  }

  // Fan accounts use the Licenses tab instead of the hero member-card system.
  const showCredentials = !canAccessOpsTabs && !isFanPortal;
  const credentialPinned = showCredentials && mobileTab === "credential";
  const isShopWorkspace = activeTab === "shop" || activeTab === "orders";
  const isTicketsWorkspace = activeTab === "tickets";
  const isMembersWorkspace = activeTab === "members";
  const isLicensesWorkspace = activeTab === "licenses";
  const isLatayanologyWorkspace = activeTab === "latayanology";
  const isSettingsWorkspace = activeTab === "settings";
  const isCalendarWorkspace = activeTab === "calendar";
  // Ops accounts: keep the profile strip on Overview only — other tabs are tool workspaces.
  const showOpsProfileHero = canAccessOpsTabs && activeTab === "overview";
  const athlete =
    identity.athlete ??
    (isFighterRole ? resolveAthleteProfile(user, ["fighter", ...identity.roles]) : undefined);
  const fighterView = useMemo(() => {
    if (!isFighterRole || !athlete) {
      return null;
    }

    return buildFighterProfileView({
      user,
      identity,
      athlete,
      memberRecord,
      licenseApplication,
      userPortrait: portraitImage,
    });
  }, [isFighterRole, athlete, user, identity, memberRecord, licenseApplication, portraitImage]);

  const credentialCard = showCredentials ? (
    <ProfileInteractiveCredential
      compact={Boolean(fighterView)}
      identity={identity}
      licenseApplication={licenseApplication}
      memberRecord={memberRecord}
      pinned={credentialPinned}
      user={user}
    />
  ) : null;

  const heroSideCard = credentialCard;

  const overviewSnapshot = useOverviewSnapshot(canAccessOpsTabs);
  const tabBadges: Partial<Record<WorkspaceTabId, number>> = overviewSnapshot
    ? {
        overview:
          overviewSnapshot.membershipPayments +
          overviewSnapshot.membershipReviews +
          overviewSnapshot.licenseReviews +
          overviewSnapshot.ordersToVerify +
          overviewSnapshot.ordersToShip +
          overviewSnapshot.newInquiries +
          overviewSnapshot.fighterClaims,
        licenses: overviewSnapshot.licenseReviews,
        latayanology: overviewSnapshot.fighterClaims,
        shop: overviewSnapshot.ordersToVerify + overviewSnapshot.ordersToShip,
      }
    : {};

  const tabs = canAccessOpsTabs
    ? adminWorkspaceTabs
    : fighterView
      ? showCredentials
        ? fighterWorkspaceTabs
        : fighterWorkspaceTabs.filter((tab) => tab.id !== "documents")
      : isFanPortal
        ? fanWorkspaceTabs
        : isCoachPortal
          ? coachWorkspaceTabs
          : workspaceTabs;

  function handleTabClick(tab: WorkspaceTabId) {
    if (!canAccessWorkspaceTab(tab, canAccessOpsTabs, portalExperience)) {
      return;
    }
    if (isFanPortal && tab === "calendar") {
      router.push("/calendar?from=profile");
      return;
    }
    if (isFanPortal && tab === "latayanology") {
      router.push("/latayanology?from=profile");
      return;
    }
    onTabChange(tab);
  }

  return (
    <>
      <div className="space-y-6 pb-28 lg:pb-10">
        <ProfileCommandPaletteHotkey onOpen={() => setPaletteOpen(true)} />

        {previewRoleKind ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="text-sm text-amber-100">
              <span className="font-black uppercase tracking-[0.12em]">Preview mode · </span>
              Viewing dashboard as {getProfileRolePreviewLabel(previewRoleKind)}.
            </p>
            {onExitViewAs ? (
              <button
                className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full border border-amber-400/30 bg-black/30 px-4 py-2 text-[0.62rem] font-black uppercase tracking-[0.16em] text-amber-100 transition hover:border-amber-300/50"
                onClick={onExitViewAs}
                type="button"
              >
                Exit Preview
              </button>
            ) : null}
          </div>
        ) : null}

        {credentialPinned && credentialCard ? (
          <div className="lg:hidden">{credentialCard}</div>
        ) : (
          <>
            {/* Phone: Settings gets its own screen. Desktop keeps the full workspace below. */}
            {mobileTab === "settings" ? (
              <div className="space-y-6 lg:hidden">
                <OpsBrandHeader subtitle="Your account and sign-in" title="Settings" />
                {settingsContent}
              </div>
            ) : null}
            <div className={mobileTab === "settings" ? "hidden space-y-6 lg:block" : "space-y-6"}>
            {isShopWorkspace ? (
              <OpsBrandHeader subtitle="Products, orders and promo codes" title="Shop" />
            ) : isTicketsWorkspace ? (
              <OpsBrandHeader subtitle="Ticket sales by event" title="Tickets" />
            ) : isMembersWorkspace && canAccessOpsTabs ? (
              <OpsBrandHeader subtitle="Everyone with an account" title="Users" />
            ) : isLicensesWorkspace && canAccessOpsTabs ? (
              <OpsBrandHeader subtitle="Applications and approvals" title="Licenses" />
            ) : isLatayanologyWorkspace && canAccessOpsTabs ? (
              <OpsBrandHeader subtitle="Fighters, fight records and claims" title="Latayanology" />
            ) : isCalendarWorkspace && canAccessOpsTabs ? (
              <OpsBrandHeader subtitle="Events and schedule" title="Calendar" />
            ) : isSettingsWorkspace ? (
              <OpsBrandHeader subtitle="Your account and sign-in" title="Settings" />
            ) : fighterView ? (
              <>
                <div className={`${mobileTab === "dashboard" ? "" : "hidden lg:block"}`}>
                  <div className="lg:hidden">
                    <ProfileFighterMobileIntro view={fighterView} />
                  </div>
                  <div className="hidden lg:block">
                    <ProfileFighterHero view={fighterView} />
                  </div>
                </div>
              </>
            ) : showOpsProfileHero ? (
              <ProfileMissionHero
                licenseApplication={licenseApplication}
                memberRecord={memberRecord}
                onPortraitUpload={onPortraitUpload}
                portraitImage={portraitImage}
                user={user}
              />
            ) : !canAccessOpsTabs ? (
              <div className={`grid gap-8 xl:grid-cols-12 xl:items-start ${mobileTab === "dashboard" ? "" : "hidden lg:grid"}`}>
                <div className={heroSideCard ? "xl:col-span-8" : "xl:col-span-12"}>
                  <ProfileMissionHero
                    licenseApplication={licenseApplication}
                    memberRecord={memberRecord}
                    onPortraitUpload={onPortraitUpload}
                    portraitImage={portraitImage}
                    user={user}
                  />
                </div>
                {heroSideCard ? <div className="hidden xl:col-span-4 xl:block">{heroSideCard}</div> : null}
              </div>
            ) : null}

            {deepSectionContent ? (
              <motion.div animate={{ opacity: 1, y: 0 }} initial={{ opacity: 0, y: 8 }}>
                {deepSectionContent}
              </motion.div>
            ) : (
              <>
                <div className="hidden lg:block">
                  <nav aria-label="Workspace tabs" className="flex items-center gap-1 border-b border-white/10 pb-3">
                    {tabs.map((tab, index) => (
                      <Fragment key={tab.id}>
                      {index > 0 && tabs === adminWorkspaceTabs && adminTabGroupStarts.includes(tab.id) ? (
                        <span aria-hidden className="mx-1.5 h-5 w-px bg-white/10" />
                      ) : null}
                      <button
                        aria-current={activeTab === tab.id ? "page" : undefined}
                        className={`inline-flex min-h-10 items-center rounded-full px-4 uppercase transition ${
                          activeTab === tab.id
                            ? "bg-[#FF1010] text-white shadow-[0_6px_18px_rgba(255,16,16,0.25)]"
                            : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
                        }`}
                        onClick={() => handleTabClick(tab.id)}
                        type="button"
                      >
                        <span className="text-[0.66rem] font-black tracking-[0.12em]">{tab.label}</span>
                        {tabBadges[tab.id] ? (
                          <span
                            aria-label={`${tabBadges[tab.id]} waiting`}
                            className={`ml-2 min-w-5 rounded-full px-1.5 py-0.5 text-center text-[0.6rem] font-black tabular-nums ${
                              activeTab === tab.id ? "bg-white/25 text-white" : "bg-[#FF1010] text-white"
                            }`}
                          >
                            {tabBadges[tab.id]! > 99 ? "99+" : tabBadges[tab.id]}
                          </span>
                        ) : null}
                      </button>
                      </Fragment>
                    ))}
                  </nav>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    initial={{ opacity: 0, y: 8 }}
                    key={activeTab}
                    transition={{ duration: 0.22 }}
                  >
                    {activeTab === "overview" ? (
                      fighterView ? (
                        <ProfileFighterPublicProfile view={fighterView} />
                      ) : (
                        <div className="space-y-10">
                          {canAccessOpsTabs ? (
                            <AdminOverviewPanel />
                          ) : isFanPortal ? (
                            <FanPortalOverview
                              licenseApplication={licenseApplication}
                              onOpenLicenses={() => onTabChange("documents")}
                            />
                          ) : isCoachPortal ? (
                            <CoachPortalOverview
                              licenseApplication={licenseApplication}
                              onOpenDocuments={() => onTabChange("documents")}
                              user={user}
                            />
                          ) : (
                            <ProfileCommandCenter memberRecord={memberRecord} onAction={handleAction} />
                          )}
                          {!isFanPortal && !canAccessOpsTabs ? <ProfileRoleWorkspace memberRecord={memberRecord} /> : null}
                        </div>
                      )
                    ) : null}

                    {activeTab === "camp" && fighterView ? (
                      <ProfileFighterPrivateDashboard
                        credentialSlot={credentialCard}
                        documentsSlot={showCredentials ? documentsContent : null}
                        memberRecord={memberRecord}
                        onAction={handleAction}
                        onNavigate={handleNavigateSection}
                        view={fighterView}
                      />
                    ) : null}

                    {activeTab === "activity" && !fighterView ? (
                      canAccessOpsTabs ? (
                        <div>{licensesContent ?? membershipContent}</div>
                      ) : (
                        <>
                          <div className="lg:hidden">
                            {mobileTab === "career" ? (
                              <ProfileCareerTimeline memberRecord={memberRecord} />
                            ) : (
                              <ProfileActivityFeed memberRecord={memberRecord} />
                            )}
                          </div>
                          <div className="hidden gap-10 lg:grid xl:grid-cols-2">
                            <ProfileCareerTimeline memberRecord={memberRecord} />
                            <ProfileActivityFeed memberRecord={memberRecord} />
                          </div>
                        </>
                      )
                    ) : null}

                    {activeTab === "documents" && documentsContent ? (
                      <div>{documentsContent}</div>
                    ) : null}

                    {activeTab === "analytics" && !fighterView && !canAccessOpsTabs ? (
                      <section className="space-y-5">
                        <div>
                          <p className="text-[0.62rem] font-black uppercase tracking-[0.28em] text-red-200">Analytics</p>
                          <h2 className="font-display mt-2 text-3xl uppercase text-white sm:text-4xl">Performance</h2>
                        </div>
                        <MemberStatisticsRow statistics={memberRecord.statistics} />
                      </section>
                    ) : null}

                    {activeTab === "membership-analytics" && canAccessOpsTabs ? (
                      <div>{membershipAnalyticsContent}</div>
                    ) : null}

                    {activeTab === "shop-analytics" && canAccessOpsTabs ? (
                      <div>{shopAnalyticsContent}</div>
                    ) : null}

                    {activeTab === "calendar" && canAccessOpsTabs ? (
                      <div>{calendarContent}</div>
                    ) : null}

                    {activeTab === "tickets" && canAccessOpsTabs ? <div>{ticketsContent}</div> : null}

                    {(activeTab === "shop" || activeTab === "orders") && canAccessOpsTabs ? (
                      <div>{shopContent ?? ordersContent}</div>
                    ) : null}

                    {activeTab === "members" && canAccessOpsTabs ? <div>{membersContent}</div> : null}

                    {activeTab === "licenses" && canAccessOpsTabs ? (
                      <div>{licensesContent ?? membershipContent}</div>
                    ) : null}

                    {activeTab === "latayanology" && canAccessOpsTabs ? (
                      <div>{latayanologyContent}</div>
                    ) : null}

                    {activeTab === "achievements" && !fighterView && !canAccessOpsTabs ? (
                      <div>{achievementsContent}</div>
                    ) : null}

                    {activeTab === "page-access" && canAccessOpsTabs ? (
                      <div>{pageAccessContent}</div>
                    ) : null}

                    {activeTab === "settings" ? (
                      <div className="hidden lg:block">{settingsContent}</div>
                    ) : null}
                  </motion.div>
                </AnimatePresence>
              </>
            )}
            </div>
          </>
        )}
      </div>

      <ProfileMobileNav
        active={mobileTab}
        activeWorkspace={activeTab}
        adminMode={canAccessOpsTabs}
        coachMode={isCoachPortal && !fighterView}
        fanMode={isFanPortal && !fighterView}
        fighterMode={Boolean(fighterView)}
        hideCredentials={!showCredentials}
        memberMode={isStandardMemberPortal && !fighterView}
        onChange={handleMobileTab}
        onWorkspaceNavigate={handleOpsMoreNavigate}
      />

      <ProfileCommandPalette
        isAdmin={canAccessOpsTabs}
        onClose={() => setPaletteOpen(false)}
        onNavigateSection={handleNavigateSection}
        onNavigateTab={onTabChange}
        open={paletteOpen}
        role={memberRecord.roleModule}
      />
    </>
  );
}
