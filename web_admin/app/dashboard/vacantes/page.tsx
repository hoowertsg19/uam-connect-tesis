import { ManagementList } from "@/components/admin/management-list";
import { InternshipManagementLink } from "@/components/admin/internship-management-link";
export default function Page() {
  return <ManagementList kind="jobs" actions={<InternshipManagementLink />} />;
}
