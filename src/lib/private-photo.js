import { checked, supabase } from "@/lib/supabase";
import { prohibitedDocument } from "@/lib/trust";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO_TYPES = TYPES.join(",");

// Shrinks a photo and saves it in the person's own private folder. Gives back its path.
export async function uploadPhoto(file, folder = "") {
  if (!TYPES.includes(file.type) || file.size > 10000000) throw new Error("Use a JPG, PNG or WebP photo under 10 MB.");
  if (folder && prohibitedDocument(file.name || "")) throw new Error("Aadhaar isn't accepted. Use another ID.");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, (folder ? 1800 : 600) / Math.max(bitmap.width, bitmap.height));
  canvas.width = bitmap.width * scale;
  canvas.height = bitmap.height * scale;
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const photo = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  const { user } = await checked(supabase().auth.getUser());
  const path = `${user.id}/${folder}${crypto.randomUUID()}.jpg`;
  await checked(supabase().storage.from("ridezy-private").upload(path, photo));
  return path;
}
