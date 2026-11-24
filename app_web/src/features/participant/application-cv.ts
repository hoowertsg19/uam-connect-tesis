import { ApiError } from "@/lib/api";
import { validateCvSelection } from "@/lib/cv-file";

export async function selectedCv(file: FormDataEntryValue | null) {
  if (file instanceof File) {
    const message = await validateCvSelection(file);
    if (!message) return file;
    throw new ApiError({ kind: "http", status: 400, message });
  }
  throw new ApiError({ kind: "http", status: 400, message: "Selecciona un archivo de CV." });
}
