import { IMAGE_UPLOAD_TYPES } from "@/lib/compressImage";
import { requestFotoPerfilCrop } from "@/lib/fotoPerfilCropBus";

/**
 * Abre el modal para agrandar, achicar y mover la foto de perfil.
 * @param {File} file
 * @returns {Promise<File|null>}
 */
export async function cropFotoPerfil(file) {
  if (!file) return null;
  if (!IMAGE_UPLOAD_TYPES.has(file.type)) {
    throw new Error("La foto tiene que ser JPG, PNG o WebP.");
  }
  return requestFotoPerfilCrop(file);
}
