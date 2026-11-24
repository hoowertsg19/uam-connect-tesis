import { CaseDetail } from "@/components/admin/case-detail";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ list?: string | string[] }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  return (
    <CaseDetail
      key={id}
      kind="companies"
      id={id}
      listQuery={typeof query.list === "string" ? query.list : ""}
    />
  );
}
