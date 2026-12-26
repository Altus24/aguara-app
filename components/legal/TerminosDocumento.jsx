import { TERMS_VERSION } from "@/lib/legal";

function Seccion({ id, titulo, compact = false, children }) {
  return (
    <section id={id} className={`${compact ? "scroll-mt-3" : "scroll-mt-24"} space-y-3`}>
      <h2 className="text-xl font-semibold tracking-tight text-aguara-ink">{titulo}</h2>
      {children}
    </section>
  );
}

function Subtitulo({ children }) {
  return <h3 className="pt-2 text-base font-semibold text-aguara-ink">{children}</h3>;
}

/** Texto vigente de Términos, Condiciones y Política de Privacidad. */
export default function TerminosDocumento({ compact = false }) {
  return (
    <div className="space-y-10 text-sm leading-7 text-stone-600">
      <header>
        <h1 className="text-balance text-3xl font-semibold tracking-tight text-aguara-ink sm:text-4xl">
          Términos, Condiciones y Política de Privacidad — Aguará App
        </h1>
        <p className="mt-4 text-stone-500">
          Última actualización: Diciembre 2026 · Versión {TERMS_VERSION}
        </p>
      </header>

      <Seccion compact={compact} titulo="1. Identificación de la Plataforma y Marco Contractual">
        <p>
          El presente documento constituye el contrato marco de Términos, Condiciones y Política de
          Privacidad que rige el acceso, registro y uso de la plataforma digital <em>Aguará App</em>{" "}
          (en adelante, la &quot;Plataforma&quot; o el &quot;Servicio&quot;), así como el uso de sus
          dispositivos físicos asociados (pasadores y collares con código QR inteligente).
        </p>
        <p>
          Al crear una cuenta, el usuario —Tutor o Clínica— declara contar con capacidad legal
          para contratar y otorgar consentimiento sobre sus datos personales. El Tutor declara,
          además, ser mayor de 18 años. La Clínica declara estar facultada para registrarse y
          operar el panel, y que el director técnico informado es un veterinario matriculado.
        </p>
        <Subtitulo>1.1 Independencia de Marca y Modelo de Negocio</Subtitulo>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Aguará App es una solución tecnológica e infraestructura de software independiente, sin
            vinculación exclusiva ni subordinación operativa a ningún establecimiento clínico o
            veterinario en particular.
          </li>
          <li>
            La Plataforma se comercializa y distribuye bajo la modalidad B2B2C a través de una red
            abierta de veterinarias, pet shops, comercios especializados y canales de venta
            autorizados.
          </li>
          <li>
            La venta o distribución del pasador físico en un comercio aliado no implica relación de
            sociedad, representación comercial ni responsabilidad solidaria entre dicho
            establecimiento y los desarrolladores de Aguará App.
          </li>
        </ul>
      </Seccion>

      <Seccion compact={compact} id="privacidad" titulo="2. Política de Protección de Datos Personales (Ley N° 25.326)">
        <p>
          Aguará App opera en cumplimiento de la Ley de Protección de Datos Personales N° 25.326 de
          la República Argentina, sus decretos reglamentarios y las disposiciones de la Agencia de
          Acceso a la Información Pública (AAIP).
        </p>
        <Subtitulo>2.1 Consentimiento Libre, Informado e Inequívoco</Subtitulo>
        <p>
          Al crear una cuenta, registrar una mascota o activar un pasador QR en Aguará App, el Tutor
          otorga su consentimiento expreso e informado para que sus datos personales (nombre,
          apellido, teléfono celular, correo electrónico, localidad y datos identificatorios de la
          mascota) sean incorporados a la base de datos de la Plataforma.
        </p>
        <Subtitulo>2.2 Finalidad del Tratamiento y Datos Públicos vs. Privados</Subtitulo>
        <p>El tratamiento de los datos recopilados tiene como finalidad exclusiva:</p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Permitir la identificación digital y la rápida localización de la mascota en caso de
            extravío o hallazgo en la vía pública.
          </li>
          <li>
            Gestionar la cuenta del usuario, la autenticación y las notificaciones de seguridad.
          </li>
          <li>
            Facilitar la administración del historial de vacunación, controles y recordatorios de
            salud.
          </li>
        </ol>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <em>Datos públicos:</em> El Tutor comprende y acepta que, para posibilitar el rescate de
            una mascota extraviada, los datos de contacto (teléfono, enlace directo a WhatsApp y
            datos básicos de la mascota) que configure como &quot;Públicos&quot; serán visibles para
            cualquier persona que escanee el código QR del collar.
          </li>
          <li>
            <em>Datos privados:</em> La historia clínica, registros de vacunación, controles y
            tratamientos permanecen privados para el Tutor y su clínica o veterinario de cabecera.
          </li>
        </ul>
        <Subtitulo>2.3 Derechos ARCO (Acceso, Rectificación, Actualización y Supresión)</Subtitulo>
        <p>
          Conforme al Artículo 14 de la Ley N° 25.326, el titular de los datos tiene la facultad de
          ejercer el derecho de acceso en forma gratuita a intervalos no inferiores a seis meses,
          salvo que se acredite un interés legítimo al efecto. Según el Artículo 16 de la misma ley,
          el Tutor podrá solicitar en cualquier momento la rectificación, actualización o supresión
          de sus datos personales desde la configuración de su perfil o escribiendo a{" "}
          <a href="mailto:appaguara@gmail.com" className="font-medium text-aguara-orange underline">
            appaguara@gmail.com
          </a>
          .
        </p>
        <Subtitulo>2.4 Órgano de Control (AAIP)</Subtitulo>
        <p>
          Se informa que la Agencia de Acceso a la Información Pública (AAIP), en su carácter de
          Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y
          reclamos que se interpongan con relación al incumplimiento de las normas sobre protección
          de datos personales.
        </p>
      </Seccion>

      <Seccion compact={compact} titulo="3. Exención de Responsabilidad por Mal Uso del Dispositivo y Actos de Terceros">
        <p>
          Aguará App es un sistema auxiliar de identificación y contacto para mascotas. La
          Plataforma no constituye un servicio de escolta, seguridad privada, rastreo satelital ni
          prevención del delito.
        </p>
        <Subtitulo>3.1 Sustracción, Robo y Uso Malintencionado por Terceros</Subtitulo>
        <p>
          La Plataforma no asume responsabilidad civil, penal ni contravencional por hechos
          delictivos o de fuerza mayor perpetrados por terceros, incluyendo:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Sustracción, robo o hurto del collar o pasador inteligente colocado en el animal.
          </li>
          <li>
            Utilización indebida del collar robado o hallado por terceros con la intención de
            atraer, citar o engañar al Tutor mediante falsas promesas de restitución.
          </li>
          <li>
            Intentos de extorsión, estafas telefónicas o suplantación de identidad realizados por
            terceros que hayan obtenido el número de contacto público tras escanear el QR.
          </li>
        </ul>
        <Subtitulo>3.2 Protocolo de Seguridad y Prevención para Tutores</Subtitulo>
        <p>
          Para mitigar riesgos de seguridad personal ante el hallazgo o restitución de una mascota,
          Aguará App recomienda y exige a los Tutores seguir estas pautas:
        </p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            <em>Encuentros en lugares públicos:</em> Pactar los reencuentros únicamente en lugares
            públicos, concurridos y monitoreados (estaciones de servicio, plazas céntricas,
            comisarías o veterinarias aliadas), evitando domicilios particulares o zonas desiertas.
          </li>
          <li>
            <em>Verificación previa:</em> Solicitar una fotografía o video actual de la mascota
            antes de trasladarse al punto de encuentro.
          </li>
          <li>
            <em>Acompañamiento:</em> Concurrir siempre acompañado por al menos una persona adulta.
          </li>
          <li>
            <em>Denuncia policial:</em> Ante cualquier sospecha de robo o intento de extorsión,
            realizar de inmediato la denuncia ante las autoridades policiales o judiciales
            correspondientes.
          </li>
        </ol>
      </Seccion>

      <Seccion compact={compact} titulo="4. Limitaciones Técnicas de la Geolocalización Pasiva">
        <p>La Plataforma utiliza un sistema de geolocalización pasiva por navegador:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            La ubicación geográfica enviada al Tutor al momento del escaneo depende exclusivamente
            de que la persona que encuentra al animal apruebe explícitamente el permiso de ubicación
            en el navegador de su teléfono (navigator.geolocation).
          </li>
          <li>
            Si la persona rechaza el permiso de ubicación, la Plataforma únicamente registrará la
            hora del escaneo y la dirección IP aproximada proveída por la red móvil o proveedor de
            internet (ISP).
          </li>
          <li>
            Aguará App no garantiza precisión métrica de la posición geográfica ni se responsabiliza
            por fallas de conectividad, falta de cobertura de datos o falta de batería en los
            dispositivos de terceros.
          </li>
        </ul>
      </Seccion>

      <Seccion compact={compact} titulo="5. Deslinde de Responsabilidad Médica Veterinaria">
        <p>
          Aguará App actúa únicamente como un soporte digital neutral para el almacenamiento de
          datos informativos de salud. La Plataforma no presta servicios de diagnóstico,
          tratamiento ni prescripción médica veterinaria.
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            La carga, actualización, validación y prescripción de tratamientos o vacunas en la ficha
            de salud son responsabilidad ética y legal exclusiva del Veterinario de Cabecera
            matriculado que el Tutor elija libremente.
          </li>
          <li>
            Aguará App declina toda responsabilidad por errores de carga, omisiones de vacunas,
            diagnósticos erróneos o contraindicaciones registradas por profesionales o por el propio
            Tutor.
          </li>
        </ul>
      </Seccion>

      <Seccion compact={compact} id="clinicas" titulo="6. Condiciones específicas para Clínicas">
        <p>
          Las clínicas, veterinarias y profesionales que crean una cuenta en Aguará App (en
          adelante, la &quot;Clínica&quot;) aceptan estas condiciones además del resto del
          documento.
        </p>
        <Subtitulo>6.1 Alta, aprobación y uso del panel</Subtitulo>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            El alta de una Clínica queda sujeta a revisión de Aguará App. Hasta la aprobación, el
            acceso puede limitarse a completar la configuración del perfil.
          </li>
          <li>
            La Clínica es responsable de la veracidad de sus datos, de la matrícula del director
            técnico y de las credenciales de acceso de su equipo.
          </li>
          <li>
            El uso del panel (agenda, fichas, historias clínicas, pagos e inventario) debe
            ajustarse a la normativa profesional veterinaria vigente y a la confidencialidad de
            los datos de tutores y mascotas.
          </li>
        </ul>
        <Subtitulo>6.2 Datos de tutores, mascotas e historias clínicas</Subtitulo>
        <p>
          La Clínica trata datos personales de tutores y datos de salud de mascotas únicamente
          para prestar sus servicios profesionales y para operar la Plataforma. No puede cederlos
          ni usarlos con fines ajenos a esa finalidad, salvo obligación legal o consentimiento
          del titular.
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Las historias clínicas, vacunas y tratamientos cargados por la Clínica son
            responsabilidad profesional de quien los registra.
          </li>
          <li>
            Cuando un tutor comparte o autoriza el acceso a una ficha, la Clínica debe usar esos
            datos solo en el marco de la atención y de los permisos otorgados.
          </li>
          <li>
            La Clínica debe adoptar medidas razonables para resguardar el acceso al panel y
            notificar a Aguará App ante un incidente de seguridad que comprometa datos.
          </li>
        </ul>
        <Subtitulo>6.3 Relación comercial</Subtitulo>
        <p>
          El acceso de la Clínica al sistema de gestión se rige por el plan o período de prueba
          informado en el panel. El vencimiento puede limitar la operatoria a consulta de datos
          ya cargados. En las relaciones B2B aplican la legislación argentina y la jurisdicción
          indicadas en este documento.
        </p>
      </Seccion>

      <Seccion compact={compact} titulo="7. Propiedad Intelectual e Identificadores Físicos">
        <p>
          La marca Aguará App, su logotipo, software, código fuente, diseño de interfaz y estructura
          de códigos QR son propiedad exclusiva de sus titulares. Queda prohibida la reproducción,
          copia, ingeniería inversa o duplicación comercial no autorizada de los pasadores QR y de
          cualquier elemento de la Plataforma.
        </p>
      </Seccion>

      <Seccion compact={compact} titulo="8. Garantía Legal del Producto Físico y Exclusiones">
        <p>
          Los identificadores físicos (pasadores QR) comercializados como bienes muebles no
          consumibles cuentan con la garantía legal mínima de seis (6) meses prevista por la Ley N°
          24.240 ante defectos de fabricación o fallas en la lectura del código imputables al
          proceso productivo. La garantía no cubre daños por mordeduras, roturas por tracción
          extrema, pérdida o extravío del collar, exposición a solventes o productos químicos
          abrasivos, ni el desgaste propio del uso intensivo.
        </p>
      </Seccion>

      <Seccion compact={compact} titulo="9. Modificaciones a estos Términos">
        <p>
          Aguará App se reserva el derecho de actualizar estos Términos, Condiciones y Política de
          Privacidad para adaptarlos a cambios normativos o mejoras del Servicio. Las
          modificaciones relevantes serán notificadas a los Tutores y a las Clínicas a través de
          la Plataforma o del correo electrónico registrado antes de su entrada en vigencia.
        </p>
      </Seccion>

      <Seccion compact={compact} titulo="10. Legislación Aplicable y Jurisdicción">
        <p>
          El presente acuerdo se rige e interpreta de conformidad con las leyes de la República
          Argentina, incluyendo el Código Civil y Comercial de la Nación, la Ley N° 25.326 y la Ley
          de Defensa del Consumidor N° 24.240. En las relaciones de consumo, serán competentes los
          tribunales ordinarios que correspondan al domicilio del consumidor conforme a la normativa
          vigente. En las relaciones estrictamente comerciales (B2B), las partes se someten a la
          jurisdicción de los Tribunales Ordinarios de la Provincia de Mendoza.
        </p>
      </Seccion>
    </div>
  );
}
