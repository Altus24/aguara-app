export type FaqItem = {
  question: string;
  answer: string;
};

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: "¿Qué es el Identificador QR Aguará?",
    answer:
      "Es un pasador para el collar con un código QR. Al escanearlo, se abre el perfil digital de la mascota y el contacto del tutor para facilitar el reencuentro si se pierde.",
  },
  {
    question: "¿Hay que pagar una cuota mensual?",
    answer:
      "No. Pagás el identificador una vez. El perfil digital y el registro de tutor/mascota no tienen abono recurrente.",
  },
  {
    question: "¿Cómo registro a mi mascota?",
    answer:
      "Escaneás el QR del collar o entrás a registrar en Aguará. Cargás los datos del tutor una vez y vinculás la mascota a ese perfil. Si ya tenés cuenta de tutor, iniciás sesión y sumás otra mascota.",
  },
  {
    question: "¿Qué ve quien encuentra a mi mascota?",
    answer:
      "Ve la ficha de esa mascota y el contacto del tutor que vos configuraste. No lista otras mascotas del mismo tutor.",
  },
  {
    question: "¿Sirve para perros y gatos?",
    answer:
      "Sí. Hay talles S, M y L según el ancho de la cinta del collar. El talle S suele recomendarse para gatos y cintas finas.",
  },
  {
    question: "¿Cómo compro el identificador?",
    answer:
      "Desde la tienda online de Aguará elegís talle, cantidad y entrega (retiro en comercio adherido o envío a domicilio en Gran Mendoza) y pagás con Mercado Pago.",
  },
  {
    question: "¿Las clínicas veterinarias pueden usar Aguará?",
    answer:
      "Sí. Las clínicas pueden registrarse para gestionar pacientes, historias clínicas y vincular el ecosistema del identificador QR con la atención veterinaria.",
  },
  {
    question: "¿El QR es resistente al agua?",
    answer:
      "Está pensado para el uso diario del collar: paseos, lluvia y baños habituales. Igual conviene revisarlo periódicamente como cualquier accesorio.",
  },
];
