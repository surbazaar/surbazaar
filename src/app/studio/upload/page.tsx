import { TrackOnMount } from "@/components/track-on-mount";
import { requireProducer } from "@/lib/auth";
import { UploadForm } from "./upload-form";

export const metadata = { title: "Upload a beat" };

export default async function UploadPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { user } = await requireProducer();
  const { welcome } = await searchParams;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {welcome && <TrackOnMount event="producer_signup" once={`producer:${user.id}`} />}
      <h1 className="h-display text-3xl sm:text-4xl">Upload a beat</h1>
      <p className="text-sm text-muted">Your beat goes live as soon as the upload finishes. Uploads that break the content rules are taken down.</p>
      <UploadForm userId={user.id} />
    </div>
  );
}
