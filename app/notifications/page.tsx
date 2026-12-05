import { NotificationCenter } from "@/app/components/notification-center";

export default function NotificationsPage() {
  return (
    <main className="notifications-page">
      <div className="page-shell">
        <NotificationCenter />
      </div>
    </main>
  );
}
