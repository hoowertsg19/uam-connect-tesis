import Image from "next/image";

/** Emblema institucional en la composición editorial de Campus Premium. */
export function CampusJaguar({ priority = false }: { priority?: boolean }) {
  return (
    <div className="campus-jaguar" aria-hidden="true">
      <Image
        src="/assets/participant/jaguar.webp"
        width={312}
        height={439}
        alt=""
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        unoptimized
      />
    </div>
  );
}
