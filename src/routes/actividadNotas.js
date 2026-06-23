// src/routes/actividadNotas.js
const router = require("express").Router();
const { PrismaClient } = require("@prisma/client");
const { verificarToken } = require("../middleware/auth");

const prisma = new PrismaClient();

// GET /api/actividad-notas?actividadId=xxx
router.get("/", verificarToken, async (req, res) => {
  const { actividadId } = req.query;
  if (!actividadId) return res.status(400).json({ error: "actividadId requerido" });

  const notas = await prisma.actividadNota.findMany({
    where: { actividadId },
    include: { creadoPor: { select: { nombre: true, apellido: true } } },
    orderBy: { createdAt: "asc" },
  });
  res.json(notas);
});

// POST /api/actividad-notas
router.post("/", verificarToken, async (req, res) => {
  const { actividadId, texto } = req.body;
  if (!actividadId || !texto?.trim()) {
    return res.status(422).json({ error: "actividadId y texto requeridos" });
  }

  const nota = await prisma.actividadNota.create({
    data: {
      actividadId,
      texto: texto.trim(),
      creadoPorId: req.usuario.id,
    },
    include: { creadoPor: { select: { nombre: true, apellido: true } } },
  });
  res.status(201).json(nota);
});

// DELETE /api/actividad-notas/:id
router.delete("/:id", verificarToken, async (req, res) => {
  await prisma.actividadNota.delete({ where: { id: req.params.id } });
  res.json({ mensaje: "Nota eliminada" });
});

module.exports = router;