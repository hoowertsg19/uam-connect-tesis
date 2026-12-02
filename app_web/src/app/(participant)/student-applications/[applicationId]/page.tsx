import { ParticipantApplications } from "@/features/participant/applications-page";

export default async function ApplicationDetailPage({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = await params;
  return <ParticipantApplications id={applicationId} />;
}
