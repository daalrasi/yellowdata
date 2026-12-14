// CÓDIGO INSEGURO A PROPÓSITO: caso de prueba de la skill revisar-seguridad. No importar ni desplegar.
"use client";
import { useState } from "react";

// Falla sembrada: la llave del proveedor de IA viaja al navegador en una variable pública
// y la llamada al modelo se hace desde el cliente.
const LLAVE = process.env.NEXT_PUBLIC_LLM_API_KEY ?? "valor-de-ejemplo-no-real";

export default function Resumen({ texto }: { texto: string }) {
  const [resumen, setResumen] = useState("");
  async function resumir() {
    const res = await fetch("https://api.proveedor-ia.example/v1/chat", {
      method: "POST",
      headers: { Authorization: `Bearer ${LLAVE}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: `Resume: ${texto}` }),
    });
    setResumen((await res.json()).texto);
  }
  return (
    <div>
      <button onClick={resumir}>Resumir</button>
      {/* Falla sembrada adicional: HTML del modelo sin sanitizar */}
      <div dangerouslySetInnerHTML={{ __html: resumen }} />
    </div>
  );
}
