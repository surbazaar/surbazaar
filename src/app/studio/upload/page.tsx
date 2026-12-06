import { requireProducer } from "@/lib/auth";
import { UploadForm } from "./upload-form";

export const metadata = { title: "Upload a beat" };

export default async function UploadPage() {
  const { user } = await requireProducer();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="h-display text-3xl sm:text-4xl">Upload a beat</h1>
      <p className="text-sm text-muted">Your beat goes live as soon as the upload finishes. Uploads that break the content rules are taken down.</p>
      <UploadForm userId={user.id} />
    </div>
  );
}
