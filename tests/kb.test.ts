import test from "node:test";
import assert from "node:assert/strict";
import { slugifyKbTitle, rankKbArticles } from "@server/services/kb";

test("slugifyKbTitle elimina tildes y signos dejando URL limpia", () => {
  assert.equal(
    slugifyKbTitle("¿Cómo reiniciar Teléfono IP en Recepción?"),
    "como-reiniciar-telefono-ip-en-recepcion"
  );
});

test("rankKbArticles prioriza coincidencias en título y etiquetas para sugerencias de tickets", () => {
  const articles = [
    {
      title: "Configurar cuenta de correo Gmail",
      problem: "No sincroniza bandeja",
      solution: "Usar IMAP",
      tags: ["correo", "gmail"],
      pinned: true,
    },
    {
      title: "Impresora HP no imprime documentos en cola",
      problem: "Queda atascada",
      solution: "Reiniciar spooler",
      tags: ["impresora", "spooler"],
      pinned: false,
    },
  ];

  const ranked = rankKbArticles(articles, "La impresora de contabilidad no imprime");
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].title, "Impresora HP no imprime documentos en cola");
});
