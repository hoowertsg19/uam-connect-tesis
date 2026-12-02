import { CompanyIdentityReview } from "@/components/admin/company-identity-review";
import { ManagementList } from "@/components/admin/management-list";
export default function Page() {
  return <ManagementList kind="companies" related={<CompanyIdentityReview />} />;
}
