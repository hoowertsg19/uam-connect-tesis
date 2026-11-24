import { ParticipantCase } from "@/components/admin/participant-case";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ParticipantCase key={id} id={id} />;
}
