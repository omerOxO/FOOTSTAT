import { useState } from "react";
export function ProviderImage({
  src,
  name,
  className,
}: {
  src?: string;
  name: string;
  className?: string;
}) {
  const [failed, setFailed] = useState("");
  const local=mediaPath(src);
  return local && failed !== local ? (
    <img
      className={className}
      alt={name}
      width={48}
      height={48}
      style={{ aspectRatio: "1", objectFit: "contain" }}
      loading="lazy"
      src={local}
      onError={() => setFailed(local)}
    />
  ) : (
    <span className="crest" aria-label={name}>
      {name
        .split(/\s+/)
        .map((s) => s[0])
        .slice(0, 2)
        .join("")}
    </span>
  );
}
export {
  ProviderImage as TeamLogo,
  ProviderImage as LeagueLogo,
  ProviderImage as PlayerPhoto,
};

export function mediaPath(src?:string){return src?.startsWith("/media/")?src:src?"/api/media?src="+encodeURIComponent(src):""}
