export type BlogPost = {
  slug: string;
  title: string;
  description: string;
  datePublished: string;
  dateModified?: string;
  tags: string[];
  content: string[];
};

const posts: BlogPost[] = [
  {
    slug: "identificador-qr-mascota-como-funciona",
    title: "Identificador QR para mascotas: cómo funciona y por qué ayuda si se pierde",
    description:
      "Qué es un identificador QR para el collar, cómo se activa el perfil digital y qué ve quien encuentra a tu perro o gato.",
    datePublished: "2026-03-01",
    tags: ["identificador QR", "mascotas", "seguridad"],
    content: [
      "Un identificador QR para mascotas es un pasador o chapita que va en el collar y, al escanearse con el celular, abre el perfil digital del animal y del tutor.",
      "A diferencia de una placa solo con teléfono grabado, el QR se actualiza online: si cambiás de número, dirección o clínica, no hace falta cambiar el hardware.",
      "En Aguará, el flujo es simple: comprás el Identificador QR Pasador, lo colocás en el collar, escaneás y registrás tutor y mascota. Quien encuentre a tu mascota ve el contacto que vos definiste, sin exponer datos de otras mascotas del mismo tutor.",
      "También podés vincular varias mascotas al mismo perfil de tutor. Cada QR apunta a una sola mascota, así el rescate es claro y rápido.",
      "Si todavía no tenés el identificador, podés comprarlo online con envío a domicilio o retiro en comercios adheridos. Si ya lo tenés, registrá mascota y tutor gratis desde la app.",
    ],
  },
  {
    slug: "placa-qr-vs-chapita-tradicional",
    title: "Placa QR vs chapita tradicional: qué conviene para tu perro o gato",
    description:
      "Compará la chapita con teléfono grabado y el identificador QR digital: actualización de datos, privacidad y ficha médica.",
    datePublished: "2026-03-05",
    tags: ["chapita QR", "collar", "comparativa"],
    content: [
      "La chapita tradicional con nombre y teléfono sigue siendo útil, pero tiene un límite: si cambia tu número, el grabado queda desactualizado hasta que encargues otra placa.",
      "Un identificador QR resuelve eso. El código físico permanece; el perfil digital se edita cuando querés. Podés mostrar u ocultar datos según tu preferencia y sumar información que no entra en una chapita chica.",
      "Otro punto clave es la ficha médica. Con Aguará, vacunas, desparasitaciones y controles pueden vivir en el mismo ecosistema que el QR de rescate, algo que una placa metálica no puede ofrecer.",
      "¿Significa que hay que tirar la chapita clásica? No necesariamente. Muchos tutores combinan ambos: nombre visible + QR para contacto actualizado. Lo importante es que quien encuentre a tu mascota tenga un camino claro para avisarte.",
      "Si buscás una opción sin cuotas mensuales, el Identificador QR Pasador Aguará se paga una vez y el perfil digital queda activo para el día a día.",
    ],
  },
  {
    slug: "que-hacer-si-se-pierde-tu-mascota",
    title: "Qué hacer si se pierde tu mascota (y cómo un QR acelera el reencuentro)",
    description:
      "Pasos prácticos si tu perro o gato se pierde, y cómo un collar con QR ayuda a que te contacten al instante.",
    datePublished: "2026-03-10",
    tags: ["mascota perdida", "rescate", "consejos"],
    content: [
      "Cuando una mascota se pierde, cada minuto cuenta. Revisá el entorno inmediato, avisá a vecinos y clínicas cercanas, y publicá en grupos locales con foto reciente y datos claros.",
      "Si lleva un identificador QR en el collar, quien la encuentre puede escanear y ver tu contacto sin instalar nada especial: solo la cámara del celular. Eso reduce fricción frente a un teléfono ilegible o desactualizado.",
      "Mientras tanto, verificá en Aguará que el perfil esté completo: teléfono vigente, nombre de la mascota y cualquier dato útil (microchip, rasgo distintivo, veterinaria de referencia).",
      "También conviene tener un plan previo: collar bien ajustado, identificador resistente al uso diario y datos del tutor cargados antes de que ocurra una emergencia.",
      "Preparar el QR hoy es la forma más simple de convertir un encuentro casual en la calle en un mensaje directo hacia vos.",
    ],
  },
];

export function getAllPosts(): BlogPost[] {
  return [...posts].sort((a, b) => b.datePublished.localeCompare(a.datePublished));
}

export function getPostBySlug(slug: string): BlogPost | undefined {
  return posts.find((post) => post.slug === slug);
}

export function getPostSlugs(): string[] {
  return posts.map((post) => post.slug);
}
