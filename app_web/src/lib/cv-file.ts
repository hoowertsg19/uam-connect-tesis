export const cvFileTypes = {
  "application/pdf": { label: "PDF", extension: "pdf", signature: [37, 80, 68, 70, 45] },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": { label: "DOCX", extension: "docx", signature: [80, 75, 3, 4] },
  "image/jpeg": { label: "JPEG", extension: "jpg", signature: [255, 216, 255] },
  "image/png": { label: "PNG", extension: "png", signature: [137, 80, 78, 71, 13, 10, 26, 10] },
} as const;

export type CvMime = keyof typeof cvFileTypes;
export const CV_FORMATS = "PDF, DOCX, JPG, JPEG o PNG";
export const CV_MAX_BYTES = 5 * 1024 * 1024;
export const CV_ACCEPT = ".pdf,.docx,.jpg,.jpeg,.png";

export type CvMetadata = {
  id: string;
  originalName: string;
  mimeType?: string;
  byteSize: number;
  createdAt?: string;
  downloadAvailable?: boolean;
};

export function isCvMime(value: string): value is CvMime {
  return Object.hasOwn(cvFileTypes, value);
}

export function cvFormatLabel(mime?: string) {
  return mime && isCvMime(mime) ? cvFileTypes[mime].label : undefined;
}

export async function validateCvSelection(file: File) {
  if (!file.size || file.size > CV_MAX_BYTES) return "Selecciona un archivo con contenido de hasta 5 MB.";
  const extension = file.name.split(".").at(-1)?.toLowerCase();
  const type = Object.values(cvFileTypes).find((format) => format.extension === (extension === "jpeg" ? "jpg" : extension));
  if (!type || !file.name.includes(".")) return `Selecciona un CV en ${CV_FORMATS}.`;
  const bytes = new Uint8Array(await file.slice(0, type.signature.length).arrayBuffer());
  return type.signature.every((byte, index) => bytes[index] === byte) ? null : "El contenido del archivo no coincide con su formato.";
}

export function cvResponseName(disposition: string | null, mime: CvMime) {
  const name = /(?:^|;\s*)filename="([a-zA-Z0-9 _-]+\.[a-z]+)"(?=;|$)/i.exec(disposition ?? "")?.[1];
  const ext = cvFileTypes[mime].extension;
  if (name?.toLowerCase().endsWith(`.${ext}`) || (ext === "jpg" && name?.toLowerCase().endsWith(".jpeg"))) return name;
  return `curriculum.${ext}`;
}
