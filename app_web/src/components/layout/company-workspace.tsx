import type { ReactNode, Ref } from "react";
import { Bell, BriefcaseBusiness, Building2, ChartNoAxesColumn, GraduationCap, Images, Settings, Users } from "lucide-react";

const sectionIcons = {
  vacancies: BriefcaseBusiness,
  applicants: Users,
  notifications: Bell,
  profile: Building2,
  gallery: Images,
  reports: ChartNoAxesColumn,
  settings: Settings,
  internships: GraduationCap,
};

export type CompanySection = keyof typeof sectionIcons;

export function CompanyPageHeader({ title, description, actions, headingRef, section, pending }: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
  section?: CompanySection;
  pending?: boolean;
}) {
  const Icon = section ? sectionIcons[section] : null;

  return (
    <header className="company-page-heading" data-company-section={section}>
      <div className="company-page-heading__body">
        {Icon && <span className="company-page-heading__icon"><Icon aria-hidden="true" /></span>}
        <div className="company-page-heading__copy">
          {pending ? <p className="company-page-title">{title}</p> :
            <h1 className="company-page-title" ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h1>}
          {description && <p className="company-page-description">{description}</p>}
        </div>
      </div>
      {actions && <div className="company-page-actions">{actions}</div>}
    </header>
  );
}

export function CompanyContentLoading({ title }: { title: string }) {
  return (
    <div role="status" className="company-content-loading">
      <span className="company-content-loading__label">{title}</span>
    </div>
  );
}

// En una ruta protegida el destino del enlace puede aparecer después de la verificación o de la consulta.
export function focusCompanyFragment(element: HTMLElement | null) {
  if (!element || window.location.hash !== `#${element.id}`) return;

  const frame = requestAnimationFrame(() => {
    if (window.location.hash !== `#${element.id}`) return;
    element.focus({ preventScroll: true });
    element.scrollIntoView({ block: "start" });
  });
  return () => cancelAnimationFrame(frame);
}

export function CompanyMetricStrip({ label, metrics }: {
  label: string;
  metrics: { label: string; value: number }[];
}) {
  return (
    <dl className="company-metric-strip" aria-label={label}>
      {metrics.map((metric) => (
        <div key={metric.label}>
          <dt>{metric.label}</dt>
          <dd>{metric.value}</dd>
        </div>
      ))}
    </dl>
  );
}
