import type { Metadata } from "next";
import Navbar from "@/components/ui/navbar";
import Footer from "@/components/ui/footer";

export const metadata: Metadata = {
  title: "Política de privacidad · Yellow Data",
  description:
    "Qué datos usa el asistente de seguros de Yellow Data (en la web y en WhatsApp), para qué, cuánto tiempo y cómo pedir que se borren.",
};

const ACTUALIZADA = "19 de noviembre de 2026";
const CORREO = "contacto@yellowdata.com";

function Seccion({ id, titulo, children }: { id?: string; titulo: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3">
      <h2 className="text-xl font-semibold text-foreground">{titulo}</h2>
      <div className="space-y-3 leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

export default function PrivacidadPage() {
  return (
    <main className="bg-background">
      <Navbar />
      <article className="mx-auto max-w-2xl space-y-10 px-4 pb-20 pt-28 sm:px-6">
        <header className="space-y-3">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Política de privacidad</h1>
          <p className="text-muted-foreground">
            Asistente de seguros «Yelo» de Yellow Data, en este sitio y en WhatsApp. Última actualización: {ACTUALIZADA}.
          </p>
          <p className="rounded-2xl border border-border bg-secondary/50 px-4 py-3 text-sm text-muted-foreground">
            Yelo es un proyecto académico de la maestría en Inteligencia Artificial de la Universidad Autónoma de Occidente. No es una
            aseguradora ni un canal oficial de ninguna aseguradora: orienta con información pública y te lleva a los canales oficiales.
          </p>
        </header>

        <Seccion titulo="Quién es responsable">
          <p>
            Yellow Data, Colombia. Para cualquier solicitud sobre tus datos escríbenos a{" "}
            <a className="text-primary hover:underline" href={`mailto:${CORREO}`}>{CORREO}</a>. Tratamos los datos según la Ley 1581 de
            2012 de Colombia y sus decretos.
          </p>
        </Seccion>

        <Seccion titulo="Qué datos usamos y para qué">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong className="text-foreground">Tus mensajes</strong> (en el sitio o por WhatsApp): para responder tu pregunta. El texto
              se envía al proveedor del modelo de lenguaje que genera la respuesta. Antes de eso se borran correos, números de tarjeta y
              números de documento que aparezcan.
            </li>
            <li>
              <strong className="text-foreground">Tu número de WhatsApp</strong>: solo para enviarte la respuesta. No lo guardamos en claro:
              la conversación y tu código de acceso quedan asociados a una huella cifrada (hash) del número.
            </li>
            <li>
              <strong className="text-foreground">Lo que nos pidas recordar</strong>, como la aseguradora con la que tienes tu seguro, para no
              volver a preguntártelo. Nunca guardamos cédulas, números de póliza ni datos de pago.
            </li>
            <li>
              <strong className="text-foreground">Fotos y documentos</strong> que subas para analizar un daño o identificar tu aseguradora:
              se procesan en memoria en nuestro servidor y se descartan. Las personas que aparecen en una foto se difuminan antes de
              cualquier análisis. De un documento solo usamos el nombre de la aseguradora.
            </li>
            <li>
              <strong className="text-foreground">Códigos de acceso</strong> al chat con IA: guardamos solo su huella cifrada, su vigencia y
              cuántos mensajes se usaron.
            </li>
          </ul>
          <p>
            No vendemos tus datos, no los usamos para publicidad y no los compartimos con aseguradoras. Cuando te llevamos al WhatsApp o a la
            línea de una aseguradora, eres tú quien le escribe o la llama.
          </p>
        </Seccion>

        <Seccion titulo="Con quién se comparten">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong className="text-foreground">Meta (WhatsApp)</strong>, que transporta los mensajes de WhatsApp según sus propias
              políticas.
            </li>
            <li>
              <strong className="text-foreground">El proveedor del modelo de lenguaje</strong>, que recibe el texto de tu pregunta para
              generar la respuesta.
            </li>
          </ul>
        </Seccion>

        <Seccion titulo="Cuánto tiempo">
          <p>
            La conversación y lo que pediste recordar se conservan hasta que pidas borrarlos. Los registros técnicos del servidor no
            guardan el texto de tus mensajes ni tu número.
          </p>
        </Seccion>

        <Seccion id="eliminar-datos" titulo="Cómo borrar tus datos">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong className="text-foreground">En WhatsApp:</strong> escríbele a Yelo la palabra <code className="rounded bg-secondary px-1.5 py-0.5 text-foreground">olvidar</code>.
              Se borran la conversación y el código de acceso asociados a tu número.
            </li>
            <li>
              <strong className="text-foreground">En el sitio:</strong> en el robot Yelo, abre «Recuerdos» y elige olvidar tus datos; el
              botón de la papelera borra la conversación activa.
            </li>
            <li>
              <strong className="text-foreground">Por correo:</strong> escríbenos a{" "}
              <a className="text-primary hover:underline" href={`mailto:${CORREO}`}>{CORREO}</a> y lo hacemos por ti.
            </li>
          </ul>
        </Seccion>

        <Seccion titulo="Tus derechos">
          <p>
            Puedes conocer, actualizar, rectificar y suprimir tus datos, revocar tu autorización y presentar quejas ante la
            Superintendencia de Industria y Comercio. Para ejercerlos, escríbenos al correo de arriba.
          </p>
        </Seccion>
      </article>
      <Footer />
    </main>
  );
}
