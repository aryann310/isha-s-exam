import Link from "next/link";
import { MessagePage } from "@/components/site/message-page";

export default function NotFound() {
  return (
    <MessagePage
      title="No page here"
      actions={
        <Link href="/exams" className="btn btn-paper btn-lg">
          Back to exams
        </Link>
      }
    >
      <p>This paper or page does not exist, or it has been removed.</p>
    </MessagePage>
  );
}
