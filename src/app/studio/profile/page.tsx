import Link from "next/link";
import { ActionForm, Submit } from "@/components/forms";
import { ImageUpload } from "@/components/image-upload";
import { updateSocials } from "@/app/actions/producer";
import { requireProducer } from "@/lib/auth";
import { publicUrl } from "@/lib/utils";

export const metadata = { title: "Profile" };

export default async function ProfilePage() {
  const { user, producer } = await requireProducer();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="h-display text-3xl sm:text-4xl">Store profile</h1>
        <Link href={`/p/${producer.slug}`} className="link text-sm">View public page →</Link>
      </div>
      <div className="card grid gap-6 p-6 sm:grid-cols-2">
        <ImageUpload userId={user.id} field="avatar_path" label="Profile picture" current={publicUrl(producer.avatar_path)} />
        <ImageUpload userId={user.id} field="banner_path" label="Banner (wide image)" current={publicUrl(producer.banner_path)} wide />
      </div>
      <ActionForm action={updateSocials} className="card space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field name="stage_name" label="Producer name" value={producer.stage_name} required />
          <Field name="city" label="City" value={producer.city} />
        </div>
        <div>
          <label className="label" htmlFor="bio">Bio</label>
          <textarea id="bio" name="bio" rows={4} maxLength={1000} defaultValue={producer.bio ?? ""} className="input" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field name="instagram" label="Instagram" value={producer.instagram} placeholder="@yourname" />
          <Field name="youtube" label="YouTube link" value={producer.youtube} placeholder="https://youtube.com/@…" />
          <Field name="soundcloud" label="SoundCloud link" value={producer.soundcloud} placeholder="https://soundcloud.com/…" />
        </div>
        <Submit>Save profile</Submit>
      </ActionForm>
    </div>
  );
}

function Field({ name, label, value, ...rest }: { name: string; label: string; value: string | null } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} defaultValue={value ?? ""} className="input" {...rest} />
    </div>
  );
}
