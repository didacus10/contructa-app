// src/routes/documentos.js
const router = require("express").Router();
const { PrismaClient } = require("@prisma/client");
const { verificarToken } = require("../middleware/auth");
const { createClient } = require("@supabase/supabase-js");
const multer = require("multer");
const path = require("path");

const prisma = new PrismaClient();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const TIPOS = [".pdf",".doc",".docx",".xls",".xlsx",".ppt",".pptx",
      ".dwg",".dxf",".rvt",".skp",".jpg",".jpeg",".png",".zip",".rar",".mp4",".txt",".csv"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (TIPOS.includes(ext)) cb(null, true);
    else cb(new Error(`Tipo no permitido: ${ext}`));
  },
});

const detectarTipo = (nombre) => {
  const ext = path.extname(nombre).toLowerCase();
  const mapa = {
    ".pdf":"PDF",".doc":"DOCX",".docx":"DOCX",".xls":"XLSX",".xlsx":"XLSX",
    ".ppt":"PPTX",".pptx":"PPTX",".dwg":"DWG",".dxf":"DXF",
    ".rvt":"RVT",".skp":"SKP",".jpg":"IMG",".jpeg":"IMG",".png":"IMG",
    ".zip":"ZIP",".rar":"ZIP",".mp4":"VIDEO",".txt":"TXT",".csv":"CSV",
  };
  return mapa[ext] || ext.replace(".","").toUpperCase();
};

const formatearTamanio = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024*1024) return `${(bytes/1024).toFixed(1)} KB`;
  return `${(bytes/(1024*1024)).toFixed(1)} MB`;
};

// GET /api/documentos?proyectoId=x&carpeta=y
router.get("/", verificarToken, async (req, res) => {
  const { proyectoId, carpeta } = req.query;
  if (!proyectoId) return res.status(400).json({ error: "proyectoId requerido" });
  const docs = await prisma.documento.findMany({
    where: { proyectoId, ...(carpeta && carpeta !== "todas" && { carpeta }) },
    orderBy: { createdAt: "desc" },
  });
  res.json(docs);
});

// POST /api/documentos/upload
router.post("/upload", verificarToken, upload.single("archivo"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "No se recibió archivo" });
    const { proyectoId, carpeta } = req.body;
    if (!proyectoId) return res.status(400).json({ error: "proyectoId requerido" });

    const nombre   = req.file.originalname;
    const tipo     = detectarTipo(nombre);
    const tamanio  = formatearTamanio(req.file.size);
    const filePath = `${proyectoId}/${carpeta || "General"}/${Date.now()}_${nombre}`;

    const { error: uploadError } = await supabase.storage
      .from("documentos")
      .upload(filePath, req.file.buffer, { contentType: req.file.mimetype, upsert: false });

    if (uploadError) {
      console.error("Supabase upload error:", uploadError);
      return res.status(500).json({ error: "Error al subir: " + uploadError.message });
    }

    const { data: urlData } = supabase.storage.from("documentos").getPublicUrl(filePath);

    const doc = await prisma.documento.create({
      data: { proyectoId, nombre, tipo, carpeta: carpeta || "General", url: urlData.publicUrl, tamanio },
    });

    res.status(201).json(doc);
  } catch (err) {
    console.error("Upload error:", err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/documentos/carpeta
router.post("/carpeta", verificarToken, async (req, res) => {
  const { proyectoId, nombre } = req.body;
  if (!proyectoId || !nombre?.trim()) return res.status(422).json({ error: "proyectoId y nombre requeridos" });
  res.status(201).json({ carpeta: nombre.trim() });
});

// POST /api/documentos
router.post("/", verificarToken, async (req, res) => {
  const { proyectoId, nombre, tipo, carpeta, url, tamanio } = req.body;
  if (!proyectoId || !nombre || !tipo) return res.status(422).json({ error: "proyectoId, nombre y tipo requeridos" });
  const doc = await prisma.documento.create({
    data: { proyectoId, nombre, tipo, carpeta: carpeta ?? "General", url, tamanio },
  });
  res.status(201).json(doc);
});

// DELETE /api/documentos/:id
router.delete("/:id", verificarToken, async (req, res) => {
  const doc = await prisma.documento.findUnique({ where: { id: req.params.id } });
  if (!doc) return res.status(404).json({ error: "Documento no encontrado" });
  if (doc.url && doc.url.includes("supabase")) {
    const filePath = doc.url.split("/object/public/documentos/")[1];
    if (filePath) await supabase.storage.from("documentos").remove([decodeURIComponent(filePath)]);
  }
  await prisma.documento.delete({ where: { id: req.params.id } });
  res.json({ mensaje: "Documento eliminado" });
});

module.exports = router;
