import type { ReactNode } from "react";
import { Bell, BriefcaseBusiness, Building2, CircleHelp, ClipboardList, GitCompareArrows, Settings, ShieldCheck, SlidersHorizontal, UserRound } from "lucide-react";

const icons = {
  jobs: BriefcaseBusiness,
  company: Building2,
  comparison: GitCompareArrows,
  applications: ClipboardList,
  profile: UserRound,
  notifications: Bell,
  settings: Settings,
  preferences: SlidersHorizontal,
  account: ShieldCheck,
  help: CircleHelp,
};

type ParticipantSection = keyof typeof icons;

export function ParticipantPageHeading({ section, title, description, actions, headingId, pending, emblem }: {
  section: ParticipantSection;
  title: string;
  description?: string;
  actions?: ReactNode;
  headingId?: string;
  pending?: boolean;
  emblem?: ReactNode;
}) {
  const Icon = icons[section];
  return (
    <header className="campus-page-heading" data-campus-heading-pending={pending || undefined}>
      <div className="campus-page-heading__body">
        <span className="campus-page-heading__icon">{emblem ?? <Icon aria-hidden="true" />}</span>
        <div className="campus-page-heading__copy">
          {pending ? <p className="campus-page-title">{title}</p> :
            <h1 className="campus-page-title" id={headingId} tabIndex={headingId ? -1 : undefined}>{title}</h1>}
          {description && <p className="campus-page-description">{description}</p>}
        </div>
      </div>
      {actions && <div className="campus-page-actions">{actions}</div>}
    </header>
  );
}

export function ParticipantContentLoading({ title }: { title: string }) {
  return (
    <div className="campus-content-loading" role="status" aria-label={title}>
      <span>{title}</span>
    </div>
  );
}

export function ParticipantRouteLoading({ section, title, message }: {
  section: ParticipantSection;
  title: string;
  message: string;
}) {
  return (
    <div className="campus-workspace">
      <ParticipantPageHeading section={section} title={title} pending />
      <ParticipantContentLoading title={message} />
    </div>
  );
}
