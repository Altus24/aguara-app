import Image from "next/image";

export function PhonePreview() {
  return (
    <div className="relative mx-auto w-full">
      <div
        aria-hidden="true"
        className="absolute -inset-8 -z-10 rounded-[40%] bg-[radial-gradient(circle_at_center,rgba(243,112,33,0.16),transparent_68%)] sm:-inset-12"
      />
      <Image
        src="/landing/hero-chapitas-qr-v3.png"
        alt="Identificadores QR Aguará junto al perfil de emergencia de Max en el celular"
        width={683}
        height={466}
        priority
        sizes="(min-width: 1024px) 52vw, 90vw"
        unoptimized
        className="h-auto w-full drop-shadow-[0_22px_40px_rgba(26,19,17,0.16)]"
      />
    </div>
  );
}
