import Image from "next/image";

export function PhonePreview() {
  return (
    <div className="relative mx-auto w-full max-w-[620px]">
      <div
        aria-hidden="true"
        className="absolute -inset-12 -z-10 rounded-[40%] bg-[radial-gradient(circle_at_center,rgba(243,112,33,0.2),transparent_68%)]"
      />
      <Image
        src="/landing/mockup-aguara-hero.png"
        alt="Perfil público Aguará de Max en el celular junto al identificador QR"
        width={1152}
        height={864}
        priority
        className="h-auto w-full drop-shadow-[0_28px_50px_rgba(26,19,17,0.22)]"
      />
    </div>
  );
}
