import { publicUrl } from "@/lib/utils";

export function Avatar({ path, name, className = "" }: { path: string | null; name: string; className?: string }) {
  const url = publicUrl(path);
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className={`rounded-full object-cover ${className}`} />;
  }
  return (
    <div className={`grid place-items-center rounded-full bg-saffron/90 font-bold text-ink ${className}`}>
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}
