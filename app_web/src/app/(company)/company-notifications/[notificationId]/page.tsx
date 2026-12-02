import type { Metadata } from "next";
import { CompanyNotificationDetail } from "@/features/company/notification-detail";

export const metadata: Metadata = { title: "Detalle de notificación empresarial" };

export default async function CompanyNotificationRoute({ params }: {
  params: Promise<{ notificationId: string }>;
}) {
  const { notificationId } = await params;
  return <CompanyNotificationDetail key={notificationId} id={notificationId} />;
}
