import { requireProducer } from "@/lib/auth";
import { KitUploadForm } from "./kit-form";

export const metadata = { title: "Upload a sound kit" };

export default async function NewKitPage() {
  const { user } = await requireProducer();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="h-display text-3xl sm:text-4xl">Upload a sound kit</h1>
      <p className="text-sm text-muted">Your kit goes live as soon as the upload finishes.</p>
      <KitUploadForm userId={user.id} />
    </div>
  );
}
